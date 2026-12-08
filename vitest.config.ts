import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Unit, data, agent and API suites. Playwright specs (*.spec.ts) run via `npm run test:e2e`.
    include: ["tests/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    environment: "node",
    passWithNoTests: true,
  },
});
