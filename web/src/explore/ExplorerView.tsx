// Network Explorer: search, progressive expansion, filters, layouts, path tracing, history. All data via /api/explore.
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowLeft, ArrowRight, Crosshair, Expand, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ENTITY_LABELS, RELATIONSHIP_TYPES, type EntityLabel, type ExploreEdge, type ExploreNode, type RelationshipType } from "../../../shared/explore";
import { Drawer, DrawerContent, IconButton } from "../design";
import { INSPECTOR_MAX, INSPECTOR_MIN, LEFT_WIDTH, RAIL_WIDTH, useLayout } from "../app/layout";
import { ExploreCanvas } from "./ExploreCanvas";
import { SearchBox } from "./panels/SearchBox";
import { FixedStatement } from "./FixedStatement";
import { Inspector } from "./Inspector";
import type { LayoutMode } from "./layout";
import { createClient, type Outcome } from "./data/client";
import { groupDrawn, isRefusal, refusalMessage } from "./state/budget";
import { canRedo, canUndo, createHistory, push, redo, undo, type History } from "./state/history";
import { addExpansion, collapse, emptyModel, EXPAND_SIG, expansionOffset, groupKey, hide, moreFor, open as openModel, relayout, setPath, type ActionResult, type GraphModel } from "./state/model";
import { createSelectionStore } from "./state/selection";
import { CATEGORY_STYLE, edgeCategory, NODE_STYLE } from "./visual";
const LAYOUTS: { id: LayoutMode; label: string }[] = [{ id: "radial", label: "Radial" }, { id: "lr", label: "Left to right" }, { id: "tb", label: "Top to bottom" }, { id: "force", label: "Force" }];
/** Presets resolve to stored keys (NX-R1.7); none sends free text. n898 is the establishment with DUNS 059140764 (F-01). */
const PRESETS = [{ label: "North Cove establishment", key: "n898" }, { label: "Fenwal, Inc.", key: "n47" }, { label: "Docetaxel product", key: "n7431" }];
const msg = (e: unknown) => (e instanceof Error ? e.message : "request failed");
export function ExplorerView({ openKey, onOpened, active }: { openKey: string | null; onOpened: () => void; active: boolean }) {
  const [hist, setHist] = useState<History<GraphModel>>(() => createHistory(emptyModel()));
  const histRef = useRef(hist);
  const [selStore] = useState(createSelectionStore);
  const { selected: sel, hovered: hover } = useSyncExternalStore(selStore.subscribe, selStore.getSnapshot);
  const [client] = useState(() => createClient());
  const [hiddenTypes, setHiddenTypes] = useState<Set<EntityLabel>>(new Set());
  const [hiddenRels, setHiddenRels] = useState<Set<RelationshipType>>(new Set());
  const [pathFrom, setPathFrom] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [center, setCenter] = useState<{ key: string; n: number } | null>(null);
  const [inGraph, setInGraph] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const layout = useLayout();
  const [drawer, setDrawer] = useState<"left" | "inspector" | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const g = hist.present.model;
  const setSel = selStore.select;
  const setHover = selStore.hover;
  /** Applies a pure action to the latest model. A Refusal leaves the model and history untouched and is reported. */
  const commit = useCallback((label: string, action: (m: GraphModel) => ActionResult): boolean => {
    const r = action(histRef.current.present.model);
    if (isRefusal(r)) { setError(refusalMessage(r)); return false; }
    const next = push(histRef.current, label, r);
    histRef.current = next;
    setHist(next);
    return true;
  }, []);
  const allowedRels = useMemo(() => (hiddenRels.size === 0 ? [] : RELATIONSHIP_TYPES.filter((t) => !hiddenRels.has(t))), [hiddenRels]);
  /** Runs a channel request. A superseded request resolves as stale and changes nothing, not even the busy label. */
  const run = async <T,>(label: string, req: Promise<Outcome<T>>, apply: (v: T) => void): Promise<void> => {
    setBusy(label); setError(null);
    try {
      const o = await req;
      if (!o.ok) return;
      apply(o.value);
    } catch (e) { setError(msg(e)); }
    setBusy(null);
  };
  const open = useCallback(async (node: ExploreNode) => {
    setPathFrom(null);
    await run("Opening network", client.expand(node.key, { rels: allowedRels }), (first) => {
      const lay = histRef.current.present.model.layout;
      const ok = commit(`Open ${first.center.title}`, () => {
        const r = addExpansion(openModel(first.center, first.provenance, lay, "search"), first);
        return isRefusal(r) ? r : relayout(r, lay, first.center.key);
      });
      if (!ok) return;
      setSel({ kind: "node", key: node.key });
      setFitToken((n) => n + 1);
    });
  }, [allowedRels, commit, client]);
  /** Opens a stored entity by its key: presets, deep links and hand-offs. Never sends free text. */
  const openStored = useCallback(async (key: string) => {
    setBusy("Opening network");
    try { const o = await client.open(key); if (o.ok) await open(o.value); else setBusy(null); } catch (e) { setError(msg(e)); setBusy(null); }
  }, [client, open]);
  useEffect(() => {
    if (!openKey) return;
    onOpened();
    void openStored(openKey);
  }, [openKey]);
  const expandNode = async (key: string) => {
    const offset = expansionOffset(histRef.current.present.model, key);
    await run("Expanding", client.expand(key, { rels: allowedRels, offset }), (r) => { commit("Expand", (m) => addExpansion(m, r)); });
  };
  const findPath = async (to: string) => {
    if (!pathFrom) return;
    await run("Searching for evidence path", client.findPath(pathFrom, to), (r) => {
      if (commit("Find path", (m) => setPath(m, r)) && r.found) { setSel({ kind: "node", key: to }); setFitToken((n) => n + 1); }
    });
  };
  const back = () => { const h = undo(histRef.current); histRef.current = h; setHist(h); setPathFrom(null); setFitToken((n) => n + 1); };
  const forward = () => { const h = redo(histRef.current); histRef.current = h; setHist(h); setPathFrom(null); setFitToken((n) => n + 1); };
  const reset = () => { commit("Reset", (m) => emptyModel(m.layout)); setSel(null); setPathFrom(null); setHiddenTypes(new Set()); setHiddenRels(new Set()); setError(null); };
  const changeLayout = (m: LayoutMode) => { commit(`Layout ${m}`, (cur) => relayout(cur, m, sel?.kind === "node" ? sel.key : cur.focus)); setFitToken((n) => n + 1); };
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
  }, [active, setSel, setHover]);
  // Visible graph = drawn stored elements with the type and relationship filters applied client-side.
  const nodesAll = [...g.nodes.values()].map((r) => r.node).filter((n) => !g.hidden.has(n.key));
  const edgesAll = [...g.edges.values()].map((r) => r.edge);
  const nodeRecord = Object.fromEntries([...g.nodes].map(([k, r]) => [k, r.node]));
  const visibleNodes = nodesAll.filter((n) => !hiddenTypes.has(n.label));
  const vset = new Set(visibleNodes.map((n) => n.key));
  const visibleEdges = edgesAll.filter((e) => !hiddenRels.has(e.type) && vset.has(e.source) && vset.has(e.target));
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
  const relsPresent = RELATIONSHIP_TYPES.filter((t) => edgesAll.some((e) => e.type === t));
  const partial = [...g.groups.values()].filter((gr) => groupDrawn(g, gr));
  const hiddenCount = nodesAll.length - visibleNodes.length;
  const pathNodes = new Set(g.path?.found ? g.path.nodes.map((n) => n.key) : []);
  const pathEdges = new Set(g.path?.found ? g.path.edges.map((e) => e.key) : []);
  const inGraphHits = inGraph.trim().length >= 2 ? shownNodes.filter((n) => `${n.title} ${n.subtitle}`.toLowerCase().includes(inGraph.trim().toLowerCase())).slice(0, 8) : [];
  const selNode: ExploreNode | null = selectedKey ? (g.nodes.get(selectedKey)?.node ?? null) : null;
  const selEdge: ExploreEdge | null = sel?.kind === "edge" ? (g.edges.get(sel.key)?.edge ?? null) : null;
  const selectNode = (key: string) => setSel({ kind: "node", key });
  const selGroup = selNode ? g.groups.get(groupKey(selNode.key, EXPAND_SIG)) : undefined;
  const filters = (
    <>
          <h2 className="fl-h">Investigation presets</h2>
          <div className="mb-4 flex flex-col gap-1">{PRESETS.map((p) => <button key={p.key} type="button" className="fl-btn justify-start" data-testid="x-preset" onClick={() => void openStored(p.key)}>{p.label}</button>)}</div>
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
                  <span className="ml-auto text-(--text-3)">{edgesAll.filter((e) => e.type === t).length}</span>
                </label>
              );
            })}
          </div>
          <p className="text-[10px] leading-snug text-(--text-3)">Arrows follow the stored direction. Unchecked relationship types are also left out of the next expansion.</p>
    </>
  );
  const inspector = (
          <Inspector
            node={selNode} edge={selEdge} nodes={nodeRecord} path={g.path} pathFrom={pathFrom} loaded={selGroup ? { loaded: selGroup.nextOffset, total: selGroup.bucket.count } : undefined}
            onExpand={(k) => void expandNode(k)} onCollapse={(k) => { commit("Collapse", (m) => collapse(m, k)); }} onHide={(k) => { commit("Hide", (m) => hide(m, k)); setSel(null); }}
            onSetPathStart={(k) => setPathFrom(k)} onFindPath={(k) => void findPath(k)} onSelectNode={selectNode} onSelectEdge={(k) => setSel({ kind: "edge", key: k })}
            onClearPath={() => { commit("Clear path", (m) => setPath(m, null)); }} onClear={() => setSel(null)}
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
        <SearchBox client={client} onOpen={(n) => void open(n)} inputRef={searchRef} />
        <div className="flex items-center gap-1" role="group" aria-label="Layout">
          {LAYOUTS.map((l) => <button key={l.id} type="button" aria-pressed={g.layout === l.id} onClick={() => changeLayout(l.id)} className="fl-btn" data-active={g.layout === l.id}>{l.label}</button>)}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className="fl-btn" onClick={() => setFitToken((n) => n + 1)} title="Fit graph to view"><Maximize2 size={13} /> Fit</button>
          <button type="button" className="fl-btn" disabled={!selNode} onClick={() => selNode && setCenter({ key: selNode.key, n: Date.now() })} title="Center selected node"><Crosshair size={13} /> Center</button>
          <button type="button" className="fl-btn" disabled={!selNode} aria-pressed={focusMode} data-active={focusMode} onClick={() => setFocusMode((v) => !v)} title="Show only the selected node and its visible neighbours">{focusMode ? <Minimize2 size={13} /> : <Expand size={13} />} Focus</button>
          <button type="button" className="fl-btn" disabled={!canUndo(hist)} onClick={back} data-testid="x-back"><ArrowLeft size={13} /> Back</button>
          <button type="button" className="fl-btn" disabled={!canRedo(hist)} onClick={forward} data-testid="x-forward"><ArrowRight size={13} /> Forward</button>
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
                <div className="mt-4 flex flex-wrap justify-center gap-2">{PRESETS.map((p) => <button key={p.key} type="button" className="fl-btn" data-testid="x-preset" onClick={() => void openStored(p.key)}>{p.label}</button>)}</div>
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
              {partial.length > 0 ? <FixedStatement id="FS-17" as="div" values={{ nodes: partial.length, relationships: partial.reduce((a, v) => a + v.bucket.count - v.nextOffset, 0) }} className="pointer-events-auto w-fit rounded border border-(--caution)/30 bg-(--caution-bg)/95 px-2 py-1 text-[11px] text-(--caution)" testId="x-partial" /> : null}
              {busy ? <span className="pointer-events-auto w-fit rounded border border-(--border) bg-(--surface-0)/90 px-2 py-1 text-[11px] text-(--accent)" role="status">{busy}…</span> : null}
              {pathFrom ? <span className="pointer-events-auto flex w-fit items-center gap-2 rounded border border-(--caution)/30 bg-(--caution-bg)/95 px-2 py-1 text-[11px] text-(--caution)" data-testid="x-path-banner">Path start: {g.nodes.get(pathFrom)?.node.title ?? pathFrom}. Select another entity, then “Find path”.<button type="button" className="underline" onClick={() => setPathFrom(null)}>Cancel</button></span> : null}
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
