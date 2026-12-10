// Node for the 10 stored entity types (DS-D§5.1). The type decides icon, hue and text (content.ts); the level decides how much shows.
import { memo } from "react";
import type { Node, NodeProps } from "@xyflow/react";
import type { ExploreNode } from "../../../../../shared/explore";
import { NODE_STYLE } from "../../visual";
import { FONT } from "../lod";
import { cardText, type NodeContext } from "./content";
import { Frame, useLod, useRenderCount } from "./Frame";
export interface EntityData extends Record<string, unknown> {
  n: ExploreNode; dim: boolean; selected: boolean; hover: boolean; onPath: boolean; more: number | null; ctx?: NodeContext | undefined;
}
export type EntityFlowNode = Node<EntityData, "ent">;
export const EntityNode = memo(function EntityNode({ id, data }: NodeProps<EntityFlowNode>) {
  const lod = useLod();
  useRenderCount(id);
  const st = NODE_STYLE[data.n.label];
  const Icon = st.icon;
  const t = cardText(data.n, data.ctx);
  const attrs = { "data-key": data.n.key, "data-label": data.n.label };
  return (
    <Frame lod={lod} id={id} testid="x-node" color={st.color} selected={data.selected} hover={data.hover} onPath={data.onPath} dim={data.dim} attrs={attrs} label={t.title}>
      {lod === "card" ? (
        <>
          <Icon size={18} color={st.color} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1" style={{ lineHeight: 1.1 }}>
            <span className="block truncate font-semibold uppercase tracking-wider" style={{ color: st.color, fontSize: FONT.type }} data-text="type">{t.typeLabel}</span>
            <span className="block truncate font-medium text-(--text-1)" style={{ fontSize: FONT.title }} title={t.title} data-text="title" data-stored-value>{t.title}</span>
            <span className="block truncate text-(--text-3)" style={{ fontSize: FONT.id }} title={t.subtitle} data-text="id">{t.subtitle}</span>
          </span>
          {data.more !== null && data.more > 0 ? (
            <span title={`${data.more} more connected elements not shown`} data-text="badge" className="shrink-0 rounded bg-(--caution-bg) px-1 font-semibold text-(--caution)" style={{ fontSize: FONT.badge }}>+{data.more}</span>
          ) : null}
        </>
      ) : lod === "pill" ? (
        <span className="min-w-0 flex-1 truncate font-medium text-(--text-1)" style={{ fontSize: FONT.pillTitle, lineHeight: 1.2 }} title={t.title} data-text="title">{t.title}</span>
      ) : (
        <span className="w-full" aria-hidden style={{ background: st.color, opacity: 0.35, borderRadius: 6, height: 14 }} />
      )}
    </Frame>
  );
});
