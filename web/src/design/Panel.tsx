import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
export interface PanelProps {
  title: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}
/** Titled region: a labelled section with a header row. */
export function Panel({ title, actions, children, className }: PanelProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("ds-panel", className)}>
      <header className="ds-panel-head">
        <h3 id={id} className="ds-panel-title">{title}</h3>
        {actions}
      </header>
      <div className="ds-panel-body">{children}</div>
    </section>
  );
}
/** Untitled-chrome variant: heading plus content, no border. */
export function Section({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={className}>
      <h3 id={id} className="ds-panel-title mb-2">{title}</h3>
      {children}
    </section>
  );
}
