// Temporal Evidence Explorer: stored label versions on a publication-date axis, effective dates shown separately.
import { useEffect, useState } from "react";
import type { TemporalDocumentRow, TemporalResponse } from "../../../shared/explore";
import * as api from "./api";
import { FixedStatement, StatementText } from "./FixedStatement";
const day = (s: string | null): number | null => (s ? Date.parse(`${s}T00:00:00Z`) : null);
function Timeline({ t }: { t: TemporalResponse }) {
  const pubs = t.versions.map((v) => day(v.published)).filter((d): d is number => d !== null);
  const min = Math.min(...pubs), max = Math.max(...pubs);
  const span = Math.max(1, max - min);
  const W = 560, pad = 40;
  const x = (d: number | null) => (d === null ? pad : pubs.length < 2 || max === min ? W / 2 : pad + ((d - min) / span) * (W - 2 * pad));
  return (
    <svg viewBox={`0 0 ${W} 120`} role="img" aria-label="Label version timeline on a publication-date axis" className="w-full max-w-2xl" data-testid="x-timeline">
      <line x1={pad} y1={60} x2={W - pad} y2={60} className="stroke-(--border-interactive)" strokeWidth={2} />
      {t.versions.map((v) => (
        <g key={v.key} data-testid="x-marker" data-version={v.version}>
          <circle cx={x(day(v.published))} cy={60} r={7} className={v.isCurrent ? "fill-(--accent) stroke-(--accent)" : "fill-(--surface-1) stroke-(--ent-label)"} strokeWidth={2} />
          <text x={x(day(v.published))} y={38} textAnchor="middle" fontSize={11} className="fill-(--text-1)">v{v.version}{v.isCurrent ? " (current)" : ""}</text>
          <text x={x(day(v.published))} y={84} textAnchor="middle" fontSize={10} className="fill-(--text-2)">published {v.published ?? "n/a"}</text>
          <text x={x(day(v.published))} y={98} textAnchor="middle" fontSize={10} className="fill-(--caution)">effective {v.effective ?? "n/a"}</text>
        </g>
      ))}
    </svg>
  );
}
export function TemporalView({ onOpen }: { onOpen: (key: string) => void }) {
  const [docs, setDocs] = useState<TemporalDocumentRow[]>([]);
  const [setid, setSetid] = useState<string | null>(null);
  const [t, setT] = useState<TemporalResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    api.temporalDocuments(0, 50, ctl.signal).then((r) => { setDocs(r.documents); if (r.documents[0]) setSetid(r.documents[0].setid); }).catch((e) => { if (!ctl.signal.aborted) setError((e as Error).message); });
    return () => ctl.abort();
  }, []);
  useEffect(() => {
    if (!setid) return;
    const ctl = new AbortController();
    setT(null);
    api.temporal(setid, ctl.signal).then(setT).catch((e) => { if (!ctl.signal.aborted) setError((e as Error).message); });
    return () => ctl.abort();
  }, [setid]);
  const name = (duns: string) => t?.versions.flatMap((v) => v.sites).find((s) => s.duns === duns)?.name ?? duns;
  return (
    <div className="fl-dark grid h-full min-h-0 grid-cols-[20rem_minmax(0,1fr)] max-[1100px]:grid-cols-[14rem_minmax(0,1fr)]" data-testid="temporal">
      <aside className="min-h-0 overflow-y-auto border-r border-(--border) p-3" aria-label="Label documents with more than one stored version">
        <h2 className="fl-h">Documents with two stored versions</h2>
        <ul className="flex flex-col gap-1">{docs.map((d) => <li key={d.setid}><button type="button" data-active={setid === d.setid} onClick={() => setSetid(d.setid)} className="fl-btn h-auto w-full flex-col items-start py-1.5 text-left" data-testid="x-doc"><span className="text-xs text-(--text-1)" data-stored-value={d.product !== null ? "" : undefined}>{d.product ?? "Unnamed product"}</span><span className="text-[10px] text-(--text-3)">{d.labeler ?? "labeler unavailable"} · {d.setid.slice(0, 8)}…</span></button></li>)}</ul>
      </aside>
      <div className="min-h-0 overflow-y-auto p-4">
        <h2 className="text-lg font-semibold text-(--text-1)">Label versions and declared manufacturing sites</h2>
        <p className="mt-1 max-w-3xl text-xs text-(--text-3)">Compares the stored versions of one label document. Publication date and effective date are separate source fields and are shown separately.</p>
        {error ? <p role="alert" className="mt-3 rounded border border-(--danger)/30 bg-(--danger-bg) p-2 text-xs text-(--danger-text)">{error}</p> : null}
        {!t ? (!error ? <p className="mt-6 text-sm text-(--text-3)">Loading versions…</p> : null) : (
          <>
            <Timeline t={t} />
            <div className="mt-2 grid max-w-4xl grid-cols-2 gap-3">
              {t.versions.map((v) => (
                <section key={v.key} className="rounded border border-(--border) p-3" data-testid="x-version">
                  <h3 className="text-sm font-semibold text-(--text-1)">Version {v.version}{v.isCurrent ? " · current" : ""}</h3>
                  <dl className="mt-1 grid grid-cols-[6rem_1fr] gap-y-0.5 text-[11px]"><dt className="text-(--text-3)">Published</dt><dd>{v.published ?? "not stored"}</dd><dt className="text-(--text-3)">Effective</dt><dd>{v.effective ?? "not stored"}</dd><dt className="text-(--text-3)">Labeler</dt><dd data-stored-value={v.labeler !== null ? "" : undefined}>{v.labeler ?? "not stored"}</dd></dl>
                  <h4 className="fl-h mt-3">Declared manufacture sites ({v.sites.length})</h4>
                  {v.sites.length === 0 ? <p className="text-[11px] text-(--text-3)">This version declares no manufacture site in the store.</p> : <ul className="flex flex-col gap-1">{v.sites.map((s) => <li key={s.key}><button type="button" className="text-left text-xs text-(--text-1) hover:underline" data-stored-value onClick={() => onOpen(s.key)}>{s.name}</button><span className="block text-[10px] text-(--text-3)">DUNS {s.duns} · {s.productNdcs} product NDCs</span></li>)}</ul>}
                  <button type="button" className="fl-btn mt-3" onClick={() => onOpen(v.key)}>Open version in graph</button>
                </section>
              ))}
            </div>
            <section className="mt-4 max-w-4xl rounded border border-(--border) p-3" data-testid="x-changes">
              <h3 className="text-sm font-semibold text-(--text-1)">Declaration differences (first stored version to last)</h3>
              {t.versions.length < 2 ? <FixedStatement id="FS-20" className="mt-1 text-xs text-(--text-3)" /> : (
                <ul className="mt-2 space-y-1 text-xs">
                  <li><span className="text-(--accent)">Declared in the later version only:</span> {t.changes.appearedInLater.length ? t.changes.appearedInLater.map(name).join("; ") : "none"}</li>
                  <li><span className="text-(--caution)">Declared in the earlier version, not the later:</span> {t.changes.absentFromLater.length ? t.changes.absentFromLater.map(name).join("; ") : "none"}</li>
                  <li><span className="text-(--text-2)">Declared in both:</span> {t.changes.unchanged.length ? t.changes.unchanged.map(name).join("; ") : "none"}</li>
                </ul>
              )}
              <ul className="mt-3 list-disc pl-4 text-[11px] text-(--text-3)">{t.caveats.map((c) => <StatementText key={c} as="li" text={c} />)}</ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
