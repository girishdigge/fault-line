// Inspector for products, declarations, label versions and organisations (requirements 1.4, 9.4, 9.5; design §9).
// Content comes from the deterministic panels only. Published and effective dates are separate fields, and the snapshot
// badge is always visible. No `stored_date` is ever read or shown.
import { Badge } from "@/components/ui/badge";
import { select, useWorkbench, type GraphSelection, type Selection } from "@/lib/store";
import { formatValue, HIDDEN_PROPERTIES } from "../graph/graph-view";
import { formatProvenance, type DeterministicPanels, type LabelVersionChangesPanel } from "../../../shared/panels";
import { SEMANTICS_NOTES } from "../../../shared/semantics";
import { CLASS_LABEL, STATE_LABEL } from "../products/product-view";
import { DEFAULT_SNAPSHOT, findParty, findProduct, findVersion, versionsOfDeclaration, versionsOfLabeler, versionText } from "./inspector-view";
const Note = ({ children }: { children: string }) => (
  <p className="text-xs italic text-muted-foreground" data-testid="semantics-note">
    {children}
  </p>
);
const Mono = ({ children, testId }: { children: React.ReactNode; testId?: string }) => (
  <span className="font-mono" data-testid={testId}>
    {children}
  </span>
);
const Link = ({ to, children, testId }: { to: Selection; children: React.ReactNode; testId?: string }) => (
  <button type="button" className="font-mono text-xs underline" data-testid={testId} onClick={() => select(to)}>
    {children}
  </button>
);
const Field = ({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) => (
  <div className="contents">
    <dt className="text-muted-foreground">{label}</dt>
    <dd data-testid={testId}>{children}</dd>
  </div>
);
const Props = ({ children }: { children: React.ReactNode }) => <dl className="grid grid-cols-[8rem_1fr] gap-x-2 gap-y-0.5 text-xs">{children}</dl>;
const Prov = ({ value }: { value: string }) => (
  <div className="font-mono text-xs text-muted-foreground" data-testid="inspector-provenance">
    {value}
  </div>
);
const sourceOf = (p: { tool: Parameters<typeof formatProvenance>[0]["tool"]; call: number; row: number }) => `${p.tool} · call ${p.call} · row ${p.row}`;
function NotFound({ what }: { what: string }) {
  return (
    <p className="text-xs text-muted-foreground" data-testid="inspector-missing">
      {what} is not in the loaded results.
    </p>
  );
}
function ProductView({ panels, ndc }: { panels: DeterministicPanels; ndc: string }) {
  const r = findProduct(panels, ndc);
  if (!r) return <NotFound what={`Product ${ndc}`} />;
  return (
    <div className="flex flex-col gap-1">
      <Props>
        <Field label="NDC">
          <Mono>{r.ndc}</Mono>
        </Field>
        <Field label="Name">{r.name ?? "name not loaded"}</Field>
        <Field label="State">{STATE_LABEL[r.state]}</Field>
        <Field label="Registrant class">{CLASS_LABEL[r.registrantClass]}</Field>
      </Props>
      <ul className="flex flex-col gap-0.5" aria-label="Label versions of this product">
        {r.versions.map((v) => (
          <li key={versionText(v)} className="text-xs">
            <Link to={{ kind: "labelVersion", setid: v.setid, version: v.version }} testId="open-version">
              {versionText(v)}
            </Link>
          </li>
        ))}
      </ul>
      <Prov value={formatProvenance(r.provenance)} />
      {r.registrantClass === "DIFFERENT_CURRENT_REGISTRANT" ? <Note>{SEMANTICS_NOTES.differentRegistrant}</Note> : null}
      {r.state !== "NO_OTHER_DECLARED_SITE" ? <Note>{SEMANTICS_NOTES.alternativeSite}</Note> : null}
    </div>
  );
}
function VersionView({ panels, setid, version }: { panels: DeterministicPanels; setid: string; version: number | null }) {
  const hit = findVersion(panels, setid, version);
  if (!hit) return <NotFound what={`Label version ${versionText({ setid, version })}`} />;
  const v = hit.version;
  return (
    <div className="flex flex-col gap-1">
      <Props>
        <Field label="Label set">
          <Mono>{v.setid}</Mono>
        </Field>
        <Field label="Version">{v.version ?? "unknown"}</Field>
        <Field label="Published" testId="date-published">
          {v.published ?? "unknown"}
        </Field>
        <Field label="Effective" testId="date-effective">
          {v.effective ?? "unknown"}
        </Field>
        <Field label="Labeler">
          {v.labelerDuns ? (
            <Link to={{ kind: "organisation", duns: v.labelerDuns }} testId="open-org">
              DUNS {v.labelerDuns}
            </Link>
          ) : (
            "unknown"
          )}
        </Field>
        <Field label="Declaration">
          {v.declarationId ? (
            <Link to={{ kind: "declaration", id: v.declarationId }} testId="open-declaration">
              {v.declarationId}
            </Link>
          ) : (
            "not loaded"
          )}
        </Field>
        <Field label="Products">
          {hit.ndcs.map((n) => (
            <Link key={n} to={{ kind: "product", ndc: n }}>
              {n}{" "}
            </Link>
          ))}
        </Field>
      </Props>
      <Prov value={sourceOf(v.provenance)} />
      <Note>Published and effective are separate dates. Neither is a disruption date.</Note>
    </div>
  );
}
function DeclarationView({ panels, id }: { panels: DeterministicPanels; id: string }) {
  const hits = versionsOfDeclaration(panels, id);
  if (hits.length === 0) return <NotFound what={`Declaration ${id}`} />;
  const first = hits[0]?.version;
  return (
    <div className="flex flex-col gap-1">
      <Props>
        <Field label="Declaration">
          <Mono>{id}</Mono>
        </Field>
        <Field label="Label versions">
          {hits.map((h) => (
            <div key={versionText(h.version)}>
              <Link to={{ kind: "labelVersion", setid: h.version.setid, version: h.version.version }} testId="open-version">
                {versionText(h.version)}
              </Link>
            </div>
          ))}
        </Field>
        <Field label="Products">{[...new Set(hits.flatMap((h) => h.ndcs))].join(", ")}</Field>
        <Field label="Published" testId="date-published">
          {first?.published ?? "unknown"}
        </Field>
        <Field label="Effective" testId="date-effective">
          {first?.effective ?? "unknown"}
        </Field>
      </Props>
      {first ? <Prov value={sourceOf(first.provenance)} /> : null}
      <Note>A declaration records a declared manufacturing site. It does not establish capacity, inventory or ownership.</Note>
    </div>
  );
}
function OrganisationView({ panels, duns }: { panels: DeterministicPanels; duns: string }) {
  const party = findParty(panels, duns);
  const subjectReg = panels.subject?.currentRegistrant?.duns === duns ? panels.subject.currentRegistrant : null;
  const labeled = versionsOfLabeler(panels, duns);
  if (!party && !subjectReg && labeled.length === 0) return <NotFound what={`Organisation DUNS ${duns}`} />;
  const registrant = party?.roles.some((r) => r.role === "current_registrant") === true || subjectReg !== null;
  const name = party?.name ?? subjectReg?.name ?? null;
  return (
    <div className="flex flex-col gap-1">
      <Props>
        <Field label="Name">{name ?? "name not loaded"}</Field>
        <Field label="DUNS">
          <Mono>{duns}</Mono>
        </Field>
        <Field label="Roles">
          {party?.roles.map((r) => (
            <Badge key={r.role} className="mr-1" data-testid="org-role">
              {r.role === "labeler" ? "Labeler" : "Current registrant"}
            </Badge>
          )) ?? (subjectReg ? <Badge data-testid="org-role">Current registrant</Badge> : "none loaded")}
        </Field>
        {party?.labelVersions != null ? <Field label="Label versions">{party.labelVersions}</Field> : null}
        {party?.productNdcs != null ? <Field label="Product NDCs">{party.productNdcs}</Field> : null}
      </Props>
      {party?.roles.flatMap((r) => r.provenance).map((p, i) => <Prov key={i} value={formatProvenance(p)} />)}
      {registrant ? <Note>{SEMANTICS_NOTES.registration}</Note> : null}
      {registrant ? <Note>{SEMANTICS_NOTES.differentRegistrant}</Note> : null}
    </div>
  );
}
const DATE_TEST_ID: Record<string, string> = { published: "date-published", effective: "date-effective" };
/** A registry node or relationship clicked in the evidence graph: type, stored direction, properties and notes. */
function GraphElementView({ sel }: { sel: GraphSelection }) {
  const el = sel.element;
  const props = Object.entries(el.properties).filter(([k]) => !HIDDEN_PROPERTIES.has(k)).sort(([a], [b]) => a.localeCompare(b));
  const label = el.kind === "node" ? el.labels[0] : null;
  return (
    <div className="flex flex-col gap-1" data-testid="graph-element-view" data-element-id={el.elementId}>
      <Props>
        {el.kind === "relationship" ? (
          <>
            <Field label="Relationship" testId="edge-type">
              <Mono>{el.type}</Mono>
            </Field>
            <Field label="Direction" testId="edge-direction">
              {sel.direction ? `${sel.direction.start} → ${sel.direction.end}` : `${el.startElementId} → ${el.endElementId}`}
            </Field>
          </>
        ) : (
          <Field label="Labels">{el.labels.join(", ")}</Field>
        )}
        {props.map(([k, v]) => (
          <Field key={k} label={k} {...(DATE_TEST_ID[k] && label === "LabelVersion" ? { testId: DATE_TEST_ID[k] } : {})}>
            <span className="break-all">{formatValue(v)}</span>
          </Field>
        ))}
      </Props>
      <Prov value={`registry element ${el.elementId}`} />
      {el.kind === "relationship" && el.type === "REGISTERED_BY" ? <Note>{SEMANTICS_NOTES.registration}</Note> : null}
      {el.kind === "node" && sel.title === "Current registrant" ? <Note>{SEMANTICS_NOTES.registration}</Note> : null}
      {label === "LabelVersion" ? <Note>Published and effective are separate dates. Neither is a disruption date.</Note> : null}
      {label === "Declaration" ? <Note>A declaration records a declared manufacturing site. It does not establish capacity, inventory or ownership.</Note> : null}
    </div>
  );
}
const KIND_LABEL: Record<Selection["kind"], string> = { product: "Product", declaration: "Declaration", labelVersion: "Label version", organisation: "Organisation", graphElement: "Graph" };
/** G4 view: label versions at the snapshot compared with the current ones. */
export function LabelVersionChangesView({ data }: { data: LabelVersionChangesPanel }) {
  return (
    <section aria-label="Label-version changes" className="rounded border border-border p-2 text-sm" data-testid="label-version-changes">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Label-version changes since the snapshot</h3>
      <p className="text-xs" data-testid="lvc-summary">
        {data.compared} compared · {data.noLongerDeclaring} no longer declaring
      </p>
      <p className="text-xs italic text-muted-foreground" data-testid="lvc-note">
        {data.note[0]?.toUpperCase()}
        {data.note.slice(1)}.
      </p>
      <p className="text-xs italic text-muted-foreground" data-testid="lvc-dates-note">
        Dates here are label publication dates. This comparison does not use effective dates, and neither is a disruption date.
      </p>
      <ul className="mt-1 flex max-h-48 flex-col gap-0.5 overflow-y-auto" aria-label="Changed label versions">
        {data.rows.map((r) => (
          <li key={`${r.setid}@${r.asofVersion}`} className="text-xs" data-testid="lvc-row" data-still-declares={r.currentStillDeclares}>
            <Mono>{r.setid.slice(0, 8)}…</Mono> snapshot v{r.asofVersion ?? "?"} (published {r.asofPublished ?? "unknown"}) → current v{r.currentVersion ?? "?"} (published{" "}
            {r.currentPublished ?? "unknown"}) · {r.currentStillDeclares ? "still declares" : "no longer declaring"}
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Inspector() {
  const wb = useWorkbench();
  const panels = wb.panels;
  const sel = wb.selection;
  return (
    <section aria-label="Inspector" className="flex flex-col gap-2 rounded border border-border p-2 text-sm" data-testid="inspector">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Inspector{sel ? ` · ${sel.kind === "graphElement" ? sel.title : KIND_LABEL[sel.kind]}` : ""}</h3>
        <Badge data-testid="snapshot-badge">Snapshot {DEFAULT_SNAPSHOT}</Badge>
      </div>
      {sel?.kind === "graphElement" ? (
        <GraphElementView sel={sel} />
      ) : panels && sel ? (
        sel.kind === "product" ? (
          <ProductView panels={panels} ndc={sel.ndc} />
        ) : sel.kind === "labelVersion" ? (
          <VersionView panels={panels} setid={sel.setid} version={sel.version} />
        ) : sel.kind === "declaration" ? (
          <DeclarationView panels={panels} id={sel.id} />
        ) : (
          <OrganisationView panels={panels} duns={sel.duns} />
        )
      ) : (
        <p className="text-xs text-muted-foreground" data-testid="inspector-empty">
          Select a product, label version, declaration or organisation to see its properties and provenance.
        </p>
      )}
    </section>
  );
}
