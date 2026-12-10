import { lazy, Suspense, useSyncExternalStore } from "react";
import { AppShell } from "./AppShell";
// Dev-only component sheet at #/design. The condition is statically false in production, so the import is removed.
const DesignSheet = import.meta.env.DEV ? lazy(() => import("./DesignSheet")) : null;
const subscribeHash = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };
export function App() {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  if (DesignSheet && hash === "#/design") return <Suspense fallback={null}><DesignSheet /></Suspense>;
  return <AppShell />;
}
