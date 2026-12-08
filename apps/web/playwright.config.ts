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
  outputDir: "node_modules/.cache/playwright/test-results",
  use: {
    baseURL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  // plan.spec.ts needs the fresh database (it runs Premiers pas) and leaves
  // the example plan behind; the other specs run on that plan, after it.
  projects: [
    {
      name: "first-run",
      testMatch: ["open.spec.ts", "plan.spec.ts"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      testIgnore: ["open.spec.ts", "plan.spec.ts"],
      dependencies: ["first-run"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${port}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
