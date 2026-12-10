import { MotionConfig } from "motion/react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { Toaster } from "sonner";
import { ConcentrationView } from "../explore/ConcentrationView";
import { ExplorerView } from "../explore/ExplorerView";
import { TemporalView } from "../explore/TemporalView";
import { CenterPane, LeftPane, RightPane } from "./Panes";
import { useHealth } from "./hooks";

type View = "guided" | "explorer" | "concentration" | "temporal";
const TABS: { id: View; label: string }[] = [
  { id: "guided", label: "Guided investigation" },
  { id: "explorer", label: "Network explorer" },
  { id: "concentration", label: "Site concentration" },
  { id: "temporal", label: "Label versions" },
];
function Header({ view, setView }: { view: View; setView: (v: View) => void }) {
  const health = useHealth();
  const h = health.data;
  return (
    <header className="flex items-center justify-between gap-4 border-b border-border px-3 py-2">
      <h1 className="text-base font-semibold">Fault Line</h1>
      <nav aria-label="Workspace views" className="flex gap-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={view === t.id} data-testid={`tab-${t.id}`} onClick={() => setView(t.id)} className={`rounded px-2 py-1 text-xs ${view === t.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{t.label}</button>
        ))}
      </nav>
      <p className="truncate text-xs text-muted-foreground" data-testid="health">
        {health.isError
          ? "Server unavailable"
          : h
            ? `Store ${h.store.sha256.slice(0, 8)}… · ${h.store.nodes.toLocaleString("en-US")} nodes · ${h.store.relationships.toLocaleString("en-US")} relationships · Relate ${h.relate} · AI ${h.ai.status} (${h.ai.model})`
            : "Checking server…"}
      </p>
    </header>
  );
}

function Shell() {
  const [view, setView] = useState<View>("guided");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openInExplorer = (key: string) => { setOpenKey(key); setView("explorer"); };
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col" data-testid="shell">
        <Header view={view} setView={setView} />
        <main className="min-h-0 flex-1">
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
        </main>
        <Toaster position="bottom-right" />
      </div>
    </MotionConfig>
  );
}

// Dev-only component sheet at #/design. The condition is statically false in production, so the import is removed.
const DesignSheet = import.meta.env.DEV ? lazy(() => import("./DesignSheet")) : null;
const subscribeHash = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };
export function App() {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  if (DesignSheet && hash === "#/design") return <Suspense fallback={null}><DesignSheet /></Suspense>;
  return <Shell />;
}
