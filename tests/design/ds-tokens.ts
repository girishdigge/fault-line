// DS-D§2 design tokens: the names and values the design document fixes. Shared by the token-file test
// (tests/design/contrast.test.ts) and the runtime check in the browser (tests/ui/design-tokens.spec.ts).
import { readFileSync } from "node:fs";

export const TOKENS_CSS = new URL("../../web/src/design/tokens.css", import.meta.url);

export const DS_COLOUR_TOKENS = {
  "--surface-0": "#0b1118",
  "--surface-1": "#111a24",
  "--surface-2": "#172433",
  "--border": "#2a3b4e",
  "--border-strong": "#3a5169",
  "--text-1": "#e6eef7",
  "--text-2": "#b8c7d6",
  "--text-3": "#8aa0b5",
  "--text-4": "#6f8499",
  "--accent": "#2dd4bf",
  "--accent-bg": "#0e2226",
  "--caution": "#f5b84a",
  "--caution-bg": "#2a2415",
  "--danger": "#f87171",
  "--danger-bg": "#2a1215",
  "--danger-text": "#ffb4b4",
  "--ent-establishment": "#2dd4bf",
  "--ent-organization": "#7cb7ff",
  "--ent-product": "#c4a7ff",
  "--ent-label": "#9fb3c8",
  "--ent-declaration": "#f5b84a",
  "--ent-misc": "#8aa0b5",
} as const;

export const DS_SCALE_TOKENS = {
  "--space-1": "4px",
  "--space-2": "8px",
  "--space-3": "12px",
  "--space-4": "16px",
  "--space-5": "20px",
  "--space-6": "24px",
  "--space-7": "32px",
  "--space-8": "40px",
  "--radius-sm": "4px",
  "--radius-md": "6px",
  "--radius-lg": "8px",
  "--radius-pill": "999px",
  "--type-11": "11px",
  "--type-12": "12px",
  "--type-13": "13px",
  "--type-14": "14px",
  "--type-16": "16px",
  "--type-20": "20px",
  "--motion-fast": "150ms",
  "--motion-base": "250ms",
  "--ease-out": "cubic-bezier(.2,.8,.2,1)",
} as const;

export const DS_TOKENS = { ...DS_COLOUR_TOKENS, ...DS_SCALE_TOKENS } as const;
export type ColourToken = keyof typeof DS_COLOUR_TOKENS;

/** Custom properties declared in tokens.css, as written (comments removed, values trimmed). Last declaration wins. */
export function readTokenFile(): Map<string, string> {
  const css = readFileSync(TOKENS_CSS, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const out = new Map<string, string>();
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) out.set(m[1] as string, (m[2] as string).trim());
  return out;
}
