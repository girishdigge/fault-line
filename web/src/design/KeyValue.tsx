import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
export function KeyValue({ items, className }: { items: ReadonlyArray<{ k: string; v: ReactNode }>; className?: string }) {
  return (
    <dl className={cn("ds-kv", className)}>
      {items.map((i) => (
        <div key={i.k} className="contents">
          <dt>{i.k}</dt>
          <dd>{i.v}</dd>
        </div>
      ))}
    </dl>
  );
}
