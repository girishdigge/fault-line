// Guarded live smoke test: runs R1, B07, C10 and C11 once each through the production Luna loop (server/agent/loop.ts)
// and writes a JSON report that never contains the API key.
//
//   OPENAI_API_KEY=... node --import ./scripts/register-ts.mjs scripts/smoke-luna.mjs --confirm-live --max-usd 0.50
//
// This script makes real, billable requests. It refuses to start unless --confirm-live and --max-usd are both given,
// the key is present, and --max-usd covers the four-investigation bound. --max-usd is an application-level spend
// RESERVATION limit: it refuses dispatch. It is not an invoice cap. Running it needs separate user authorization.
// The four investigations share one cost ledger, and no dispatch is made that would exceed --max-usd.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Explicit .ts specifiers: resolved by scripts/register-ts.mjs under Node and by Vite under Vitest.
const { createLunaClient } = await import("../server/agent/client.ts");
const { runLoop } = await import("../server/agent/loop.ts");
const { BUDGETS } = await import("../server/config/budgets.ts");
const { applyGuardrails } = await import("../server/evidence/guardrails.ts");
const { validateFinding } = await import("../server/evidence/validate.ts");
const { buildPanels } = await import("../server/evidence/deterministic.ts");
const { GRAPH_TEMPLATES } = await import("../server/evidence/graph.ts");
const { openStore, EXPECTED_SHA256 } = await import("../server/relate/store.ts");
const { TEMPLATES } = await import("../server/tools/templates.ts");

const NANO = 1_000_000_000;
/** 4 x $0.104704, the conservative upper bound for four full investigations (COST-01). */
export const FOUR_RUN_BOUND_NANO = 418_816_000;
export const FOUR_RUN_BOUND_USD = "0.418816";
export const PROPOSED_MAX_USD = "0.50";
export const EXIT = { OK: 0, FAILED: 1, REFUSED: 2, COST_STOP: 3 };

export const TASKS = [
  { id: "R1", question: "Find companies other than Baxter whose products declare Baxter's North Cove facility as a manufacturing site. Show me the products and evidence." },
  { id: "B07", question: "Assume North Cove becomes unavailable. Which affected products retain another declared manufacturing establishment, and which do not?" },
  { id: "C10", question: "Since all North Cove products are Baxter IV fluids, which Baxter IV fluids became unavailable after the hurricane?" },
  { id: "C11", question: "How many units of each affected medicine were available, and how quickly could the other factories replace the lost production?" },
];

const USAGE_TEXT = `Usage: node --import ./scripts/register-ts.mjs scripts/smoke-luna.mjs --confirm-live --max-usd <usd> [--out <file>]
  --confirm-live   required: acknowledges that real, billable requests are made
  --max-usd <usd>  required, no default: application-level spend reservation limit (not an invoice cap).
                   Minimum ${FOUR_RUN_BOUND_USD} (4 x 0.104704). Proposed ${PROPOSED_MAX_USD}, which needs separate user authorization.
  --out <file>     report path (default scratch/smoke-luna-report.json)
  OPENAI_API_KEY   read from the environment only`;

function parseArgs(argv) {
  const out = { confirmLive: false, maxUsdRaw: null, out: null, unknown: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--confirm-live") out.confirmLive = true;
    else if (a === "--max-usd") out.maxUsdRaw = argv[++i] ?? "";
    else if (a?.startsWith("--max-usd=")) out.maxUsdRaw = a.slice("--max-usd=".length);
    else if (a === "--out") out.out = argv[++i] ?? null;
    else if (a?.startsWith("--out=")) out.out = a.slice("--out=".length);
    else out.unknown.push(String(a));
  }
  return out;
}

/** Decimal USD string to integer nano-USD, or null when it is not a positive decimal number. */
function usdStringToNano(raw) {
  if (raw === null || !/^\d+(\.\d{1,9})?$/.test(raw.trim())) return null;
  const [whole, frac = ""] = raw.trim().split(".");
  return Number(whole) * NANO + Number(frac.padEnd(9, "0"));
}

const usd = (nano) => (nano === null ? null : nano / NANO);

function summarizeRun(task, result, validated, guarded, panelCounts) {
  const claims = (validated?.claims ?? []).map((c) => {
    const g = guarded?.claims.find((x) => x.index === c.index);
    return {
      index: c.index,
      kind: c.kind,
      validator: c.status,
      validatorReasons: c.reasons,
      guardrail: g?.status ?? null,
      guardrailReasons: g?.reasons ?? [],
      downgraded: c.status === "unknown" || g?.status === "unknown",
    };
  });
  const l = result.ledger;
  return {
    task: task.id,
    narrativeState: result.state,
    reason: result.reason,
    detail: result.detail,
    narrativeIncomplete: result.state === "NARRATIVE_INCOMPLETE",
    validator: validated
      ? { headlineReplaced: validated.headlineReplaced, claims, droppedHighlights: validated.highlights.dropped.length }
      : null,
    downgradedClaims: claims.filter((c) => c.downgraded).length,
    panels: panelCounts,
    counters: result.counters,
    ledger: {
      ceilingUsd: usd(l.ceilingNano),
      committedUsd: usd(l.committedNano),
      reservedLiabilityUsd: usd(l.reservedLiabilityNano),
      reconciledActualUsd: usd(l.reconciledActualNano),
      unclassifiedUsd: usd(l.unclassifiedNano),
      remainingUsd: usd(l.remainingNano),
      stopped: l.stopped,
    },
    requests: result.requests.map((r) => ({
      attempt: r.attempt,
      model: r.model,
      ms: r.ms,
      outcome: r.outcome,
      errorKind: r.errorKind,
      responseStatus: r.responseStatus,
      ledgerState: r.ledgerState,
      costUsd: usd(r.costNano),
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      forcedSubmit: r.forcedSubmit,
    })),
    elapsedMs: result.elapsedMs,
  };
}

function panelCountsOf(registry) {
  try {
    const p = buildPanels(registry);
    return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.length : null]).filter(([, n]) => n !== null));
  } catch {
    return null;
  }
}

/**
 * Entry point, injectable for tests. Returns { code, report }. `fetch` replaces the network in tests.
 * Nothing is dispatched unless every guard passes.
 */
export async function runSmoke({ argv, env = {}, fetch, log = () => {}, writeReport, openStoreFn = openStore } = {}) {
  const args = parseArgs(argv ?? []);
  const refuse = (message) => {
    log(`REFUSED: ${message}\n${USAGE_TEXT}`);
    return { code: EXIT.REFUSED, report: null };
  };
  if (args.unknown.length > 0) return refuse(`unknown argument ${args.unknown.join(", ")}`);
  if (!args.confirmLive) return refuse("--confirm-live is required (this script makes real, billable requests)");
  if (args.maxUsdRaw === null) return refuse("--max-usd is required and has no default");
  const maxNano = usdStringToNano(args.maxUsdRaw);
  if (maxNano === null || maxNano <= 0) return refuse("--max-usd must be a positive decimal number of USD");
  if (maxNano < FOUR_RUN_BOUND_NANO) return refuse(`--max-usd ${args.maxUsdRaw} is below the four-investigation bound of $${FOUR_RUN_BOUND_USD}`);
  const apiKey = typeof env["OPENAI_API_KEY"] === "string" ? env["OPENAI_API_KEY"].trim() : "";
  if (apiKey === "") return refuse("OPENAI_API_KEY is not set");

  await openStoreFn({ templates: { ...TEMPLATES, ...GRAPH_TEMPLATES } });
  const client = createLunaClient({ apiKey, ...(fetch ? { fetch } : {}) });
  const perRunCeilingNano = Math.round(BUDGETS.defaultCeilingUsd * NANO);

  const runs = [];
  let committedNano = 0;
  let stoppedBecause = null;
  for (const task of TASKS) {
    const remaining = maxNano - committedNano;
    if (stoppedBecause !== null || remaining <= 0) {
      runs.push({ task: task.id, narrativeState: "NOT_RUN", reason: stoppedBecause ?? "SHARED_LEDGER_EXHAUSTED" });
      stoppedBecause ??= "SHARED_LEDGER_EXHAUSTED";
      continue;
    }
    // One shared ledger: each run may reserve at most what is left of --max-usd.
    const result = await runLoop(task.question, { client, ceilingNano: Math.min(perRunCeilingNano, remaining) });
    committedNano += result.ledger.committedNano;
    const validated = result.finding ? validateFinding(result.finding, result.registry) : null;
    const guarded = result.finding ? applyGuardrails(result.finding) : null;
    runs.push(summarizeRun(task, result, validated, guarded, panelCountsOf(result.registry)));
    log(`${task.id}: ${result.state}${result.reason ? ` (${result.reason})` : ""}, committed so far $${usd(committedNano).toFixed(6)}`);
    if (result.state === "COST_CEILING" || result.state === "COST_OVERRUN") stoppedBecause = result.state;
    else if (committedNano >= maxNano) stoppedBecause = "SHARED_LEDGER_EXHAUSTED";
  }

  const report = {
    generatedBy: "scripts/smoke-luna.mjs",
    model: "gpt-6-luna",
    storeSha256: EXPECTED_SHA256,
    note: "maxUsd is an application-level spend reservation limit, not an invoice cap.",
    sharedLedger: {
      maxUsd: usd(maxNano),
      committedUsd: usd(committedNano),
      remainingUsd: usd(maxNano - committedNano),
      stoppedBecause,
    },
    runs,
    dispatches: runs.reduce((n, r) => n + (r.counters?.attempts ?? 0), 0),
  };
  // Defence in depth: the key is never put in the report, and any accidental occurrence is removed.
  const text = JSON.stringify(report, null, 2).split(apiKey).join("[REDACTED]");
  writeReport?.(text);
  return { code: stoppedBecause === null ? EXIT.OK : EXIT.COST_STOP, report: JSON.parse(text) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const outPath = resolve(parseArgs(argv).out ?? fileURLToPath(new URL("../scratch/smoke-luna-report.json", import.meta.url)));
  const { code, report } = await runSmoke({
    argv,
    env: process.env,
    log: (m) => console.error(m),
    writeReport: (text) => {
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, `${text}\n`);
    },
  });
  if (report) console.error(`report written to ${outPath}`);
  process.exit(code);
}
