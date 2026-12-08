import { MotionConfig } from "motion/react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { Toaster } from "sonner";
import { CenterPane, LeftPane, RightPane } from "./Panes";
import { useHealth } from "./hooks";

function Header() {
  const health = useHealth();
  const h = health.data;
  return (
    <header className="flex items-center justify-between gap-4 border-b border-border px-3 py-2">
      <h1 className="text-base font-semibold">Fault Line</h1>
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

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col" data-testid="shell">
        <Header />
        <main className="min-h-0 flex-1">
          <Group orientation="horizontal" id="fault-line-layout">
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
          </Group>
        </main>
        <Toaster position="bottom-right" />
      </div>
    </MotionConfig>
  );
}
