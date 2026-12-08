// Defensive reader for the raw `finding` SSE payload (server/investigations/manager.ts). Display only: nothing is recomputed.
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === "string");

export interface CitationView {
  call: number;
  row: number;
  field: string;
  element: number | null;
  ok: boolean;
}
export interface ClaimView {
  index: number;
  text: string;
  /** "UNKNOWN" when either the citation validator or the guardrails downgraded the claim. */
  status: string;
  unknown: boolean;
  reasons: string[];
  evidenceNeeded: string | null;
  citations: CitationView[];
}
export interface AnswerView {
  key: string;
  status: string;
  reason: string;
}
export interface LimitationView {
  key: string;
  evidenceNeeded: string;
}
export interface DroppedHighlightView {
  ndc: string;
  reason: string;
}
export interface FindingView {
  /** NDCs of highlights the validator accepted (V8). */
  highlights: string[];
  droppedHighlights: DroppedHighlightView[];
  headline: string | null;
  summary: string | null;
  caveats: string[];
  claims: ClaimView[];
  answerability: AnswerView[];
  limitations: LimitationView[];
}

function citationOf(v: unknown): CitationView | null {
  if (!isRecord(v)) return null;
  return {
    call: Number(v["call"]),
    row: Number(v["row"]),
    field: str(v["field"]) ?? "",
    element: typeof v["element"] === "number" ? v["element"] : null,
    ok: v["ok"] !== false,
  };
}

/** Null when the payload carries no finding (any narrative state other than COMPLETED). */
export function readFinding(payload: Record<string, unknown> | null): FindingView | null {
  const f = payload?.["finding"];
  if (!isRecord(f)) return null;
  const validated = isRecord(f["validated"]) ? f["validated"] : {};
  const guarded = isRecord(f["guarded"]) ? f["guarded"] : {};
  const vClaims = arr(validated["claims"]).filter(isRecord);
  const gClaims = arr(guarded["claims"]).filter(isRecord);
  const count = Math.max(vClaims.length, gClaims.length);
  const claims: ClaimView[] = [];
  for (let i = 0; i < count; i++) {
    const v = vClaims[i];
    const g = gClaims[i];
    const unknown = v?.["status"] === "unknown" || g?.["status"] === "unknown";
    const reasons = [...new Set([...strs(v?.["reasons"]), ...strs(g?.["reasons"])])];
    claims.push({
      index: i,
      text: str(v?.["text"]) ?? str(g?.["text"]) ?? "",
      status: unknown ? "UNKNOWN" : (str(g?.["evidenceStatus"]) ?? str(v?.["evidenceStatus"]) ?? "UNKNOWN"),
      unknown,
      reasons,
      evidenceNeeded: str(g?.["evidenceNeeded"]),
      citations: arr(v?.["citations"]).map(citationOf).filter((c): c is CitationView => c !== null),
    });
  }
  const answerability = isRecord(guarded["answerability"])
    ? Object.entries(guarded["answerability"]).flatMap(([key, a]) => (isRecord(a) ? [{ key, status: str(a["status"]) ?? "UNKNOWN", reason: str(a["reason"]) ?? "" }] : []))
    : [];
  const limitations = isRecord(guarded["limitations"])
    ? Object.entries(guarded["limitations"]).flatMap(([key, l]) => (isRecord(l) ? [{ key, evidenceNeeded: str(l["evidence_needed"]) ?? "" }] : []))
    : [];
  const hl = isRecord(validated["highlights"]) ? validated["highlights"] : {};
  const highlights = arr(hl["valid"]).flatMap((h) => (isRecord(h) && typeof h["ndc"] === "string" ? [h["ndc"]] : []));
  const droppedHighlights = arr(hl["dropped"]).flatMap((h) =>
    isRecord(h) && typeof h["ndc"] === "string" ? [{ ndc: h["ndc"], reason: str(h["reason"]) ?? "" }] : [],
  );
  return {
    highlights,
    droppedHighlights,
    headline: str(validated["headline"]) ?? str(f["headline"]),
    summary: str(f["summary"]),
    caveats: strs(f["caveats"]),
    claims,
    answerability,
    limitations,
  };
}
