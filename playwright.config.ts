import { defineConfig, devices } from "@playwright/test";
// UI and e2e specs only (*.spec.ts). Vitest owns *.test.ts.
// UI specs mock every /api route in the browser, so the Vite dev server is the only process needed. No key, no network.
const PORT = 5175;
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  forbidOnly: !!process.env["CI"],
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  webServer: {
    command: `npm run dev --workspace web -- --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env["CI"],
    timeout: 60_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
