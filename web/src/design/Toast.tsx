import { Toaster as Sonner, toast } from "sonner";
import type { CSSProperties } from "react";
export { toast };
const STYLE = {
  "--normal-bg": "var(--surface-2)",
  "--normal-text": "var(--text-1)",
  "--normal-border": "var(--border-strong)",
  "--success-bg": "var(--accent-bg)",
  "--success-text": "var(--accent)",
  "--success-border": "var(--accent)",
  "--error-bg": "var(--danger-bg)",
  "--error-text": "var(--danger-text)",
  "--error-border": "var(--danger)",
} as CSSProperties;
/** Token-themed sonner host. Toasts stay on sonner (DS-D§3). */
export function DsToaster() {
  return <Sonner theme="dark" position="bottom-right" style={STYLE} toastOptions={{ className: "ds-toast" }} />;
}
