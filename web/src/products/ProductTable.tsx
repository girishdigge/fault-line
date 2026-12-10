// Product table (requirements 7.1, 7.3, 7.4, 7.5, 7.6): every product-grain `members` NDC, windowed so 92 rows stay cheap.
// Selecting a row sets the store's `selection`, which the inspector (task 8.2) reads.
import { useMemo, useRef, useState } from "react";
import { postProductNames } from "@/app/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { select, setProductName, useWorkbench } from "@/lib/store";
import { formatProvenance, type DeterministicPanels, type ExclusionState, type ProductRow, type RegistrantClass } from "../../../shared/panels";
import type { FindingView } from "../panels/finding-view";
import { CLASS_LABEL, filterProducts, NO_FILTER, STATE_LABEL, versionLabel, windowRange, type ProductFilter } from "./product-view";

const ROW_HEIGHT = 32;
const VIEWPORT = 320;
const OVERSCAN = 6;
const CONCURRENCY = 4;
const COLS = "grid grid-cols-[6rem_9rem_9rem_minmax(9rem,1fr)_minmax(7rem,1fr)] items-center gap-2 px-2";

function Row({ r, index, name, highlighted, selected }: { r: ProductRow; index: number; name: string | null; highlighted: boolean; selected: boolean }) {
  const mixed = r.state === "MIXED_ACROSS_VERSIONS";
  const choose = () => select({ kind: "product", ndc: r.ndc });
  return (
    <div
      role="row"
      aria-rowindex={index + 2}
      aria-selected={selected}
      tabIndex={0}
      data-testid="product-row"
      data-ndc={r.ndc}
      data-state={r.state}
      data-highlighted={highlighted}
      onClick={choose}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose();
        }
      }}
      style={{ position: "absolute", top: index * ROW_HEIGHT, height: ROW_HEIGHT, left: 0, right: 0 }}
      className={cn(COLS, "cursor-pointer border-b border-border text-xs hover:bg-muted", highlighted && "bg-[color:var(--caution-bg)]", selected && "outline outline-2 outline-ring")}
    >
      <span role="cell" className="font-mono">{r.ndc}</span>
      <span role="cell" data-testid="product-state">
        {STATE_LABEL[r.state]}
        {mixed ? <Badge className="ml-1" data-testid="mixed-badge">mixed</Badge> : null}
      </span>
      <span role="cell">{CLASS_LABEL[r.registrantClass]}</span>
      <span role="cell" data-testid="product-name" className={name ? "" : "text-muted-foreground"}>{name ?? "name not loaded"}</span>
      <span role="cell" className="truncate" data-testid="product-versions" title={r.versions.map(versionLabel).join(", ")}>
        {r.versions.map(versionLabel).join(", ") || "not loaded"}
      </span>
    </div>
  );
}

function Detail({ r, name }: { r: ProductRow; name: string | null }) {
  const mixed = r.state === "MIXED_ACROSS_VERSIONS";
  return (
    <div className="rounded border border-border p-2 text-xs" data-testid="product-detail" data-ndc={r.ndc}>
      <div className="font-medium">
        <span className="font-mono">{r.ndc}</span> · {name ?? "name not loaded"}
      </div>
      <div data-testid="detail-state">{STATE_LABEL[r.state]} · {CLASS_LABEL[r.registrantClass]}</div>
      <div className="font-mono text-muted-foreground" data-testid="detail-provenance">{formatProvenance(r.provenance)}</div>
      {mixed ? (
        <p data-testid="mixed-note">
          Mixed across label versions: one version has no other declared site, another also declares a different site. Counted among the products with an alternative declared site.
        </p>
      ) : null}
      <ul className="mt-1 flex flex-col gap-0.5" aria-label="Label versions" data-testid="detail-versions">
        {r.versions.map((v) => (
          <li key={`${v.setid}@${v.version}`} data-testid="detail-version">
            <span className="font-mono">{v.setid}@{v.version ?? "?"}</span> · published {v.published ?? "unknown"} · effective {v.effective ?? "unknown"}
          </li>
        ))}
        {r.versions.length === 0 ? <li className="text-muted-foreground">No label versions loaded for this product.</li> : null}
      </ul>
    </div>
  );
}

export function ProductTable({ panels, finding }: { panels: DeterministicPanels; finding: FindingView | null }) {
  const wb = useWorkbench();
  const [filter, setFilter] = useState<ProductFilter>(NO_FILTER);
  const [scrollTop, setScrollTop] = useState(0);
  const [loading, setLoading] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(0);
  const loadingFor = useRef<string | null>(null);
  const all = panels.products;
  const rows = useMemo(() => filterProducts(all, filter), [all, filter]);
  const highlights = useMemo(() => new Set(finding?.highlights ?? []), [finding]);
  const selectedNdc = wb.selection?.kind === "product" ? wb.selection.ndc : null;
  const selected = all.find((r) => r.ndc === selectedNdc) ?? null;
  const nameOf = (r: ProductRow): string | null => wb.productNames[r.ndc] ?? r.name;
  const { start, end } = windowRange(scrollTop, VIEWPORT, ROW_HEIGHT, rows.length, OVERSCAN);

  async function loadNames(): Promise<void> {
    const id = wb.currentId;
    if (!id || loadingFor.current === id) return;
    const todo = rows.filter((r) => nameOf(r) === null).map((r) => r.ndc);
    loadingFor.current = id;
    setLoading({ done: 0, total: todo.length });
    setFailed(0);
    let next = 0;
    let done = 0;
    let bad = 0;
    const worker = async () => {
      while (next < todo.length) {
        const ndc = todo[next++] as string;
        try {
          const res = await postProductNames(id, ndc);
          const name = res.rows.map((x) => x.product).find((p): p is string => typeof p === "string" && p !== "");
          if (name) setProductName(id, ndc, name);
          else bad++;
        } catch {
          bad++;
        }
        done++;
        setLoading({ done, total: todo.length });
        setFailed(bad);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));
    if (loadingFor.current === id) loadingFor.current = null;
    setLoading(null);
  }

  const busy = loading !== null;
  const dropped = finding?.droppedHighlights ?? [];
  return (
    <section aria-label="Products" className="flex flex-col gap-2 rounded border border-border p-2 text-sm" data-testid="products">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Products (declared, product grain)</h3>
        <span className="text-xs" data-testid="product-count">Showing {rows.length} of {all.length} products</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label>
          State{" "}
          <select aria-label="State filter" className="rounded border border-border bg-background" value={filter.state} onChange={(e) => { setFilter({ ...filter, state: e.target.value as ExclusionState | "ALL" }); setScrollTop(0); }}>
            <option value="ALL">All states</option>
            {(Object.keys(STATE_LABEL) as ExclusionState[]).map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}
          </select>
        </label>
        <label>
          Registrant class{" "}
          <select aria-label="Registrant class filter" className="rounded border border-border bg-background" value={filter.registrantClass} onChange={(e) => { setFilter({ ...filter, registrantClass: e.target.value as RegistrantClass | "ALL" }); setScrollTop(0); }}>
            <option value="ALL">All classes</option>
            {(Object.keys(CLASS_LABEL) as RegistrantClass[]).map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
          </select>
        </label>
        <Button size="sm" variant="outline" disabled={busy || wb.currentId === null} onClick={() => void loadNames()}>
          Load names
        </Button>
        {loading ? <span data-testid="names-progress">Loading names {loading.done}/{loading.total}</span> : null}
        {!loading && failed > 0 ? <span className="text-muted-foreground" data-testid="names-failed">{failed} names could not be loaded</span> : null}
      </div>
      {dropped.length > 0 ? (
        <ul className="text-xs text-muted-foreground" aria-label="Dropped highlights" data-testid="dropped-highlights">
          {dropped.map((d) => <li key={d.ndc}>Highlight {d.ndc} dropped: {d.reason}</li>)}
        </ul>
      ) : null}
      <div className="overflow-x-auto">
      <div role="table" aria-label="Product table" className="min-w-[40rem]" aria-rowcount={rows.length + 1} data-testid="product-table" data-total={all.length} data-shown={rows.length}>
        <div role="row" aria-rowindex={1} className={cn(COLS, "border-b border-border text-xs font-semibold")}>
          <span role="columnheader">NDC</span>
          <span role="columnheader">State</span>
          <span role="columnheader">Registrant class</span>
          <span role="columnheader">Name</span>
          <span role="columnheader">Label versions</span>
        </div>
        <div
          data-testid="product-scroller"
          className="relative overflow-y-auto"
          style={{ height: Math.min(VIEWPORT, Math.max(rows.length, 1) * ROW_HEIGHT) }}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        >
          <div style={{ height: rows.length * ROW_HEIGHT, position: "relative" }}>
            {rows.slice(start, end).map((r, i) => (
              <Row key={r.ndc} r={r} index={start + i} name={nameOf(r)} highlighted={highlights.has(r.ndc)} selected={r.ndc === selectedNdc} />
            ))}
          </div>
        </div>
      </div>
      </div>
      {selected ? <Detail r={selected} name={nameOf(selected)} /> : <p className="text-xs text-muted-foreground">Select a product to see its label versions and provenance.</p>}
      <p className="text-xs italic text-muted-foreground">
        Each NDC comes from a product-grain members array. Names are loaded on demand.
        {panels.duplicateProductsDropped > 0 ? ` ${panels.duplicateProductsDropped} duplicate NDCs were merged.` : ""}
      </p>
    </section>
  );
}
