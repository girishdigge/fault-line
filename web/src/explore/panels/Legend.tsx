// Generated legend (DS-R7.5). Stored relationship types and presentation connectors are listed in separate groups.
import { useMemo } from "react";
import type { ExploreEdge, ExploreNode, RelationshipType } from "../../../../shared/explore";
import { CATEGORY_STYLE, CONNECTOR_STYLE } from "../visual";
import { buildLegend, type ConnectorInput } from "./legend";
const Swatch = ({ color, dash }: { color: string; dash: string | undefined }) => (
  <svg width="26" height="8" aria-hidden><line x1="0" y1="4" x2="26" y2="4" stroke={color} strokeWidth="2" {...(dash ? { strokeDasharray: dash } : {})} /></svg>
);
export interface LegendProps {
  nodes: readonly ExploreNode[]; edges: readonly ExploreEdge[]; connectors?: readonly ConnectorInput[];
  /**
   * `nodes` and `edges` are the visible graph. With `onToggle`, each listed stored type is a checked box that hides that type.
   * `hiddenTypes` are types present in the graph but filtered out: they are not visible, so they are listed apart, unchecked, only so they can be shown again.
   */
  hiddenTypes?: readonly RelationshipType[]; onToggle?: (t: RelationshipType) => void;
}
const connectorLabel = (type: RelationshipType | null): string => type ?? "all types";
export function Legend({ nodes, edges, connectors, hiddenTypes = [], onToggle }: LegendProps) {
  const m = useMemo(() => buildLegend({ nodes, edges, ...(connectors ? { connectors } : {}) }), [nodes, edges, connectors]);
  return (
    <div data-testid="x-legend" className="mb-3 flex flex-col gap-1">
      {m.stored.length === 0 && hiddenTypes.length === 0 ? <p className="text-[11px] text-(--text-3)">Legend is built from the relationships in view.</p> : null}
      {m.stored.map((r) => {
        const c = CATEGORY_STYLE[r.category];
        const body = (<><Swatch color={c.color} dash={c.dash} /><span className="font-mono text-[10px]">{r.type}</span><span className="ml-auto text-(--text-3)">{r.count}</span></>);
        return onToggle
          ? <label key={r.type} className="fl-check" data-testid="x-legend-stored" title={c.name}><input type="checkbox" checked onChange={() => onToggle(r.type)} />{body}</label>
          : <div key={r.type} className="fl-check" data-testid="x-legend-stored" title={c.name}>{body}</div>;
      })}
      {hiddenTypes.length > 0 ? (
        <section aria-label="Hidden relationship types" data-testid="x-legend-hidden" className="mt-1 flex flex-col gap-1">
          <h3 className="fl-h">Hidden</h3>
          {hiddenTypes.map((t) => (
            <label key={t} className="fl-check" data-testid="x-legend-hidden-type"><input type="checkbox" checked={false} onChange={() => onToggle?.(t)} disabled={!onToggle} /><span className="font-mono text-[10px]">{t}</span></label>
          ))}
        </section>
      ) : null}
      {m.connectors.length > 0 ? (
        <section aria-label="Presentation connectors" data-testid="x-legend-connectors" className="mt-2 flex flex-col gap-1">
          <h3 className="fl-h">Presentation connectors</h3>
          {m.connectors.map((c) => (
            <div key={c.type ?? "mixed"} className="fl-check" data-testid="x-legend-connector" data-type={c.type ?? "mixed"} title={c.type === null ? "Stored relationships of all types and both directions that match the filters, including those already drawn. Not a stored relationship." : CONNECTOR_STYLE.name}>
              <Swatch color={CONNECTOR_STYLE.color} dash={CONNECTOR_STYLE.dash} />
              <span className="font-mono text-[10px]">{c.type === null && c.connectors > 1 ? `${connectorLabel(c.type)} · ${c.connectors} connectors` : `${connectorLabel(c.type)} ×${c.count}`}</span>
            </div>
          ))}
          <p className="text-[10px] leading-snug text-(--text-3)">Connectors stand in for a group of relationships. They are not stored relationships, and a count includes relationships already drawn.</p>
        </section>
      ) : null}
    </div>
  );
}
