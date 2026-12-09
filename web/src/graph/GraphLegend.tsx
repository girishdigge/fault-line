// Legend for the evidence graph (S7-03; direction wording corrected in the S7-03 micro-fix). Built only from the payload: the path count and the relationship types and
// counts come from what the query returned, and the wording per type is fixed. Nothing is listed that was not drawn.
import { edgeTypeSummary, type GraphData } from "./graph-view";
export function GraphLegend({ graph }: { graph: GraphData }) {
  const rows = edgeTypeSummary(graph);
  const paths = graph.paths.length;
  return (
    <section aria-label="How to read this graph" className="rounded border border-border p-2 text-xs" data-testid="graph-legend">
      <p data-testid="graph-paths">
        {paths} evidence {paths === 1 ? "path" : "paths"}. Each path is one label version with its labeler, its declaration, the site and the site's current registrant.
      </p>
      <p className="mt-1" data-testid="graph-direction">
        Arrows show each relationship's stored direction, and they do not all point the same way: label version → labeler (arrow drawn pointing left), label version → declaration, declaration → establishment, and establishment → current registrant (dashed).
      </p>
      <ul className="mt-1 flex flex-col gap-0.5" aria-label="Relationship types">
        {rows.map((r) => (
          <li key={r.type} data-testid="legend-row" data-type={r.type}>
            <span className="font-mono">{r.type}</span> × {r.count}
            {r.explanation ? ` · ${r.explanation}` : ""}
          </li>
        ))}
      </ul>
      <p className="mt-1 italic text-muted-foreground">Select a node or arrow to see its stored properties, direction and source. The labeler, the physical establishment and the current registrant are different things; the graph shows no ownership relationship.</p>
    </section>
  );
}
