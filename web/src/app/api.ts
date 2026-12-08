// Same-origin API client. No key, no Cypher, no OpenAI URL: the browser only talks to the local server.
export interface Health {
  store: { sha256: string; nodes: number; relationships: number };
  relate: string;
  ai: { status: "available" | "not-configured"; model: string };
}
export interface GuidedMeta {
  id: string;
  title: string;
}
export interface GraphPayload {
  id: string;
  nodes: unknown[];
  edges: unknown[];
  paths?: unknown;
}
export type StartBody = { mode: "guided"; guidedId: string } | { mode: "ai"; question: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let code = "HTTP_ERROR";
    let message = `request failed (${res.status})`;
    try {
      const j = (await res.json()) as { error?: { code?: string; message?: string } };
      code = j.error?.code ?? code;
      message = j.error?.message ?? message;
    } catch {
      // not JSON
    }
    throw new ApiError(res.status, code, message);
  }
  return (await res.json()) as T;
}

export const fetchHealth = (): Promise<Health> => request("/api/health");
export const fetchGuided = async (): Promise<GuidedMeta[]> => (await request<{ guided: GuidedMeta[] }>("/api/guided")).guided;
export const fetchGraph = (id: string): Promise<GraphPayload> => request(`/api/investigations/${encodeURIComponent(id)}/graph`);
export interface ProductNamesPayload {
  id: string;
  ndc: string;
  rows: { product?: string | null }[];
}
/** Deterministic inspect_product_declaration call (outside the model) for one product NDC. */
export const postProductNames = (id: string, ndc: string): Promise<ProductNamesPayload> =>
  request(`/api/investigations/${encodeURIComponent(id)}/products/${encodeURIComponent(ndc)}/names`, { method: "POST" });
export const postStart = (body: StartBody): Promise<{ id: string }> =>
  request("/api/investigations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
export const postCancel = (id: string): Promise<unknown> => request(`/api/investigations/${encodeURIComponent(id)}/cancel`, { method: "POST" });
