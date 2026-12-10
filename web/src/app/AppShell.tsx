// App shell (DS-R4.1, DS-D§4): header with view tabs, store status and help, plus the persistent panel layout provider.
import { MotionConfig } from "motion/react";
import { CircleHelp, RotateCcw } from "lucide-react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Toaster } from "sonner";
import { Button, Dialog, DialogContent, DialogTrigger, IconButton } from "../design";
import { ConcentrationView } from "../explore/ConcentrationView";
import { ExplorerView } from "../explore/ExplorerView";
import { TemporalView } from "../explore/TemporalView";
import { useHealth } from "./hooks";
import { LayoutContext, useLayout, readLayout, resolveLayout, clampInspector, writeLayout, type LayoutApi, type StoredLayout } from "./layout";
import { CenterPane, LeftPane, RightPane } from "./Panes";

type View = "guided" | "explorer" | "concentration" | "temporal";
const TABS: { id: View; label: string }[] = [
  { id: "guided", label: "Guided investigation" },
  { id: "explorer", label: "Network explorer" },
  { id: "concentration", label: "Site concentration" },
  { id: "temporal", label: "Label versions" },
];

function useViewportWidth(): number {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

function LayoutProvider({ children }: { children: React.ReactNode }) {
  const [stored, setStored] = useState<StoredLayout>(() => readLayout());
  const vw = useViewportWidth();
  const update = useCallback((patch: StoredLayout) => setStored((cur) => { const next = { ...cur, ...patch }; writeLayout(next); return next; }), []);
  const api = useMemo<LayoutApi>(() => ({
    ...resolveLayout(stored, vw),
    setLeftCollapsed: (v) => update({ leftCollapsed: v }),
    setInspectorCollapsed: (v) => update({ inspectorCollapsed: v }),
    setInspectorWidth: (w) => update({ inspectorWidth: clampInspector(w) }),
    reset: () => { writeLayout({}); setStored({}); },
  }), [stored, vw, update]);
  return <LayoutContext.Provider value={api}>{children}</LayoutContext.Provider>;
}

function Header({ view, setView, onReset }: { view: View; setView: (v: View) => void; onReset: () => void }) {
  const health = useHealth();
  const h = health.data;
  return (
    <header className="flex items-center gap-3 border-b border-border px-3 py-2">
      <h1 className="shrink-0 text-base font-semibold">Fault Line</h1>
      <nav aria-label="Workspace views" className="flex shrink-0 gap-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={view === t.id} data-testid={`tab-${t.id}`} onClick={() => setView(t.id)} className={`rounded px-2 py-1 text-xs ${view === t.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{t.label}</button>
        ))}
      </nav>
      <p className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground" data-testid="health" title={h ? `Store sha256 ${h.store.sha256}` : undefined}>
        {health.isError
          ? "Server unavailable"
          : h
            ? `Store ${h.store.sha256.slice(0, 8)}… · ${h.store.nodes.toLocaleString("en-US")} nodes · ${h.store.relationships.toLocaleString("en-US")} relationships · Relate ${h.relate} · AI ${h.ai.status} (${h.ai.model})`
            : "Checking server…"}
      </p>
      <Button size="sm" variant="ghost" data-testid="reset-layout" onClick={onReset} title="Restore the default panel sizes and open/closed state"><RotateCcw size={13} aria-hidden /> Reset layout</Button>
      <Dialog>
        <DialogTrigger asChild><IconButton label="Help" icon={<CircleHelp size={16} />} size="sm" data-testid="help" /></DialogTrigger>
        <DialogContent title="Help" description="Fault Line reads a fixed, read-only snapshot of declared evidence.">
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
            <li><strong>Guided investigation</strong>: ask a question or run an example; every step is shown.</li>
            <li><strong>Network explorer</strong>: open an entity and expand its stored relationships.</li>
            <li><strong>Site concentration</strong>: declared products per establishment.</li>
            <li><strong>Label versions</strong>: stored versions of a label document.</li>
          </ul>
        </DialogContent>
      </Dialog>
    </header>
  );
}

function Views() {
  const [view, setView] = useState<View>("guided");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openInExplorer = (key: string) => { setOpenKey(key); setView("explorer"); };
  return (
    <ShellFrame view={view} setView={setView}>
      <div className={view === "explorer" ? "h-full" : "hidden"}><ExplorerView openKey={openKey} onOpened={() => setOpenKey(null)} active={view === "explorer"} /></div>
      {view === "concentration" ? <ConcentrationView onOpen={openInExplorer} /> : null}
      {view === "temporal" ? <TemporalView onOpen={openInExplorer} /> : null}
      {view === "guided" ? <Group orientation="horizontal" id="fault-line-layout">
        <Panel id="left" defaultSize="26%" minSize="18%">
          <LeftPane />
        </Panel>
        <Separator aria-label="Resize left and centre panes" className="w-1 outline-offset-0" />
        <Panel id="centre" defaultSize="40%" minSize="25%">
          <CenterPane />
        </Panel>
        <Separator aria-label="Resize centre and right panes" className="w-1 outline-offset-0" />
        <Panel id="right" defaultSize="34%" minSize="18%">
          <RightPane />
        </Panel>
      </Group> : null}
    </ShellFrame>
  );
}

function ShellFrame({ view, setView, children }: { view: View; setView: (v: View) => void; children: React.ReactNode }) {
  const layout = useLayout();
  return (
    <div className="flex h-full flex-col overflow-x-hidden" data-testid="shell">
      <Header view={view} setView={setView} onReset={layout.reset} />
      <main className="min-h-0 min-w-0 flex-1">{children}</main>
      <Toaster position="bottom-right" />
    </div>
  );
}

export function AppShell() {
  return (
    <MotionConfig reducedMotion="user">
      <LayoutProvider><Views /></LayoutProvider>
    </MotionConfig>
  );
}
