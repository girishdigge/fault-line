import { defineConfig, devices } from "@playwright/test";

// UI and e2e specs only (*.spec.ts). Vitest owns *.test.ts.
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  forbidOnly: !!process.env["CI"],
  reporter: "list",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
