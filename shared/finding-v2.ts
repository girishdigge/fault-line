// FindingV2: the production submit_finding payload (design §5, ADR-015; requirements 4.7, 8.1).
// Zod enforces the server-side limits. The JSON Schema sent to the model carries no minLength/maxLength
// (support unresolved); only type, enum, anyOf, pattern, maxItems, $defs/$ref, required, additionalProperties:false.
import { z } from "zod";
import { FACT_KEYS } from "./facts.js";

export const FINDING_LIMITS = {
  headline: 160,
  summary: 900,
  claims: 8,
  claimText: 300,
  citationsPerClaim: 4,
  highlights: 10,
  factRefs: 8,
  caveats: 4,
  caveatText: 200,
} as const;

export const ANSWER_SCOPES = ["DECLARED_NETWORK", "OPERATIONAL_UNANSWERABLE", "MIXED", "OUT_OF_SCOPE"] as const;
export const ANSWER_STATUSES = ["ANSWERABLE", "UNKNOWN", "NOT_ESTABLISHED", "NOT_APPLICABLE"] as const;
export const CLAIM_KINDS = ["fact", "inference", "unknown"] as const;
export const EVIDENCE_STATUSES = ["DECLARED", "REGISTERED_CURRENTLY", "EVENT_REPORTED", "SHORTAGE_REPORTED", "UNKNOWN"] as const;
export const LIMITATION_KEYS = ["ownership", "capacity", "inventory", "upstream_supply", "lead_time", "clinical_alternative"] as const;
export const PRODUCT_NDC_PATTERN = "^\\d{4,5}-\\d{3,4}$";

const citation = z.strictObject({
  call: z.number().int(),
  row: z.number().int(),
  field: z.string(),
  element: z.number().int().nullable(),
});
const answer = z.strictObject({ status: z.enum(ANSWER_STATUSES), reason: z.string() });
const limitation = z.strictObject({ status: z.literal("UNKNOWN"), evidence_needed: z.string() });

export const FindingV2 = z.strictObject({
  headline: z.string().max(FINDING_LIMITS.headline),
  summary: z.string().max(FINDING_LIMITS.summary),
  answer_scope: z.enum(ANSWER_SCOPES),
  answerability: z.strictObject({
    declared_network: answer,
    operational_availability: answer,
    operational_substitution: answer,
  }),
  claims: z
    .array(
      z.strictObject({
        text: z.string().max(FINDING_LIMITS.claimText),
        kind: z.enum(CLAIM_KINDS),
        evidence_status: z.enum(EVIDENCE_STATUSES),
        citations: z.array(citation).max(FINDING_LIMITS.citationsPerClaim),
      }),
    )
    .max(FINDING_LIMITS.claims),
  highlights: z
    .array(z.strictObject({ ndc: z.string().regex(new RegExp(PRODUCT_NDC_PATTERN)), citation }))
    .max(FINDING_LIMITS.highlights),
  fact_refs: z.array(z.enum(FACT_KEYS)).max(FINDING_LIMITS.factRefs),
  limitations: z.strictObject({
    ownership: limitation,
    capacity: limitation,
    inventory: limitation,
    upstream_supply: limitation,
    lead_time: limitation,
    clinical_alternative: limitation,
  }),
  caveats: z.array(z.string().max(FINDING_LIMITS.caveatText)).max(FINDING_LIMITS.caveats),
});
export type FindingV2 = z.infer<typeof FindingV2>;

type Json = Record<string, unknown>;
const str: Json = { type: "string" };
const strictObj = (properties: Record<string, Json>): Json => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const ref = (name: string): Json => ({ $ref: `#/$defs/${name}` });

/** JSON Schema for the submit_finding tool parameters (design §5), with $defs. */
export function buildFindingJsonSchema(): Json {
  return {
    ...strictObj({
      headline: str,
      summary: str,
      answer_scope: { type: "string", enum: [...ANSWER_SCOPES] },
      answerability: strictObj({
        declared_network: ref("ans"),
        operational_availability: ref("ans"),
        operational_substitution: ref("ans"),
      }),
      claims: {
        type: "array",
        maxItems: FINDING_LIMITS.claims,
        items: strictObj({
          text: str,
          kind: { type: "string", enum: [...CLAIM_KINDS] },
          evidence_status: { type: "string", enum: [...EVIDENCE_STATUSES] },
          citations: { type: "array", maxItems: FINDING_LIMITS.citationsPerClaim, items: ref("cite") },
        }),
      },
      highlights: {
        type: "array",
        maxItems: FINDING_LIMITS.highlights,
        items: strictObj({ ndc: { type: "string", pattern: PRODUCT_NDC_PATTERN }, citation: ref("cite") }),
      },
      fact_refs: { type: "array", maxItems: FINDING_LIMITS.factRefs, items: { type: "string", enum: [...FACT_KEYS] } },
      limitations: strictObj(Object.fromEntries(LIMITATION_KEYS.map((k) => [k, ref("lim")]))),
      caveats: { type: "array", maxItems: FINDING_LIMITS.caveats, items: str },
    }),
    $defs: {
      ans: strictObj({ status: { type: "string", enum: [...ANSWER_STATUSES] }, reason: str }),
      lim: strictObj({ status: { type: "string", enum: ["UNKNOWN"] }, evidence_needed: str }),
      cite: strictObj({
        call: { type: "integer" },
        row: { type: "integer" },
        field: str,
        element: { anyOf: [{ type: "integer" }, { type: "null" }] },
      }),
    },
  };
}
export const FINDING_JSON_SCHEMA = buildFindingJsonSchema();
