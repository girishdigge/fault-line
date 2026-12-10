import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import type { ButtonVariant } from "./Button";
export interface IconButtonProps extends Omit<ComponentProps<"button">, "aria-label" | "children"> {
  /** Accessible name; required because the control shows only an icon (DS-R10). */
  label: string;
  icon: React.ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  selected?: boolean;
}
export function IconButton({ label, icon, variant = "ghost", size = "md", selected, className, type = "button", ...props }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} data-variant={variant} data-size={size} {...(selected !== undefined ? { "aria-pressed": selected } : {})} className={cn("ds-btn ds-iconbtn", className)} {...props}>
      <span aria-hidden="true" className="inline-flex">{icon}</span>
    </button>
  );
}
