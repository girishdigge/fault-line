/// <reference lib="dom" />
// V2-T0.3 rendered-text wording scan (V2-R2.1, TE-R9.2, V2-D§13) of the V2 surfaces that exist at this stage: Explorer,
// Concentration and Label versions, plus the shared header. Vite UI against the real read-only store behind the loopback
// stack; no mocks, no key, no screenshots. Workspace, Brief and CSV export do not exist yet and are not simulated.
import { expect, test, type Page } from "@playwright/test";
import { FIXED_STATEMENTS, matchFixedStatement, type FixedStatementId } from "../../shared/explore/statements.js";
import { analystWarnings, ANALYST_TEXT_ATTR, checkBlock, FIXED_STATEMENT_ATTR, normaliseWhitespace, STORED_VALUE_ATTR, type WordingSurface } from "../../shared/explore/wording.js";
import { EXPECTED_SHA256, openRealStore, startStack, storeHash, type Stack } from "./stack.js";

interface Block { root: string; text: string; where: string }
interface Fixed { root: string; id: string; text: string; childElements: number; display: string }
interface Collected { blocks: Block[]; analyst: string[]; fixed: Fixed[] }
interface CollectArgs { roots: string[]; stored: string; analyst: string; fixed: string }

/**
 * Runs in the page. Splits rendered, visible text into complete text blocks: an element that generates a box (any display
 * other than inline or contents, plus SVG <svg> and <text>) starts a block, and its inline descendants' text is joined into
 * it, so text split across React text nodes or inline elements stays one block. Child boxes are blocks of their own.
 * Stored values and analyst-written subtrees end the current block and are not product copy. title, placeholder and alt
 * attributes are separate blocks. Hidden elements (display none, visibility hidden, hidden ancestors) are skipped.
 */
function collect(a: CollectArgs): Collected {
  const blocks: Block[] = [];
  const analyst: string[] = [];
  const fixed: Fixed[] = [];
  const excluded = `[${a.stored}],[${a.analyst}]`;
  const display = (el: Element): string => getComputedStyle(el).display;
  const visible = (el: Element): boolean => el.checkVisibility({ visibilityProperty: true });
  const isBox = (el: Element): boolean => {
    if (el instanceof SVGElement) return ["svg", "text"].includes(el.tagName.toLowerCase());
    const d = display(el);
    return d !== "inline" && d !== "contents";
  };
  const where = (el: Element): string => {
    const id = el.getAttribute("data-testid");
    const fs = el.getAttribute(a.fixed);
    return `${el.tagName.toLowerCase()}${id ? `[data-testid=${id}]` : ""}${fs ? `[${a.fixed}=${fs}]` : ""}`;
  };
  for (const rootSel of a.roots) {
    const root = document.querySelector(rootSel);
    if (!root) throw new Error(`surface root not rendered: ${rootSel}`);
    for (const el of [root, ...root.querySelectorAll("*")]) {
      const ex = el.closest(excluded);
      if (ex) {
        if (el.matches(`[${a.analyst}]`) && !el.parentElement?.closest(`[${a.analyst}]`)) analyst.push(el.textContent ?? "");
        continue;
      }
      if (display(el) === "contents" || !visible(el)) continue;
      for (const attr of ["title", "placeholder", "alt"]) {
        const v = el.getAttribute(attr);
        if (v) blocks.push({ root: rootSel, text: v, where: `${where(el)}@${attr}` });
      }
      if (el.matches(`[${a.fixed}]`)) fixed.push({ root: rootSel, id: el.getAttribute(a.fixed) ?? "", text: el.textContent ?? "", childElements: el.childElementCount, display: display(el) });
      if (el !== root && !isBox(el)) continue;
      let seg = "";
      const flush = () => {
        if (seg.trim() !== "") blocks.push({ root: rootSel, text: seg, where: where(el) });
        seg = "";
      };
      const walk = (n: Node) => {
        for (const c of n.childNodes) {
          if (c.nodeType === Node.TEXT_NODE) seg += c.nodeValue ?? "";
          if (c.nodeType !== Node.ELEMENT_NODE) continue;
          const e = c as Element;
          if (e.tagName === "BR") seg += " ";
          else if (e.matches(excluded)) flush();
          else if (display(e) === "contents") walk(e);
          else if (!visible(e)) continue;
          else if (isBox(e)) flush();
          else walk(e);
        }
      };
      walk(el);
      flush();
    }
  }
  return { blocks, analyst, fixed };
}
const ARGS = { stored: STORED_VALUE_ATTR, analyst: ANALYST_TEXT_ATTR, fixed: FIXED_STATEMENT_ATTR };
const TEMPORAL_ROOT = '[data-testid="temporal"]';
const surfaceOf = (root: string): WordingSurface => (root === TEMPORAL_ROOT ? "temporal" : "other");
async function scan(page: Page, roots: string[], stored = STORED_VALUE_ATTR): Promise<Collected> {
  return page.evaluate(collect, { ...ARGS, stored, roots });
}
/** Applies the shared rules to every block, and checks that each rendered fixed statement is one exact, separate block. */
function verdict(c: Collected) {
  const violations = c.blocks.map((b) => ({ ...b, v: checkBlock(b.text, surfaceOf(b.root)) })).filter((x) => !x.v.pass)
    .map((x) => ({ where: `${x.root} ${x.where}`, text: x.v.text, banned: x.v.banned, temporal: x.v.temporal }));
  const fixedProblems = c.fixed.flatMap((f) => {
    const problems: string[] = [];
    if (!Object.hasOwn(FIXED_STATEMENTS, f.id)) problems.push("unknown id");
    else {
      const m = matchFixedStatement(normaliseWhitespace(f.text));
      if (m?.id !== f.id || f.text !== normaliseWhitespace(f.text)) problems.push(`text is not exactly ${f.id}`);
    }
    if (f.childElements !== 0) problems.push("contains elements");
    if (f.display === "inline" || f.display === "contents") problems.push(`not a block (${f.display})`);
    return problems.length ? [{ id: f.id, text: f.text, problems }] : [];
  });
  return { violations, fixedProblems, warnings: c.analyst.flatMap(analystWarnings) };
}
async function expectClean(page: Page, roots: string[], expectIds: FixedStatementId[] = []): Promise<Collected> {
  const c = await scan(page, roots);
  const v = verdict(c);
  expect(c.blocks.length, "blocks scanned").toBeGreaterThan(5);
  expect(v.violations, "V2-R2.1 / TE-R9.2 violations").toEqual([]);
  expect(v.fixedProblems, "fixed statements not rendered as exact separate blocks").toEqual([]);
  expect(v.warnings, "analyst text (none exists at this stage)").toEqual([]);
  const ids = new Set(c.fixed.map((f) => f.id));
  for (const id of expectIds) expect(ids.has(id), `${id} rendered`).toBe(true);
  return c;
}

test.describe("scanner self-check on a synthetic page (labelled synthetic; not product content)", () => {
  test("block boundaries, exclusions, visibility and attributes", async ({ page }) => {
    const fs01 = FIXED_STATEMENTS["FS-01"].text;
    const fs10 = FIXED_STATEMENTS["FS-10"].text;
    await page.setContent(`<main data-synthetic="true">
      <section id="other">
        <p id="ok" ${FIXED_STATEMENT_ATTR}="FS-01">${fs01}</p>
        <p id="period">${fs01}<span>.</span></p>
        <p>Nothing to see <em>risk</em> <b>score</b> here</p>
        <div><p>risk</p><p>score</p></div>
        <p>Site name: <span ${STORED_VALUE_ATTR}>Acme, a subsidiary of Example Inc.</span></p>
        <p ${ANALYST_TEXT_ATTR}>analyst note about ownership</p>
        <p style="display:none">hidden inventory</p>
        <div style="visibility:hidden"><p>invisible capacity</p></div>
        <button title="Owner view">Open</button>
        <dl><div style="display:contents"><dt>Term</dt><dd>redundant <i>copy</i></dd></div></dl>
        <p ${FIXED_STATEMENT_ATTR}="FS-14">Absence of a stored path is <b>not</b> evidence of absence.</p>
      </section>
      <section id="temporal"><p>${fs10}</p><p><strong>Note:</strong> ${fs10}</p><p>Site moved.</p></section>
    </main>`);
    const c = await page.evaluate(collect, { ...ARGS, roots: ["#other", "#temporal"] });
    const texts = c.blocks.map((b) => normaliseWhitespace(b.text));
    expect(texts).toContain(fs01);
    expect(texts).toContain(`${fs01}.`); // the inline <span> stays in the same block
    expect(texts).toContain("Nothing to see risk score here");
    expect(texts).toContain("Site name:"); // the stored value ends the block and is not scanned
    expect(texts.join("|")).not.toMatch(/subsidiary|analyst note|hidden inventory|invisible capacity/);
    expect(texts).toContain("Owner view");
    expect(texts).toContain("redundant copy"); // display: contents is transparent
    expect(c.analyst.map(normaliseWhitespace)).toEqual(["analyst note about ownership"]);
    const surface = (b: Block): WordingSurface => (b.root === "#temporal" ? "temporal" : "other");
    const failing = c.blocks.filter((b) => !checkBlock(b.text, surface(b)).pass).map((b) => normaliseWhitespace(b.text));
    expect(failing.sort()).toEqual([`${fs01}.`, `Note: ${fs10}`, "Nothing to see risk score here", "Owner view", "Site moved.", "redundant copy"].sort());
    expect(c.fixed.map((f) => [f.id, f.childElements])).toEqual([["FS-01", 0], ["FS-14", 1]]);
    expect(verdict(c).fixedProblems.map((p) => p.id)).toEqual(["FS-14"]);
    expect(verdict(c).warnings).toEqual(["ownership"]);
  });
});

test.describe("V2 surfaces on the real store", () => {
  let stack: Stack;
  test.beforeAll(async () => {
    await openRealStore();
    stack = await startStack();
  });
  test.afterAll(async () => {
    await stack.close();
    expect(storeHash()).toBe(EXPECTED_SHA256);
  });
  async function connect(page: Page): Promise<void> {
    await page.route("**/api/**", async (route) => {
      const u = new URL(route.request().url());
      await route.fulfill({ response: await route.fetch({ url: `${stack.base}${u.pathname}${u.search}` }) });
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByTestId("health")).toContainText("Relate 1.5.0");
    await page.getByTestId("tab-explorer").click();
  }
  const EXPLORER = ['[data-testid="explorer"]', "header"];
  async function open(page: Page, q: string, label: string): Promise<void> {
    await page.getByTestId("x-search").fill(q);
    await page.getByTestId("x-result").filter({ hasText: label }).first().click();
    await expect(page.getByTestId("x-node").first()).toBeVisible();
  }

  test("Explorer: empty state, search results, truncation, no match and a stored value with a listed term", async ({ page }) => {
    await connect(page);
    await expect(page.getByTestId("x-empty")).toBeVisible();
    await expectClean(page, EXPLORER, ["FS-22"]);
    await page.getByTestId("x-search").fill("baxter");
    await expect(page.locator('[data-fixed-statement="FS-29"]')).toHaveText(FIXED_STATEMENTS["FS-29"].text);
    await expectClean(page, EXPLORER, ["FS-29", "FS-22"]);
    await page.getByTestId("x-search").fill("zzzznomatch");
    await expect(page.getByTestId("x-results")).toContainText("No entity matches");
    await expectClean(page, EXPLORER);
    // Real stored value: Organization n382 is named "Wyeth Pharmaceuticals LLC, a subsidiary of Pfizer Inc.".
    await page.getByTestId("x-search").fill("wyeth");
    const stored = page.locator(`[data-testid="x-result"] [${STORED_VALUE_ATTR}]`, { hasText: "subsidiary" });
    await expect(stored).toHaveCount(1);
    await expectClean(page, EXPLORER);
    // Without the stored-value exclusion the same page would fail: the exclusion is doing real work on real data.
    const unmarked = verdict(await scan(page, EXPLORER, "data-no-such-attribute"));
    expect(unmarked.violations.some((x) => x.banned.includes("subsidiary"))).toBe(true);
  });

  test("Explorer: North Cove establishment, partial graph and inspector statements", async ({ page }) => {
    await connect(page);
    await open(page, "059140764", "Establishment");
    await expect(page.getByTestId("x-selected-title")).toContainText("Baxter Healthcare Corporation");
    await expect(page.getByTestId("x-partial")).toHaveText("Partial graph: 1 nodes have 853 relationships not loaded. Not a complete network.");
    await expect(page.getByTestId("x-degree")).toBeVisible();
    await expectClean(page, EXPLORER, ["FS-17", "FS-01", "FS-27"]);
  });

  test("Explorer: REGISTERED_BY path step and relationship inspector", async ({ page }) => {
    await connect(page);
    await open(page, "963711309", "Establishment"); // Hospira Worldwide, LLC (n1159): 6 AT and 1 REGISTERED_BY, all loaded
    await page.getByTestId("x-path-start").click();
    await page.locator('[data-testid="x-node"][data-key="n7"]').click();
    await page.getByTestId("x-find-path").click();
    await expect(page.getByTestId("x-path-step").first()).toContainText("–REGISTERED_BY→");
    await expectClean(page, EXPLORER, ["FS-05"]);
    await page.getByTestId("x-path-step").first().click();
    await expect(page.getByTestId("x-edge-inspector")).toContainText("REGISTERED_BY");
    const c = await expectClean(page, EXPLORER, ["FS-05", "FS-01"]);
    expect(c.fixed.filter((f) => f.id === "FS-05").length).toBeGreaterThanOrEqual(2); // inspector meaning + path step
  });

  test("Explorer: no stored path (product to its ingredient)", async ({ page }) => {
    await connect(page);
    await open(page, "0409-2026", "Product"); // Docetaxel n7431; its ingredient is reached only through CONTAINS
    await page.getByTestId("x-path-start").click();
    await page.locator('[data-testid="x-node"][data-label="Ingredient"]').first().click();
    await page.getByTestId("x-find-path").click();
    await expect(page.getByTestId("x-path-none")).toBeVisible();
    await expect(page.locator('[data-fixed-statement="FS-14"]')).toHaveText(FIXED_STATEMENTS["FS-14"].text);
    await expectClean(page, EXPLORER, ["FS-14"]);
  });

  test("Concentration: ranking, caveats and site detail", async ({ page }) => {
    await connect(page);
    await page.getByTestId("tab-concentration").click();
    await expect(page.getByTestId("x-conc-row").first()).toBeVisible();
    const roots = ['[data-testid="concentration"]', "header"];
    await expectClean(page, roots, ["FS-11", "FS-12", "FS-01"]);
    await page.getByTestId("x-conc-row").first().click();
    await expect(page.getByTestId("x-open-in-graph")).toBeVisible();
    await expectClean(page, roots, ["FS-11", "FS-12", "FS-01"]);
  });

  test("Label versions: TE-R9.2 applies, and FS-10 is one exact, separate block", async ({ page }) => {
    await connect(page);
    await page.getByTestId("tab-temporal").click();
    await expect(page.getByTestId("x-marker")).toHaveCount(2);
    const roots = [TEMPORAL_ROOT, "header"];
    const check = async () => {
      const c = await expectClean(page, roots, ["FS-10", "FS-19"]);
      const fs10 = c.fixed.filter((f) => f.id === "FS-10");
      expect(fs10).toHaveLength(1);
      expect(fs10[0]?.text).toBe(FIXED_STATEMENTS["FS-10"].text);
      // The words restricted by TE-R9.2 occur on this surface only inside that block.
      const withWords = c.blocks.filter((b) => b.root === TEMPORAL_ROOT && /\b(stopped|discontinued|moved|transferred|replaced)\b/i.test(b.text));
      expect(withWords.map((b) => normaliseWhitespace(b.text))).toEqual([FIXED_STATEMENTS["FS-10"].text]);
      expect(c.fixed.find((f) => f.id === "FS-19")?.text).toBe("The packaged store holds 2 stored version(s) of this document. DailyMed may hold more; intermediate versions are not compared.");
    };
    await check();
    // A document whose earlier version declares a site the later one does not (Dextrose, 0bfb32b2…).
    await page.getByTestId("x-doc").filter({ hasText: "0bfb32b2" }).click();
    await expect(page.getByTestId("x-changes")).toContainText("Declared in the earlier version, not the later:");
    await expect(page.getByTestId("x-marker")).toHaveCount(2);
    await check();
  });
});
