import { lazy, Suspense, useSyncExternalStore } from "react";
import { AppShell } from "./AppShell";
// Dev-only component sheet at #/design and node gallery at #/design/nodes. The condition is statically false in production, so the import is removed.
const DesignSheet = import.meta.env.DEV ? lazy(() => import("./DesignSheet")) : null;
const NodeGallery = import.meta.env.DEV ? lazy(() => import("../explore/canvas/NodeGallery")) : null;
const subscribeHash = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };
export function App() {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  if (DesignSheet && hash === "#/design") return <Suspense fallback={null}><DesignSheet /></Suspense>;
  if (NodeGallery && hash === "#/design/nodes") return <Suspense fallback={null}><NodeGallery /></Suspense>;
  return <AppShell />;
}
