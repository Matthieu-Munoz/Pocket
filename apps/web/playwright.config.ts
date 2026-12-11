// Playwright for the web app. Run it through `pnpm e2e` (scripts/e2e.ts),
// which provides the database and the port.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  // One server, one database: run tests in order.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  // Traces of failed tests; kept out of git (node_modules is ignored).
  // Home's pass keeps its own, so it doesn't wipe the first pass's.
  outputDir: `node_modules/.cache/playwright/test-results${process.env.E2E_HOME ? "-home" : ""}`,
  use: {
    baseURL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  // plan.spec.ts needs the fresh database (it runs Premiers pas) and leaves
  // the example plan behind; the other specs run on that plan, after it.
  // home.spec.ts, bars.spec.ts and Phase 4's pot specs run in a second pass (scripts/e2e.ts sets
  // E2E_HOME) on the seeded example world with the clock pinned to 10
  // December 2026. ahead.spec.ts and reports.spec.ts check the seed's own
  // figures, so they run first; close.spec.ts runs last, after Home's specs.
  projects: process.env.E2E_HOME
    ? [
        {
          name: "seed-figures",
          testMatch: ["ahead.spec.ts", "reports.spec.ts"],
          use: { ...devices["Desktop Chrome"] },
        },
        {
          name: "home",
          dependencies: ["seed-figures"],
          testMatch: [
            "accounts.spec.ts",
            "bars.spec.ts",
            "home.spec.ts",
            "plan-instalments.spec.ts",
            "pot-flows.spec.ts",
          ],
          use: { ...devices["Desktop Chrome"] },
        },
        // Closes novembre again, which moves décembre's figures: after
        // Home's specs, on what they leave.
        {
          name: "close",
          testMatch: ["close.spec.ts"],
          dependencies: ["home"],
          use: { ...devices["Desktop Chrome"] },
        },
      ]
    : [
        {
          name: "first-run",
          testMatch: ["open.spec.ts", "plan.spec.ts"],
          use: { ...devices["Desktop Chrome"] },
        },
        {
          name: "chromium",
          testIgnore: [
            "open.spec.ts",
            "plan.spec.ts",
            "accounts.spec.ts",
            "ahead.spec.ts",
            "home.spec.ts",
            "bars.spec.ts",
            "plan-instalments.spec.ts",
            "pot-flows.spec.ts",
            "close.spec.ts",
            "reports.spec.ts",
          ],
          dependencies: ["first-run"],
          use: { ...devices["Desktop Chrome"] },
        },
      ],
  // A production build (scripts/e2e.ts builds it first), or `next dev` with
  // E2E_DEV=1 (`pnpm e2e --dev`).
  webServer: {
    command: `pnpm exec next ${process.env.E2E_DEV === "1" ? "dev" : "start"} --port ${port}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
