// Network Explorer: search, progressive expansion, filters, layouts, path tracing, history. All data via /api/explore.
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowLeft, Crosshair, Expand, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, RotateCcw, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ENTITY_LABELS, RELATIONSHIP_TYPES, type EntityLabel, type ExploreEdge, type ExploreNode, type RelationshipType, type SearchResponse } from "../../../shared/explore";
import { Drawer, DrawerContent, IconButton } from "../design";
import { INSPECTOR_MAX, INSPECTOR_MIN, LEFT_WIDTH, RAIL_WIDTH, useLayout } from "../app/layout";
import * as api from "./api";
import { ExploreCanvas } from "./ExploreCanvas";
import { FixedStatement } from "./FixedStatement";
import { collapse, emptyGraph, hide, mergeExpansion, mergePath, moreFor, openEntity, relayout, type GraphState } from "./graph-state";
import { Inspector } from "./Inspector";
import type { LayoutMode } from "./layout";
import { CATEGORY_STYLE, edgeCategory, NODE_STYLE } from "./visual";
const LAYOUTS: { id: LayoutMode; label: string }[] = [{ id: "radial", label: "Radial" }, { id: "lr", label: "Left to right" }, { id: "tb", label: "Top to bottom" }, { id: "force", label: "Force" }];
interface Snapshot { g: GraphState; sel: Sel; pathFrom: string | null }
type Sel = { kind: "node" | "edge"; key: string } | null;
const PRESETS = [{ label: "North Cove establishment", q: "north cove" }, { label: "Fenwal, Inc.", q: "fenwal" }, { label: "Heparin products", q: "heparin" }];
const msg = (e: unknown) => (e instanceof Error ? e.message : "request failed");
export function ExplorerView({ openKey, onOpened, active }: { openKey: string | null; onOpened: () => void; active: boolean }) {
  const [g, setG] = useState<GraphState>(() => emptyGraph());
  const [sel, setSel] = useState<Sel>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [hiddenTypes, setHiddenTypes] = useState<Set<EntityLabel>>(new Set());
  const [hiddenRels, setHiddenRels] = useState<Set<RelationshipType>>(new Set());
  const [pathFrom, setPathFrom] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [center, setCenter] = useState<{ key: string; n: number } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [inGraph, setInGraph] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const layout = useLayout();
  const [drawer, setDrawer] = useState<"left" | "inspector" | null>(null);
  const inflight = useRef<AbortController | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const commit = useCallback((prev: Snapshot) => setHistory((h) => [...h.slice(-29), prev]), []);
  const snap = (): Snapshot => ({ g, sel, pathFrom });
  const begin = (): AbortSignal => { inflight.current?.abort(); inflight.current = new AbortController(); return inflight.current.signal; };
  const allowedRels = useMemo(() => (hiddenRels.size === 0 ? [] : RELATIONSHIP_TYPES.filter((t) => !hiddenRels.has(t))), [hiddenRels]);
  const run = async (label: string, fn: (s: AbortSignal) => Promise<void>) => {
    const s = begin();
    setBusy(label); setError(null);
    try { await fn(s); } catch (e) { if (!s.aborted) setError(msg(e)); } finally { if (!s.aborted) setBusy(null); }
  };
  // Debounced, cancellable search.
  useEffect(() => {
    if (query.trim().length < 2) { setResults(null); return; }
    const ctl = new AbortController();
    setSearching(true);
    const t = setTimeout(() => {
      api.search(query.trim(), ctl.signal).then((r) => { setResults(r); setSearching(false); }).catch((e) => { if (!ctl.signal.aborted) { setError(msg(e)); setSearching(false); } });
    }, 250);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query]);
  const open = useCallback(async (node: ExploreNode) => {
    commit({ g, sel, pathFrom });
    setQuery(""); setResults(null); setPathFrom(null);
    await run("Opening network", async (s) => {
      const first = await api.expand(node.key, { rels: allowedRels }, s);
      const base = mergeExpansion(openEntity(first.center, g.layout), first);
      setG(relayout(base, g.layout, first.center.key));
      setSel({ kind: "node", key: node.key });
      setFitToken((n) => n + 1);
    });
  }, [g, sel, pathFrom, allowedRels, commit]);
  useEffect(() => {
    if (!openKey) return;
    onOpened();
    void run("Opening network", async (s) => {
      const root = await api.getNode(openKey, s);
      await open(root);
    });
  }, [openKey]);
  const expandNode = async (key: string) => {
    commit(snap());
    await run("Expanding", async (s) => {
      const have = g.loaded[key]?.loaded ?? 0;
      const r = await api.expand(key, { rels: allowedRels, offset: have }, s);
      setG((cur) => mergeExpansion(cur, r));
    });
  };
  const findPath = async (to: string) => {
    if (!pathFrom) return;
    commit(snap());
    await run("Searching for evidence path", async (s) => {
      const r = await api.findPath(pathFrom, to, s);
      setG((cur) => mergePath(cur, r));
      if (r.found) { setSel({ kind: "node", key: to }); setFitToken((n) => n + 1); }
    });
  };
  const back = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setG(prev.g); setSel(prev.sel); setPathFrom(prev.pathFrom); setFitToken((n) => n + 1);
  };
  const reset = () => { commit(snap()); setG(emptyGraph(g.layout)); setSel(null); setPathFrom(null); setHiddenTypes(new Set()); setHiddenRels(new Set()); setError(null); };
  const changeLayout = (m: LayoutMode) => { setG((cur) => relayout(cur, m, sel?.kind === "node" ? sel.key : cur.focus)); setFitToken((n) => n + 1); };
  useEffect(() => { if (active) setFitToken((n) => n + 1); }, [active]);
  // Keyboard: "/" focuses search, Escape clears selection.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (!active) return;
      if (e.key === "/" && !typing) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "Escape") { setSel(null); setHover(null); (document.activeElement as HTMLElement | null)?.blur?.(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [active]);
  // Visible graph = filters applied client-side to what the server already returned.
  const nodesAll = Object.values(g.nodes);
  const visibleNodes = nodesAll.filter((n) => !hiddenTypes.has(n.label));
  const vset = new Set(visibleNodes.map((n) => n.key));
  const visibleEdges = Object.values(g.edges).filter((e) => !hiddenRels.has(e.type) && vset.has(e.source) && vset.has(e.target));
  const selectedKey = sel?.kind === "node" ? sel.key : null;
  const neighbourhood = useMemo(() => {
    if (!focusMode || !selectedKey) return null;
    const keep = new Set([selectedKey]);
    for (const e of visibleEdges) { if (e.source === selectedKey) keep.add(e.target); if (e.target === selectedKey) keep.add(e.source); }
    return keep;
  }, [focusMode, selectedKey, visibleEdges]);
  const shownNodes = neighbourhood ? visibleNodes.filter((n) => neighbourhood.has(n.key)) : visibleNodes;
  const shownEdges = neighbourhood ? visibleEdges.filter((e) => neighbourhood.has(e.source) && neighbourhood.has(e.target)) : visibleEdges;
  const typesPresent = ENTITY_LABELS.filter((l) => nodesAll.some((n) => n.label === l));
  const relsPresent = RELATIONSHIP_TYPES.filter((t) => Object.values(g.edges).some((e) => e.type === t));
  const partial = Object.values(g.loaded).filter((v) => v.total > v.loaded);
  const hiddenCount = nodesAll.length - visibleNodes.length;
  const pathNodes = new Set(g.path?.found ? g.path.nodes.map((n) => n.key) : []);
  const pathEdges = new Set(g.path?.found ? g.path.edges.map((e) => e.key) : []);
  const inGraphHits = inGraph.trim().length >= 2 ? shownNodes.filter((n) => `${n.title} ${n.subtitle}`.toLowerCase().includes(inGraph.trim().toLowerCase())).slice(0, 8) : [];
  const selNode: ExploreNode | null = selectedKey ? (g.nodes[selectedKey] ?? null) : null;
  const selEdge: ExploreEdge | null = sel?.kind === "edge" ? (g.edges[sel.key] ?? null) : null;
  const selectNode = (key: string) => setSel({ kind: "node", key });
  const filters = (
    <>
          <h2 className="fl-h">Investigation presets</h2>
          <div className="mb-4 flex flex-col gap-1">{PRESETS.map((p) => <button key={p.q} type="button" className="fl-btn justify-start" onClick={() => setQuery(p.q)}>{p.label}</button>)}</div>
          <h2 className="fl-h">Entity types</h2>
          {typesPresent.length === 0 ? <p className="mb-4 text-[11px] text-(--text-3)">Types appear when a graph is open.</p> : null}
          <div className="mb-4 flex flex-col gap-1">
            {typesPresent.map((l) => {
              const s = NODE_STYLE[l];
              const on = !hiddenTypes.has(l);
              return <label key={l} className="fl-check"><input type="checkbox" checked={on} onChange={() => setHiddenTypes((cur) => { const n = new Set(cur); if (on) n.add(l); else n.delete(l); return n; })} /><s.icon size={13} color={s.color} aria-hidden /><span>{s.name}</span><span className="ml-auto text-(--text-3)">{nodesAll.filter((n) => n.label === l).length}</span></label>;
            })}
          </div>
          <h2 className="fl-h">Relationships</h2>
          {relsPresent.length === 0 ? <p className="mb-4 text-[11px] text-(--text-3)">Legend is built from the relationships in view.</p> : null}
          <div className="mb-3 flex flex-col gap-1" data-testid="x-legend">
            {relsPresent.map((t) => {
              const c = CATEGORY_STYLE[edgeCategory(t)];
              const on = !hiddenRels.has(t);
              return (
                <label key={t} className="fl-check">
                  <input type="checkbox" checked={on} onChange={() => setHiddenRels((cur) => { const n = new Set(cur); if (on) n.add(t); else n.delete(t); return n; })} />
                  <svg width="26" height="8" aria-hidden><line x1="0" y1="4" x2="26" y2="4" stroke={c.color} strokeWidth="2" {...(c.dash ? { strokeDasharray: c.dash } : {})} /></svg>
                  <span className="font-mono text-[10px]">{t}</span>
                  <span className="ml-auto text-(--text-3)">{Object.values(g.edges).filter((e) => e.type === t).length}</span>
                </label>
              );
            })}
          </div>
          <p className="text-[10px] leading-snug text-(--text-3)">Arrows follow the stored direction. Unchecked relationship types are also left out of the next expansion.</p>
    </>
  );
  const inspector = (
          <Inspector
            node={selNode} edge={selEdge} nodes={g.nodes} path={g.path} pathFrom={pathFrom} loaded={selNode ? g.loaded[selNode.key] : undefined}
            onExpand={(k) => void expandNode(k)} onCollapse={(k) => { commit(snap()); setG((c) => collapse(c, k)); }} onHide={(k) => { commit(snap()); setG((c) => hide(c, k)); setSel(null); }}
            onSetPathStart={(k) => setPathFrom(k)} onFindPath={(k) => void findPath(k)} onSelectNode={selectNode} onSelectEdge={(k) => setSel({ kind: "edge", key: k })}
            onClearPath={() => setG((c) => ({ ...c, path: null }))} onClear={() => setSel(null)}
          />
  );
  const leftInline = !layout.leftDrawer && !layout.leftCollapsed;
  const inspInline = !layout.inspectorDrawer && !layout.inspectorCollapsed;
  const columns = [leftInline ? `${LEFT_WIDTH}px` : `${RAIL_WIDTH}px`, "minmax(0,1fr)", inspInline ? `${layout.inspectorWidth}px` : `${RAIL_WIDTH * 0.75}px`].join(" ");
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX; const startW = layout.inspectorWidth;
    const move = (m: PointerEvent) => layout.setInspectorWidth(startW + (startX - m.clientX));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const resizeKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); layout.setInspectorWidth(layout.inspectorWidth + 16); }
    if (e.key === "ArrowRight") { e.preventDefault(); layout.setInspectorWidth(layout.inspectorWidth - 16); }
  };
  return (
    <div className="fl-dark flex h-full min-h-0 flex-col" data-testid="explorer">
      <div className="flex flex-wrap items-center gap-2 border-b border-(--border) px-3 py-2">
        <div className="relative w-72 max-w-full">
          <Search size={14} className="pointer-events-none absolute left-2 top-2.5 text-(--text-3)" aria-hidden />
          <input ref={searchRef} aria-label="Search entities" data-testid="x-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search NDC, product, labeler, DUNS, FEI, set ID…  ( / )" className="fl-input w-full pl-7" />
          {query.trim().length >= 2 ? (
            <div className="fl-pop absolute left-0 top-9 z-30 max-h-[60vh] w-[26rem] overflow-y-auto" data-testid="x-results" role="listbox">
              {searching && !results ? <p className="p-3 text-xs text-(--text-3)">Searching the packaged store…</p> : null}
              {results && results.hits.length === 0 ? <p className="p-3 text-xs text-(--text-3)">No entity matches “{results.query}”. Search covers establishment name, address, DUNS and FEI; organization name and DUNS; product name and NDC prefix; set ID and label version ID.</p> : null}
              {results?.hits.map((h) => {
                const s = NODE_STYLE[h.node.label];
                return (
                  <button key={h.node.key} type="button" role="option" aria-selected={false} data-testid="x-result" onClick={() => void open(h.node)} className="fl-row flex w-full items-center gap-2 px-3 py-2 text-left">
                    <s.icon size={16} color={s.color} aria-hidden />
                    <span className="min-w-0 flex-1"><span className="block truncate text-xs text-(--text-1)" data-stored-value>{h.node.title}</span><span className="block truncate text-[10px] text-(--text-3)">{s.name} · {h.node.subtitle} · matched {h.matchedOn}</span></span>
                  </button>
                );
              })}
              {results?.truncated ? <FixedStatement id="FS-29" className="border-t border-(--border) p-2 text-[10px] text-(--caution)" /> : null}
            </div>
          ) : null}
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Layout">
          {LAYOUTS.map((l) => <button key={l.id} type="button" aria-pressed={g.layout === l.id} onClick={() => changeLayout(l.id)} className="fl-btn" data-active={g.layout === l.id}>{l.label}</button>)}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className="fl-btn" onClick={() => setFitToken((n) => n + 1)} title="Fit graph to view"><Maximize2 size={13} /> Fit</button>
          <button type="button" className="fl-btn" disabled={!selNode} onClick={() => selNode && setCenter({ key: selNode.key, n: Date.now() })} title="Center selected node"><Crosshair size={13} /> Center</button>
          <button type="button" className="fl-btn" disabled={!selNode} aria-pressed={focusMode} data-active={focusMode} onClick={() => setFocusMode((v) => !v)} title="Show only the selected node and its visible neighbours">{focusMode ? <Minimize2 size={13} /> : <Expand size={13} />} Focus</button>
          <button type="button" className="fl-btn" disabled={history.length === 0} onClick={back} data-testid="x-back"><ArrowLeft size={13} /> Back</button>
          <button type="button" className="fl-btn" disabled={nodesAll.length === 0} onClick={reset} data-testid="x-reset"><RotateCcw size={13} /> Reset</button>
        </div>
        <div className="relative ml-auto w-48">
          <input aria-label="Find in visible graph" data-testid="x-find" value={inGraph} onChange={(e) => setInGraph(e.target.value)} placeholder="Find in graph…" className="fl-input w-full" />
          {inGraphHits.length > 0 ? (
            <div className="fl-pop absolute right-0 top-9 z-30 w-72" data-testid="x-find-results">
              {inGraphHits.map((n) => <button key={n.key} type="button" className="fl-row block w-full truncate px-3 py-1.5 text-left text-xs" onClick={() => { selectNode(n.key); setCenter({ key: n.key, n: Date.now() }); setInGraph(""); }}>{n.title} <span className="text-(--text-3)">· {NODE_STYLE[n.label].name}</span></button>)}
            </div>
          ) : null}
        </div>
      </div>
      {error ? (
        <div role="alert" data-testid="x-error" className="flex items-center justify-between gap-3 border-b border-(--danger)/30 bg-(--danger-bg) px-3 py-1.5 text-xs text-(--danger-text)">
          <span>{error}</span><button type="button" className="fl-btn" onClick={() => setError(null)}><X size={12} /> Dismiss</button>
        </div>
      ) : null}
      <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: columns }} data-testid="x-grid" data-left={leftInline ? "open" : layout.leftDrawer ? "drawer" : "rail"} data-inspector={inspInline ? "open" : layout.inspectorDrawer ? "drawer" : "rail"}>
        {leftInline ? (
          <aside className="overflow-y-auto border-r border-(--border) p-3" aria-label="Filters and legend" data-testid="x-left">
            <div className="mb-2 flex justify-end"><IconButton label="Collapse filters panel" icon={<PanelLeftClose size={14} />} size="sm" data-testid="x-left-collapse" onClick={() => layout.setLeftCollapsed(true)} /></div>
            {filters}
          </aside>
        ) : (
          <aside className="flex flex-col items-center border-r border-(--border) py-2" aria-label="Filters and legend (collapsed)" data-testid="x-left-rail">
            <IconButton label={layout.leftDrawer ? "Open filters drawer" : "Expand filters panel"} icon={<PanelLeftOpen size={14} />} size="sm" data-testid="x-left-expand" onClick={() => (layout.leftDrawer ? setDrawer("left") : layout.setLeftCollapsed(false))} />
          </aside>
        )}
        <section className="relative min-h-0 min-w-0" aria-label="Graph workspace">
          {nodesAll.length === 0 ? (
            <div className="flex h-full items-center justify-center p-6" data-testid="x-empty">
              <div className="max-w-md text-center">
                <h2 className="text-lg font-semibold text-(--text-1)">See the factory behind the label</h2>
                <p className="mt-2 text-sm text-(--text-3)">Search for a product, labeler, establishment, DUNS, FEI, NDC or set ID. The graph opens around that entity and grows only when you expand it. Nothing is loaded in advance.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">{PRESETS.map((p) => <button key={p.q} type="button" className="fl-btn" onClick={() => { setQuery(p.q); searchRef.current?.focus(); }}>{p.label}</button>)}</div>
              </div>
            </div>
          ) : (
            <ReactFlowProvider>
              <ExploreCanvas
                nodes={shownNodes} edges={shownEdges} positions={g.positions} selectedNode={selectedKey} selectedEdge={sel?.kind === "edge" ? sel.key : null} hovered={hover}
                pathNodes={pathNodes} pathEdges={pathEdges} more={moreFor(g)} fitToken={fitToken} centerToken={center}
                onNode={selectNode} onEdge={(k) => setSel({ kind: "edge", key: k })} onClear={() => setSel(null)} onHover={setHover} onExpand={(k) => void expandNode(k)}
              />
            </ReactFlowProvider>
          )}
          {nodesAll.length > 0 ? (
            <div className="pointer-events-none absolute left-3 top-3 flex max-w-[70%] flex-col gap-1" data-testid="x-status">
              <span className="pointer-events-auto w-fit rounded border border-(--border) bg-(--surface-0)/90 px-2 py-1 text-[11px] text-(--text-2)">{shownNodes.length} nodes · {shownEdges.length} relationships shown{hiddenCount > 0 ? ` · ${hiddenCount} hidden by type filter` : ""}{neighbourhood ? " · focus mode" : ""}</span>
              {partial.length > 0 ? <FixedStatement id="FS-17" as="div" values={{ nodes: partial.length, relationships: partial.reduce((a, v) => a + v.total - v.loaded, 0) }} className="pointer-events-auto w-fit rounded border border-(--caution)/30 bg-(--caution-bg)/95 px-2 py-1 text-[11px] text-(--caution)" testId="x-partial" /> : null}
              {busy ? <span className="pointer-events-auto w-fit rounded border border-(--border) bg-(--surface-0)/90 px-2 py-1 text-[11px] text-(--accent)" role="status">{busy}…</span> : null}
              {pathFrom ? <span className="pointer-events-auto flex w-fit items-center gap-2 rounded border border-(--caution)/30 bg-(--caution-bg)/95 px-2 py-1 text-[11px] text-(--caution)" data-testid="x-path-banner">Path start: {g.nodes[pathFrom]?.title ?? pathFrom}. Select another entity, then “Find path”.<button type="button" className="underline" onClick={() => setPathFrom(null)}>Cancel</button></span> : null}
            </div>
          ) : null}
        </section>
        {inspInline ? (
          <aside className="relative min-h-0 overflow-y-auto border-l border-(--border)" aria-label="Inspector" data-testid="x-inspector">
            <div role="separator" aria-orientation="vertical" aria-label="Resize inspector" aria-valuemin={INSPECTOR_MIN} aria-valuemax={INSPECTOR_MAX} aria-valuenow={layout.inspectorWidth} tabIndex={0} data-testid="x-inspector-resize" className="absolute inset-y-0 left-0 z-10 w-1 cursor-col-resize hover:bg-(--accent)" onPointerDown={startResize} onKeyDown={resizeKey} />
            <div className="flex justify-end px-2 pt-1"><IconButton label="Collapse inspector" icon={<PanelRightClose size={14} />} size="sm" data-testid="x-inspector-collapse" onClick={() => layout.setInspectorCollapsed(true)} /></div>
            {inspector}
          </aside>
        ) : (
          <aside className="flex flex-col items-center border-l border-(--border) py-2" aria-label="Inspector (collapsed)" data-testid="x-inspector-rail">
            <IconButton label={layout.inspectorDrawer ? "Open inspector drawer" : "Expand inspector"} icon={<PanelRightOpen size={14} />} size="sm" data-testid="x-inspector-expand" onClick={() => (layout.inspectorDrawer ? setDrawer("inspector") : layout.setInspectorCollapsed(false))} />
          </aside>
        )}
      </div>
      <Drawer open={drawer === "left" && layout.leftDrawer} onOpenChange={(o) => setDrawer(o ? "left" : null)}>
        <DrawerContent title="Filters and legend" side="left"><div className="fl-dark" data-testid="x-left-drawer">{filters}</div></DrawerContent>
      </Drawer>
      <Drawer open={drawer === "inspector" && layout.inspectorDrawer} onOpenChange={(o) => setDrawer(o ? "inspector" : null)}>
        <DrawerContent title="Inspector" side="right"><div className="fl-dark" data-testid="x-inspector-drawer">{inspector}</div></DrawerContent>
      </Drawer>
      <div className="sr-only" aria-live="polite">{busy ?? ""}</div>
    </div>
  );
}
