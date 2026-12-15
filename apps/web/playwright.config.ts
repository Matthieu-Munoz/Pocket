// Playwright for the web app. Run it through `pnpm e2e` (scripts/e2e.ts),
// which builds the app and makes the run's worlds first. Every spec file runs on its own copy of its
// project's world and its own server (e2e/world.ts, e2e/fixtures.ts), so the
// files run in parallel and a targeted run runs only what it names (and
// plan.spec.ts, for the specs on the plan it leaves).

import { defineConfig, devices } from "@playwright/test";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import type { StoreOptions, WorldOptions } from "./e2e/fixtures";

const chrome = devices["Desktop Chrome"];

// On the example world, the clock pinned to its Thursday 10 December 2026.
// The screens on the browser's store read it from the relay (`seed`).
const SEEDED = [
  "accounts.spec.ts",
  "activity.spec.ts",
  "activity-pages.spec.ts",
  "add.spec.ts",
  "subscriptions.spec.ts",
  "gate.spec.ts",
  "leave.spec.ts",
  // On no world: the specs' own connection, the kit's button (they need no plan).
  "db.spec.ts",
  "press.spec.ts",
  "ahead.spec.ts",
  "bars.spec.ts",
  "changes.spec.ts",
  "close.spec.ts",
  "compact-width.spec.ts",
  "dialogs.spec.ts",
  "early-click.spec.ts",
  "first-load.spec.ts",
  "home.spec.ts",
  "own-month.spec.ts",
  "plan-instalments.spec.ts",
  "plan-rollover.spec.ts",
  "pot-flows.spec.ts",
  "reach.spec.ts",
  "reports.spec.ts",
  "server-error.spec.ts",
  "settings.spec.ts",
  "separator.spec.ts",
  "visual.spec.ts",
];

// On the example world, the date pinned to Sunday 13 December 2026, the
// example check-in's (weekly-check-in.md § The example; Phase 6 gate).
const SEEDED_SUNDAY = ["check-in.spec.ts"];

// `next dev` takes one server per app directory: one worker at a time.
const dev = process.env.E2E_DEV === "1";

export default defineConfig<WorldOptions & StoreOptions>({
  testDir: "e2e",
  // Files in parallel, each on its own database and server; a file's tests
  // in order. E2E_WORKERS overrides.
  workers: dev ? 1 : Number(process.env.E2E_WORKERS) || "50%",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  // Traces of failed tests; kept out of git (node_modules is ignored).
  outputDir: "node_modules/.cache/playwright/test-results",
  use: {
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  projects: [
    // From an empty database.
    {
      name: "first-run",
      testMatch: ["open.spec.ts"],
      use: { ...chrome, world: "empty" },
    },
    // Premiers pas by hand, from an empty database; saves what it leaves as
    // the `plan` world.
    {
      name: "plan",
      testMatch: ["plan.spec.ts"],
      // A fresh account's Pocket (local-first: nothing in the relay yet, so
      // its first pull completes empty and the first run opens Premiers
      // pas): one Pocket for the whole file, its tests a chain.
      use: { ...chrome, world: "empty", pocket: "world" },
    },
    // Every other spec runs on the example plan plan.spec.ts entered.
    {
      name: "on-plan",
      testIgnore: ["open.spec.ts", "plan.spec.ts", ...SEEDED, ...SEEDED_SUNDAY],
      dependencies: ["plan"],
      // The Pocket plan.spec.ts left, its store opened in every test.
      use: { ...chrome, world: "plan", pocket: "world" },
    },
    {
      name: "seeded",
      testMatch: SEEDED,
      // The example world in the browser's store too (local-first).
      use: {
        ...chrome,
        world: "seeded",
        today: "2026-12-10",
        seed: exampleWorld,
      },
    },
    {
      name: "seeded-sunday",
      testMatch: SEEDED_SUNDAY,
      use: {
        ...chrome,
        world: "seeded",
        today: "2026-12-13",
        seed: exampleWorld,
      },
    },
  ],
});
