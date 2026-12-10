// DS-R1.4 structural guard: an interactive JSX element must not carry a low-contrast border colour.
// Limits: a line-less scanner, not a JSX parser. A start tag runs from "<name" to the first ">" outside {} and quotes, so
// "=>" and ">" inside {...} attribute expressions are skipped. TS generics such as Array<() => void> can end a pseudo-tag
// early; those never carry an interactive name or className, so they cannot produce a false result. Only static
// className="..." strings are inspected (a className built in {...} is checked for the same utility substrings).
export const LOW_CONTRAST_BORDER = /\bborder(?:-[trblxyse])?-\(--(?:border|border-strong|surface-[0-9])\)|\bborder(?:-[trblxyse])?-\[[^\]]*\]/;
const INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea"]);

/**
 * Closed allowlist of non-interactive elements, identified by file and a text marker. Empty: the decorative elements in
 * the tree (section, aside, li, p, span, div) are not matched by the guard, so none needs listing. The guard refuses any
 * entry whose marker is on an interactive tag.
 */
export const DECORATIVE_ALLOWLIST: ReadonlyArray<{ file: string; marker: string }> = [];

export interface Violation { line: number; tag: string; text: string }

export function startTags(src: string): Array<{ index: number; text: string; name: string }> {
  const out: Array<{ index: number; text: string; name: string }> = [];
  const re = /<([A-Za-z][A-Za-z0-9.]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 0, quote = "";
    for (; i < src.length; i++) {
      const c = src[i] as string;
      if (quote) { if (c === quote && src[i - 1] !== "\\") quote = ""; continue; }
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (depth === 0 && (c === '"' || c === "'")) quote = c;
      else if (depth === 0 && c === ">") break;
    }
    out.push({ index: m.index, text: src.slice(m.index, i + 1), name: m[1] as string });
  }
  return out;
}

export function isInteractive(t: { text: string; name: string }): boolean {
  return INTERACTIVE_TAGS.has(t.name) || /\bonClick=/.test(t.text) || /\brole="button"/.test(t.text);
}

export function findViolations(src: string, file = ""): Violation[] {
  const v: Violation[] = [];
  for (const t of startTags(src)) {
    if (!isInteractive(t)) continue;
    if (DECORATIVE_ALLOWLIST.some((a) => a.file === file && t.text.includes(a.marker))) continue;
    if (!LOW_CONTRAST_BORDER.test(t.text)) continue;
    v.push({ line: src.slice(0, t.index).split("\n").length, tag: t.name, text: t.text.slice(0, 120) });
  }
  return v;
}

export function allowlistProblems(): string[] {
  return DECORATIVE_ALLOWLIST.filter((a) => /^(button|a|input|select|textarea)\b|onClick/.test(a.marker)).map((a) => `${a.file}: ${a.marker}`);
}
