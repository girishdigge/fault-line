// Shared provenance DTO carried by every successful /api/explore/* response (V2-D§6, V2-R3.4). Used by server and web.
export const VERSION_SCOPES = ["ALL_STORED_VERSIONS", "CURRENT", "NORTH_COVE_ASOF_2024_09_25", "EXPLICIT_VERSION_PAIR", "NOT_APPLICABLE"] as const;
export type VersionScope = (typeof VERSION_SCOPES)[number];
export const REGISTRATION_BASES = ["DECRS_2026_12_04", "NOT_INCLUDED"] as const;
export type RegistrationBasis = (typeof REGISTRATION_BASES)[number];
/** Validated request values only: never raw query input, never a query fragment. */
export type ProvenanceParams = Record<string, string | number | boolean | null | string[] | number[]>;
/** Label-version keys of the two compared versions. */
export interface VersionPair {
  earlier: string;
  later: string;
}
export interface Provenance {
  /** Route pattern, e.g. "/api/explore/expand". */
  route: string;
  /** Every template that contributed to the returned response: one id, or an array when several contributed. */
  template: string | string[];
  params: ProvenanceParams;
  /** ISO timestamp taken when the server began the first query. */
  requestedAt: string;
  /** Measured elapsed query time in milliseconds. */
  ms: number;
  /** SHA-256 of the verified packaged store that served the request. */
  storeSha256: string;
  /** Never null. */
  versionScope: VersionScope;
  /** Present if and only if versionScope is EXPLICIT_VERSION_PAIR. */
  versionPair?: VersionPair;
  /** DECRS_2026_12_04 iff the returned content contains registration information (V2-D§6 rule, `registrationBasisFor`). */
  registrationBasis: RegistrationBasis;
  /** Column -> fixed grain definition; {} when the response carries no counts. */
  grains: Record<string, string>;
}
