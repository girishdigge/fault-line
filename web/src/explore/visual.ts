// Visual language: one accent per entity type plus an icon (never colour alone), one stroke pattern per relationship category.
// This is the single graph style map. With web/src/design/tokens.css it is the only place in web/src that may hold a
// literal colour (DS-R1.3).
import { Building2, CalendarDays, FileText, Files, FlaskConical, Factory, Package, Pill, ScrollText, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EntityLabel, RelationshipType } from "../../../shared/explore.js";
/**
 * Resolved values of the design tokens the graph needs as plain strings: React Flow marker and MiniMap colours, inline
 * styles and SVG attributes take a value, not a class. Keys are token names without the leading `--`. Each value must equal
 * the token in tokens.css; tests/design/no-literal-colours.test.ts fails if one drifts.
 */
export const TOKEN = {
  "surface-0": "#0b1118",
  "surface-1": "#111a24",
  "surface-2": "#172433",
  border: "#2a3b4e",
  "border-interactive": "#6f8499",
  "text-2": "#b8c7d6",
  "text-3": "#8aa0b5",
  accent: "#2dd4bf",
  caution: "#f5b84a",
  "ent-establishment": "#2dd4bf",
  "ent-organization": "#7cb7ff",
  "ent-product": "#c4a7ff",
  "ent-label": "#9fb3c8",
  "ent-declaration": "#f5b84a",
  "ent-misc": "#8aa0b5",
} as const;
/** Graph state colours (DS-D§5.3): selection is accent, the highlighted path is caution. */
export const GRAPH_COLOR = {
  canvas: TOKEN["surface-0"],
  card: TOKEN["surface-1"],
  idle: TOKEN["border-interactive"],
  selected: TOKEN.accent,
  /** Accent at 20 % alpha, for the selection glow. */
  selectedGlow: `${TOKEN.accent}33`,
  path: TOKEN.caution,
  edgeLabel: TOKEN["text-2"],
  dots: TOKEN["surface-2"],
  /** surface-0 at 70 % alpha, for the MiniMap area outside the viewport. */
  minimapMask: `${TOKEN["surface-0"]}b3`,
} as const;
export const NODE_STYLE: Record<EntityLabel, { icon: LucideIcon; color: string; name: string }> = {
  Establishment: { icon: Factory, color: TOKEN["ent-establishment"], name: "Establishment" },
  Organization: { icon: Building2, color: TOKEN["ent-organization"], name: "Organization" },
  Product: { icon: Pill, color: TOKEN["ent-product"], name: "Product" },
  LabelVersion: { icon: FileText, color: TOKEN["ent-label"], name: "Label version" },
  SPLDocument: { icon: Files, color: TOKEN["ent-label"], name: "Label document" },
  Declaration: { icon: ScrollText, color: TOKEN["ent-declaration"], name: "Declaration" },
  Package: { icon: Package, color: TOKEN["ent-misc"], name: "Package" },
  Ingredient: { icon: FlaskConical, color: TOKEN["ent-misc"], name: "Ingredient" },
  Shortage: { icon: TriangleAlert, color: TOKEN.caution, name: "Shortage record" },
  Event: { icon: CalendarDays, color: TOKEN.caution, name: "Event" },
};
export type EdgeCategory = "declaration" | "label" | "registration" | "version" | "other";
const CATEGORY: Record<RelationshipType, EdgeCategory> = {
  AT: "declaration", DECLARES: "declaration", FOR: "declaration", LABELED_BY: "label", LISTS: "label", REGISTERED_BY: "registration",
  HAS_VERSION: "version", NEXT_VERSION: "version", AFFECTED: "other", CONTAINS: "other", FOR_PACKAGE: "other", HAS_PACKAGE: "other",
};
export const CATEGORY_STYLE: Record<EdgeCategory, { dash: string | undefined; color: string; name: string }> = {
  declaration: { dash: undefined, color: TOKEN.accent, name: "declaration chain (solid)" },
  label: { dash: "7 4", color: TOKEN["ent-organization"], name: "labeler and listing (dashed)" },
  registration: { dash: "2 4", color: TOKEN.caution, name: "current registration (dotted)" },
  version: { dash: "10 3 2 3", color: TOKEN["ent-label"], name: "version history (dash-dot)" },
  other: { dash: "1 3", color: TOKEN["ent-misc"], name: "other (fine dots)" },
};
export const edgeCategory = (t: RelationshipType): EdgeCategory => CATEGORY[t];
/** Presentation connector (DS-D§5.3, DS-R7.4): a drawn stand-in for a group of undrawn relationships. Never a stored relationship. */
export const CONNECTOR_STYLE = { dash: "12 3 3 3", color: TOKEN["text-3"], name: "presentation connector (double dash)" } as const;
