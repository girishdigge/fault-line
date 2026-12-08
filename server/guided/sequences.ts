// Guided investigations G1-G4: fixed tool sequences, no model (requirements 1.1, 1.2; Rev 1 file 05 §G).
// Vocabulary follows the frozen Rev 2 file 01 §3 (VOC-01): "site-exclusion", "declared manufacturing site".
import type { DeterministicPanels } from "../../shared/panels.js";
import type { GraphToolName } from "../../shared/tools.js";
import { buildPanels } from "../evidence/deterministic.js";
import type { Registry } from "../evidence/registry.js";

export const GUIDED_IDS = ["G1", "G2", "G3", "G4"] as const;
export type GuidedId = (typeof GUIDED_IDS)[number];

export const GUIDED_SNAPSHOT = "asof_2024_09_25";
export const GUIDED_EVENT_ID = "E-HELENE-2024";
export const STEP_LABEL = "Guided step · tool query template · fixed parameters";

export interface GuidedMeta {
  id: GuidedId;
  title: string;
  tools: readonly GraphToolName[];
}

export const GUIDED_META: readonly GuidedMeta[] = [
  { id: "G1", title: "The factory behind someone else's label", tools: ["resolve_establishment", "discover_site_dependencies", "inspect_product_declaration"] },
  { id: "G2", title: "North Cove declared exposure (snapshot 2024-09-25)", tools: ["resolve_establishment", "discover_site_dependencies", "analyze_site_exclusion"] },
  { id: "G3", title: "Explore site-exclusion scenario: North Cove", tools: ["resolve_establishment", "analyze_site_exclusion"] },
  { id: "G4", title: "What changed since the snapshot", tools: ["resolve_establishment", "compare_label_versions"] },
];

/** Runs one tool and records it in the registry; returns the call index and whether it succeeded. */
export type StepRunner = (tool: GraphToolName, args: Record<string, unknown>) => Promise<{ call: number; ok: boolean }>;

export interface SequenceContext {
  run: StepRunner;
  registry: Registry;
}

const RESOLVE_ARGS = { event_id: GUIDED_EVENT_ID, duns: null, fei: null, address_contains: null };

function siteOf(panels: DeterministicPanels): string | null {
  return panels.subject?.establishment.duns ?? null;
}

async function resolveSite(ctx: SequenceContext): Promise<string | null> {
  const r = await ctx.run("resolve_establishment", RESOLVE_ARGS);
  return r.ok ? siteOf(buildPanels(ctx.registry)) : null;
}

/** Each sequence stops quietly when the establishment is not resolved: nothing declared-network is shown. */
export const SEQUENCES: Record<GuidedId, (ctx: SequenceContext) => Promise<void>> = {
  async G1(ctx) {
    const site = await resolveSite(ctx);
    if (site === null) return;
    const d = await ctx.run("discover_site_dependencies", { duns: site, snapshot: GUIDED_SNAPSHOT });
    if (!d.ok) return;
    const registrant = buildPanels(ctx.registry).subject?.currentRegistrant?.duns ?? null;
    const labelers = buildPanels(ctx.registry).parties.filter((p) => p.roles.some((r) => r.role === "labeler") && p.duns !== registrant);
    for (const l of labelers) {
      await ctx.run("inspect_product_declaration", { site_duns: site, labeler_duns: l.duns, product_ndc: null, snapshot: GUIDED_SNAPSHOT });
    }
  },
  async G2(ctx) {
    const site = await resolveSite(ctx);
    if (site === null) return;
    const d = await ctx.run("discover_site_dependencies", { duns: site, snapshot: GUIDED_SNAPSHOT });
    if (!d.ok) return;
    await ctx.run("analyze_site_exclusion", { duns: site });
  },
  async G3(ctx) {
    const site = await resolveSite(ctx);
    if (site === null) return;
    await ctx.run("analyze_site_exclusion", { duns: site });
  },
  async G4(ctx) {
    const site = await resolveSite(ctx);
    if (site === null) return;
    await ctx.run("compare_label_versions", { site_duns: site });
  },
};
