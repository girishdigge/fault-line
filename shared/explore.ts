// Compatibility entry point for the explorer contracts (V2-D§4). The contracts live in shared/explore/*; existing imports keep working.
// RELATIONSHIP_MEANING stays here: existing fixed-statement constants stay where they are (V2-D§13).
import type { RelationshipType } from "./explore/core.js";
export * from "./explore/core.js";
export * from "./explore/provenance.js";
export const RELATIONSHIP_MEANING: Record<RelationshipType, string> = {
  AFFECTED: "A dated event record lists this establishment as affected. It does not state a cause.",
  AT: "A manufacturing-or-other declaration names this establishment as the location. A declaration is not proof of active production.",
  CONTAINS: "A product lists this ingredient in its label data.",
  DECLARES: "A label version contains this declaration. The declaration is source text, not verified activity.",
  FOR: "A declaration is associated with this product NDC.",
  FOR_PACKAGE: "A shortage record references this package NDC. It does not state a cause or a site.",
  HAS_PACKAGE: "A product has this package NDC.",
  HAS_VERSION: "A label document (set ID) has this published version.",
  LABELED_BY: "A label version names this organization as labeler.",
  LISTS: "A label version lists this product.",
  NEXT_VERSION: "This label version is followed by the next stored version of the same set ID.",
  REGISTERED_BY: "The establishment's current registration names this organization. This is current registration, not ownership.",
};
