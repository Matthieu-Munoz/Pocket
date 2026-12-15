// perf:web (Phase 7, Task F3): the web's first open and first sync with a
// year of data, and Home's and Activity's load figures, on the production
// build the E2E runner makes. Run from the repo root:
//
//   pnpm --filter @pocket/web e2e --config ../../scripts/perf/web/playwright.config.ts
//
// (the runner builds, makes the worlds and passes the run's env; this
// config only names its own spec). Figures go to stdout as `F3 …` lines and
// to /private/tmp/pocket-perf/web.json; the first unlock with the 12 words
// (first-unlock.spec.ts, add `first-unlock` to run it alone) as `F3-3 …`
// lines and to /private/tmp/pocket-perf/web-unlock.json.
import { defineConfig, devices } from "@playwright/test";
import type {
  StoreOptions,
  WorldOptions,
} from "../../../apps/web/e2e/fixtures";
import { syntheticYear } from "../../../packages/shared/src/fixtures/synthetic-year";

export default defineConfig<WorldOptions & StoreOptions>({
  testDir: ".",
  testMatch: ["*.spec.ts"],
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  timeout: 300_000,
  outputDir: "/private/tmp/pocket-perf/playwright",
  use: {
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  },
  projects: [
    {
      name: "year",
      use: {
        ...devices["Desktop Chrome"],
        world: "empty",
        // The synthetic year's today: juin's last day.
        today: "2027-07-04",
        seed: syntheticYear(7),
      },
    },
  ],
});
