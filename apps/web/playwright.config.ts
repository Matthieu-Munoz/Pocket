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
  "shell.spec.ts",
  "typed-amounts.spec.ts",
  "accounts.spec.ts",
  "addresses.spec.ts",
  "audit-tour.spec.ts",
  "audit-clicks.spec.ts",
  "finish-shots.spec.ts",
  "activity.spec.ts",
  "activity-actions.spec.ts",
  "activity-pages.spec.ts",
  "add.spec.ts",
  "subscriptions.spec.ts",
  "gate.spec.ts",
  "leave.spec.ts",
  // On no world: the specs' own connection, the kit's button (they need no plan).
  "db.spec.ts",
  "press.spec.ts",
  "objects.spec.ts",
  "ahead-account.spec.ts",
  "ahead.spec.ts",
  "bars.spec.ts",
  "changes.spec.ts",
  "close.spec.ts",
  "comptes-actions.spec.ts",
  "compact-width.spec.ts",
  "dialogs.spec.ts",
  "discovery.spec.ts",
  "early-click.spec.ts",
  "first-load.spec.ts",
  "home.spec.ts",
  "home-pages.spec.ts",
  "own-month.spec.ts",
  "plan-instalments.spec.ts",
  "plan-rollover.spec.ts",
  "pot-flows.spec.ts",
  "reach.spec.ts",
  "reports.spec.ts",
  "server-error.spec.ts",
  "settings.spec.ts",
  "setup-edits.spec.ts",
  "setup-flow.spec.ts",
  "separator.spec.ts",
  "undated.spec.ts",
  "visual.spec.ts",
];

// On the example world, the date pinned to Sunday 13 December 2026, the
// example check-in's (weekly-check-in.md § The example; Phase 6 gate).
const SEEDED_SUNDAY = ["check-in.spec.ts", "check-in-opens.spec.ts"];

// The first month, started from the balances (owner round 4, design §7): one
// file, a project for each day it is checked on, its tests tagged by theirs.
const FIRST_MONTH = "first-month.spec.ts";
const FIRST_MONTH_DAYS = [
  "2026-12-05",
  "2026-12-15",
  "2026-12-31",
  "2027-01-04",
];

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
    // Sign-out redirects can reach the Google script before a spec ends.
    // Only explicit local stand-ins may answer it, even on an online host.
    launchOptions: {
      args: ["--host-resolver-rules=MAP accounts.google.com ~NOTFOUND"],
    },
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
    // The first-run tour, on a new Pocket and a new browser: it writes
    // nothing, so the file's tests share the Pocket.
    {
      name: "tour",
      testMatch: ["tour.spec.ts"],
      use: {
        ...chrome,
        world: "empty",
        pocket: "world",
        today: "2026-12-05",
        tour: "first",
        tips: "first",
      },
    },
    // Premiers pas by hand, from an empty database; saves what it leaves as
    // the `plan` world.
    {
      name: "plan",
      testMatch: ["plan.spec.ts"],
      // A fresh account's Pocket (local-first: nothing in the relay yet, so
      // its first pull completes empty and the first run opens Premiers
      // pas): one Pocket for the whole file, its tests a chain.
      // On the budget month's first day: its opening and its whole-month
      // shares don't depend on the day the suite runs.
      use: {
        ...chrome,
        world: "empty",
        pocket: "world",
        today: "2026-12-05",
      },
    },
    // Every other spec runs on the example plan plan.spec.ts entered.
    {
      name: "on-plan",
      testIgnore: [
        "open.spec.ts",
        "plan.spec.ts",
        "tour.spec.ts",
        FIRST_MONTH,
        ...SEEDED,
        ...SEEDED_SUNDAY,
      ],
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
    ...FIRST_MONTH_DAYS.map((today) => ({
      name: `first-month-${today}`,
      testMatch: [FIRST_MONTH],
      grep: new RegExp(`@${today}`),
      use: { ...chrome, world: "seeded" as const, today },
    })),
  ],
});
