// E2E: the clean-clone test C-01..C-12 (scripts/clean-clone-test.sh) on a copy of this working tree.
// `--worktree` copies the files git would track (never .env), so uncommitted work is covered too. Offline, no key.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { EXPECTED_SHA256, ROOT, storeHash } from "./stack.js";

test("C-01..C-12 pass on a fresh copy: npm ci, npm run build, npm start, page and assets, G1 to G4 via API, clean stop", async () => {
  test.setTimeout(300_000);
  const env: NodeJS.ProcessEnv = { ...process.env, CLEAN_CLONE_HEALTH_LIMIT_MS: "20000" }; // shares the machine with parallel browser workers; the standalone script keeps 5 s
  delete env["OPENAI_API_KEY"];
  const { stdout } = await promisify(execFile)("bash", ["scripts/clean-clone-test.sh", "--worktree"], { cwd: ROOT, env, maxBuffer: 16 * 1024 * 1024 }).catch((e: { stdout?: string; stderr?: string }) => {
    throw new Error(`clean-clone failed\n${e.stdout ?? ""}\n${e.stderr ?? ""}`);
  });
  for (const id of ["C-01", "C-02", "C-03", "C-04", "C-05", "C-06", "C-07", "C-08", "C-09", "C-10", "C-11", "C-12"]) expect(stdout, id).toContain(`PASS ${id}`);
  expect(stdout).toContain("clean-clone: OK");
  expect(storeHash()).toBe(EXPECTED_SHA256);
});
