// NX-R1 search box: 250 ms debounce, 2-80 characters, cancel and stale-response guard on the search channel,
// grouped hits with relationship previews, arrow-key navigation, truthful truncation (FS-29) and a useful empty state.
import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useState, type RefObject } from "react";
import type { ExploreNode, PreviewState, RelationshipPreview, SearchHit, SearchResponse } from "../../../../shared/explore";
import { StatementText } from "../../design/FixedStatement";
import { FixedStatement } from "../FixedStatement";
import type { ExploreClient } from "../data/client";
import { NODE_STYLE } from "../visual";

export const SEARCH_DEBOUNCE_MS = 250;
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 80;
/** Fields searched and example formats (NX-R1.6). */
export const SEARCHED_FIELDS = "establishment name, declared name, address, DUNS and FEI; organization name and DUNS; product name, NDC and NDC prefix; package NDC; label document set ID (or a prefix of at least 8 characters); label version ID (set ID@version); event name and event ID";
export const EXAMPLE_FORMATS = ["059140764 (DUNS)", "1025114 (FEI)", "0338-0049 (product NDC)", "0006-4175-88 (package NDC)", "000886ff-2ed7-4dbb-af17-78bf96d10c1f (set ID)", "000886ff-2ed7-4dbb-af17-78bf96d10c1f@2 (label version)", "north cove (name)"];

const msg = (e: unknown) => (e instanceof Error ? e.message : "request failed");
const ARROW = { out: "→", in: "←" } as const;

function PreviewRow({ row }: { row: RelationshipPreview }) {
  return (
    <span className="block" data-testid="x-preview-row" data-rel={row.type}>
      <span className="block text-[10px] text-(--text-2)"><span className="font-mono">{row.count}</span> · {row.neighbour} · <span className="font-mono">{row.type} {ARROW[row.direction]}</span></span>
      <StatementText text={row.meaning} as="span" className="block text-[10px] text-(--text-3)" />
      {row.statementIds.includes("FS-25") ? <FixedStatement id="FS-25" as="span" className="block text-[10px] text-(--text-3)" /> : null}
    </span>
  );
}
function Preview({ preview }: { preview: PreviewState }) {
  if (preview.status === "unavailable") return <FixedStatement id="FS-30" as="span" className="mt-1 block text-[10px] text-(--caution)" testId="x-preview-unavailable" />;
  return (
    <span className="mt-1 block border-t border-(--border) pt-1" data-testid="x-preview">
      <span className="block text-[10px] text-(--text-3)">Stored relationships · all stored label versions</span>
      {preview.rows.map((r) => <PreviewRow key={`${r.type}:${r.direction}:${r.neighbour}`} row={r} />)}
    </span>
  );
}

export function SearchBox({ client, onOpen, inputRef }: { client: ExploreClient; onOpen: (node: ExploreNode) => void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const listId = useId();
  const q = query.trim();
  const valid = q.length >= SEARCH_MIN && q.length <= SEARCH_MAX;

  useEffect(() => {
    setCursor(-1);
    setClosed(false);
    if (!valid) { client.channels.search.cancel(); setResults(null); setSearching(false); setError(null); return; }
    setSearching(true);
    setError(null);
    const t = setTimeout(() => {
      client.search(q).then((o) => { if (o.ok) { setResults(o.value); setSearching(false); } }).catch((e) => { setError(msg(e)); setSearching(false); });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q, valid, client]);

  const flat: SearchHit[] = useMemo(() => results?.groups.flatMap((g) => g.hits) ?? [], [results]);
  const more = results?.groups.some((g) => g.moreAvailable) ?? false;
  const choose = (h: SearchHit) => { setQuery(""); setResults(null); onOpen(h.node); };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && flat.length > 0) { e.preventDefault(); setClosed(false); setCursor((c) => (c + 1) % flat.length); }
    else if (e.key === "ArrowUp" && flat.length > 0) { e.preventDefault(); setClosed(false); setCursor((c) => (c <= 0 ? flat.length - 1 : c - 1)); }
    else if (e.key === "Enter") { const h = flat[cursor]; if (h && !closed) { e.preventDefault(); choose(h); } }
    else if (e.key === "Escape") { if (valid && !closed) { e.stopPropagation(); setClosed(true); setCursor(-1); } }
  };
  const showList = valid && !closed;
  const optionId = (i: number) => `${listId}-opt-${i}`;
  let index = -1;
  return (
    <div className="relative w-72 max-w-full">
      <Search size={14} className="pointer-events-none absolute left-2 top-2.5 text-(--text-3)" aria-hidden />
      <input
        ref={inputRef} role="combobox" aria-label="Search entities" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list" {...(cursor >= 0 ? { "aria-activedescendant": optionId(cursor) } : {})}
        data-testid="x-search" value={query} maxLength={SEARCH_MAX} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown}
        placeholder="Search NDC, product, labeler, DUNS, FEI, set ID…  ( / )" className="fl-input w-full pl-7"
      />
      {showList ? (
        <div id={listId} className="fl-pop absolute left-0 top-9 z-30 max-h-[60vh] w-[26rem] overflow-y-auto" data-testid="x-results" role="listbox" aria-label="Search results">
          {searching && !results ? <p className="p-3 text-xs text-(--text-3)">Searching the packaged store…</p> : null}
          {error ? <p className="p-3 text-xs text-(--danger-text)" role="alert">{error}</p> : null}
          {results && results.groups.length === 0 ? (
            <div className="p-3 text-xs text-(--text-3)" data-testid="x-no-results">
              <p>No entity matches “{results.query}”.</p>
              <p className="mt-1">Searched: {SEARCHED_FIELDS}.</p>
              <p className="mt-1">Example formats:</p>
              <ul className="mt-0.5 list-disc pl-4 font-mono text-[10px]">{EXAMPLE_FORMATS.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          ) : null}
          {results?.groups.map((g) => (
            <div key={g.label} role="group" aria-label={NODE_STYLE[g.label].name} data-testid="x-result-group">
              <h3 className="px-3 pt-2 text-[10px] font-semibold uppercase tracking-wide text-(--text-3)">{NODE_STYLE[g.label].name}</h3>
              {g.hits.map((h) => {
                index += 1;
                const i = index;
                const s = NODE_STYLE[h.node.label];
                return (
                  <button key={h.node.key} id={optionId(i)} type="button" role="option" aria-selected={cursor === i} data-selected={cursor === i} data-testid="x-result" onMouseEnter={() => setCursor(i)} onClick={() => choose(h)} className="fl-row flex w-full items-start gap-2 px-3 py-2 text-left">
                    <s.icon size={16} color={s.color} aria-hidden className="mt-0.5 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs text-(--text-1)" data-stored-value>{h.node.title}</span>
                      <span className="block truncate text-[10px] text-(--text-3)">{s.name} · {h.node.subtitle} · matched {h.matchedOn}</span>
                      <Preview preview={h.preview} />
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {more ? <FixedStatement id="FS-29" className="border-t border-(--border) p-2 text-[10px] text-(--caution)" /> : null}
        </div>
      ) : null}
    </div>
  );
}
