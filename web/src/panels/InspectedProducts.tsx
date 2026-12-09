// Products reached through the inspected declarations (S7-03). Shown when the investigation inspected products but did not
// return a product-grain list (G1). Rendered from the deterministic panels only; each version opens in the inspector, where
// published and effective dates are separate fields.
import type { DeterministicPanels } from "../../../shared/panels";
import { select } from "@/lib/store";
const Note = ({ children }: { children: string }) => <p className="text-xs italic text-muted-foreground">{children}</p>;
export function InspectedProductsCard({ panels }: { panels: DeterministicPanels }) {
  if (panels.products.length > 0 || panels.inspectedProducts.length === 0) return null;
  const labeler = (duns: string | null) => panels.parties.find((p) => p.duns === duns)?.name ?? (duns ? `DUNS ${duns}` : "labeler unknown");
  return (
    <section aria-label="Products on the inspected declarations" className="rounded border border-border p-2 text-sm" data-testid="inspected-products">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Products on the inspected declarations (declared at this site)</h3>
      <ul className="flex flex-col gap-1.5">
        {panels.inspectedProducts.map((p) => (
          <li key={p.ndc} data-testid="inspected-product" data-ndc={p.ndc}>
            <span className="font-mono text-xs">{p.ndc}</span> <span className="font-medium">{p.name ?? "name not loaded"}</span>
            <ul className="ml-3 list-disc text-xs">
              {p.versions.map((v) => (
                <li key={`${v.setid}@${v.version}`} data-testid="inspected-version">
                  <button type="button" className="font-mono underline" onClick={() => select({ kind: "labelVersion", setid: v.setid, version: v.version })}>
                    {v.setid.slice(0, 8)}… v{v.version ?? "?"}
                  </button>{" "}
                  labeler {labeler(v.labelerDuns)} · published {v.published ?? "unknown"} · effective {v.effective ?? "unknown"}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <Note>Each product is reached from a declaration through its stored FOR relationship. The labeler named on the label is not the site, and it is not the site's current registrant.</Note>
    </section>
  );
}
