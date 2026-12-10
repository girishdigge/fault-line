// Wording rules for V2 surfaces (V2-R2.1, TE-R9.2), applied per complete visible text block. Pure functions; used by the
// unit test and the rendered-text e2e scan, so both apply one implementation.
import { EXPLORE_NOTES, WORDING_ALLOWLIST } from "./statements.js";

/** V2-R2.1 banned terms, exactly as listed. Single words match whole words only; multi-word terms match as phrases. */
export const BANNED_TERMS = [
  "independent supply", "independent supplier", "alternative supplier",
  "redundant", "redundancy",
  "risk score", "risk rating",
  "capacity", "inventory",
  "simulate", "stopped production", "moved production",
  "owned by", "owner", "ownership", "subsidiary",
] as const;
/** TE-R9.2: words not used on the Temporal surface, except inside the complete, exact FS-10 block. Not part of BANNED_TERMS. */
export const TEMPORAL_RESTRICTED_WORDS = ["stopped", "discontinued", "moved", "transferred", "replaced"] as const;
/** Markers on rendered elements. Stored values and analyst-written text are not product copy and are not scanned as such. */
export const STORED_VALUE_ATTR = "data-stored-value";
export const ANALYST_TEXT_ATTR = "data-analyst-written";
export const FIXED_STATEMENT_ATTR = "data-fixed-statement";

/** The only normalisation allowed for allowlist equality: whitespace runs collapse to one space, ends trimmed. */
export const normaliseWhitespace = (text: string): string => text.replace(/\s+/g, " ").trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Case-insensitive; bounded by anything that is not a letter, digit or underscore; inner spaces match any whitespace. */
const termRe = (term: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}_])${term.split(" ").map(escapeRe).join("\\s+")}(?![\\p{L}\\p{N}_])`, "iu");
const BANNED_RES = BANNED_TERMS.map((t) => [t, termRe(t)] as const);
const TEMPORAL_RES = TEMPORAL_RESTRICTED_WORDS.map((t) => [t, termRe(t)] as const);
const ALLOWLIST_NORMALISED = new Set(WORDING_ALLOWLIST.map(normaliseWhitespace));
const FS10 = normaliseWhitespace(EXPLORE_NOTES.temporalDeclarationAbsence);

/** True only if the whole block equals one allowlisted statement after whitespace collapsing. Case-sensitive; no substrings. */
export const isAllowlistedBlock = (text: string): boolean => ALLOWLIST_NORMALISED.has(normaliseWhitespace(text));
export const findBannedTerms = (text: string): string[] => BANNED_RES.filter(([, re]) => re.test(text)).map(([t]) => t);
export const findTemporalWords = (text: string): string[] => TEMPORAL_RES.filter(([, re]) => re.test(text)).map(([t]) => t);

export type WordingSurface = "temporal" | "other";
export interface BlockVerdict {
  text: string;
  pass: boolean;
  /** V2-R2.1 terms found in a block that is not an exact allowlisted statement. */
  banned: string[];
  /** TE-R9.2 words found on the Temporal surface in a block that is not exactly FS-10. */
  temporal: string[];
}
/** Checks one complete visible text block of product copy. The Temporal rule applies only when surface is "temporal". */
export function checkBlock(text: string, surface: WordingSurface): BlockVerdict {
  const n = normaliseWhitespace(text);
  const banned = n === "" || isAllowlistedBlock(n) ? [] : findBannedTerms(n);
  const temporal = surface === "temporal" && n !== FS10 ? findTemporalWords(n) : [];
  return { text: n, pass: banned.length === 0 && temporal.length === 0, banned, temporal };
}
/** Analyst-written text is shown verbatim and never blocked: a banned term gives a warning only (IW-R10.2). */
export const analystWarnings = (text: string): string[] => findBannedTerms(normaliseWhitespace(text));
