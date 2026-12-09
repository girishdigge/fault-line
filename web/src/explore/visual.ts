// Visual language: one accent per entity type plus an icon (never colour alone), one stroke pattern per relationship category.
import { Building2, CalendarDays, FileText, Files, FlaskConical, Factory, Package, Pill, ScrollText, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EntityLabel, RelationshipType } from "../../../shared/explore";
export const NODE_STYLE: Record<EntityLabel, { icon: LucideIcon; color: string; name: string }> = {
  Establishment: { icon: Factory, color: "#2dd4bf", name: "Establishment" },
  Organization: { icon: Building2, color: "#7cb7ff", name: "Organization" },
  Product: { icon: Pill, color: "#c4a7ff", name: "Product" },
  LabelVersion: { icon: FileText, color: "#9fb3c8", name: "Label version" },
  SPLDocument: { icon: Files, color: "#9fb3c8", name: "Label document" },
  Declaration: { icon: ScrollText, color: "#f5b84a", name: "Declaration" },
  Package: { icon: Package, color: "#8aa0b5", name: "Package" },
  Ingredient: { icon: FlaskConical, color: "#8aa0b5", name: "Ingredient" },
  Shortage: { icon: TriangleAlert, color: "#f5b84a", name: "Shortage record" },
  Event: { icon: CalendarDays, color: "#f5b84a", name: "Event" },
};
export type EdgeCategory = "declaration" | "label" | "registration" | "version" | "other";
const CATEGORY: Record<RelationshipType, EdgeCategory> = {
  AT: "declaration", DECLARES: "declaration", FOR: "declaration", LABELED_BY: "label", LISTS: "label", REGISTERED_BY: "registration",
  HAS_VERSION: "version", NEXT_VERSION: "version", AFFECTED: "other", CONTAINS: "other", FOR_PACKAGE: "other", HAS_PACKAGE: "other",
};
export const CATEGORY_STYLE: Record<EdgeCategory, { dash: string | undefined; color: string; name: string }> = {
  declaration: { dash: undefined, color: "#2dd4bf", name: "declaration chain (solid)" },
  label: { dash: "7 4", color: "#7cb7ff", name: "labeler and listing (dashed)" },
  registration: { dash: "2 4", color: "#f5b84a", name: "current registration (dotted)" },
  version: { dash: "10 3 2 3", color: "#9fb3c8", name: "version history (dash-dot)" },
  other: { dash: "1 3", color: "#8aa0b5", name: "other (fine dots)" },
};
export const edgeCategory = (t: RelationshipType): EdgeCategory => CATEGORY[t];
