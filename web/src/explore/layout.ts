// Deterministic layouts. The same graph and focus always give the same positions; selection never triggers a layout.
import type { ExploreEdge, ExploreNode } from "../../../shared/explore.js";
export type LayoutMode = "radial" | "lr" | "tb" | "force";
export interface Pos { x: number; y: number }
export const NODE_W = 208;
export const NODE_H = 58;
const byKey = (a: ExploreNode, b: ExploreNode): number => a.label.localeCompare(b.label) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key);
function bfsDepth(nodes: ExploreNode[], edges: ExploreEdge[], focus: string): Map<string, number> {
  const adj = new Map<string, string[]>(nodes.map((n) => [n.key, []]));
  for (const e of edges) { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); }
  const depth = new Map<string, number>([[focus, 0]]);
  const queue = [focus];
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i] as string;
    for (const m of (adj.get(k) ?? []).sort()) if (!depth.has(m)) { depth.set(m, (depth.get(k) ?? 0) + 1); queue.push(m); }
  }
  let extra = Math.max(0, ...depth.values()) + 1;
  for (const n of nodes) if (!depth.has(n.key)) depth.set(n.key, extra++); // disconnected pieces get their own rings
  return depth;
}
export function radial(nodes: ExploreNode[], edges: ExploreEdge[], focus: string): Map<string, Pos> {
  const depth = bfsDepth(nodes, edges, focus);
  const rings = new Map<number, ExploreNode[]>();
  for (const n of [...nodes].sort(byKey)) rings.set(depth.get(n.key) ?? 0, [...(rings.get(depth.get(n.key) ?? 0) ?? []), n]);
  const out = new Map<string, Pos>();
  for (const [d, ring] of rings) {
    if (d === 0) { for (const n of ring) out.set(n.key, { x: 0, y: 0 }); continue; }
    const radius = Math.max(300 * d, (ring.length * (NODE_W + 24)) / (2 * Math.PI));
    ring.forEach((n, i) => { const a = (2 * Math.PI * i) / ring.length - Math.PI / 2; out.set(n.key, { x: Math.cos(a) * radius, y: Math.sin(a) * radius * 0.72 }); });
  }
  return out;
}
/** Layered by stored direction: following an edge forward is one rank right (or down), so label->declaration->site reads in one direction. */
export function layered(nodes: ExploreNode[], edges: ExploreEdge[], focus: string, dir: "lr" | "tb"): Map<string, Pos> {
  const rank = new Map<string, number>([[focus, 0]]);
  const queue = [focus];
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i] as string;
    for (const e of [...edges].sort((a, b) => a.key.localeCompare(b.key))) {
      const next = e.source === k ? e.target : e.target === k ? e.source : null;
      if (next === null || rank.has(next)) continue;
      rank.set(next, (rank.get(k) ?? 0) + (e.source === k ? 1 : -1));
      queue.push(next);
    }
  }
  let extra = Math.max(0, ...rank.values()) + 1;
  for (const n of [...nodes].sort(byKey)) if (!rank.has(n.key)) rank.set(n.key, extra++);
  const cols = new Map<number, ExploreNode[]>();
  for (const n of [...nodes].sort(byKey)) cols.set(rank.get(n.key) ?? 0, [...(cols.get(rank.get(n.key) ?? 0) ?? []), n]);
  const out = new Map<string, Pos>();
  const gapR = dir === "lr" ? NODE_W + 120 : NODE_H + 110;
  const gapC = dir === "lr" ? NODE_H + 26 : NODE_W + 28;
  for (const [r, col] of cols) col.forEach((n, i) => {
    const across = (i - (col.length - 1) / 2) * gapC;
    out.set(n.key, dir === "lr" ? { x: r * gapR, y: across } : { x: across, y: r * gapR });
  });
  return out;
}
/** Fruchterman-Reingold with a fixed iteration count, seeded from the radial layout so the result is repeatable. */
export function force(nodes: ExploreNode[], edges: ExploreEdge[], focus: string): Map<string, Pos> {
  const pos = new Map(radial(nodes, edges, focus));
  const keys = [...pos.keys()].sort();
  const k = 260;
  for (let it = 0; it < 220; it++) {
    const t = 60 * (1 - it / 220) + 2;
    const disp = new Map(keys.map((id) => [id, { x: 0, y: 0 }]));
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
      const a = pos.get(keys[i] as string) as Pos, b = pos.get(keys[j] as string) as Pos;
      let dx = a.x - b.x, dy = a.y - b.y;
      if (dx === 0 && dy === 0) { dx = (i % 7) - 3 || 1; dy = (j % 5) - 2 || 1; }
      const d = Math.hypot(dx, dy), f = (k * k) / d;
      const da = disp.get(keys[i] as string) as Pos, db = disp.get(keys[j] as string) as Pos;
      da.x += (dx / d) * f; da.y += (dy / d) * f; db.x -= (dx / d) * f; db.y -= (dy / d) * f;
    }
    for (const e of edges) {
      const a = pos.get(e.source), b = pos.get(e.target);
      if (!a || !b) continue;
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1, f = (d * d) / k;
      const da = disp.get(e.source) as Pos, db = disp.get(e.target) as Pos;
      da.x -= (dx / d) * f; da.y -= (dy / d) * f; db.x += (dx / d) * f; db.y += (dy / d) * f;
    }
    for (const id of keys) {
      const p = pos.get(id) as Pos, d = disp.get(id) as Pos, m = Math.hypot(d.x, d.y) || 1;
      if (id === focus) continue;
      p.x += (d.x / m) * Math.min(m, t); p.y += (d.y / m) * Math.min(m, t);
    }
  }
  return pos;
}
export function computeLayout(mode: LayoutMode, nodes: ExploreNode[], edges: ExploreEdge[], focus: string): Map<string, Pos> {
  if (nodes.length === 0) return new Map();
  const f = nodes.some((n) => n.key === focus) ? focus : (nodes[0] as ExploreNode).key;
  return mode === "radial" ? radial(nodes, edges, f) : mode === "force" ? force(nodes, edges, f) : layered(nodes, edges, f, mode);
}
/** New nodes appear in concentric arcs around their parent (capacity per ring grows with radius); existing nodes never move. */
export function placeNewAround(existing: Map<string, Pos>, parent: string, fresh: ExploreNode[]): Map<string, Pos> {
  const out = new Map(existing);
  const c = existing.get(parent) ?? { x: 0, y: 0 };
  const sorted = [...fresh].sort(byKey);
  const outward = Math.atan2(c.y, c.x);
  const hasOutward = existing.size > 1 && (c.x !== 0 || c.y !== 0);
  let placed = 0, ring = 0;
  while (placed < sorted.length) {
    const radius = 330 + ring * 150;
    const arc = hasOutward ? Math.PI * 1.4 : 2 * Math.PI;
    const capacity = Math.max(3, Math.floor((radius * arc) / (NODE_W + 28)));
    const batch = sorted.slice(placed, placed + capacity);
    batch.forEach((m, i) => {
      const a = hasOutward ? outward - arc / 2 + (arc * (i + 0.5)) / batch.length : (2 * Math.PI * (i + (ring % 2) * 0.5)) / batch.length - Math.PI / 2;
      out.set(m.key, { x: c.x + Math.cos(a) * radius * 1.25, y: c.y + Math.sin(a) * radius * 0.85 });
    });
    placed += batch.length; ring++;
  }
  return out;
}
