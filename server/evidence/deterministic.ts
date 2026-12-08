// Deterministic builders (requirements 6.1, 6.2, 7.1-7.4, 7.6). Everything here is computed from registry rows;
// no model output is read. When no establishment was resolved, no declared-network panel is produced (6.3).
import { labelerFactKey, type FactKey, type FactSource, type FactValue } from "../../shared/facts.js";
import {
  LIMITATION_KEYS,
  type DeterministicPanels,
  type ExclusionState,
  type ExclusionSummaryPanel,
  type InspectedProduct,
  type LabelVersionChangesPanel,
  type LabelVersionChild,
  type LimitationRow,
  type PartyPanel,
  type PartyRole,
  type ProductRow,
  type Provenance,
  type RegistrantClass,
  type SubjectPanel,
  type VersionRowsPanel,
} from "../../shared/panels.js";
import type { GraphToolName, ToolRow } from "../../shared/tools.js";
import type { Registry } from "./registry.js";

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const STATES: readonly string[] = ["NO_OTHER_DECLARED_SITE", "OTHER_DECLARED_SITE", "MIXED_ACROSS_VERSIONS"];
const CLASSES: readonly string[] = ["NONE", "SAME_AS_SITE_REGISTRANT", "DIFFERENT_CURRENT_REGISTRANT", "NO_CURRENT_REGISTRANT"];
const NDC_RE = /^\d{4,5}-\d{3,4}$/;

export const UNRESOLVED_MESSAGE = "Establishment not resolved";

export const LIMITATIONS: readonly LimitationRow[] = LIMITATION_KEYS.map((key) => ({
  key,
  status: "UNKNOWN" as const,
  evidenceNeeded: {
    ownership: "Corporate or ownership records between the labeler, the registrant and the site",
    capacity: "Site capacity and line-level production data",
    inventory: "Inventory and distribution data",
    upstream_supply: "Upstream and raw-material supply data",
    lead_time: "Lead times for production transfer or substitution",
    clinical_alternative: "Clinical review of alternative products",
  }[key],
}));

function at(tool: GraphToolName, call: number, row: number): { tool: GraphToolName; call: number; row: number } {
  return { tool, call, row };
}

export function buildSubject(reg: Registry): SubjectPanel | null {
  for (const c of reg.callsOf("resolve_establishment")) {
    const row = c.rows[0];
    const duns = row ? str(row["duns"]) : null;
    if (!row || duns === null) continue;
    const regDuns = str(row["current_registrant_duns"]);
    const regName = str(row["current_registrant"]);
    return {
      establishment: {
        duns,
        fei: str(row["fei"]),
        name: str(row["name"]),
        address: str(row["address"]),
        identityBasis: str(row["identity_basis"]),
        eventId: str(row["event_id"]),
        impactPeriod: str(row["impact_period"]),
        closureAnnounced: str(row["closure_announced"]),
        snapshotCutoff: str(row["snapshot_cutoff"]),
      },
      currentRegistrant: regDuns !== null || regName !== null ? { name: regName, duns: regDuns } : null,
      provenance: { call: c.index, row: 0 },
    };
  }
  return null;
}

export function buildParties(reg: Registry, subject: SubjectPanel | null): PartyPanel[] {
  const parties = new Map<string, PartyPanel>();
  const addRole = (duns: string, name: string | null, role: PartyRole, p: Provenance): PartyPanel => {
    let party = parties.get(duns);
    if (!party) {
      party = { duns, name, roles: [], labelVersions: null, productNdcs: null };
      parties.set(duns, party);
    }
    party.name ??= name;
    let r = party.roles.find((x) => x.role === role);
    if (!r) {
      r = { role, provenance: [] };
      party.roles.push(r);
    }
    r.provenance.push(p);
    return party;
  };

  if (subject?.currentRegistrant?.duns) {
    const cr = subject.currentRegistrant;
    addRole(cr.duns as string, cr.name, "current_registrant", {
      tool: "resolve_establishment", call: subject.provenance.call, row: subject.provenance.row, field: "current_registrant_duns", element: null,
    });
  }
  for (const c of reg.callsOf("discover_site_dependencies")) {
    c.rows.forEach((row, r) => {
      const duns = str(row["labeler_duns"]);
      if (duns === null) return;
      const party = addRole(duns, str(row["labeler"]), "labeler", { tool: c.tool as GraphToolName, call: c.index, row: r, field: "labeler_duns", element: null });
      party.labelVersions ??= num(row["label_versions"]);
      party.productNdcs ??= num(row["product_ndcs"]);
    });
  }
  for (const c of reg.callsOf("inspect_product_declaration")) {
    c.rows.forEach((row, r) => {
      const duns = str(row["labeler_duns"]);
      if (duns === null) return;
      addRole(duns, str(row["labeler"]), "labeler", { tool: c.tool as GraphToolName, call: c.index, row: r, field: "labeler_duns", element: null });
    });
  }
  return [...parties.values()];
}

function versionChild(tool: GraphToolName, call: number, r: number, row: ToolRow): LabelVersionChild | null {
  const setid = str(row["setid"]);
  if (setid === null) return null;
  return {
    setid,
    version: num(row["version"]),
    published: str(row["published"]),
    effective: str(row["effective"]),
    labelerDuns: str(row["labeler_duns"]),
    declarationId: str(row["declaration_id"]),
    provenance: at(tool, call, r),
  };
}

/** Label versions and names per product NDC from inspect_product_declaration rows, de-duplicated by NDC and setid+version. */
function inspectIndex(reg: Registry): Map<string, InspectedProduct> {
  const out = new Map<string, InspectedProduct>();
  for (const c of reg.callsOf("inspect_product_declaration")) {
    c.rows.forEach((row, r) => {
      const ndc = str(row["product_ndc"]);
      if (ndc === null || !NDC_RE.test(ndc)) return;
      let p = out.get(ndc);
      if (!p) {
        p = { ndc, name: null, versions: [] };
        out.set(ndc, p);
      }
      p.name ??= str(row["product"]);
      const v = versionChild(c.tool as GraphToolName, c.index, r, row);
      if (v && !p.versions.some((x) => x.setid === v.setid && x.version === v.version)) p.versions.push(v);
    });
  }
  return out;
}

export function buildProducts(reg: Registry): { products: ProductRow[]; duplicatesDropped: number } {
  const inspected = inspectIndex(reg);
  const seen = new Map<string, ProductRow>();
  let dropped = 0;
  for (const c of reg.callsOf("analyze_site_exclusion")) {
    c.rows.forEach((row, r) => {
      if (row["grain"] !== "product") return;
      const members = row["members"];
      const state = row["state"];
      const cls = row["registrant_class"];
      if (!Array.isArray(members) || typeof state !== "string" || !STATES.includes(state) || typeof cls !== "string" || !CLASSES.includes(cls)) return;
      members.forEach((ndc: unknown, i: number) => {
        if (typeof ndc !== "string" || !NDC_RE.test(ndc)) return;
        if (seen.has(ndc)) {
          dropped++;
          return;
        }
        const info = inspected.get(ndc);
        seen.set(ndc, {
          ndc,
          state: state as ExclusionState,
          registrantClass: cls as RegistrantClass,
          provenance: { tool: "analyze_site_exclusion", call: c.index, row: r, field: "members", element: i },
          name: info?.name ?? null,
          versions: info ? [...info.versions] : [],
        });
      });
    });
  }
  return { products: [...seen.values()].sort((a, b) => (a.ndc < b.ndc ? -1 : a.ndc > b.ndc ? 1 : 0)), duplicatesDropped: dropped };
}

export function buildVersionRows(reg: Registry): VersionRowsPanel | null {
  for (const c of reg.callsOf("analyze_site_exclusion")) {
    const aggregates: VersionRowsPanel["aggregates"] = [];
    c.rows.forEach((row, r) => {
      const cls = row["registrant_class"];
      const units = num(row["units"]);
      const distinct = num(row["distinct_products"]);
      if (row["grain"] !== "product_version_row" || typeof cls !== "string" || !CLASSES.includes(cls) || units === null || distinct === null) return;
      aggregates.push({ registrantClass: cls as RegistrantClass, rows: units, distinctProducts: distinct, provenance: at(c.tool as GraphToolName, c.index, r) });
    });
    if (aggregates.length === 0) continue;
    const none = aggregates.find((a) => a.registrantClass === "NONE");
    return {
      aggregates,
      totalRows: aggregates.reduce((n, a) => n + a.rows, 0),
      noAlternativeRows: none?.rows ?? 0,
      noAlternativeDistinctProducts: none?.distinctProducts ?? 0,
    };
  }
  return null;
}

function productGrainRows(reg: Registry): { call: number; row: number; state: string; cls: string; units: number }[] {
  const out: { call: number; row: number; state: string; cls: string; units: number }[] = [];
  const first = reg.callsOf("analyze_site_exclusion")[0];
  if (!first) return out;
  first.rows.forEach((row, r) => {
    const units = num(row["units"]);
    if (row["grain"] === "product" && typeof row["state"] === "string" && typeof row["registrant_class"] === "string" && units !== null) {
      out.push({ call: first.index, row: r, state: row["state"], cls: row["registrant_class"], units });
    }
  });
  return out;
}

export function buildExclusionSummary(reg: Registry): ExclusionSummaryPanel | null {
  const rows = productGrainRows(reg);
  if (rows.length === 0) return null;
  const sum = (f: (x: (typeof rows)[number]) => boolean): number => rows.filter(f).reduce((n, x) => n + x.units, 0);
  const noOther = sum((x) => x.state === "NO_OTHER_DECLARED_SITE");
  const other = sum((x) => x.state === "OTHER_DECLARED_SITE");
  const mixed = sum((x) => x.state === "MIXED_ACROSS_VERSIONS");
  const withAlt = other + mixed;
  return {
    total: noOther + withAlt,
    noOther,
    other,
    mixed,
    withAlternative: withAlt,
    registrantSame: sum((x) => x.state !== "NO_OTHER_DECLARED_SITE" && x.cls === "SAME_AS_SITE_REGISTRANT"),
    registrantDifferent: sum((x) => x.state !== "NO_OTHER_DECLARED_SITE" && x.cls === "DIFFERENT_CURRENT_REGISTRANT"),
    basis: "manufacture",
  };
}

export function buildLabelVersionChanges(reg: Registry): LabelVersionChangesPanel | null {
  const c = reg.callsOf("compare_label_versions")[0];
  if (!c) return null;
  const rows: LabelVersionChangesPanel["rows"] = [];
  c.rows.forEach((row, r) => {
    const setid = str(row["setid"]);
    if (setid === null || typeof row["current_still_declares"] !== "boolean") return;
    rows.push({
      setid,
      asofVersion: num(row["asof_version"]),
      asofPublished: str(row["asof_published"]),
      currentVersion: num(row["current_version"]),
      currentPublished: str(row["current_published"]),
      currentLabelerDuns: str(row["current_labeler_duns"]),
      currentStillDeclares: row["current_still_declares"],
      provenance: at(c.tool as GraphToolName, c.index, r),
    });
  });
  return { compared: rows.length, noLongerDeclaring: rows.filter((x) => !x.currentStillDeclares).length, rows, note: "the data does not show why" };
}

/** FactKey table: a key is present only when its tool ran with usable rows. */
export function buildFacts(reg: Registry): FactValue[] {
  const facts: FactValue[] = [];
  const put = (key: FactKey, value: number, sources: FactSource[]): void => {
    facts.push({ key, value, sources });
  };
  const pg = productGrainRows(reg);
  if (pg.length > 0) {
    const src = (f: (x: (typeof pg)[number]) => boolean): FactSource[] => pg.filter(f).map((x) => ({ call: x.call, row: x.row, field: "units" }));
    const sum = (f: (x: (typeof pg)[number]) => boolean): number => pg.filter(f).reduce((n, x) => n + x.units, 0);
    const alt = (x: (typeof pg)[number]): boolean => x.state !== "NO_OTHER_DECLARED_SITE";
    put("exclusion.product.total", sum(() => true), src(() => true));
    put("exclusion.product.no_other", sum((x) => x.state === "NO_OTHER_DECLARED_SITE"), src((x) => x.state === "NO_OTHER_DECLARED_SITE"));
    put("exclusion.product.other", sum((x) => x.state === "OTHER_DECLARED_SITE"), src((x) => x.state === "OTHER_DECLARED_SITE"));
    put("exclusion.product.mixed", sum((x) => x.state === "MIXED_ACROSS_VERSIONS"), src((x) => x.state === "MIXED_ACROSS_VERSIONS"));
    put("exclusion.product.with_alternative", sum(alt), src(alt));
    put("exclusion.registrant.same", sum((x) => alt(x) && x.cls === "SAME_AS_SITE_REGISTRANT"), src((x) => alt(x) && x.cls === "SAME_AS_SITE_REGISTRANT"));
    put("exclusion.registrant.different", sum((x) => alt(x) && x.cls === "DIFFERENT_CURRENT_REGISTRANT"), src((x) => alt(x) && x.cls === "DIFFERENT_CURRENT_REGISTRANT"));
  }
  const vr = buildVersionRows(reg);
  if (vr) {
    const call = reg.callsOf("analyze_site_exclusion").find((c) => c.rows.some((r) => r["grain"] === "product_version_row"))?.index ?? 0;
    const rowsOf = (f: (a: VersionRowsPanel["aggregates"][number]) => boolean): FactSource[] =>
      vr.aggregates.filter(f).map((a) => ({ call, row: a.provenance.row, field: "units" }));
    put("exclusion.version_rows.total", vr.totalRows, rowsOf(() => true));
    put("exclusion.version_rows.no_alternative_rows", vr.noAlternativeRows, rowsOf((a) => a.registrantClass === "NONE"));
    put("exclusion.version_rows.no_alternative_distinct", vr.noAlternativeDistinctProducts, rowsOf((a) => a.registrantClass === "NONE").map((s) => ({ ...s, field: "distinct_products" })));
  }
  for (const c of reg.callsOf("discover_site_dependencies")) {
    c.rows.forEach((row, r) => {
      const duns = str(row["labeler_duns"]);
      if (duns === null) return;
      for (const [kind, field] of [["label_versions", "label_versions"], ["product_ndcs", "product_ndcs"]] as const) {
        const key = labelerFactKey(duns, kind);
        const v = num(row[field]);
        if (key && v !== null && !facts.some((f) => f.key === key)) put(key, v, [{ call: c.index, row: r, field }]);
      }
    });
  }
  const cmp = reg.callsOf("compare_label_versions")[0];
  if (cmp) {
    const ch = buildLabelVersionChanges(reg);
    if (ch) {
      put("versions.compared", ch.compared, [{ call: cmp.index, row: null, field: "setid" }]);
      put("versions.no_longer_declaring", ch.noLongerDeclaring, ch.rows.filter((x) => !x.currentStillDeclares).map((x) => ({ call: cmp.index, row: x.provenance.row, field: "current_still_declares" })));
    }
  }
  return facts;
}

/** Builds every deterministic panel from the registry. Safe to call after each tool result. */
export function buildPanels(reg: Registry): DeterministicPanels {
  const subject = buildSubject(reg);
  if (subject === null) {
    return {
      subject: null, subjectMessage: UNRESOLVED_MESSAGE, parties: [], products: [], duplicateProductsDropped: 0, inspectedProducts: [],
      versionRows: null, exclusionSummary: null, labelVersionChanges: null, facts: [], limitations: [...LIMITATIONS],
    };
  }
  const { products, duplicatesDropped } = buildProducts(reg);
  return {
    subject,
    subjectMessage: null,
    parties: buildParties(reg, subject),
    products,
    duplicateProductsDropped: duplicatesDropped,
    inspectedProducts: [...inspectIndex(reg).values()],
    versionRows: buildVersionRows(reg),
    exclusionSummary: buildExclusionSummary(reg),
    labelVersionChanges: buildLabelVersionChanges(reg),
    facts: buildFacts(reg),
    limitations: [...LIMITATIONS],
  };
}
