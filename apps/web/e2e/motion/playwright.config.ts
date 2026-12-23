// The motion probe (e2e/motion): apart from the E2E suite, on the same
// worlds and servers (scripts/e2e.ts makes them).
//
//   pnpm --filter @pocket/web e2e --config e2e/motion/playwright.config.ts [-g "plan · 390"]
//
// Each test is a screen in one mode ("home · 390 · normal"), and takes a
// grep on that name; PROBE_ONLY filters the interactions inside. The report
// goes to node_modules/.cache/motion-probe/report.md (and .json).
import { defineConfig, devices } from "@playwright/test";
import {
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import type { StoreOptions, WorldOptions } from "../fixtures";

const chrome = devices["Desktop Chrome"];
const seed = {
  ...exampleWorld,
  transactions: [...exampleWorld.transactions, ...exampleNovembreTransactions],
};

export default defineConfig<WorldOptions & StoreOptions>({
  testDir: ".",
  testMatch: ["*.probe.ts"],
  workers: Number(process.env.E2E_WORKERS) || 10,
  fullyParallel: true,
  timeout: 240_000,
  reporter: [["dot"], ["./reporter.ts"]],
  outputDir: "../../node_modules/.cache/motion-probe/test-results",
  use: { locale: "fr-FR", timezoneId: "Europe/Paris", ...chrome },
  projects: [
    {
      name: "thursday",
      grepInvert: /@sunday/,
      use: { world: "seeded", today: "2026-12-10", seed },
    },
    {
      name: "sunday",
      grep: /@sunday/,
      use: { world: "seeded", today: "2026-12-13", seed },
    },
  ],
});
