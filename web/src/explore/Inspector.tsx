// Inspector: stored properties, identity, direction, semantics, provenance and caveats for the selected node or edge.
import { useEffect, useState } from "react";
import { RELATIONSHIP_MEANING, type DegreeEntry, type EntityLabel, type ExploreEdge, type ExploreNode, type PathResponse } from "../../../shared/explore";
import * as api from "./api";
import { FixedStatement, StatementText } from "./FixedStatement";
import { NODE_STYLE } from "./visual";
const EXPECTED: Record<EntityLabel, string[]> = {
  Establishment: ["duns_s", "fei", "decrs_name", "declared_name", "address", "country", "identity_basis"],
  Organization: ["duns_s", "name", "source"],
  Product: ["ndc_s", "name", "form", "category"],
  LabelVersion: ["setid", "version", "published", "effective", "is_current", "document_id", "lvid_s"],
  SPLDocument: ["setid"],
  Declaration: ["decl_s", "operation", "declared_name", "location"],
  Package: ["ndc_s"],
  Ingredient: ["name", "key_s"],
  Shortage: ["generic_name", "company", "package_ndc", "posted", "status", "sid"],
  Event: ["eid_s", "name", "kind", "date", "asof_date"],
};
const DATE_KEYS: Record<string, string> = { published: "Publication date", effective: "Effective date", posted: "Posted date", date: "Event date", asof_date: "As-of date" };
const PLUMBING = new Set(["duns", "decl_id", "lvid", "document_id", "setid_s", "key", "eid", "ndc", "sources"]);
function PropertyTable({ label, props }: { label: EntityLabel; props: Record<string, unknown> }) {
  const keys = [...new Set([...EXPECTED[label], ...Object.keys(props).filter((k) => !PLUMBING.has(k))])];
  return (
    <dl className="grid grid-cols-[7.5rem_1fr] gap-x-2 gap-y-1 text-xs" data-testid="x-props">
      {keys.map((k) => {
        const has = Object.hasOwn(props, k);
        const v = props[k];
        return (
          <div key={k} className="contents">
            <dt className="truncate text-(--text-3)" title={k}>{DATE_KEYS[k] ?? k}</dt>
            <dd className="break-words text-(--text-1)" data-prop={k} data-stored-value={has && v !== null ? "" : undefined}>
              {!has ? <em className="text-(--text-4)" title="This property is not stored on this entity.">not stored</em> : v === null ? <em className="text-(--caution)" title="The store holds an explicit null.">null</em> : typeof v === "object" ? JSON.stringify(v) : String(v)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
const Sect = ({ title, children }: { title: string; children: React.ReactNode }) => (<section className="border-b border-(--border) p-3"><h3 className="fl-h">{title}</h3>{children}</section>);
export interface InspectorProps {
  node: ExploreNode | null; edge: ExploreEdge | null; nodes: Record<string, ExploreNode>; path: PathResponse | null; pathFrom: string | null; loaded: { loaded: number; total: number } | undefined;
  onExpand: (k: string) => void; onCollapse: (k: string) => void; onHide: (k: string) => void; onSetPathStart: (k: string) => void; onFindPath: (k: string) => void;
  onSelectNode: (k: string) => void; onSelectEdge: (k: string) => void; onClearPath: () => void; onClear: () => void;
}
function PathPanel({ path, onSelectEdge, onClearPath }: { path: PathResponse; onSelectEdge: (k: string) => void; onClearPath: () => void }) {
  return (
    <Sect title="Evidence path">
      <div data-testid="x-path">
        {path.found ? (
          <>
            <p className="mb-2 text-xs text-(--text-1)">{path.from.title} to {path.to.title}: {path.edges.length} stored {path.edges.length === 1 ? "relationship" : "relationships"}.</p>
            <ol className="flex flex-col gap-1">
              {path.edges.map((e, i) => {
                const a = path.nodes.find((n) => n.key === e.source);
                const b = path.nodes.find((n) => n.key === e.target);
                return (
                  <li key={e.key}>
                    <button type="button" onClick={() => onSelectEdge(e.key)} className="fl-row w-full rounded border border-(--border-interactive) p-2 text-left text-[11px]" data-testid="x-path-step">
                      <span className="text-(--text-3)">{i + 1}.</span> <span className="text-(--text-1)" data-stored-value>{a?.title}</span> <span className="font-mono text-(--accent)">–{e.type}→</span> <span className="text-(--text-1)" data-stored-value>{b?.title}</span>
                      <StatementText as="span" text={e.meaning} className="mt-1 block text-[10px] text-(--text-3)" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        ) : <p className="text-xs text-(--caution)" data-testid="x-path-none">{path.from.title} and {path.to.title}: no connecting path found.</p>}
        <StatementText text={path.note} className="mt-2 text-[10px] leading-snug text-(--text-3)" />
        <p className="mt-1 text-[10px] leading-snug text-(--text-3)">Traversal limited to {path.maxHops} hops over: {path.allowedTypes.join(", ")}.</p>
        <button type="button" className="fl-btn mt-2" onClick={onClearPath}>Clear path highlight</button>
      </div>
    </Sect>
  );
}
export function Inspector(p: InspectorProps) {
  const [degree, setDegree] = useState<DegreeEntry[] | null>(null);
  const key = p.node?.key ?? null;
  useEffect(() => {
    setDegree(null);
    if (!key) return;
    const ctl = new AbortController();
    api.expand(key, { rels: [], limit: 1 }, ctl.signal).then((r) => setDegree(r.degree)).catch(() => { /* inspector degree is optional */ });
    return () => ctl.abort();
  }, [key]);
  const pathPanel = p.path ? <PathPanel path={p.path} onSelectEdge={p.onSelectEdge} onClearPath={p.onClearPath} /> : null;
  if (p.edge) {
    const e = p.edge;
    const a = p.nodes[e.source], b = p.nodes[e.target];
    return (
      <div data-testid="x-edge-inspector">
        <Sect title="Relationship">
          <p className="font-mono text-sm text-(--accent)">{e.type}</p>
          <p className="mt-2 text-xs text-(--text-1)" data-testid="x-edge-direction">Stored direction: <button type="button" className="underline" onClick={() => a && p.onSelectNode(a.key)}>{a?.title ?? e.source}</button> → <button type="button" className="underline" onClick={() => b && p.onSelectNode(b.key)}>{b?.title ?? e.target}</button></p>
          <StatementText text={RELATIONSHIP_MEANING[e.type]} className="mt-2 text-xs text-(--text-2)" />
          {e.type === "REGISTERED_BY" ? <FixedStatement id="FS-01" className="mt-2 rounded border border-(--caution)/30 bg-(--caution-bg) p-2 text-[11px] text-(--caution)" /> : null}
        </Sect>
        <Sect title="Identity and provenance">
          <dl className="grid grid-cols-[7.5rem_1fr] gap-x-2 gap-y-1 text-xs"><dt className="text-(--text-3)">Element</dt><dd className="font-mono">{e.key}</dd><dt className="text-(--text-3)">Start</dt><dd className="font-mono">{e.source}</dd><dt className="text-(--text-3)">End</dt><dd className="font-mono">{e.target}</dd></dl>
          <p className="mt-2 text-[11px] text-(--text-3)">{Object.keys(e.properties).length === 0 ? "No properties are stored on this relationship, so it has no per-edge source field. Its provenance is the packaged store (data/faultline.rl, read-only), built from public SPL label and DECRS registration data." : JSON.stringify(e.properties)}</p>
          {a?.label === "Declaration" || b?.label === "Declaration" ? <p className="mt-2 text-[11px] text-(--text-3)">Select the declaration node to read its SPL location and declared name.</p> : null}
        </Sect>
        {pathPanel}
      </div>
    );
  }
  if (!p.node) {
    return (
      <div data-testid="x-inspector-empty">
        <Sect title="Inspector"><p className="text-xs text-(--text-3)">Select a node or a relationship to read its stored properties, direction, meaning and provenance. Double-click a node to expand its neighbourhood.</p></Sect>
        <Sect title="What this graph can show"><p className="text-xs text-(--text-3)">Declared relationships in public label and registration data.</p><FixedStatement id="FS-22" className="mt-1 text-xs text-(--text-3)" /></Sect>
        {pathPanel}
      </div>
    );
  }
  const n = p.node;
  const s = NODE_STYLE[n.label];
  const remaining = p.loaded ? p.loaded.total - p.loaded.loaded : null;
  return (
    <div data-testid="x-node-inspector">
      <Sect title={s.name}>
        <div className="flex items-start gap-2"><s.icon size={20} color={s.color} aria-hidden className="mt-0.5 shrink-0" /><div className="min-w-0"><p className="break-words text-sm font-semibold text-(--text-1)" data-testid="x-selected-title" data-stored-value>{n.title}</p><p className="text-[11px] text-(--text-3)">{n.subtitle}</p></div></div>
        <p className="mt-2 text-[10px] text-(--text-3)">Store element <span className="font-mono">{n.key}</span></p>
        <div className="mt-3 flex flex-wrap gap-1">
          <button type="button" className="fl-btn" onClick={() => p.onExpand(n.key)} data-testid="x-expand" disabled={remaining === 0}>{p.loaded ? (remaining === 0 ? "All loaded" : `Load next (${remaining} more)`) : "Expand neighbours"}</button>
          <button type="button" className="fl-btn" onClick={() => p.onCollapse(n.key)} disabled={!p.loaded}>Collapse</button>
          <button type="button" className="fl-btn" onClick={() => p.onHide(n.key)}>Hide node</button>
          {p.pathFrom && p.pathFrom !== n.key ? <button type="button" className="fl-btn" data-active onClick={() => p.onFindPath(n.key)} data-testid="x-find-path">Find path from {p.nodes[p.pathFrom]?.title ?? "start"}</button> : <button type="button" className="fl-btn" onClick={() => p.onSetPathStart(n.key)} data-testid="x-path-start">Start path here</button>}
        </div>
      </Sect>
      {n.label === "Establishment" ? <Sect title="Reading this entity"><FixedStatement id="FS-01" className="text-[11px] text-(--caution)" /><FixedStatement id="FS-27" className="text-[11px] text-(--caution)" /></Sect> : null}
      <Sect title="Stored properties"><PropertyTable label={n.label} props={n.properties} /><p className="mt-2 text-[10px] text-(--text-3)">“not stored” means the property does not exist on this entity. “null” means the store holds an explicit null.</p></Sect>
      <Sect title="Connections in the store">
        {degree === null ? <p className="text-xs text-(--text-3)">Counting…</p> : degree.length === 0 ? <p className="text-xs text-(--text-3)">No relationships.</p> : (
          <ul className="flex flex-col gap-1 text-xs" data-testid="x-degree">{degree.map((d) => <li key={`${d.type}${d.direction}`} className="flex justify-between"><span className="font-mono text-[11px]">{d.direction === "out" ? "→" : "←"} {d.type}</span><span>{d.count}</span></li>)}</ul>
        )}
        <p className="mt-2 text-[10px] text-(--text-3)">→ this entity is the start; ← this entity is the end.</p>
      </Sect>
      {pathPanel}
    </div>
  );
}
