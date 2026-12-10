import type { ComponentProps, CSSProperties } from "react";
import { cn } from "@/lib/utils";
export type BadgeTone = "neutral" | "accent" | "caution" | "danger" | "category";
export interface BadgeProps extends ComponentProps<"span"> {
  tone?: BadgeTone;
  /** For tone "category": a token reference, for example "var(--ent-product)". Always pair with a text label. */
  hue?: string;
}
export function Badge({ tone = "neutral", hue, className, style, ...props }: BadgeProps) {
  const css = hue ? ({ "--badge-hue": hue, ...style } as CSSProperties) : style;
  return <span data-tone={tone} className={cn("ds-badge", className)} {...(css ? { style: css } : {})} {...props} />;
}
