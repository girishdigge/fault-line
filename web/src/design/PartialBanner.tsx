import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { FixedStatement } from "./FixedStatement";
/** Partial-graph banner: caution style, renders FS-17 with the counts filled in (DS-R8.2). */
export function PartialBanner({ nodes, relationships, className }: { nodes: number; relationships: number; className?: string }) {
  return (
    <div role="status" data-tone="caution" className={cn("ds-banner", className)}>
      <TriangleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
      <FixedStatement id="FS-17" values={{ nodes, relationships }} as="div" className="ds-banner-body" />
    </div>
  );
}
