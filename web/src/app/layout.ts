// Explorer panel layout (DS-R4.2–4.5, DS-D§4): sizes, collapsed state, drawer thresholds and persistence under `fl.layout.v1`.
import { createContext, useContext } from "react";

export const LAYOUT_KEY = "fl.layout.v1";
export const LEFT_WIDTH = 240;
export const RAIL_WIDTH = 48;
export const INSPECTOR_DEFAULT = 360;
export const INSPECTOR_MIN = 300;
export const INSPECTOR_MAX = 480;
/** Below these viewport widths the panel would fall under its minimum next to a usable canvas, so it becomes an overlay drawer. */
export const LEFT_DRAWER_BELOW = 1100;
export const INSPECTOR_DRAWER_BELOW = 900;
/** Below this viewport width the left rail starts collapsed when the user has not chosen (1280 px must give the canvas ≥ 60 %). */
export const LEFT_AUTO_COLLAPSE_BELOW = 1400;

/** What the user chose. A missing field means "use the default for this viewport". */
export interface StoredLayout { leftCollapsed?: boolean; inspectorCollapsed?: boolean; inspectorWidth?: number }

export const clampInspector = (w: number): number => Math.min(INSPECTOR_MAX, Math.max(INSPECTOR_MIN, Math.round(w)));

export function readLayout(storage: Pick<Storage, "getItem"> | null = safeStorage()): StoredLayout {
  try {
    const raw = storage?.getItem(LAYOUT_KEY);
    if (!raw) return {};
    const v = JSON.parse(raw) as Record<string, unknown>;
    const out: StoredLayout = {};
    if (typeof v["leftCollapsed"] === "boolean") out.leftCollapsed = v["leftCollapsed"];
    if (typeof v["inspectorCollapsed"] === "boolean") out.inspectorCollapsed = v["inspectorCollapsed"];
    if (typeof v["inspectorWidth"] === "number" && Number.isFinite(v["inspectorWidth"])) out.inspectorWidth = clampInspector(v["inspectorWidth"]);
    return out;
  } catch { return {}; }
}

export function writeLayout(l: StoredLayout): void {
  try {
    const s = safeStorage();
    if (!s) return;
    if (Object.keys(l).length === 0) s.removeItem(LAYOUT_KEY); else s.setItem(LAYOUT_KEY, JSON.stringify(l));
  } catch { /* storage unavailable: the layout simply does not persist */ }
}

function safeStorage(): Storage | null { try { return window.localStorage; } catch { return null; } }

export interface ResolvedLayout {
  viewportWidth: number;
  leftCollapsed: boolean;
  leftDrawer: boolean;
  inspectorCollapsed: boolean;
  inspectorDrawer: boolean;
  inspectorWidth: number;
}

export function resolveLayout(stored: StoredLayout, viewportWidth: number): ResolvedLayout {
  return {
    viewportWidth,
    leftCollapsed: stored.leftCollapsed ?? viewportWidth < LEFT_AUTO_COLLAPSE_BELOW,
    leftDrawer: viewportWidth < LEFT_DRAWER_BELOW,
    inspectorCollapsed: stored.inspectorCollapsed ?? false,
    inspectorDrawer: viewportWidth < INSPECTOR_DRAWER_BELOW,
    inspectorWidth: stored.inspectorWidth ?? INSPECTOR_DEFAULT,
  };
}

export interface LayoutApi extends ResolvedLayout {
  setLeftCollapsed(v: boolean): void;
  setInspectorCollapsed(v: boolean): void;
  setInspectorWidth(w: number): void;
  reset(): void;
}

export const LayoutContext = createContext<LayoutApi>({
  ...resolveLayout({}, 1440),
  setLeftCollapsed() {}, setInspectorCollapsed() {}, setInspectorWidth() {}, reset() {},
});
export const useLayout = (): LayoutApi => useContext(LayoutContext);
