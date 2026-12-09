// Subject card, parties and site-exclusion summary (design §9; requirements 6.1, 6.2, 9.4). Rendered from registry data only.
import { Badge } from "@/components/ui/badge";
import type { DeterministicPanels, PartyPanel, PartyRole } from "../../../shared/panels";
import { SEMANTICS_NOTES } from "../../../shared/semantics";

const Note = ({ children }: { children: string }) => <p className="text-xs italic text-muted-foreground">{children}</p>;
const Card = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded border border-border p-2 text-sm" data-testid={id}>
    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
    {children}
  </section>
);

export function SubjectCard({ panels }: { panels: DeterministicPanels }) {
  const s = panels.subject;
  if (!s) {
    return (
      <div className="rounded border border-border p-2 text-sm" data-testid="subject-unresolved">
        <div className="font-medium">Establishment not resolved</div>
        <div className="text-xs text-muted-foreground">{panels.subjectMessage ?? "No establishment matched. No declared-network facts are shown."}</div>
      </div>
    );
  }
  const e = s.establishment;
  const dates = [e.impactPeriod && `Impact period ${e.impactPeriod}`, e.closureAnnounced && `Closure announced ${e.closureAnnounced}`, e.snapshotCutoff && `Snapshot ${e.snapshotCutoff}`].filter(Boolean);
  return (
    <div className="rounded border border-border p-2 text-sm" data-testid="subject">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground" data-testid="subject-role">Physical manufacturing establishment (the site)</div>
      <div className="font-medium">{e.name ?? "Establishment"}</div>
      <div className="text-xs text-muted-foreground">
        DUNS {e.duns}
        {e.fei ? ` · FEI ${e.fei}` : ""}
      </div>
      {e.address ? <div className="text-xs">{e.address}</div> : null}
      {e.identityBasis ? <div className="text-xs">Identity basis: {e.identityBasis}</div> : null}
      {e.eventId ? <div className="text-xs">Event {e.eventId}</div> : null}
      {dates.length > 0 ? <div className="text-xs">{dates.join(" · ")}</div> : null}
      {s.currentRegistrant ? (
        <div className="text-xs" data-testid="subject-registrant">
          Current registrant: {s.currentRegistrant.name ?? "name not loaded"}
          {s.currentRegistrant.duns ? ` (DUNS ${s.currentRegistrant.duns})` : ""}
        </div>
      ) : null}
      <Note>{SEMANTICS_NOTES.registration}</Note>
    </div>
  );
}

const ROLE_LABEL: Record<PartyRole, string> = { labeler: "Labeler", current_registrant: "Current registrant" };

function Party({ p }: { p: PartyPanel }) {
  return (
    <li className="flex flex-wrap items-center gap-1.5" data-testid="party" data-duns={p.duns}>
      <span className="font-medium">{p.name ?? "name not loaded"}</span>
      <span className="text-xs text-muted-foreground">DUNS {p.duns}</span>
      {p.roles.map((r) => (
        <Badge key={r.role} data-testid="role-chip">
          {ROLE_LABEL[r.role]}
        </Badge>
      ))}
      {p.labelVersions !== null ? <span className="text-xs">{p.labelVersions} label versions</span> : null}
      {p.productNdcs !== null ? <span className="text-xs">{p.productNdcs} product NDCs</span> : null}
    </li>
  );
}

export function PartiesCard({ panels }: { panels: DeterministicPanels }) {
  if (panels.parties.length === 0) return null;
  return (
    <Card id="parties" title="Parties">
      <ul className="flex flex-col gap-1">{panels.parties.map((p) => <Party key={p.duns} p={p} />)}</ul>
      <Note>{SEMANTICS_NOTES.registration}</Note>
    </Card>
  );
}

export function ExclusionSummaryCard({ panels }: { panels: DeterministicPanels }) {
  const x = panels.exclusionSummary;
  if (!x) return null;
  const rows: [string, number][] = [
    ["Products", x.total],
    ["No other declared site", x.noOther],
    ["Other declared site", x.other],
    ["Mixed across versions", x.mixed],
    ["With an alternative declared site", x.withAlternative],
    ["Same current registrant", x.registrantSame],
    ["Different current registrant", x.registrantDifferent],
  ];
  return (
    <Card id="exclusion-summary" title="Site-exclusion summary (declared)">
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 text-xs">
        {rows.map(([label, n]) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className="text-right font-mono" data-testid={`ex-${label}`}>{n}</dd>
          </div>
        ))}
      </dl>
      <Note>{SEMANTICS_NOTES.differentRegistrant}</Note>
      <Note>{SEMANTICS_NOTES.alternativeSite}</Note>
    </Card>
  );
}
