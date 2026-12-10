import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  /** Selected state (toggle buttons); also set as aria-pressed. */
  selected?: boolean;
}
export function Button({ variant = "secondary", size = "md", selected, className, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} data-variant={variant} data-size={size} {...(selected !== undefined ? { "aria-pressed": selected } : {})} className={cn("ds-btn", className)} {...props} />
  );
}
