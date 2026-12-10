// Group node (DS-D§5.1, DS-R5.4): a bucket of not-yet-drawn neighbours. Dashed outline, "GROUP", stack icon, no solid accent stripe.
import { Layers } from "lucide-react";
import { memo } from "react";
import type { Node, NodeProps } from "@xyflow/react";
import type { SummaryBucket } from "../../../../../shared/explore/neighbourhood";
import { FONT } from "../lod";
import { groupText } from "./content";
import { Frame, useLod, useRenderCount } from "./Frame";
export interface GroupData extends Record<string, unknown> {
  groupKey: string; bucket: SummaryBucket; /** unique members loaded so far */ loaded: number;
  dim: boolean; selected: boolean; hover: boolean; onPath: boolean;
}
export type GroupFlowNode = Node<GroupData, "group">;
const HUE = "var(--text-3)";
export const GroupNode = memo(function GroupNode({ id, data }: NodeProps<GroupFlowNode>) {
  const lod = useLod();
  useRenderCount(id);
  const t = groupText(data.bucket, data.loaded);
  return (
    <Frame lod={lod} id={id} testid="x-group" color={HUE} dashed selected={data.selected} hover={data.hover} onPath={data.onPath} dim={data.dim} attrs={{ "data-key": data.groupKey, "data-label": "Group" }} label={t.title}>
      {lod === "card" ? (
        <>
          <Layers size={18} aria-hidden className="shrink-0 text-(--text-3)" />
          <span className="min-w-0 flex-1" style={{ lineHeight: 1.1 }}>
            <span className="block truncate font-semibold uppercase tracking-wider text-(--text-3)" style={{ fontSize: FONT.type }} data-text="type">{t.typeLabel}</span>
            <span className="block truncate font-medium text-(--text-1)" style={{ fontSize: FONT.title }} title={t.title} data-text="title">{t.title}</span>
            <span className="block truncate text-(--text-3)" style={{ fontSize: FONT.id }} title={`${t.subtitle} · ${t.loaded}`} data-text="id">{t.subtitle}</span>
          </span>
          <span className="shrink-0 rounded border border-dashed border-(--border-interactive) px-1 font-semibold text-(--text-2)" style={{ fontSize: FONT.badge }} data-text="badge" title={t.loaded}>{data.loaded}/{data.bucket.count}</span>
        </>
      ) : lod === "pill" ? (
        <span className="min-w-0 flex-1 truncate font-medium text-(--text-1)" style={{ fontSize: FONT.pillTitle, lineHeight: 1.2 }} title={t.title} data-text="title">{t.title}</span>
      ) : (
        <span aria-hidden className="w-full border-t-2 border-dashed border-(--border-interactive)" />
      )}
    </Frame>
  );
});
