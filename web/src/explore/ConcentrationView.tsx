// Manufacturing Concentration Explorer: declared-site concentration with explicit grains. No score is computed.
import { useEffect, useState } from "react";
import type { ConcentrationResponse, SiteDetailResponse } from "../../../shared/explore";
import * as api from "./api";
import { StatementText } from "./FixedStatement";
const PAGE = 20;
export function ConcentrationView({ onOpen }: { onOpen: (key: string) => void }) {
  const [data, setData] = useState<ConcentrationResponse | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<SiteDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    api.concentration(offset, PAGE, ctl.signal).then((r) => { setData((cur) => (cur && offset > 0 ? { ...r, rows: [...cur.rows, ...r.rows] } : r)); setLoading(false); }).catch((e) => { if (!ctl.signal.aborted) { setError((e as Error).message); setLoading(false); } });
    return () => ctl.abort();
  }, [offset]);
  useEffect(() => {
    setDetail(null);
    if (!selected) return;
    const ctl = new AbortController();
    api.site(selected, ctl.signal).then(setDetail).catch((e) => { if (!ctl.signal.aborted) setError((e as Error).message); });
    return () => ctl.abort();
  }, [selected]);
  const maxLab = Math.max(1, ...(data?.rows.map((r) => r.labelers) ?? [1]));
  return (
    <div className="fl-dark grid h-full min-h-0 grid-cols-[minmax(0,1fr)_24rem] max-[1100px]:grid-cols-1" data-testid="concentration">
      <div className="min-h-0 overflow-y-auto p-4">
        <h2 className="text-lg font-semibold text-(--text-1)">Declared-site concentration</h2>
        <p className="mt-1 max-w-3xl text-xs text-(--text-3)">Establishments ranked by the number of distinct labelers whose current label versions declare them as a manufacture location. This is observed manufacturing-network overlap in public declarations.</p>
        {error ? <p role="alert" className="mt-3 rounded border border-(--danger)/30 bg-(--danger-bg) p-2 text-xs text-(--danger-text)">{error}</p> : null}
        {data ? (
          <>
            <ul className="mt-2 max-w-3xl list-disc pl-4 text-[11px] text-(--text-3)" data-testid="x-conc-caveats">{data.caveats.map((c) => <StatementText key={c} as="li" text={c} />)}</ul>
            <dl className="mt-3 grid max-w-3xl grid-cols-2 gap-x-6 gap-y-1 rounded border border-(--border) p-3 text-[11px]" data-testid="x-grains">
              {Object.entries(data.grains).map(([k, v]) => <div key={k} className="contents"><dt className="font-medium text-(--text-1)">{k}</dt><dd className="text-(--text-3)">{v}</dd></div>)}
            </dl>
            <table className="mt-4 w-full max-w-4xl border-collapse text-xs" data-testid="x-conc-table">
              <caption className="sr-only">Establishments ranked by distinct current labelers</caption>
              <thead><tr className="border-b border-(--border) text-left text-[10px] uppercase tracking-wider text-(--text-3)"><th className="py-1.5 pr-2">#</th><th>Establishment</th><th>Labelers</th><th className="text-right">Product NDCs</th><th className="text-right">Label-version rows</th><th className="text-right">Declarations</th></tr></thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={r.establishment.key} className="fl-row cursor-pointer border-b border-(--border-interactive)" data-selected={selected === r.establishment.key} data-testid="x-conc-row" onClick={() => setSelected(r.establishment.key)}>
                    <td className="py-1.5 pr-2 text-(--text-3)">{i + 1}</td>
                    <td className="pr-2"><button type="button" className="text-left text-(--text-1) underline-offset-2 hover:underline" data-stored-value onClick={(e) => { e.stopPropagation(); setSelected(r.establishment.key); }}>{r.establishment.title}</button><span className="block text-[10px] text-(--text-3)">{r.establishment.subtitle}</span></td>
                    <td><div className="flex items-center gap-2"><span className="inline-block h-2 rounded-sm bg-(--accent)" style={{ width: `${(r.labelers / maxLab) * 80}px` }} aria-hidden /><span>{r.labelers}</span></div></td>
                    <td className="text-right">{r.productNdcs}</td><td className="text-right">{r.labelVersionRows}</td><td className="text-right">{r.declarations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-(--text-3)" data-testid="x-conc-count">Showing {data.rows.length} of {data.totalEstablishments} establishments with at least one current manufacture declaration.</p>
            {data.truncated ? <button type="button" className="fl-btn mt-2" disabled={loading} onClick={() => setOffset(data.rows.length)}>{loading ? "Loading…" : "Load more"}</button> : null}
          </>
        ) : !error ? <p className="mt-6 text-sm text-(--text-3)">Loading concentration from the packaged store…</p> : null}
      </div>
      <aside className="min-h-0 overflow-y-auto border-l border-(--border) p-4" aria-label="Selected establishment" data-testid="x-site-detail">
        {!selected ? <p className="text-xs text-(--text-3)">Select an establishment to see which labelers declare it, then open its network graph.</p> : !detail ? <p className="text-xs text-(--text-3)">Loading labelers…</p> : (
          <>
            <h3 className="text-sm font-semibold text-(--text-1)" data-stored-value>{detail.establishment.title}</h3>
            <p className="text-[11px] text-(--text-3)">{detail.establishment.subtitle}</p>
            <button type="button" className="fl-btn mt-3" data-active onClick={() => onOpen(detail.establishment.key)} data-testid="x-open-in-graph">Open network in explorer</button>
            <h4 className="fl-h mt-4">Labelers declaring this site (current)</h4>
            <ul className="flex flex-col gap-1.5">{detail.labelers.map((l) => <li key={l.labeler.key} className="rounded border border-(--border) p-2 text-xs"><button type="button" className="text-left text-(--text-1) hover:underline" data-stored-value onClick={() => onOpen(l.labeler.key)}>{l.labeler.title}</button><span className="block text-[10px] text-(--text-3)">{l.productNdcs} product NDCs · {l.labelVersionRows} label-version rows</span></li>)}</ul>
            {detail.truncated ? <p className="mt-2 text-[10px] text-(--caution)">List truncated at {detail.labelers.length}.</p> : null}
            <p className="mt-3 text-[10px] text-(--text-3)">{detail.caveats.join(" ")}</p>
          </>
        )}
      </aside>
    </div>
  );
}
