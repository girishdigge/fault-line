// Guided investigation runner and composer (requirements 1.1-1.3, 1.5, 14.1). No model, no network.
import type { DeterministicPanels } from "../../shared/panels.js";
import type { GraphToolName } from "../../shared/tools.js";
import { buildPanels } from "../evidence/deterministic.js";
import { Registry } from "../evidence/registry.js";
import { modelTextFor, runTool, type QueryExecutor } from "../tools/run.js";
import { GUIDED_IDS, GUIDED_META, SEQUENCES, STEP_LABEL, type GuidedId, type GuidedMeta } from "./sequences.js";

export { GUIDED_IDS, GUIDED_META, STEP_LABEL };
export type { GuidedId, GuidedMeta };

export const GUIDED_TIME_BUDGET_MS = 2000;

export function isGuidedId(v: unknown): v is GuidedId {
  return typeof v === "string" && (GUIDED_IDS as readonly string[]).includes(v);
}

export interface TraceStep {
  index: number;
  label: string;
  tool: GraphToolName;
  args: Record<string, unknown>;
  ok: boolean;
  rows: number;
  ms: number;
  error: string | null;
}

export interface GuidedResult {
  id: GuidedId;
  title: string;
  registry: Registry;
  panels: DeterministicPanels;
  /** Composed text lines; every figure comes from panel values. */
  summary: string[];
  trace: TraceStep[];
  durationMs: number;
}

/** Fills `{name}` slots. Refuses to render when a slot is missing or empty (D-20: templates hold no digits). */
export function compose(template: string, slots: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) => {
    const v = slots[key];
    if (v === null || v === undefined || String(v) === "") throw new Error(`guided composer: empty slot "${key}"`);
    return String(v);
  });
}

export const TEMPLATES = {
  unresolved: "Establishment not resolved. No declared manufacturing site facts are shown.",
  subject: "Declared manufacturing site {duns} (FEI {fei}), event {event}. Current registrant {registrant}: current registration, not ownership.",
  g1Labeler: "{labeler} ({duns}) labels {versions} label versions covering {ndcs}, each declared as manufactured at this site.",
  g1None: "No labeler other than the current registrant declares this site in the snapshot.",
  g2: "At snapshot {snap}, {labelers} labelers declare this site across {versions} label versions and {products} product NDCs.",
  g3: "{total} product NDCs: {noOther} with no other declared manufacturing establishment found, {other} where another declared manufacturing establishment exists, {mixed} mixed across versions.",
  g3Registrant: "Current registrant class: {same} same as the site registrant, {different} a different current registrant.",
  g3Versions: "Label-version rows: {rows} in total, {noAlt} with no other declared site ({distinct} distinct products).",
  g3Unknown: "Independent supplier status unknown. Production capacity not established.",
  g4: "{compared} label sets compared; {gone} no longer declare this site in their current version. The data does not show why.",
} as const;

function subjectLine(p: DeterministicPanels): string | null {
  const s = p.subject;
  if (!s) return null;
  return compose(TEMPLATES.subject, {
    duns: s.establishment.duns,
    fei: s.establishment.fei,
    event: s.establishment.eventId,
    registrant: s.currentRegistrant?.name ?? s.currentRegistrant?.duns,
  });
}

function composeSummary(id: GuidedId, p: DeterministicPanels): string[] {
  const head = subjectLine(p);
  if (head === null) return [TEMPLATES.unresolved];
  const out = [head];
  const registrant = p.subject?.currentRegistrant?.duns ?? null;
  if (id === "G1") {
    const others = p.parties.filter((x) => x.duns !== registrant && x.roles.some((r) => r.role === "labeler"));
    if (others.length === 0) out.push(TEMPLATES.g1None);
    for (const l of others) {
      const ndcs = p.inspectedProducts.filter((x) => x.versions.some((v) => v.labelerDuns === l.duns)).map((x) => x.ndc);
      out.push(compose(TEMPLATES.g1Labeler, { labeler: l.name ?? l.duns, duns: l.duns, versions: l.labelVersions, ndcs: ndcs.join(" / ") }));
    }
  } else if (id === "G2") {
    const labelers = p.parties.filter((x) => x.roles.some((r) => r.role === "labeler"));
    out.push(
      compose(TEMPLATES.g2, {
        snap: "2024-09-25",
        labelers: labelers.length,
        versions: labelers.reduce((n, x) => n + (x.labelVersions ?? 0), 0),
        products: p.exclusionSummary?.total ?? p.products.length,
      }),
    );
    if (p.exclusionSummary) out.push(compose(TEMPLATES.g3Unknown, {}));
  } else if (id === "G3") {
    const e = p.exclusionSummary;
    const v = p.versionRows;
    if (e) {
      out.push(compose(TEMPLATES.g3, { total: e.total, noOther: e.noOther, other: e.other, mixed: e.mixed }));
      out.push(compose(TEMPLATES.g3Registrant, { same: e.registrantSame, different: e.registrantDifferent }));
    }
    if (v) out.push(compose(TEMPLATES.g3Versions, { rows: v.totalRows, noAlt: v.noAlternativeRows, distinct: v.noAlternativeDistinctProducts }));
    out.push(TEMPLATES.g3Unknown);
  } else {
    const c = p.labelVersionChanges;
    if (c) out.push(compose(TEMPLATES.g4, { compared: c.compared, gone: c.noLongerDeclaring }));
  }
  return out;
}

export interface RunGuidedOptions {
  signal?: AbortSignal;
  exec?: QueryExecutor;
  onStep?: (step: TraceStep) => void;
}

/** Runs one Guided investigation. A cancelled signal rejects. */
export async function runGuided(id: GuidedId, options: RunGuidedOptions = {}): Promise<GuidedResult> {
  const meta = GUIDED_META.find((m) => m.id === id);
  if (!meta) throw new Error(`unknown guided investigation: ${String(id)}`);
  const signal = options.signal ?? new AbortController().signal;
  const registry = new Registry();
  const trace: TraceStep[] = [];
  const started = performance.now();
  const run = async (tool: GraphToolName, args: Record<string, unknown>) => {
    if (signal.aborted) throw new DOMException("cancelled", "AbortError");
    const t0 = performance.now();
    const result = await runTool(tool, args, signal, options.exec);
    const call = registry.add(result, modelTextFor(result), args);
    const step: TraceStep = {
      index: call, label: STEP_LABEL, tool, args, ok: result.ok, rows: result.ok ? result.totalRows : 0,
      ms: Math.round(performance.now() - t0), error: result.ok ? null : result.error.message,
    };
    trace.push(step);
    options.onStep?.(step);
    return { call, ok: result.ok };
  };
  await SEQUENCES[id]({ run, registry });
  const panels = buildPanels(registry);
  return { id, title: meta.title, registry, panels, summary: composeSummary(id, panels), trace, durationMs: Math.round(performance.now() - started) };
}
