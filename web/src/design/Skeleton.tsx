import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
/** One decorative placeholder block. Size it with utilities. */
export function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return <span aria-hidden="true" className={cn("ds-skeleton", className)} {...props} />;
}
/** A labelled loading region of 3 to 8 placeholder rows (DS-D§8). `label` names the query. */
export function SkeletonRows({ rows = 3, label = "Loading", className }: { rows?: number; label?: string; className?: string }) {
  const n = Math.min(8, Math.max(3, Math.round(rows)));
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col gap-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: n }, (_, i) => <Skeleton key={i} className={i % 2 ? "w-4/5" : "w-full"} />)}
    </div>
  );
}
