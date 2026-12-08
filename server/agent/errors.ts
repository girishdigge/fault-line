// Provider error classification (requirements 4.3, 4.4; design §8). Pure: no retry decision beyond `retryable`.
// Only HTTP 5xx is retryable (once per investigation, enforced by the loop). Everything else ends the investigation.
import OpenAI from "openai";

export type ProviderErrorState = "ERROR_AUTH" | "ERROR_PROVIDER" | "ERROR_RATE_LIMIT" | "ERROR_QUOTA" | "ERROR_BAD_REQUEST" | "ERROR_AMBIGUOUS";

export type ProviderErrorKind =
  | "HTTP_5XX"
  | "HTTP_AUTH"
  | "HTTP_NOT_FOUND"
  | "HTTP_REQUEST_TIMEOUT"
  | "HTTP_CONFLICT"
  | "HTTP_RATE_LIMIT"
  | "HTTP_QUOTA"
  | "HTTP_BAD_REQUEST"
  | "HTTP_OTHER"
  | "TIMEOUT"
  | "NETWORK"
  | "ABORTED";

export interface ClassifiedError {
  kind: ProviderErrorKind;
  /** Investigation state; `CANCELLED` when the caller aborted. */
  state: ProviderErrorState | "CANCELLED";
  /** True only for HTTP 5xx. */
  retryable: boolean;
  /** Timeout or network error: the request may have been processed. */
  ambiguous: boolean;
  status: number | null;
  code: string | null;
  /** Message with anything key-shaped redacted. */
  message: string;
}

const KEY_PATTERN = /sk-[A-Za-z0-9_\-*.]{4,}/g;
export const redactSecrets = (text: string): string => text.replace(KEY_PATTERN, "sk-[redacted]");

function make(kind: ProviderErrorKind, state: ClassifiedError["state"], e: unknown, status: number | null, code: string | null): ClassifiedError {
  const raw = e instanceof Error ? e.message : String(e);
  return {
    kind,
    state,
    retryable: kind === "HTTP_5XX",
    ambiguous: kind === "TIMEOUT" || kind === "NETWORK",
    status,
    code,
    message: redactSecrets(raw),
  };
}

export function classifyError(e: unknown): ClassifiedError {
  if (e instanceof OpenAI.APIUserAbortError) return make("ABORTED", "CANCELLED", e, null, null);
  if (e instanceof OpenAI.APIConnectionTimeoutError) return make("TIMEOUT", "ERROR_AMBIGUOUS", e, null, null);
  if (e instanceof OpenAI.APIConnectionError) return make("NETWORK", "ERROR_AMBIGUOUS", e, null, null);
  if (e instanceof OpenAI.APIError) {
    const status = typeof e.status === "number" ? e.status : null;
    const code = typeof e.code === "string" ? e.code : null;
    if (status !== null && status >= 500 && status <= 599) return make("HTTP_5XX", "ERROR_PROVIDER", e, status, code);
    switch (status) {
      case 401:
      case 403:
        return make("HTTP_AUTH", "ERROR_AUTH", e, status, code);
      case 404:
        return make("HTTP_NOT_FOUND", "ERROR_PROVIDER", e, status, code);
      case 408:
        return make("HTTP_REQUEST_TIMEOUT", "ERROR_PROVIDER", e, status, code);
      case 409:
        return make("HTTP_CONFLICT", "ERROR_PROVIDER", e, status, code);
      case 429:
        return code === "insufficient_quota" || e.type === "insufficient_quota"
          ? make("HTTP_QUOTA", "ERROR_QUOTA", e, status, code)
          : make("HTTP_RATE_LIMIT", "ERROR_RATE_LIMIT", e, status, code);
      case 400:
        return make("HTTP_BAD_REQUEST", "ERROR_BAD_REQUEST", e, status, code);
      default:
        return make("HTTP_OTHER", "ERROR_PROVIDER", e, status, code);
    }
  }
  // Not an SDK error (for example a failure thrown by an injected fetch before the SDK wraps it): treat as ambiguous network.
  return make("NETWORK", "ERROR_AMBIGUOUS", e, null, null);
}
