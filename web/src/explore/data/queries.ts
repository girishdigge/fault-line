// TanStack Query keys and options for cached explorer GETs (NX-D§7): key = [route, canonical params, storeSha256], staleTime Infinity.
// The store is read-only and hash-verified, so a cached response stays valid for the life of the page.
import type { QueryClient } from "@tanstack/react-query";
export type QueryParams = Record<string, string | number | boolean | readonly string[] | null | undefined>;
/** Canonical, order-independent params: sorted keys, undefined dropped. */
export function canonicalParams(p: QueryParams): [string, string][] {
  return Object.entries(p).filter(([, v]) => v !== undefined).map(([k, v]): [string, string] => [k, Array.isArray(v) ? [...v].sort().join(",") : String(v)]).sort(([a], [b]) => a.localeCompare(b));
}
export const exploreKey = (route: string, params: QueryParams, storeSha256: string): readonly unknown[] => ["explore", route, canonicalParams(params), storeSha256];
export function exploreQuery<T>(route: string, params: QueryParams, storeSha256: string, fetcher: (signal: AbortSignal) => Promise<T>) {
  return { queryKey: exploreKey(route, params, storeSha256), queryFn: ({ signal }: { signal: AbortSignal }) => fetcher(signal), staleTime: Infinity };
}
/** Cached fetch used by Back/Forward and repeated opens. Route-level cancellation stays with the channel. */
export const fetchExplore = <T>(qc: QueryClient, route: string, params: QueryParams, storeSha256: string, fetcher: (signal: AbortSignal) => Promise<T>): Promise<T> =>
  qc.fetchQuery(exploreQuery(route, params, storeSha256, fetcher));
