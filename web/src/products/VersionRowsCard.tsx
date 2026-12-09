// Version-row aggregates (requirements 7.2). Rows are product x label-version rows, never a product list or a product count.
import type { DeterministicPanels } from "../../../shared/panels";
import { CLASS_LABEL } from "./product-view";

export function VersionRowsCard({ panels }: { panels: DeterministicPanels }) {
  const v = panels.versionRows;
  if (!v) return null;
  const x = panels.exclusionSummary;
  // Derived only when the two panels agree: the version-grain distinct count is the product-grain "no other site" count plus the mixed products.
  const explainsGap = x !== null && v.noAlternativeDistinctProducts === x.noOther + x.mixed && x.mixed > 0;
  return (
    <section aria-label="Version rows" className="rounded border border-border p-2 text-sm" data-testid="version-rows">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Version rows (product × label version)</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 text-xs">
        <dt>Version rows</dt>
        <dd className="text-right font-mono" data-testid="vr-total">{v.totalRows}</dd>
        <dt>No-alternative version rows</dt>
        <dd className="text-right font-mono" data-testid="vr-no-alt-rows">{v.noAlternativeRows}</dd>
        <dt>Distinct products in those rows</dt>
        <dd className="text-right font-mono" data-testid="vr-no-alt-distinct">{v.noAlternativeDistinctProducts}</dd>
        {v.aggregates.map((a) => (
          <div key={`${a.registrantClass}:${a.provenance.row}`} className="contents" data-testid="vr-aggregate">
            <dt>{CLASS_LABEL[a.registrantClass]} (version rows / distinct products)</dt>
            <dd className="text-right font-mono">{a.rows} / {a.distinctProducts}</dd>
          </div>
        ))}
      </dl>
      {explainsGap && x ? (
        <p className="text-xs italic text-muted-foreground" data-testid="vr-gap-note">
          {v.noAlternativeDistinctProducts} distinct products here, against {x.noOther} with no other declared site at product grain: the {v.noAlternativeDistinctProducts} includes the {x.mixed} mixed product, which has at least one label version with no other declared site.
        </p>
      ) : null}
      <p className="text-xs italic text-muted-foreground">Version rows count one product once per label version. They are not a number of products.</p>
    </section>
  );
}
