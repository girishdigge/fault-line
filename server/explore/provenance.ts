// Provenance for /api/explore/* responses (V2-D§6, V2-R3.4). The registration basis is decided in one place, from returned content.
import type { Provenance, ProvenanceParams, RegistrationBasis, VersionPair, VersionScope } from "../../shared/explore.js";
import { VERSION_SCOPES } from "../../shared/explore.js";

/** What a response actually returns that can carry registration information. Element properties are deliberately absent. */
export interface RegistrationContent {
  /** Types of every returned relationship, relationship summary row, bucket, group or path step. */
  relationshipTypes: readonly string[];
  /** True if the response returns a registrant status or a registrant reached through REGISTERED_BY. */
  includesRegistrantStatus: boolean;
}

/**
 * The single registration-basis rule (V2-D§6): DECRS_2026_12_04 iff the returned content contains registration information,
 * otherwise NOT_INCLUDED. Empty, missing or failed input contributes nothing. Stored identity properties (fei, decrs_name,
 * address, country, identity_basis) and Organization.source are not part of the input, so they can never set the basis.
 */
export function registrationBasisFor(content: RegistrationContent | null | undefined): RegistrationBasis {
  if (!content) return "NOT_INCLUDED";
  const types = Array.isArray(content.relationshipTypes) ? content.relationshipTypes : [];
  return types.includes("REGISTERED_BY") || content.includesRegistrantStatus === true ? "DECRS_2026_12_04" : "NOT_INCLUDED";
}

/**
 * Builds the `registrationBasisFor` input from the parts of a response that were successfully returned.
 * - `edges`: returned relationships and path steps.
 * - `degree`: returned relationship summary rows (counts per type and direction).
 * - `registrantRows`: number of returned rows that carry a registrant field reached through REGISTERED_BY.
 * Node properties are never read. A part that failed or was not returned must simply not be passed.
 */
export function returnedRegistrationContent(parts: { edges?: readonly { type: string }[]; degree?: readonly { type: string }[]; registrantRows?: number }): RegistrationContent {
  return {
    relationshipTypes: [...(parts.edges ?? []).map((e) => e.type), ...(parts.degree ?? []).map((d) => d.type)],
    includesRegistrantStatus: (parts.registrantRows ?? 0) > 0,
  };
}

const SHA256 = /^[0-9a-f]{64}$/;

/** Records which templates contributed and how long the queries took, for one request. */
export class QueryRecorder {
  private startedAt: string | undefined;
  private t0: number | undefined;
  private t1: number | undefined;
  private readonly ids: string[] = [];
  /** Call immediately before each query starts. The first call fixes requestedAt. */
  begin(): void {
    if (this.t0 !== undefined) return;
    this.startedAt = new Date().toISOString();
    this.t0 = performance.now();
  }
  /** Call after a query returned successfully. Only successful templates are recorded as contributing. */
  done(templateId: string): void {
    if (!this.ids.includes(templateId)) this.ids.push(templateId);
    this.t1 = performance.now();
  }
  provenance(p: {
    route: string;
    params: ProvenanceParams;
    storeSha256: string;
    versionScope: VersionScope;
    versionPair?: VersionPair;
    content: RegistrationContent;
    grains: Record<string, string>;
  }): Provenance {
    if (this.startedAt === undefined || this.t0 === undefined || this.t1 === undefined || this.ids.length === 0) throw new Error("provenance requires at least one completed query");
    return buildProvenance({
      route: p.route,
      template: this.ids.length === 1 ? (this.ids[0] as string) : [...this.ids],
      params: p.params,
      requestedAt: this.startedAt,
      ms: Math.round((this.t1 - this.t0) * 10) / 10,
      storeSha256: p.storeSha256,
      versionScope: p.versionScope,
      ...(p.versionPair ? { versionPair: p.versionPair } : {}),
      registrationBasis: registrationBasisFor(p.content),
      grains: p.grains,
    });
  }
}

/** Assembles a Provenance and enforces its invariants. A violation is a server defect, never a client error. */
export function buildProvenance(p: Provenance): Provenance {
  const templates = typeof p.template === "string" ? [p.template] : p.template;
  if (templates.length === 0 || templates.some((t) => t === "")) throw new Error("provenance needs at least one template");
  if (!SHA256.test(p.storeSha256)) throw new Error("provenance needs the store SHA-256");
  if (!(VERSION_SCOPES as readonly string[]).includes(p.versionScope)) throw new Error("provenance needs a version scope");
  if (!Number.isFinite(p.ms) || p.ms < 0) throw new Error("provenance needs a measured query time");
  if (Number.isNaN(Date.parse(p.requestedAt))) throw new Error("provenance needs an ISO requestedAt");
  const pair = p.versionScope === "EXPLICIT_VERSION_PAIR";
  if (pair !== (p.versionPair !== undefined)) throw new Error("versionPair is required iff versionScope is EXPLICIT_VERSION_PAIR");
  if (p.versionPair && (p.versionPair.earlier === "" || p.versionPair.later === "")) throw new Error("versionPair needs both version keys");
  const out: Provenance = {
    route: p.route,
    template: p.template,
    params: p.params,
    requestedAt: p.requestedAt,
    ms: p.ms,
    storeSha256: p.storeSha256,
    versionScope: p.versionScope,
    registrationBasis: p.registrationBasis,
    grains: p.grains,
  };
  if (p.versionPair) out.versionPair = { earlier: p.versionPair.earlier, later: p.versionPair.later };
  return out;
}
