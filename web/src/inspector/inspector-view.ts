// Pure lookups for the inspector (requirements 1.4, 9.4, 9.5). Everything is resolved from the deterministic panels,
// so the inspector can show only what a registry query returned.
import type { DeterministicPanels, LabelVersionChild, PartyPanel, ProductRow } from "../../../shared/panels";
/** Default snapshot for the September 2024 event (requirement 9.5). */
export const DEFAULT_SNAPSHOT = "asof_2024_09_25";
export interface VersionHit {
  version: LabelVersionChild;
  /** NDCs of the products that carry this label version. */
  ndcs: string[];
}
const versionKey = (setid: string, version: number | null): string => `${setid}@${version ?? "?"}`;
/** Every label version seen on a product or inspected product, with the NDCs that reference it. */
export function indexVersions(p: DeterministicPanels): Map<string, VersionHit> {
  const out = new Map<string, VersionHit>();
  const add = (ndc: string, v: LabelVersionChild) => {
    const k = versionKey(v.setid, v.version);
    const hit = out.get(k);
    if (!hit) out.set(k, { version: v, ndcs: [ndc] });
    else if (!hit.ndcs.includes(ndc)) hit.ndcs.push(ndc);
  };
  for (const r of p.products) r.versions.forEach((v) => add(r.ndc, v));
  for (const r of p.inspectedProducts) r.versions.forEach((v) => add(r.ndc, v));
  return out;
}
export const findVersion = (p: DeterministicPanels, setid: string, version: number | null): VersionHit | null => indexVersions(p).get(versionKey(setid, version)) ?? null;
export const findProduct = (p: DeterministicPanels, ndc: string): ProductRow | null => p.products.find((r) => r.ndc === ndc) ?? null;
export const findParty = (p: DeterministicPanels, duns: string): PartyPanel | null => p.parties.find((x) => x.duns === duns) ?? null;
/** Label versions that cite a declaration id. */
export function versionsOfDeclaration(p: DeterministicPanels, id: string): VersionHit[] {
  return [...indexVersions(p).values()].filter((h) => h.version.declarationId === id);
}
/** Label versions whose labeler is this organisation. */
export function versionsOfLabeler(p: DeterministicPanels, duns: string): VersionHit[] {
  return [...indexVersions(p).values()].filter((h) => h.version.labelerDuns === duns);
}
export const versionText = (v: { setid: string; version: number | null }): string => `${v.setid}@${v.version ?? "?"}`;
