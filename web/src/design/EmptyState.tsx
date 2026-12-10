import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  /** Why the region is empty. */
  description?: string;
  /** What to do next. */
  actions?: ReactNode;
  className?: string;
}
export function EmptyState({ icon, title, description, actions, className }: EmptyStateProps) {
  return (
    <div className={cn("ds-empty", className)}>
      {icon ? <span aria-hidden="true" className="text-(--text-3)">{icon}</span> : null}
      <h3 className="ds-empty-title">{title}</h3>
      {description ? <p className="ds-empty-desc">{description}</p> : null}
      {actions ? <div className="mt-2 flex gap-2">{actions}</div> : null}
    </div>
  );
}
