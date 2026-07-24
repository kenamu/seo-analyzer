import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, ".env.local") });

// A per-run port prevents stale local dev servers from blocking or being
// accidentally reused by the test suite.
const PORT = process.env.E2E_PORT ?? String(31_000 + (process.pid % 10_000));
// Playwright reloads this config in worker processes. Persist the chosen port
// into their inherited environment so every process uses the same base URL.
process.env.E2E_PORT = PORT;
const BASE_URL = `http://localhost:${PORT}`;
const NEXT_DIST_DIR = ".next-e2e";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT,
      E2E_TEST_MODE: "1",
      NEXT_PUBLIC_APP_URL: BASE_URL,
      GOOGLE_OAUTH_REDIRECT_URI: `${BASE_URL}/api/google/callback`,
      NEXT_DIST_DIR,
      GSC_WORKER_SECRET: "e2e-worker-secret-with-at-least-32-characters",
    },
  },
});
