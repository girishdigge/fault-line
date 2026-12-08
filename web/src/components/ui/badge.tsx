import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 text-xs font-medium", className)} {...props} />;
}
