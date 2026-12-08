// T7.1 stale-result guard (requirement 12.3; design §8): start A, cancel, start B, replay A's events -> nothing from A renders.
// Cancel and new-start must bump currentId BEFORE their request is sent. AI mocked; no network.
import { expect, test } from "@playwright/test";
import { done, mockApi, sse, step } from "./mock-api";

const A = "01JTESTA0000000000000000AA";
const B = "01JTESTB0000000000000000BB";

type Hook = { deliver(name: string, data: string): boolean; state(): { currentId: string | null; steps: unknown[]; panels: unknown } };

test("events and results from a cancelled investigation never render", async ({ page }) => {
  const seen: { kind: string; browserId: string | null; id: string | null }[] = [];
  await mockApi(page, {
    ids: [A, B],
    streams: {
      // A never finishes on its own: one step, no done.
      [A]: sse(A, [step(0, "A_STEP_BEFORE_CANCEL")]),
      [B]: sse(B, [step(0, "B_STEP"), done]),
    },
    onRequest: (kind, browserId, id) => seen.push({ kind, browserId, id }),
  });
  await page.goto("/");

  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("trace-step")).toHaveCount(1);
  await expect(page.getByText("A_STEP_BEFORE_CANCEL")).toBeVisible();

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("run-state")).toContainText("CANCELLED");

  await page.getByRole("button", { name: /G2/ }).click();
  await expect(page.getByText("B_STEP")).toBeVisible();
  await expect(page.getByText("A_STEP_BEFORE_CANCEL")).toHaveCount(0);

  // Replay A's events now (including one it never sent before), through the same acceptance path as the stream.
  const accepted = await page.evaluate(
    ({ a }) => {
      const h = (window as unknown as { __faultLine: Hook }).__faultLine;
      const msg = (payload: object) => JSON.stringify({ ...payload, id: a });
      return [
        h.deliver("step", msg({ step: { call: 1, tool: "A_STALE_STEP", ok: true, rows: 1, ms: 1, error: null } })),
        h.deliver("panel", msg({ panels: { subject: { establishment: { duns: "1", fei: null, name: "A_STALE_SUBJECT", address: null } } }, incomplete: false })),
        h.deliver("finding", msg({ finding: { headline: "A_STALE_HEADLINE" } })),
        h.deliver("state", msg({ state: "ERROR_INTERNAL", reason: "A_STALE_STATE" })),
        h.deliver("done", msg({ state: "ERROR_INTERNAL", reason: "A_STALE_STATE" })),
      ];
    },
    { a: A },
  );
  expect(accepted).toEqual([false, false, false, false, false]);
  for (const text of ["A_STALE_STEP", "A_STALE_SUBJECT", "A_STALE_HEADLINE", "ERROR_INTERNAL"]) {
    await expect(page.getByText(text)).toHaveCount(0);
  }
  await expect(page.getByTestId("trace-step")).toHaveCount(1);
  await expect(page.getByTestId("run-state")).toContainText("COMPLETED");

  // Ordering: the browser's currentId was already bumped when each request went out.
  const startA = seen[0];
  const cancelA = seen[1];
  const startB = seen[2];
  expect(startA).toMatchObject({ kind: "start", browserId: null });
  expect(cancelA).toMatchObject({ kind: "cancel", id: A });
  expect(cancelA?.browserId).not.toBe(A);
  expect(startB).toMatchObject({ kind: "start", browserId: null });
});

test("a start reply that arrives after cancel is not bound and is cancelled on the server", async ({ page }) => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  const cancelled: string[] = [];
  await page.route("**/api/health", (r) => r.fulfill({ json: { store: { sha256: "a".repeat(64), nodes: 1, relationships: 1 }, relate: "1.5.0", ai: { status: "not-configured", model: "gpt-6-luna" } } }));
  await page.route("**/api/guided", (r) => r.fulfill({ json: { guided: [{ id: "G1", title: "t" }] } }));
  await page.route("**/api/investigations", async (r) => {
    await gate;
    return r.fulfill({ status: 202, json: { id: A } });
  });
  await page.route(/\/events$/, (r) => r.fulfill({ headers: { "content-type": "text/event-stream" }, body: sse(A, [step(0, "A_LATE_STEP")]) }));
  await page.route(/\/cancel$/, (r) => {
    cancelled.push(r.request().url());
    return r.fulfill({ status: 202, json: {} });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  release();
  await expect.poll(() => cancelled.length).toBe(1);
  expect(cancelled[0]).toContain(A);
  await expect(page.getByText("A_LATE_STEP")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __faultLine: Hook }).__faultLine.state().currentId)).toBeNull();
});
