import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
/** Native select, styled. Callers must supply an accessible name. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className="ds-field">
      <select className={cn("ds-input", className)} {...props}>{children}</select>
      <ChevronDown aria-hidden="true" size={14} />
    </span>
  );
}
