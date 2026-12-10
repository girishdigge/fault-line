// Explorer API client. Same-origin, GET only, every call cancellable.
import type { ConcentrationResponse, ExpandResponse, ExploreNode, PathResponse, SearchResponse, SiteDetailResponse, TemporalDocumentRow, TemporalResponse, RelationshipType } from "../../../shared/explore.js";
export class ExploreApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
async function get<T>(path: string, params: Record<string, string | number>, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const res = await fetch(`/api/explore/${path}${qs ? `?${qs}` : ""}`, signal ? { signal } : {});
  if (!res.ok) {
    let code = "HTTP_ERROR";
    let message = `request failed (${res.status})`;
    try {
      const j = (await res.json()) as { error?: { code?: string; message?: string } };
      code = j.error?.code ?? code;
      message = j.error?.message ?? message;
    } catch { /* not JSON */ }
    throw new ExploreApiError(res.status, code, message);
  }
  return (await res.json()) as T;
}
export const search = (q: string, signal?: AbortSignal) => get<SearchResponse>("search", { q }, signal);
export const expand = (id: string, o: { rels: readonly RelationshipType[]; dir?: "any" | "out" | "in"; offset?: number; limit?: number }, signal?: AbortSignal) =>
  get<ExpandResponse>("expand", { id, rels: o.rels.join(","), dir: o.dir ?? "any", offset: o.offset ?? 0, limit: o.limit ?? 25 }, signal);
export const findPath = (from: string, to: string, signal?: AbortSignal) => get<PathResponse>("path", { from, to }, signal);
export const concentration = (offset: number, limit: number, signal?: AbortSignal) => get<ConcentrationResponse>("concentration", { offset, limit }, signal);
export const site = (id: string, signal?: AbortSignal) => get<SiteDetailResponse>("site", { id }, signal);
export const temporalDocuments = (offset: number, limit: number, signal?: AbortSignal) => get<{ documents: TemporalDocumentRow[]; offset: number }>("temporal/documents", { offset, limit }, signal);
export const temporal = (setid: string, signal?: AbortSignal) => get<TemporalResponse>("temporal", { setid }, signal);
export const getNode = (id: string, signal?: AbortSignal) => get<ExploreNode>(`node/${id}`, {}, signal);
