// Strict Zod and JSON schemas for the five graph tools (requirements 3.1, design §4).
// JSON schemas follow s6r11-tools.mjs: all properties required, nullable unions for optional values, additionalProperties false.
import { z } from "zod";
import type { GraphToolName } from "../../shared/tools.js";

const duns = z.string().regex(/^\d{9}$/);
const snapshot = z.enum(["asof_2024_09_25", "current"]);

export const ZOD_SCHEMAS = {
  resolve_establishment: z
    .strictObject({
      event_id: z.string().max(40).nullable(),
      duns: duns.nullable(),
      fei: z
        .string()
        .regex(/^\d{10}$/)
        .nullable(),
      address_contains: z.string().min(3).max(60).nullable(),
    })
    .refine((a) => Object.values(a).some((v) => v !== null), { message: "at least one of event_id, duns, fei, address_contains must be non-null" }),
  discover_site_dependencies: z.strictObject({ duns, snapshot }),
  inspect_product_declaration: z.strictObject({
    site_duns: duns,
    labeler_duns: duns.nullable(),
    product_ndc: z
      .string()
      .regex(/^\d{4,5}-\d{3,4}$/)
      .nullable(),
    snapshot,
  }),
  compare_label_versions: z.strictObject({ site_duns: duns }),
  analyze_site_exclusion: z.strictObject({ duns }),
} as const satisfies Record<GraphToolName, z.ZodType>;

type JsonSchema = Record<string, unknown>;
const obj = (properties: Record<string, JsonSchema>): JsonSchema => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const DUNS: JsonSchema = { type: "string", pattern: "^\\d{9}$" };
const nul = (t: JsonSchema): JsonSchema => ({ anyOf: [t, { type: "null" }] });
const SNAP: JsonSchema = { type: "string", enum: ["asof_2024_09_25", "current"] };

export interface ToolDefinition {
  name: GraphToolName;
  description: string;
  parameters: JsonSchema;
}

export const TOOL_DEFINITIONS: Record<GraphToolName, ToolDefinition> = {
  resolve_establishment: {
    name: "resolve_establishment",
    description:
      "Resolve an establishment by event_id, DUNS (9 digits), FEI (10 digits) or address text. Establishment names such as 'North Cove' are NOT stored as searchable identity properties: do not search by name, and do not repeat a search that returned no rows. For the Hurricane Helene context use event_id 'E-HELENE-2024', which returns the event-linked Baxter establishment. An event link records that the event was reported for that site; it does not by itself prove the site's common name or any causal effect on products or labels. Returns identity, current DECRS registrant and the linked event.",
    parameters: obj({
      event_id: { ...nul({ type: "string", maxLength: 40 }), description: "Event id, e.g. E-HELENE-2024" },
      duns: { ...nul(DUNS), description: "Establishment DUNS, 9-digit string" },
      fei: { ...nul({ type: "string", pattern: "^\\d{10}$" }), description: "FEI, 10-digit zero-padded string" },
      address_contains: {
        ...nul({ type: "string", minLength: 3, maxLength: 60 }),
        description: "Street or town text from the registered address (e.g. Pitts Station, Marion). Not a site or company name.",
      },
    }),
  },
  discover_site_dependencies: {
    name: "discover_site_dependencies",
    description: "Group finished-product 'manufacture' declarations at an establishment by labeler, for a snapshot.",
    parameters: obj({ duns: DUNS, snapshot: SNAP }),
  },
  inspect_product_declaration: {
    name: "inspect_product_declaration",
    description:
      "Evidence paths for one labeler's (or one product NDC's) 'manufacture' declarations at an establishment: label version, declaration, site, current registrant.",
    parameters: obj({ site_duns: DUNS, labeler_duns: nul(DUNS), product_ndc: nul({ type: "string", pattern: "^\\d{4,5}-\\d{3,4}$" }), snapshot: SNAP }),
  },
  compare_label_versions: {
    name: "compare_label_versions",
    description: "For an establishment: label sets whose 2024-09-25 version declares it for 'manufacture', and whether their current version still does.",
    parameters: obj({ site_duns: DUNS }),
  },
  analyze_site_exclusion: {
    name: "analyze_site_exclusion",
    description:
      "Read-only site-exclusion projection for the 2024-09-25 snapshot. Product grain (unit: finished-product NDC): complete member lists for NO_OTHER_DECLARED_SITE, OTHER_DECLARED_SITE and MIXED_ACROSS_VERSIONS (one in-force version declares no other manufacturing site, another does; counts as having another declared site), each split by the current DECRS registrant of the other declared sites (SAME_AS_SITE_REGISTRANT, DIFFERENT_CURRENT_REGISTRANT, NO_CURRENT_REGISTRANT, NONE). Product-version-row grain: counts only. A current registrant is not ownership; ownership, capacity, inventory, upstream supply, lead times and clinical alternatives are UNKNOWN.",
    parameters: obj({ duns: DUNS }),
  },
};

/** Note added to the model text when a query returns no rows (TA-2). */
export const EMPTY_RESULT_NOTES: Partial<Record<GraphToolName, string>> = {
  resolve_establishment:
    "No establishment matched. Establishment names are not stored; resolve by event_id, DUNS, FEI or street/town address text. Do not retry the same input.",
};
