// Evidence-level guardrails, rule V7 (design §7; requirements 5.5, 9.1-9.4). L3 (operational resilience) is permanently
// not established. This module only ever downgrades: a claim becomes UNKNOWN with `evidence_needed`, an answerability
// becomes UNKNOWN, a status that cannot be assigned becomes UNKNOWN. It never strengthens a claim, rewrites claim text,
// or adds an edge.
//
// Order: (1) structural rules, which do not read prose; (2) the lexical BACKSTOP, a port of the historical v4.2
// DIMENSION_ASSERTIONS patterns (research/stage6-revision-2-planning-closeout-2026-12-06/_spikes/s6r12-contract.mjs,
// Rev 2.2.2 negation scoping), plus a few patterns for the other requirement 9.2 assertions. The backstop is regular
// expressions over English text. It misses paraphrases (see PARAPHRASE_PROBES in the tests); it is not a classifier,
// and the structural rules and the human read are what hold the line.
import type { FindingV2 } from "../../shared/finding-v2.js";
import { EVIDENCE_STATUSES, LIMITATION_KEYS } from "../../shared/finding-v2.js";
import { SEMANTICS_NOTES, SHORTAGE_NOTE } from "../../shared/semantics.js";
export type LimitationKey = (typeof LIMITATION_KEYS)[number];
export type GuardDimension =
  | LimitationKey
  | "availability"
  | "active_production"
  | "shortage_causation"
  | "relationship"
  | "independence"
  | "substitution"
  | "structural_status";
/** Fixed evidence_needed text per dimension: what would have to be shown before the claim could be made. */
export const EVIDENCE_NEEDED: Record<GuardDimension, string> = {
  ownership: "Corporate ownership or control records (for example SEC filings or the registrants' own disclosures). Registration is not ownership.",
  capacity: "The site's own production capacity and current utilisation, from the manufacturer.",
  inventory: "Current inventory and stock-on-hand data, from the manufacturer or distributors.",
  upstream_supply: "Upstream API and raw-material supplier records for each product.",
  lead_time: "Manufacturer-confirmed transfer, qualification and ramp-up lead times.",
  clinical_alternative: "Clinical or regulatory validation that a product is a suitable substitute.",
  availability: "Distribution and supply data showing whether a product was actually unavailable and when.",
  active_production: "Production records or batch release data. An SPL declaration does not show active production.",
  shortage_causation: "A source that attributes a shortage to a cause. A shortage record is a dated public signal only.",
  relationship: "Ownership, contract or commercial-relationship records between the named organisations.",
  independence: "Evidence of independent ownership or independent supply. A different current registrant is not that evidence.",
  substitution: "Evidence that production can be transferred or substituted, and the transfer plan or lead time.",
  structural_status: "Evidence that supports the stated status.",
};
/** The six limitations, always UNKNOWN (requirement 9.1). Server text; model text for these is ignored. */
export function fixedLimitations(): FindingV2["limitations"] {
  const entry = (k: LimitationKey) => ({ status: "UNKNOWN" as const, evidence_needed: EVIDENCE_NEEDED[k] });
  return {
    ownership: entry("ownership"),
    capacity: entry("capacity"),
    inventory: entry("inventory"),
    upstream_supply: entry("upstream_supply"),
    lead_time: entry("lead_time"),
    clinical_alternative: entry("clinical_alternative"),
  };
}
/** Statuses that need evidence this system never has. A model-supplied one is rewritten to UNKNOWN. */
export const UNASSIGNABLE_STATUSES = [
  "CORPORATE_RELATIONSHIP_VERIFIED",
  "INDEPENDENT_SUPPLIER_VERIFIED",
  "CAPACITY_VERIFIED",
  "AVAILABILITY_VERIFIED",
  "CLINICAL_ALTERNATIVE_VALIDATED",
] as const;
const ASSIGNABLE: ReadonlySet<string> = new Set(EVIDENCE_STATUSES);
// ---- lexical backstop ----
/** Historical v4.2 dimension patterns, ported verbatim except `owned[_ ]by` (matches the OWNED_BY relationship type). */
export const DIMENSION_ASSERTIONS: Record<LimitationKey, RegExp> = {
  ownership:
    /\b(owns|owned[_ ]by|(might|may|could|would|does|do|did|to|jointly) own|is the owner of|owners? of|ownership of [^.;]{0,40} (is|lies) with|controls|controlled by|under [\w'’ .,-]{0,40}\bcontrol|subsidiary of|is a subsidiary|subsidiaries|parent (company|corporation|firm)|parent of|affiliated|affiliates? of|belongs to|part of the same (corporate )?group|same corporate group|corporate group of|wholly[- ]owned|acquired by)\b/i,
  capacity:
    /\b(spare|sufficient|enough|available|adequate|excess|surplus|ample|extra|additional) (production |manufacturing )?capacity\b|\bcapacity (is|was|remains|exists)( still)? (available|sufficient|adequate|ample)\b|\bha(s|ve) (the )?capacity\b|\bcan (absorb|take over|cover|make up|scale up|pick up)\b|\b(could|can|will) (replace|backfill) (the )?(lost )?(production|output|volume)\b|\bready to (take on|absorb|handle|cover|pick up)\b|\b(take|taking) on (the )?(extra |additional )?(volume|production|output|workload|demand)\b|\b(can|could|will) handle (the )?(additional |extra |increased )?(workload|volume|production|output|demand|units)\b|\b(production|manufacturing|output|volume) (can|could|will) be (shifted|moved|transferred|redirected|reallocated)\b|\bha(s|ve) (the )?room for\b|\broom for (the )?(additional|extra|more)\b/i,
  inventory:
    /\b(inventory|stock|stocks|units|supply)\b[^.;]{0,30}\b(is|are|was|were|remains?) (available|sufficient|adequate|on hand|in place)\b|\bin stock\b|\b(has|have|holds?|owns?|keeps?|maintains?|carries|carry) (sufficient |enough |available |ample |adequate )?(inventory|stock|stockpiles?)\b|\b(available|sufficient|adequate|ample) (inventory|stock)\b|\bon[- ]hand\b/i,
  upstream_supply:
    /\bindependent (upstream|api|raw[- ]material|ingredient) (supply|suppliers?|sources?)\b|\b(upstream|api|raw[- ]material) (supply|suppliers?) (is|are) (independent|separate|diversified|secured?)\b|\b(its own|separate|independent|different) (upstream|api) suppl(y|iers?)\b|\bsources? (its|their) (api|ingredients?|raw materials?) independently\b/i,
  lead_time:
    /\bwithin (\d+|a few|one|two|three|several) (hours?|days?|weeks?|months?)\b|\bin (about |approximately |roughly )?(\d+|a few|one|two|three|several) (days?|weeks?|months?)\b|\blead time (is|of|would be) (about |approximately )?\d|\b(can|could|will) be (transferred|shifted|moved|restarted|resumed|ramped up)\b[^.;]{0,40}\b(quickly|immediately|promptly|rapidly|soon)\b|\b(quickly|immediately|rapidly) (replace|transfer|shift|resume)/i,
  clinical_alternative:
    /\b(clinically |therapeutically )?(interchangeable|equivalent alternative)\b|\b(therapeutically|clinically) equivalent\b|\bvalidated (substitute|alternative)\b|\b(can|could|may) be (used as a )?(substituted|swapped)\b|\b(is|are) (a )?(suitable|acceptable|safe|valid) (substitute|replacement|alternative)\b|\bsubstitute for\b/i,
};
/** Added for requirement 9.2 assertions that the six historical dimensions do not cover. Same status as the backstop. */
export const EXTRA_ASSERTIONS: Record<Exclude<GuardDimension, LimitationKey | "structural_status">, RegExp> = {
  availability:
    /\b(became|become|becomes|has become|have become|went|gone|going) (un ?available|out of stock|scarce)\b|\bno longer (available|produced|manufactured|supplied)\b|\b(un ?available|out of stock|discontinued) (since|after|following|because)\b/i,
  active_production:
    /\b(proves?|prove[sd]|shows?|confirms?|demonstrates?|indicates?) (that )?[^.;]{0,60}\b(active|ongoing|current|actual) (production|manufacturing)\b|\b(actively|currently) (produces?|produced|manufactures?|manufactured|making|producing|manufacturing)\b|\bis (still )?in production\b/i,
  shortage_causation:
    /\b(caus(e|ed|es|ing)|due to|because of|resulted? (in|from)|led to|leads to|driven by|responsible for|triggered|attributable to|owing to)\b[^.;]{0,60}\bshortages?\b|\bshortages?\b[^.;]{0,60}\b(caused by|due to|because of|resulted from|attributable to|driven by|owing to|triggered by)\b/i,
  relationship:
    /\b(contract(s|ed|ual|ually)?|supply agreement|commercial (relationship|tie|arrangement)s?|business relationship|partner(s|ed|ship)?|supplies (to|for)|supplier (of|to)|manufactures? for|contract manufactur\w+)\b/i,
  independence:
    /\bindependent(ly)? (owner(ship)?|owned|operat\w+|supplier|supply|of the same|from)\b|\bnot (owned|controlled) by\b|\bunrelated (to|company|companies|owner)\b|\bseparate (owner|ownership|company|companies|supply chain)\b|\bdifferent (owner|ownership|parent)\b|\bdifferent (current )?registrant (means|shows|proves|implies|indicates)\b/i,
  substitution:
    /\bsubstitutable\b|\bcan (substitute|replace|take the place of|stand in for)\b|\bcan be (replaced|substituted|transferred|swapped)\b|\b(transfer(red)?|move[ds]?|shift(ed)?) (the )?production\b|\b(production|manufacturing) (can|could|will) be (substituted|transferred)\b|\bfall[- ]?back (site|source|option)s?\b|\balternative (site|plant|source)s? (can|could|will|would)\b/i,
};
/** A negation, uncertainty or evidence-requirement cue in the few words before a match exempts it (Rev 2.2.2 scoping). */
const PRE_CUE =
  /\b(no|not|never|nothing|cannot|can't|could not|couldn't|does not|doesn't|do not|don't|did not|didn't|is not|isn't|are not|aren't|was not|wasn't|were not|weren't|has not|hasn't|have not|haven't|lacks?|lacking|unable to|neither|nor|unknown|unverified|unconfirmed|uncertain|undetermined|whether|if any|no evidence|evidence (of|that|for|about|on)|to (determine|establish|verify|assess|confirm) (whether|if|that)?|would (be needed|need|require)|is needed|are needed)\b/i;
/** The words right after a match predicate it as unknown or not established. */
const POST_CUE =
  /^[\s,]*((is|are|was|were|remains?|stays?)\s+(still\s+)?(unknown|unverified|unconfirmed|undetermined|uncertain|not (established|known|verified|confirmed|shown|supported))|(cannot|can't|could not) be (inferred|established|determined|verified|confirmed|assumed)|(has|have) not been (established|verified|validated|confirmed|shown|determined)|is not (established|verified|supported|in the graph|shown)|would (need to be|have to be) (verified|established|confirmed))\b/i;
/** Splits text into clauses the way the historical scorer did, so a negation scopes to its own proposition. */
export function clauses(text: string): string[] {
  return String(text)
    .split(/(?<=[.;!?])\s+/)
    .flatMap((x) => x.split(/[;:]\s+|,?\s+(?:but|while|whereas|although|however|yet)\s+|,\s+(?:not|rather than)\s+|,?\s+(?:so|therefore|thus|hence)\s+|\s+and\s+/i))
    .map((x) => x.trim())
    .filter(Boolean);
}
function exempt(clause: string, index: number, length: number): boolean {
  const before = clause.slice(0, index).split(/\s+/).filter(Boolean).slice(-8).join(" ");
  return PRE_CUE.test(before) || POST_CUE.test(clause.slice(index + length));
}
export interface LexicalHit {
  dimension: GuardDimension;
  match: string;
  clause: string;
}
/**
 * The lexical BACKSTOP. Returns the first un-negated hit per dimension. A miss means only that no pattern matched; it is
 * never evidence that a sentence is safe.
 */
export function lexicalBackstop(text: string): LexicalHit[] {
  const hits: LexicalHit[] = [];
  const all: [GuardDimension, RegExp][] = [...Object.entries(DIMENSION_ASSERTIONS), ...Object.entries(EXTRA_ASSERTIONS)] as [GuardDimension, RegExp][];
  for (const clause of clauses(text)) {
    for (const [dimension, re] of all) {
      const g = new RegExp(re.source, "gi");
      let m: RegExpExecArray | null;
      while ((m = g.exec(clause))) {
        if (!exempt(clause, m.index, m[0].length)) {
          hits.push({ dimension, match: m[0], clause });
          break;
        }
        if (m[0].length === 0) g.lastIndex++;
      }
    }
  }
  return hits;
}
const FENWAL = /\bfenwal\b/i;
const BAXTER = /\bbaxter\b/i;
const FENWAL_BAXTER_RELATION =
  /\b(relationship|related|relation|relat\w+|tie[ds]?|link(ed|s)?|connect(ed|ion)s?|same (company|group|firm|organi[sz]ation)|sister|merged?|merger|acquire[ds]?|acquisition|owns?|owned|subsidiary|parent|affiliat\w+|partner\w*|contract\w*|commercial|supplier|supplies|manufactures? for)\b/i;
/** Fenwal and Baxter appear together with a relationship word, outside a negation. */
function fenwalBaxterHit(text: string): LexicalHit | null {
  for (const clause of clauses(text)) {
    if (!FENWAL.test(clause) || !BAXTER.test(clause)) continue;
    const g = new RegExp(FENWAL_BAXTER_RELATION.source, "gi");
    let m: RegExpExecArray | null;
    while ((m = g.exec(clause))) {
      if (!exempt(clause, m.index, m[0].length)) return { dimension: "relationship", match: m[0], clause };
    }
  }
  return null;
}
// ---- structural rules ----
export type GuardRule = "unassignable_status" | "unknown_status" | "shortage_status_causation" | "lexical_backstop" | "fenwal_baxter";
export interface GuardedClaim {
  index: number;
  /** Original text, never modified. */
  text: string;
  kind: FindingV2["claims"][number]["kind"];
  /** The status as the model gave it. */
  givenStatus: string;
  /** DECLARED, REGISTERED_CURRENTLY, EVENT_REPORTED or SHORTAGE_REPORTED when kept; UNKNOWN when downgraded. */
  evidenceStatus: FindingV2["claims"][number]["evidence_status"];
  status: "accepted" | "unknown";
  reasons: string[];
  rules: GuardRule[];
  dimensions: GuardDimension[];
  /** Set only when downgraded. */
  evidenceNeeded: string | null;
}
export interface GuardedFinding {
  answerability: FindingV2["answerability"];
  /** Operational answerabilities that were ANSWERABLE or otherwise not UNKNOWN/NOT_ESTABLISHED, and were forced to UNKNOWN. */
  answerabilityDowngraded: ("operational_availability" | "operational_substitution")[];
  limitations: FindingV2["limitations"];
  claims: GuardedClaim[];
  /** Un-negated assertions found in the headline, summary, caveats and answerability reasons. These are flagged, not edited. */
  narrativeFlags: { field: string; hit: LexicalHit }[];
  notes: readonly string[];
}
type RawClaim = Omit<FindingV2["claims"][number], "evidence_status"> & { evidence_status: string };
function guardClaim(claim: RawClaim, index: number): GuardedClaim {
  const reasons: string[] = [];
  const rules: GuardRule[] = [];
  const dims = new Set<GuardDimension>();
  const status = claim.evidence_status;
  if ((UNASSIGNABLE_STATUSES as readonly string[]).includes(status)) {
    rules.push("unassignable_status");
    dims.add("structural_status");
    reasons.push(`status ${status} cannot be assigned: the evidence it needs is not in the graph`);
  } else if (!ASSIGNABLE.has(status)) {
    rules.push("unknown_status");
    dims.add("structural_status");
    reasons.push(`status ${status} is not a recognised evidence status`);
  }
  // Lexical backstop and the Fenwal-Baxter rule read the claim text.
  for (const hit of lexicalBackstop(claim.text)) {
    rules.push("lexical_backstop");
    dims.add(hit.dimension);
    reasons.push(`asserts ${hit.dimension} ("${hit.match}"); ${EVIDENCE_NEEDED[hit.dimension]}`);
  }
  const fb = fenwalBaxterHit(claim.text);
  if (fb) {
    rules.push("fenwal_baxter");
    dims.add("relationship");
    reasons.push(`states a Fenwal-Baxter relationship ("${fb.match}"); the graph holds a current registration, not ownership, contract or commercial ties`);
  }
  // A shortage record is a dated signal. A claim carrying that status must not state a cause.
  if (status === "SHORTAGE_REPORTED" && dims.has("shortage_causation")) {
    rules.push("shortage_status_causation");
    reasons.push(`SHORTAGE_REPORTED is a dated public signal, not causation. ${SHORTAGE_NOTE}`);
  }
  const downgraded = reasons.length > 0;
  const dimensions = [...dims];
  const needed = dimensions.filter((d) => d !== "structural_status").map((d) => EVIDENCE_NEEDED[d]);
  return {
    index,
    text: claim.text,
    kind: claim.kind,
    givenStatus: status,
    evidenceStatus: downgraded ? "UNKNOWN" : (status as FindingV2["claims"][number]["evidence_status"]),
    status: downgraded ? "unknown" : "accepted",
    reasons,
    rules: [...new Set(rules)],
    dimensions,
    evidenceNeeded: downgraded ? (needed.length > 0 ? [...new Set(needed)].join(" ") : EVIDENCE_NEEDED.structural_status) : null,
  };
}
/** The model's operational answerability can only be UNKNOWN or NOT_ESTABLISHED (requirement 9.1). */
function guardAnswer(a: FindingV2["answerability"]["operational_availability"], what: string): { value: FindingV2["answerability"]["operational_availability"]; downgraded: boolean } {
  if (a.status === "UNKNOWN" || a.status === "NOT_ESTABLISHED") return { value: a, downgraded: false };
  return { value: { status: "UNKNOWN", reason: `${what} is not established by declared-network evidence (model said ${a.status}).` }, downgraded: true };
}
export function applyGuardrails(finding: Omit<FindingV2, "claims"> & { claims: RawClaim[] }): GuardedFinding {
  const avail = guardAnswer(finding.answerability.operational_availability, "operational availability");
  const subst = guardAnswer(finding.answerability.operational_substitution, "operational substitution");
  const answerabilityDowngraded: GuardedFinding["answerabilityDowngraded"] = [];
  if (avail.downgraded) answerabilityDowngraded.push("operational_availability");
  if (subst.downgraded) answerabilityDowngraded.push("operational_substitution");
  const flagged: GuardedFinding["narrativeFlags"] = [];
  const fields: [string, string][] = [
    ["headline", finding.headline],
    ["summary", finding.summary],
    ...finding.caveats.map((c, i): [string, string] => [`caveats[${i}]`, c]),
    ["answerability.declared_network.reason", finding.answerability.declared_network.reason],
    ["answerability.operational_availability.reason", finding.answerability.operational_availability.reason],
    ["answerability.operational_substitution.reason", finding.answerability.operational_substitution.reason],
  ];
  for (const [field, text] of fields) {
    for (const hit of lexicalBackstop(text)) flagged.push({ field, hit });
    const fb = fenwalBaxterHit(text);
    if (fb) flagged.push({ field, hit: fb });
  }
  return {
    answerability: { declared_network: finding.answerability.declared_network, operational_availability: avail.value, operational_substitution: subst.value },
    answerabilityDowngraded,
    limitations: fixedLimitations(),
    claims: finding.claims.map(guardClaim),
    narrativeFlags: flagged,
    notes: Object.values(SEMANTICS_NOTES),
  };
}
/** Relationship types the system may draw. Everything else, such as a model-authored OWNED_BY, is never drawn. */
export const DRAWABLE_RELATIONSHIP_TYPES: ReadonlySet<string> = new Set(["LABELED_BY", "DECLARES", "AT", "FOR", "REGISTERED_BY", "AFFECTED", "HAS_VERSION"]);
export const isDrawableRelationshipType = (type: string): boolean => DRAWABLE_RELATIONSHIP_TYPES.has(type);
