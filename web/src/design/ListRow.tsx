import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
interface Common {
  title: ReactNode;
  /** Second line. */
  meta?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  className?: string;
}
export type ListRowProps = Common & (
  | ({ href: string } & Omit<ComponentProps<"a">, "title" | "className" | "children">)
  | ({ href?: undefined } & Omit<ComponentProps<"button">, "title" | "className" | "children">)
);
/**
 * Two-line list item: a grid with no fixed height, so the row grows with its content. It is a native button or link and is
 * deliberately not built from Button (baseline audit F-04).
 */
export function ListRow({ title, meta, trailing, selected, className, ...rest }: ListRowProps) {
  const body = (
    <>
      <span className="ds-row-title">{title}</span>
      {meta ? <span className="ds-row-meta">{meta}</span> : null}
      {trailing ? <span className="ds-row-trailing">{trailing}</span> : null}
    </>
  );
  const common = { className: cn("ds-row", className), "data-selected": selected ? "true" : undefined, ...(selected !== undefined ? { "aria-current": selected ? ("true" as const) : undefined } : {}) };
  if ("href" in rest && rest.href !== undefined) {
    const { href, ...a } = rest as ComponentProps<"a"> & { href: string };
    return <a href={href} {...common} {...a}>{body}</a>;
  }
  const { type = "button", ...b } = rest as ComponentProps<"button">;
  return <button type={type} {...common} {...b}>{body}</button>;
}
