import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
/** Callers must supply an accessible name (aria-label or an associated label). */
export function TextInput({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn("ds-input", className)} {...props} />;
}
export function SearchInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className="ds-field">
      <Search aria-hidden="true" size={14} />
      <input type="search" className={cn("ds-input", className)} {...props} />
    </span>
  );
}
