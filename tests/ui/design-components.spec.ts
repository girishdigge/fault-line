// DS-T2 core components (DS-R3.1–3.5, DS-R10.1, V2-R2.15; design DS-D§3, DS-D§8). Runs against the dev-only component sheet
// at #/design. No API is called. Screenshots go to test-results/ds-t2/ (ignored test output).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { EXPLORE_NOTES } from "../../shared/explore/statements.js";
const ACCENT = "rgb(45, 212, 191)"; // --accent
async function openSheet(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#/design");
  await expect(page.getByTestId("design-sheet")).toBeVisible();
}
const css = (l: Locator, prop: string) => l.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
test.beforeEach(async ({ page }) => { await openSheet(page); });
test("component sheet screenshot at 1440x900", async ({ page }) => {
  await page.screenshot({ path: "test-results/ds-t2/component-sheet-1440x900.png" });
  await page.getByTestId("design-sheet").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.screenshot({ path: "test-results/ds-t2/component-sheet-1440x900-lower.png" });
});
test("Button: default, hover, active, focus-visible, disabled and selected states differ", async ({ page }) => {
  for (const name of ["Primary", "Secondary", "Ghost", "Danger"]) {
    const b = page.getByRole("button", { name, exact: true });
    const base = await css(b, "background-color");
    await b.hover();
    await expect.poll(() => css(b, "background-color"), { message: `${name} hover` }).not.toBe(base);
    await page.waitForTimeout(250); // let the 150ms transition settle
    const hover = await css(b, "background-color");
    await page.mouse.down();
    await expect.poll(() => css(b, "background-color"), { message: `${name} active` }).not.toBe(hover);
    await page.mouse.up();
    await page.mouse.move(0, 0);
  }
  const disabled = page.getByRole("button", { name: "Disabled", exact: true });
  await expect(disabled).toBeDisabled();
  expect(await css(disabled, "opacity")).toBe("0.4");
  expect(await css(disabled, "cursor")).toBe("not-allowed");
  const before = await css(disabled, "background-color");
  await disabled.hover({ force: true });
  expect(await css(disabled, "background-color")).toBe(before);
  const selected = page.getByRole("button", { name: "Selected", exact: true });
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  expect(await css(selected, "border-top-color")).toBe(ACCENT);
});
test("focus-visible ring is 2px accent with 1px offset on keyboard focus", async ({ page }) => {
  await page.getByRole("button", { name: "Primary", exact: true }).focus();
  await page.keyboard.press("Tab");
  const el = page.getByRole("button", { name: "Secondary", exact: true });
  await expect(el).toBeFocused();
  expect({ w: await css(el, "outline-width"), s: await css(el, "outline-style"), c: await css(el, "outline-color"), o: await css(el, "outline-offset") })
    .toEqual({ w: "2px", s: "solid", c: ACCENT, o: "1px" });
  // A mouse click does not show the ring.
  const other = page.getByRole("button", { name: "Ghost", exact: true });
  await other.click();
  expect(await css(other, "outline-style")).not.toBe("solid");
});
test("a utility overrides a component default (DS-R3.3)", async ({ page }) => {
  expect(await css(page.getByRole("button", { name: "Secondary", exact: true }), "height")).toBe("32px");
  expect(parseFloat(await css(page.getByTestId("ds-btn-override"), "height"))).toBeGreaterThan(32);
});
test("inputs: hover, focus-visible, disabled", async ({ page }) => {
  const input = page.getByRole("textbox", { name: "Name", exact: true });
  const base = await css(input, "border-top-color");
  await input.hover();
  expect(await css(input, "border-top-color")).not.toBe(base);
  await input.focus();
  expect(await css(input, "outline-color")).toBe(ACCENT);
  await expect(page.getByRole("textbox", { name: "Disabled input" })).toBeDisabled();
  await expect(page.getByRole("searchbox", { name: "Search sheet" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Mode" })).toBeVisible();
  const cb = page.getByRole("checkbox", { name: "Unchecked" });
  await cb.click();
  await expect(cb).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Disabled" })).toBeDisabled();
});
test("every icon-only control has an accessible name (DS-R10.1)", async ({ page }) => {
  const unnamed = await page.locator("button, [role=checkbox], a, input, select").evaluateAll((els) =>
    els.filter((el) => {
      const h = el as HTMLElement & { labels?: NodeListOf<HTMLLabelElement> };
      const name = el.getAttribute("aria-label") || [...(h.labels ?? [])].map((l) => l.textContent).join("") || (el.textContent ?? "") || (el as HTMLInputElement).placeholder || "";
      return name.trim() === "";
    }).map((el) => el.outerHTML.slice(0, 120)));
  expect(unnamed).toEqual([]);
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
});
test("DataTable: aria-sort toggles, rows reorder, header is sticky, numerals align right, rows select", async ({ page }) => {
  const table = page.getByRole("table", { name: "Declared sites" });
  const siteTh = table.getByRole("columnheader", { name: "Site" });
  const productsTh = table.getByRole("columnheader", { name: "Products" });
  await expect(siteTh).toHaveAttribute("aria-sort", "none");
  await expect(table.getByRole("columnheader", { name: "DUNS" })).not.toHaveAttribute("aria-sort", /.*/);
  const firstCell = () => table.locator("tbody tr").first().locator("td").nth(1).textContent();
  await productsTh.getByRole("button").click();
  await expect(productsTh).toHaveAttribute("aria-sort", "ascending");
  expect(await firstCell()).toBe("Example manufacturing site B");
  await productsTh.getByRole("button").click();
  await expect(productsTh).toHaveAttribute("aria-sort", "descending");
  expect(await firstCell()).toBe("Example manufacturing site C");
  await productsTh.getByRole("button").click();
  await expect(productsTh).toHaveAttribute("aria-sort", "none");
  await productsTh.getByRole("button").click();
  await siteTh.getByRole("button").click();
  await expect(productsTh).toHaveAttribute("aria-sort", "none");
  await expect(siteTh).toHaveAttribute("aria-sort", "ascending");
  expect(await css(productsTh, "position")).toBe("sticky");
  expect(await css(productsTh, "text-align")).toBe("right");
  const num = table.locator("tbody tr").first().locator("td").nth(3);
  expect(await css(num, "text-align")).toBe("right");
  expect(await css(num, "font-variant-numeric")).toContain("tabular-nums");
  await expect(table.getByRole("checkbox", { name: "Select row 100000002" })).toBeChecked();
  await table.getByRole("checkbox", { name: "Select row 100000001" }).click();
  await expect(table.locator("tbody tr[aria-selected=true]")).toHaveCount(2);
  await table.getByRole("checkbox", { name: "Select all rows" }).click();
  await expect(table.locator("tbody tr[aria-selected=true]")).toHaveCount(3);
});
test("ListRow holds two lines with no overflow and is not a Button", async ({ page }) => {
  const rows = page.getByTestId("ds-rows").locator(".ds-row");
  await expect(rows).toHaveCount(4);
  const m = await rows.evaluateAll((els) => els.map((el) => ({ s: el.scrollHeight, c: el.clientHeight, h: el.getBoundingClientRect().height, btn: el.classList.contains("ds-btn"), tag: el.tagName })));
  for (const r of m) { expect(r.s).toBeLessThanOrEqual(r.c); expect(r.btn).toBe(false); expect(r.h).toBeGreaterThan(40); }
  expect(m.map((r) => r.tag)).toEqual(["BUTTON", "BUTTON", "BUTTON", "A"]);
  const first = rows.first();
  expect(await first.locator(".ds-row-title").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true); // title truncates, row does not grow wider
  const base = await css(rows.nth(1), "background-color");
  await rows.nth(2).hover({ force: true });
  expect(await css(rows.nth(2), "opacity")).toBe("0.4");
  await rows.first().hover();
  expect(await css(rows.first(), "background-color")).not.toBe(base);
});
test("FixedStatement renders the catalogue text as a single text node", async ({ page }) => {
  const info = await page.getByTestId("ds-fixed").evaluate((el) => ({ n: el.childNodes.length, type: el.firstChild?.nodeType, text: el.textContent, id: el.getAttribute("data-fixed-statement") }));
  expect(info).toEqual({ n: 1, type: 3, text: EXPLORE_NOTES.noStoredPath, id: "FS-14" });
  const banner = await page.locator("[data-fixed-statement=FS-17]").evaluate((el) => ({ n: el.childNodes.length, text: el.textContent }));
  expect(banner).toEqual({ n: 1, text: "Partial graph: 3 nodes have 12 relationships not loaded. Not a complete network." });
});
test("ErrorBanner and EmptyState", async ({ page }) => {
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("E_QUERY");
  await expect(alert.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(alert.getByRole("button", { name: "Dismiss" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Loading sites" })).toBeAttached();
});
test("Menu: keyboard opens, moves, selects and closes with focus return", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Menu", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Copy" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  expect(await css(page.getByRole("menuitem", { name: "Rename" }), "background-color")).not.toBe("rgba(0, 0, 0, 0)");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // activates Copy
  await expect(menu).toBeHidden();
  await expect(page.getByText("Copied")).toBeVisible();
});
test("Dialog: keyboard opens, traps focus, Escape closes and returns focus", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Dialog", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Sheet dialog" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Focus is trapped here.");
  await page.screenshot({ path: "test-results/ds-t2/dialog-1440x900.png" });
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
test("Drawer opens from the keyboard and closes with Escape", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Drawer", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Sheet drawer" });
  await expect(drawer).toBeVisible();
  expect(await css(drawer, "right")).toBe("0px");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
test("Tabs: arrow keys move and select, selected state is styled", async ({ page }) => {
  const one = page.getByRole("tab", { name: "One" });
  await one.focus();
  await expect(one).toHaveAttribute("aria-selected", "true");
  expect(await css(one, "border-bottom-color")).toBe(ACCENT);
  await page.keyboard.press("ArrowRight");
  const two = page.getByRole("tab", { name: "Two" });
  await expect(two).toBeFocused();
  await expect(two).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveText("Second panel");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Three" })).toHaveAttribute("aria-selected", "true");
});
test("ToggleGroup: arrow keys move focus, Space selects", async ({ page }) => {
  const group = page.getByRole("radiogroup", { name: "Layout" });
  const radial = group.getByRole("radio", { name: "Radial" });
  await expect(radial).toHaveAttribute("data-state", "on");
  expect(await css(radial, "border-top-color")).toBe(ACCENT);
  await radial.focus();
  await page.keyboard.press("ArrowRight");
  const tree = group.getByRole("radio", { name: "Tree" });
  await expect(tree).toBeFocused();
  await page.keyboard.press("Space");
  await expect(tree).toHaveAttribute("data-state", "on");
  await expect(radial).toHaveAttribute("data-state", "off");
});
test("Popover and Tooltip open from the keyboard", async ({ page }) => {
  await page.getByRole("button", { name: "Popover", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Popover content")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Layers", exact: true }).focus();
  await expect(page.getByRole("tooltip")).toHaveText("Layers tooltip");
});
