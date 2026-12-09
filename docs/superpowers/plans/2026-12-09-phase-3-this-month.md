# Phase 3: This month (M3) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [x]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** Home answers "how much can I still spend this month?" on the web and on Android, with the same figures online and offline: _Reste à dépenser_, per day, this week, line progress, what's still due (validate or skip it), hors plan, moving money between lines, the subscriptions page; automatic lines log themselves on the server; Android gets setup and Plan editing.

**Architecture:** the engine's `month.ts` turns a `MonthInput` into every Home figure. The server builds the input with `loadMonthInput` and answers the Home bundle (`GET months/:month/summary`); it materializes automatic entries (`ensureAutomaticLogged`) before summary, bootstrap and sync. The web reads the bundle through the months service in Server Components. The phone never calls the bundle for a cached month: it builds the same `MonthInput` from its cache with the queue applied and runs the same engine, so a figure moves offline exactly as online. Wording both apps show comes from `@pocket/shared` view helpers, never an app copy.

**Tech Stack:** as Phase 2. No new dependency is planned; a lane that needs one says so in its report.

**Spec:** [02-concepts.md](../../spec/02-concepts.md) (Left to spend, Line progress, Weekly lines, Rollover, Lines on their day, First month after setup), [screens/home.md](../../design/screens/home.md), [screens/subscriptions.md](../../design/screens/subscriptions.md), [screens/setup.md](../../design/screens/setup.md) and [screens/plan.md](../../design/screens/plan.md) (Android), [patterns.md](../../design/patterns.md) (Month navigation, Planned vs real, Overspending and moving money, Due and automatic items, First-run setup, Offline and sync), [components/pocket-components.md](../../design/components/pocket-components.md) (Hero amount, Summary figures, Line progress, Line row, Upcoming row, Home banner, Move money sheet, Schedule summary, Subscription totals, Setup progress, Example data), [components/pocket-controls.md § On a brand surface](../../design/components/pocket-controls.md), [06-motion-haptics.md](../../design/06-motion-haptics.md) (the number settles, due confirmed), the [rebrand plan § Task O7](2026-12-08-rebrand.md) (splash target), and the frozen contracts in [roadmap §2](2026-12-08-v1-roadmap.md#2-frozen-contracts-phase-0-output).

## What this phase takes from earlier ones

- **Phase 2 and wave 2c are in `main`** (`1e871fe`). Production runs `c3e0b33` (Phase 2 before wave 2c). The Phase 1 and Phase 2 owner gates are still open ([phase 2 § Gate](2026-12-08-phase-2-logging.md#gate-written-9-december-from-the-wave-2b-outcome-and-git-history)).
- **Moved into this phase** by the Phase 2 plan and wave 2c ([hardening § Decisions](2026-12-09-phase-2-hardening.md#decisions-taken-for-this-wave-orchestrator)): validating and skipping due items and their snackbar; the `due.validate` and `due.skip` sync kinds (today `rejected` `unsupported`); line progress in Activity filtered by a line; _Reste à dépenser aujourd’hui_ on setup step 6; Home taking over _Reprendre les premiers pas_ from web Plan (repass R37); setup finishing on Home instead of Plan; Plan on the phone for a month outside the cache (_Disponible en ligne_ until a month route exists); the on-brand text button (rebrand § Decisions after wave R); the splash's exit target and `ready` gate (rebrand O7 Step 5).
- **Already done, don't redo:** bootstrap sends next month's rows (wave 2c S8); the Android shared month and its 30-minute reset (wave 2c U5); `SYNC_BATCH_MAX` 100 and per-op savepoints in sync (wave 2c).
- **Hands on to later phases:** the banners and hero buttons whose destination isn't built (Decisions); pot-paid bills in _committed_ (Phase 4, engine-pots); closed months' plan from snapshots and the close flow (Phase 5).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 2 plan's constraints](2026-12-08-phase-2-logging.md#global-constraints) applies. In particular, for this phase:

- Integer cents. _Par jour_ = `floor(leftToSpend ÷ daysLeft)`; _cette semaine_ = `floor(leftToSpend × daysLeftInWeekInMonth ÷ daysLeft)` from the unrounded quotient; both 0 when _Reste à dépenser_ ≤ 0. Weekly planned = `Math.round(weekly × days ÷ 7)`.
- **A transaction belongs to month `m`** when `countsFor = m`, or `countsFor` is null and its date is in `budgetMonthRange(m)` (Phase 2 Decisions). Every engine month function decides membership itself: `input.transactions` may hold rows of other months (this week's days in the previous month).
- Line order is plan order everywhere (group order, then line order), never re-sorted. Subscriptions are the one exception (monthly equivalent, largest first; subscriptions.md).
- UI copy only from 09-content, written with French typography; a missing string is a contract change request. Text both apps show (hero states, row meta, spoken labels, snackbars, subscription units) comes from the `packages/shared/src/ui/home.ts` and `ui/subscriptions.ts` helpers (lane home-shared).
- Pencil for planned, ink for real (patterns § Planned vs real); no red near money; overspend uses `pocket.over` stripes only.
- Tokens only; the hero is the screen's one brand surface and its buttons are `text` buttons with the `onBrand` look, never a pill.
- Don't edit `package.json`, `pnpm-lock.yaml`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/tokens/**` (orchestrator). `packages/shared/src/ui/**` is orchestrator-owned except the two files lane home-shared owns.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, its package's tests (`scripts/swarm/test-db.sh up` first for integration tests); web lanes also the E2E specs they touch, with axe (repass R38). Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to the scratchpad, `rmdir` when done.

## Review Focus

1. **A week straddling two budget months.** Start day 5, week Monday 2027-01-04 → Sunday 2027-01-10. On Monday the 4th (décembre's last day) _cette semaine_ counts 1 day. On Tuesday the 5th (janvier's first day) Courses' week bar includes Monday's 4 janvier spending, which still counts in décembre's month figures and not in janvier's. Tests: Task E2 (engine), Task D3 (the phone's input holds Monday's row).
2. **Automatic lines nobody opened the app for.** The due day passes with the app closed for two months: each open month gets exactly one entry per automatic line; two concurrent calls (web and phone) give one; a deleted entry comes back as _à valider_ and is never logged again. Tests: Task E3, Task A2.
3. **Validating twice, late, offline.** The same `due.validate` sent twice gives one transaction; validating novembre's salary on 7 décembre (novembre not closed) counts for novembre; validated offline, the hero moves at once and the server agrees after sync; undo before and after sending. Tests: Task A3, Task D2.
4. **Moving money exactly.** Capped at the source's room; a weekly line gets an extra, its weekly amount untouched; an existing override is adjusted, not duplicated; undo restores the previous overrides exactly (none → deleted); between spending lines _Reste à dépenser_ doesn't change, from an unsettled savings line it rises by the amount; a closed month refuses. Tests: Task E4, Task A4.
5. **Offline equals online.** For the same data (the example world, then with a queued expense, validate and skip), the phone's figures equal the server's summary to the cent. Tests: Task D3, the orchestrator's check between waves, the gate.

## Waves

| Wave | Lanes (parallel)                                                           | Starts after                                                |
| ---- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| K    | orchestrator: Task K1 (contract changes)                                   | the owner's review of this plan                             |
| 3a   | engine-month, home-shared, api-month, mobile-month-data, mobile-plan-setup | K1 committed on `phase-3`                                   |
| 3b   | web-home, mobile-home, subscriptions                                       | 3a merged and the orchestrator's between-waves step (below) |

Lane branches `p3/<lane>` from `phase-3` (`scripts/swarm/lane.sh new 3 <lane>`), run with the `pocket-wave` workflow, merged into `phase-3` by the orchestrator after review.

Gate: `pnpm verify --docker` green in a clean worktree; the web E2E covers Home on the seed (golden figures), validate with undo, skip with undo, move money with undo, subscriptions, all with axe; web screenshots of Home and Subscriptions, compact and expanded, light and dark, and Home's zero, negative, closed, past-unclosed and future states; emulator: Home on the seed shows the web's figures; airplane mode on, log an expense and validate Électricité, the hero moves by the same amounts as the web shows after sync; a fresh database → Android setup → Home equals the web; a cold start's splash exits into the hero. Then the roadmap's gate: Home on both apps shows the owner's real _left to spend_ and they agree (needs Phase 3 in production: the owner's word).

## Decisions taken for this phase (orchestrator)

- **Lanes.** The roadmap's five become eight. **home-shared** (new, 3a) writes the wording helpers both apps share, so 3b's two Home lanes can't drift. **mobile-month-data** (new, 3a) gives the phone the month input, the due operations in the queue and the month fetch, so mobile-home is only screens. **subscriptions** (new, 3b) takes the subscriptions page off web-home and mobile-home and does both apps. The roadmap's Phase 3 card is updated in the commit of this plan.
- **Contract changes, landed first (Task K1)**, so no 3a lane edits a contract file:
  - `planMoveRequestSchema.toLineId` becomes `idSchema.nullable()`: null is the move from a negative hero (the shortfall itself, savings sources only), which lowers the source's plan and changes no other line.
  - `planMoveResponseSchema` gains `previous: { lineId: Id; month: MonthKey; amount: Cents | null }[]` (each touched line's override before the move; null = none), and `dueSkipResponseSchema` gains `previous: Cents | null`, so undo puts back exactly what was there through the existing `PUT/DELETE lines/[id]/overrides/[month]`.
  - Engine: `moveMoney(input, from: Id, to: Id | null, amount)`; new `moveSources(input: MonthInput, today: IsoDate, target: { lineId: Id | null; amount: Cents }): MoveSources` with `MoveSources = { spending: { lineId: Id; room: Cents }[]; savings: { lineId: Id; room: Cents }[]; preselected: Id | null }` (stub, type and `it.todo` list), roadmap §2.3 updated.
  - `loadMonthInput(db, month, today)` (roadmap §2.3): `today` decides which extra rows this week needs.
  - `CONFLICT_MESSAGES.monthClosed` = _[mois] est clôturé : ses montants ne changeront pas._ (the 09-content string, as a function of the month), for validate, skip and move in a closed month (409 `conflict`).
- **A pinned "today" for tests and the emulator.** Nothing can fix the date today, and the golden figures need Thursday 10 December 2026. K1 adds `serverToday(now?: Date): IsoDate` in `apps/web/src/server/today.ts`, which honours `POCKET_TODAY=YYYY-MM-DD` unless `NODE_ENV` is `production` (the server refuses to start with both, like `POCKET_DEV_SIGN_IN` in the Google accounts plan), and switches every route's `todayIn(POCKET_TIME_ZONE, new Date())` to it. K1 doesn't change the E2E setup (one `next dev` server for every spec, the others on the real clock): web-home runs its Home spec against a second Playwright web server pinned with `POCKET_TODAY=2026-12-10` on its own database, or seeds relative to the real date. On the phone, mobile-month-data adds `deviceToday()` in `data/today.ts`, honouring `EXPO_PUBLIC_POCKET_TODAY` only under `__DEV__`; every mobile screen reads today through it.
- **What a validated due item writes** (server and the phone's optimistic copy, the same fields): `source: "due"`, `occurrenceMonth` = the item's month, `countsFor` = the item's month (always, patterns § Income early or late), `lineId`, the request's `amount`, `date` and `accountId`; type `income` for an income line, `expense` for a bill, `transfer` for a savings line with `toAccountId` = the line's pot's account and `toPotId` = the line's `potId` (a savings line always has a pot). `transactionId` (client id) makes it idempotent: a second validate with the same id answers the stored row. A due date after today is allowed for _Valider_ early, but the transaction's `date` is never after today (no future transactions).
- **Skip** is an override of 0 for (line, month), created or replacing one; its response carries the previous amount.
- **Automatic entries.** `ensureAutomaticLogged(db, today)` logs, for every month from the month after the last close (or the first budget month) through the current one, each `automaticToLog` entry: `source: "automatic"`, `occurrenceMonth`, dated on its due date, at the planned amount, on `entry.accountId ?? settings.defaultAccountId` (none: not logged). An occurrence with any transaction on its line for the month, live or deleted, is never logged: a deleted automatic entry makes `dueItems` answer that occurrence as `due` with `automatic: false` (it shows _À valider_ with _Valider_). Inserts use the partial unique index (`on conflict do nothing`).
- **Due item status** (`dueItems`): `settled` when a live transaction on the line counts for the month (`actual` = their net sum); `skipped` when the planned amount is 0 and it isn't settled; otherwise `due` when the due date ≤ today, `upcoming` after. Sorted by due date, then plan order. Home's _À venir_ lists `due` and `upcoming`.
- **The phone's figures.** For any cached month, mobile-home computes Home from `monthInputFor(local, month)` (mobile-month-data) and the engine, online or not; it never calls `monthSummary` for it. For a past month outside the cache it fetches `monthSummary` online, and shows _Disponible en ligne_ offline. Future months need only the plan (lines, overrides, rules), which the cache has. An automatic line due today and not synced yet stays in _À venir_ as automatic until the sync brings its entry; it already counts at its planned amount.
- **Moving money is online only on Android** (_Disponible en ligne_ offline, patterns § The move-money flow); validate and skip work offline (queued).
- **Not in Phase 3** (clients don't show these yet): the banners _Novembre est terminé_ (Phase 5), _Le point de la semaine_ (Phase 6) and pending transfers (Phase 4); the hero's _Clôturer novembre_, _Voir la clôture_ and _Voir les mois à venir_ buttons (Phase 5). The banner helper takes all four inputs so those phases only switch theirs on. Android shows the sync-failed banner; the web has none in Phase 3. Pot-paid bills (Phase 4) count as plain bills until then.
- **Home is the landing page.** Web: `apps/web/src/app/(app)/page.tsx` replaces the `app/page.tsx` redirect; setup's _Commencer_ lands on `/`; the _Reprendre les premiers pas_ section on Plan (R37) goes, because Home's empty state before setup carries it. Android: Home's empty state before setup opens `/setup`.

---

## Orchestrator, Wave K

### Task K1: contract changes

**Files:** `packages/shared/src/api/months.ts`, `packages/shared/src/engine/{month.ts,month.test.ts,types.ts,index.ts}`, the messages module and 09-content § Errors (`monthClosed`), `apps/web/src/server/today.ts` and the routes that read today, `apps/web/src/instrumentation.ts` (the production refusal), roadmap §2.3 and the Phase 3 card.

- [x] **Step 1:** the schema changes in Decisions, with a round-trip test in `api/routes.test.ts` (a move with `toLineId: null` parses; a response without `previous` doesn't).
- [x] **Step 2:** `moveSources` stub (throws `NotImplementedError`), `MoveSources` type, its `it.todo` list (Task E4's cases); `moveMoney`'s `to: Id | null`.
- [x] **Step 3:** `serverToday` with tests (override honoured in test, ignored without the variable, a malformed value refused at start, refused with `NODE_ENV=production`); routes switched; the existing E2E still green with `POCKET_TODAY` unset.
- [x] **Step 4:** `pnpm --filter @pocket/shared test`, `pnpm --filter @pocket/web test`, `pnpm typecheck`, `pnpm lint`. Commit `feat: phase 3 contracts: move from the hero, undo data, move sources, monthClosed, a pinned today for tests`.

### Outcome of wave K (orchestrator, 9 December)

The owner approved this plan on 9 December. K1 landed as planned, with two changes:

- **`monthClosedMessage(month: MonthKey): string`** in `packages/shared/src/api/errors.ts`, not a `CONFLICT_MESSAGES.monthClosed` entry: that table holds plain strings and this message names the month (_Novembre est clôturé : ses montants ne changeront pas._). Its 09-content § Errors row is added. api-month uses it for the 409s of validate, skip and move.
- **The E2E setup is unchanged.** `serverToday()` (`apps/web/src/server/today.ts`) now feeds every route and page loader that read today, and `apps/web/src/instrumentation.ts` checks `POCKET_TODAY` once at server start (refused in production or when malformed). Pinning a server for the Home spec is web-home's job (Decisions). The production refusal is unit-tested; a real production server start with the variable set wasn't tried.

Also in K1: `toLineId` nullable and `previous` on the move and skip answers (`previousOverrideSchema`, `PreviousOverride`), `MoveSources` and the `moveSources` stub with its `it.todo` list, `moveMoney`'s `to: Id | null`, roadmap §2.3.

CI for K1: `pnpm lint` ✓, `pnpm typecheck` ✓, `pnpm --filter @pocket/shared test` ✓ (471 passed, 3 skipped, 35 todo), `pnpm --filter @pocket/web test` ✓ (792), `pnpm --filter @pocket/web e2e` ✓ (39).

### Settled before wave 3a (orchestrator, 9 December)

The owner asked for every open question to be answered before 3a. These win over anything above.

- **The Phase 1 and Phase 2 owner gates** (the real plan entered, a day of real logging) are still recorded as open. They don't block 3a or 3b: no lane depends on them. They do come before Phase 3's own gate, which reads the owner's real plan in production; production already holds 5 lines, 3 accounts and a start-day rule (wave 2c shipped note), so the plan is partly entered.
- **_Dont avant Pocket_.** The breakdown's extra row in the first month is the part of _Déjà dépensé_ entered at setup step 6: before-Pocket expenses − refunds on spending lines and hors plan. Income and bills checked at step 6 are already in _Revenus attendus_ and _Charges et épargne_ at their actuals, so they aren't in it. `leftToSpendSchema` gains `beforePocketSpent` (landed with this section); the engine fills it; the row shows only when it isn't 0.
- **The first budget month** is the earliest `month_start_rules.fromMonth`. `GET months` and every month switcher start there. `ensureAutomaticLogged` covers from the later of that month and the month after the latest close that isn't reopened, through the current month.
- **Automatic entries due before setup.** Setup's month is the first budget month, so an automatic bill due earlier that month and not checked at step 6 gets logged on its due date. It counts in the budget (it was paid) but not in the balance, because it predates the account's `startingDate` (Phase 2, Decisions after wave 2a). No double count.
- **Production at Phase 3's deploy.** The first summary, bootstrap or sync after the deploy writes the automatic entries already due on the owner's real lines. That is the feature, not a migration; the ship report lists the rows it wrote.
- **One checkout.** Lanes work in their own worktrees. In the main checkout only this session commits while Phase 3 runs; another session fast-forwarded `ccbcb57` here on 9 December, harmlessly (it is on `main` too). The coordinator is asked to keep other work out of this folder.
- **Emulator in 3a:** only mobile-plan-setup uses it (Task P2 Step 3), inside the lock. mobile-month-data has no emulator step.
- **Lane notes** passed to the wave workflow: api-month and mobile-month-data write the assertions that need engine figures as `it.todo` with the values in their titles (the orchestrator turns them on between waves) and use `serverToday` / `monthClosedMessage` from K1; home-shared owns its two files in `packages/shared/src/ui/` although that folder is otherwise orchestrator-owned; mobile-plan-setup touches `_layout.tsx` only for the first-run redirect.

### Wave 3a, first run, and what was settled from it (orchestrator, 9 December)

**What happened.** The first `pocket-wave` run (`wf_d7ff6a4e-b6a`, 20 agents) started every lane agent with its working directory at the repo root. The desktop app's guard refuses writes into `.claude/worktrees/*` from such a session ("another session's worktree"), and the lanes rightly didn't work around it. Results:

- **engine-month:** E1–E4 committed (`040011a`). Its review fix was written as a tested patch outside the worktree. The orchestrator merged the lane and applied the patch (`825adbc`). Shared: 551 passed, 24 todo, which are the Phase 4 ones.
- **mobile-month-data:** D1–D3 done and reviewed (`bd8bb77`), then merged. The orchestrator turned on its three engine-figure tests and split `retrySync()` (the sync sheet's _Réessayer_) from `syncNow()` (send only), so a plain sync never retries failed ops (`178493b`).
- **home-shared and api-month:** nothing written.
- **mobile-plan-setup:** pure setup and plan logic committed (`ba14dcf`); no screens.

**Rerun.** These three lanes run again through `agent(..., { isolation: "worktree" })`. Each agent gets a worktree of its own, starts from `phase-3`, which now holds the engine, and merges its `p3/<lane>` branch. It copies the lane's `.env`, `apps/web/.env.local` and `apps/mobile/.env` from `.claude/worktrees/<lane>/`, which keeps the lane's database and port. Its report names its branch, and the fix round merges that branch into its own fresh worktree. `.claude/workflows/pocket-wave.js` gets the same change.

Decisions (these win over the lane sections below):

- **A weekly line's extra shows on one week only:** the Europe/Paris week of the override's `updatedAt`, held inside the month (moved before the month: its first week; after: its last). Accepted limits: two moves in different weeks share one row, so the whole extra shows on the latest move's week; an undo or a Plan edit rewrites `updatedAt`, so the restored extra shows on the week of the undo or edit. The amounts are always exact.
- **The engine is on `phase-3` now.** api-month and the remaining lanes use real figures: no `it.todo` for engine values, no `skipIf`, and no catch of `NotImplementedError`.
- **api-month must also cover what its review raised:**
  - A2: the soft-deleted rows of a line go into `automaticToLog`, so a deleted automatic entry is never logged again. The partial unique index ignores deleted rows.
  - A3: a savings line writes a `transfer` to the pot's account and `toPotId`. A date after today is a 400 `futureDate`, though validating early is allowed. Sync's `due.validate` and `due.skip` go through the same services, idempotent by op id; a closed month answers `rejected` with `conflict`. A skip in a closed month is a 409 with `monthClosedMessage`.
- **Copy** (added to 09-content):
  - The upcoming row's relative date is _Demain_, then _Le [jour]_. There is no _Dans [n] jours_: Home's wireframe shows _Le 12_ two days ahead, and the stray examples in pocket-components, patterns and 03-typography are fixed.
  - Moving from a negative hero: _29,17 € pris sur Provision assurance auto_.
  - A closed month whose negative leftover was covered from a pot: _Clôturé, couvert par la poche [poche]_.
  - Subscription units: _tous les 3 mois (5 € par mois)_ and the like; _une fois_ for a once line.
- **The hero's spoken label for another month names no year** (home.md: _Marge prévue pour janvier_).
- **_Valider_'s accessible name is _Valider Électricité_** (pocket-components § Upcoming row). The row itself already speaks the amount.
- **mobile-plan-setup:**
  - It may add a navigation-icon choice (`back` | `close`) to `ui/system/Screen.tsx` and declare `plan/group/[id]` as a `transparentModal` in `_layout.tsx`.
  - Launch opens setup only at the start-day step (setup.md § Entry points, as the web does); plan Task P1's "an unfinished setup opens /setup/<step>" is dropped. Until mobile-home lands, Plan shows _Reprendre les premiers pas_ while setup is unfinished.
  - A step not in today's steps redirects to the resume step.
  - The step-6 preview counts unchecked income, bill and savings lines at their planned amounts and checked lines at the amounts entered; carried in is 0 in the first month.
- **Follow-up after Phase 3, not now:** move the setup copy that mobile-plan-setup copied from the web (step titles, dialog titles, `sinceSentence`, `potsCheck`, `startDayPreview`) into `packages/shared/src/ui/`, so the two apps can't drift.
- **A failed skip** shows only through the sync status in Phase 3, with no marker on the item.

### Outcome of wave 3a (orchestrator, 9 December)

All five lanes are merged into `phase-3`:

- engine-month: `b6b897d` and `825adbc`.
- mobile-month-data: `5406f0f` and `178493b`.
- home-shared: `ffc7de0`.
- api-month: `8a19cd1`.
- mobile-plan-setup: `6388f9d`.

The last three came from the isolated rerun (`wf_efed4980-e89`, 12 agents), with one fix round each. Each was ready to merge with only nits open. home-shared's history also brings in `main`'s `6ea0ea5` (the wave 2c shipped note), whose content is identical to `main`.

Between waves:

- The `it.todo`s that waited for the engine are on: mobile `month-input.test.ts` and its golden figures. api-month ran after the engine merged, so it had none.
- **Offline equals online** is a committed test (`apps/web/src/server/services/offline-online.test.ts`, `7897ef8`). The phone's `leftToSpend`, `lineProgress` and `dueItems`, built from a real bootstrap of the seeded database with its queue applied, equal the server's summary once the queue is synced:
  - empty queue: 78565;
  - a queued 42,50 € Courses expense: 74315;
  - Électricité validated at 71,20 €: committed 152085, left to spend 78245;
  - Téléphone skipped.

  Skipping the sync makes the three queued cases fail, so the test does catch a mismatch.
- The contract change requests landed as copy in 09-content (`39fc3a1`, `4c346f1`). No schema or `api/` change was needed.

What changed from this plan during the wave:

- **Sync logs automatic entries after applying the batch,** not before (api-month review). A skip or a manual expense that the phone queued offline on an automatic line therefore wins, and the server ends where the phone's optimistic view did.
- **The 30-day purge keeps the soft-deleted rows on bill, income and savings lines** in months the automatic loop still fills (`automaticReach`), so a deleted automatic entry is never logged again. Roadmap §3 is updated. **Phase 4:** reopening a month after its rows were purged could log a deleted entry again; the reopen flow has to account for it.
- **A past month's weekly line shows the month, not _Cette semaine_.** This applies to both closed and past-open months.
- **Copy added to 09-content:** the singular forms (_1 opération n’a pas pu être envoyée._, _1 dépense_, _[montant] pour 1 jour_), and _Aujourd’hui, automatique_ for an automatic item due today that the phone hasn't seen logged yet.

**Emulator** (setup and Plan, `emulator-5554`):

- The implement round did a full setup from a cleared app and took 16 screenshots, light and dark.
- After the merge, a check of the line editor's fix (`2f6f429`) passed. It closes after a save in either scope, an archive and a delete, and a frequency change from another month changes the line with no month scope.
- Small issues it saw, left for **mobile-home in 3b** to fix (it already touches the mobile kit):
  - With _ce mois seulement_ selected, the editor's summary still reads _… tous les mois_.
  - The field label and the scope radios' heading read _Montant_ twice in a row.
  - _Nom_ and _Genre_ stay enabled while a save runs.
  - The editor takes 1 to 3 s to close after a 50 ms save (the phone-side refresh), and once 3 to 8 s after a delete with history.

**Nits not taken:**

- `scheduleChanged` ignores a range change, and the editor keyed by id keeps a stale start if another device edits the line meanwhile. Both are rare with one user.
- The purge keeps manual soft-deleted rows on non-automatic bills until a close.
- A failed skip shows only in the sync status.

**Process:** lane agents must run in isolated worktrees. This session can't edit `.claude/` (it belongs to the owner's session), so the change to `.claude/workflows/pocket-wave.js` and `.claude/agents/pocket-lane.md` was left to the owner. It landed in `a0abf99`. Wave 3b uses the same isolated copy of the script.

**CI** (`pnpm verify` on `6388f9d`): ✓

| Check          | Result                        |
| -------------- | ----------------------------- |
| tokens         | 44 passed                     |
| shared         | 618 passed, 24 todo (Phase 4) |
| mobile         | 809 passed                    |
| db             | 24 passed                     |
| web            | 865 passed                    |
| Web build      | ✓                             |
| Playwright     | 39 passed                     |
| Android bundle | ✓                             |

`offline-online.test.ts`, added after that run, passes: 4 tests.

---

## Lane engine-month (wave 3a)

**Owns:** `packages/shared/src/engine/month.ts`, `month.test.ts` (Phase 4's `it.todo` stay).

**Reads:** 02-concepts § Left to spend, § Line progress, § Weekly lines, § Rollover, § Lines on their day; home.md § Data and formulas; patterns § Due and automatic items, § Overspending and moving money; subscriptions.md § Data; the example world and `buildMonthInput`.

**Interfaces:** consumes `planFor`, `plannedAmount`, `dueDate`, `occursIn`, `budgetMonthRange`, `budgetMonthOf`, `weekOf`, `daysLeft`, `addMonths`, `isSettled`. Produces the six `month.ts` functions as declared plus `moveSources` (K1).

### Task E1: left to spend

- [x] **Step 1:** turn on the golden `it.todo`s: `leftToSpend(buildMonthInput(exampleWorld, "2026-12"), "2026-12-10")` = `{ expectedIncome: 258000, carriedIn: 1800, committed: 151765, spent: 29470, beforePocketSpent: 0, leftToSpend: 78565, perDay: 3021, leftThisWeek: 12086, daysLeft: 26, daysLeftInWeek: 4 }`; Ordinateur left out. Add: zero → perDay and leftThisWeek 0; negative (−4800) → both 0; last day of the month → perDay = leftToSpend; a settled bill counts its actual (Électricité validated at 71,20 € → committed 152085); income with no line adds; a refund lowers spent; transfers and adjustments change nothing except a transfer settling a savings line (counted in committed, not in spent); a before-Pocket entry counts, and a before-Pocket hors plan expense of 27670 gives `beforePocketSpent: 27670` (income and bills entered at step 6 don't count in it); a row counting for another month is ignored.
- [x] **Step 2:** implement. `pnpm --filter @pocket/shared test`.

### Task E2: line progress

- [x] **Step 1:** tests: spending lines only, in plan order; Courses `planned 15500, spent 6430, week {start "2026-12-07", end "2026-12-13", planned 3500, spent 2200, over 0}`; Sorties `planned 6000, spent 8000, over 2000`; Cadeaux `planned 15000, carried 3000` (rollover carry from the `carried_entries` row with `lineId` Cadeaux and reason `rollover`); Coiffeur `spent 0`; an extra override moved into Courses raises `planned` and `week.planned` by the extra for this week only; Review Focus 1: start day 5; at today 2027-01-04 `leftToSpend(décembre).daysLeftInWeek` = 1; at today 2027-01-05 with Courses spending 1000 on 2027-01-04, janvier's Courses `week.spent` = 1000 and its month `spent` = 0, and décembre's month `spent` includes the 1000.
- [x] **Step 2:** implement.

### Task E3: due items and automatic entries

- [x] **Step 1:** tests on the example world at 2026-12-10: `dueItems` lists Électricité `due` (automatic false, planned 6800), Téléphone (12th), Netflix (15th), Prêt étudiant (15th) `upcoming` automatic, Provision assurance auto `upcoming` (28th, à valider), Loyer and Salaire `settled` with their actuals; an override 0 → `skipped`; validating early (a transaction before the due date) settles. `automaticToLog` at 2026-12-12 → Téléphone only (not Loyer, already logged); its `accountId` is the line's default or null; a deleted automatic entry for the month → nothing to log and `dueItems` gives `due`, `automatic: false`; a line without an occurrence this month, archived, or with planned 0 → nothing.
- [x] **Step 2:** implement per Decisions.

### Task E4: subscriptions and moving money

- [x] **Step 1:** tests: `subscriptionTotals` on the example → `{ monthly: 3198, yearly: 38375 }`; overrides ignored; an end month inside the next 12 months counts only its remaining occurrences; archived lines out. `moveMoney`: 2000 Coiffeur → Sorties = `[{Coiffeur, 2026-12, 500}, {Sorties, 2026-12, 8000}]`; into Courses → an override of +2000 extra on Courses, weekly amount unchanged; an existing override is the base; `to: null` → only the source's override. `moveSources` for Sorties 2000 at 2026-12-10: spending sorted by room, Cadeaux 10500 (preselected), Courses 9070, Carburant 3000, Animaux 2710, Coiffeur 2500; savings Provision assurance auto 2917; no bill lines; the target itself excluded; with `lineId: null` (negative hero) only savings.
- [x] **Step 2:** implement. Commit `feat(shared): this month's figures, due items, automatic entries, subscriptions and moving money`.

---

## Lane home-shared (wave 3a)

**Owns:** `packages/shared/src/ui/home.ts`, `packages/shared/src/ui/subscriptions.ts`, their tests, their exports in `packages/shared/src/index.ts`.

**Reads:** home.md (States, Interactions, Accessibility, Copy), subscriptions.md, pocket-components § Hero amount, Summary figures, Line progress, Line row, Upcoming row, Home banner, Move money sheet, Subscription totals; 09-content (every string named there); the repass helpers already in `packages/shared/src/ui/` for the house style (`monthTitle`, `scheduleSummary`, spoken row labels).

**Interfaces:** consumes the `LeftToSpend`, `LineProgress`, `DueItem`, `MonthSummary`, `MoveSources` types and the money/date formatters. Produces, pure, with French typography in every string (3b lanes code against these names; record any change in the report):

- `homeMonthKind(month, info: { current: boolean; status: MonthStatus }, today): "current" | "pastOpen" | "closed" | "future"`.
- `heroView(input): HeroView` → label (_Reste à dépenser_ / _Reste du mois_ / _Marge prévue_), the amount and its look (`"swipe" | "ink" | "pencil"`), whether per day and this week show (and this week hidden on the last day), the sentence under it (_Plus rien à dépenser jusqu’au 4 janvier._, _48 € de plus que le plan ce mois-ci._, _… en novembre._), the closed status line (_Clôturé, envoyé à la poche Voyage_ / _Clôturé, gardé pour décembre_, _Modifié après clôture : −12 €_), the one button (`"move" | null` in Phase 3) and the spoken label (_Reste à dépenser : 785 euros 65, jusqu’au 4 janvier._ and the negative and future forms).
- `breakdownRows(figures, month, opts)` → the _D’où vient ce chiffre_ rows and the two division lines (_785,65 € pour 26 jours_, _4 jours restants cette semaine_).
- `lineProgressView(progress, line, ctx)` → amount, _sur 60 €_ or _20 € de plus que prévu_ / _8 € de plus cette semaine_ / _Tout est dépensé_ / _Rien dépensé_, the month line for weekly lines (_64,30 € sur 155 € ce mois-ci_), _dont 30 € reportés de novembre_, whether _Prendre sur une autre ligne_ shows, the spoken label.
- `upcomingView(item, line, today)` → meta (_Demain_, _Dans 3 jours_, _Le 12, automatique_, _À valider, aujourd’hui_, _Le 28, à valider_, _Prévu le 10, à valider_), whether _Valider_ shows, the row's and the button's spoken labels.
- `unplannedView(summary)` (_3 dépenses_), `bannerFor({ syncFailed, monthToClose, checkIn, pendingTransfers })` (priority order of home.md § Banners), `dueValidatedMessage(lineName, amount)`, `dueSkippedMessage`, `movedMessage(amount, from, to)`, the move sheet's section sentences and button label (_Prendre 20 € sur Cadeaux_).
- `subscriptions.ts`: `subscriptionRows(lines, month, ctx)` sorted by monthly equivalent, with unit text (_par mois_, _par an (2,50 € par mois)_), the override note (_13,49 € d’habitude, 15,99 € en décembre_), the 12-month note, `subscriptionTotalsView(totals, count)` and the spoken labels.

### Task H1: helpers

- [x] **Step 1:** tests from home.md's and subscriptions.md's examples, one per string above, including U+202F/U+00A0 placement and `−` (U+2212); the hero for each of the 11 states in home.md § States that Phase 3 shows.
- [x] **Step 2:** implement; a string missing from 09-content is a contract change request, not invented. Commit `feat(shared): Home and subscriptions wording both apps share`.

---

## Lane api-month (wave 3a)

**Owns:** `apps/web/src/server/services/{months,due,move,subscriptions,automatic}.ts` and tests, `apps/web/src/app/api/{months,due,plan,subscriptions}/**`; in `services/sync.ts` the `due.validate` and `due.skip` cases only; the `ensureAutomaticLogged` call at the top of `services/bootstrap.ts` and `services/sync.ts`.

**Reads:** roadmap §2.3 (MonthInput), §2.4 months; this plan's Decisions; patterns § Due and automatic items, § The move-money flow; the transactions and sync services (house style, savepoints, `setupNotStarted`).

**Interfaces:** consumes the engine month functions (until engine-month merges, tests whose expected values need them are `it.todo` with the values in their titles: the orchestrator turns them on), the transactions service's `upsertTransaction`. Produces:

```ts
// services/months.ts
loadMonthInput(db, month: MonthKey, today: IsoDate): Promise<MonthInput> // the month's rows, plus live rows dated in weekOf(today) when that week touches the month
listMonths(db, today): Promise<MonthsListResponse>
getMonthSummary(db, month: MonthKey, today: IsoDate): Promise<MonthSummary> // calls ensureAutomaticLogged first (sync: after applying the batch, see Outcome of wave 3a)
// services/automatic.ts
ensureAutomaticLogged(db, today: IsoDate): Promise<number> // entries written
// services/due.ts
validateDue(db, body: DueValidateRequest, opts: { today: IsoDate; clientOpId?: Id }): Promise<DueValidateResponse>
skipDue(db, body: DueSkipRequest, opts: { today: IsoDate }): Promise<DueSkipResponse>
// services/move.ts
moveMoneyService(db, body: PlanMoveRequest, today: IsoDate): Promise<PlanMoveResponse>
// services/subscriptions.ts
listSubscriptions(db, today: IsoDate): Promise<SubscriptionsResponse>
```

### Task A1: month input, list and summary

- [x] **Step 1:** integration tests (`createTestDb()`, `seedExampleWorld`): `loadMonthInput(db, "2026-12", "2026-12-10")` equals `buildMonthInput(exampleWorld, "2026-12")` field by field (ids and amounts); `getMonthSummary` for `2026-12` has the golden `figures` (`it.todo` until the merge), lines in plan order, due by date, `unplanned {amount 4250, count 3}`; `listMonths` has the first budget month to 12 ahead with status and `lateChange` (novembre −1200); a month before setup's first month → 404; before setup's start day → 409 `setupNotStarted`.
- [x] **Step 2:** implement the services and `GET months`, `GET months/[month]/summary` (`today` read once in the route).

### Task A2: automatic materialization

- [x] **Step 1:** tests: at 2026-12-12 Téléphone is logged once (source automatic, occurrence `2026-12`, dated 2026-12-12, 1599, its account); two `ensureAutomaticLogged` at once (`Promise.all`) → one row; a deleted entry is never re-logged; with the app unopened since 2026-10-20 and novembre and octobre not closed, both months get their entries; no account anywhere → nothing logged; `GET bootstrap` and `POST sync` call it first.
- [x] **Step 2:** implement per Decisions.

### Task A3: validate and skip, routes and sync kinds

- [x] **Step 1:** tests: `POST due/validate` for Électricité 7120 → one `expense` per Decisions, 201 then 200 on the same `transactionId`; novembre's salary validated on 2026-12-07 with novembre open → `countsFor "2026-11"`; a savings line → a transfer into its pot; a closed month → 409 `monthClosed`; a date after today → 400 `futureDate`. `POST due/skip` → override 0 with `previous` (null, or the earlier override). Sync: `due.validate` and `due.skip` ops applied through the same services, idempotent by `opId`, a closed month answered `rejected` `conflict`.
- [x] **Step 2:** implement; replace the `unsupported` answer for these two kinds. Commit.

### Task A4: move and subscriptions

- [x] **Step 1:** tests: `POST plan/move` Coiffeur → Sorties 2000 writes the two overrides of Task E4 with `previous` both null; again on top adjusts them; into Courses writes the extra; `toLineId: null` from a savings line; an amount above the source's room (`moveSources`) → 400 `invalid`; a closed month → 409 `monthClosed`; bills as source → 400. `GET subscriptions` → the three lines and `{monthly 3198, yearly 38375}`.
- [x] **Step 2:** implement. `pnpm --filter @pocket/web test`. Commit `feat(web): months, Home bundle, due items, automatic entries, moving money and subscriptions API`.

---

## Lane mobile-month-data (wave 3a)

**Owns:** `apps/mobile/src/data/**` (the month input, due operations and month fetch; leave the rest as wave 2c left it).

**Reads:** patterns § Offline and sync, § Undo across the offline queue, § Due and automatic items; this plan's Decisions (what a validated item writes); the wave 2c H-data changes in `queue.ts`, `apply.ts` and `sync.ts`.

**Interfaces:** consumes `LocalData`, the queue reducer, `SyncOp` kinds `due.validate`/`due.skip`, `api`. Produces (mobile-home codes against these):

```ts
// data/month-input.ts
monthInputFor(data: LocalData, month: MonthKey, today: IsoDate): MonthInput | null // null when the month isn't cached (past) — future months always build
// data/month.ts
useMonthFigures(month: MonthKey): { input: MonthInput | null; summary: MonthSummary | null; state: "local" | "fetching" | "offline" | "error" }
// data/mutations.ts (additions)
validateDue(body: Omit<DueValidateRequest, "transactionId">): Promise<{ transactionId: Id; queuedOffline: boolean }>
undoValidate(transactionId: Id): Promise<void> // the delete rules of Phase 2
skipDue(body: DueSkipRequest): Promise<{ previous: Cents | null; queuedOffline: boolean }>
undoSkip(body: DueSkipRequest, previous: Cents | null): Promise<void>
moveMoneyOnline(body: PlanMoveRequest): Promise<PlanMoveResponse> // throws when offline
undoMove(previous: PlanMoveResponse["previous"]): Promise<void>
```

### Task D1: due ops in the queue (pure)

- [x] **Step 1:** `queue.test.ts` additions: a `due.validate` carries its `transactionId` and counts as that transaction's create (an unsent validate then a delete removes both; undo restores it); a `due.skip` of the same line and month replaces a queued one; undo of an unsent skip drops it.
- [x] **Step 2:** `apply.test.ts`: a queued validate adds the transaction of Decisions (delivery `queued`); a queued skip adds or replaces the override with 0. Implement.

### Task D2: mutations

- [x] Tests with the fake API and in-memory storage: `validateDue` offline queues one op and the local data shows the transaction; resent after a timeout → one row (the server's ledger); `undoSkip` after sending calls `PUT …/overrides/[month]` with `previous`, or `DELETE` when null; `moveMoneyOnline` offline throws without queueing; `undoMove` puts each previous value back. Implement.

### Task D3: the month input

- [x] **Step 1:** tests: from a bootstrap built from the example world (a fixture helper turning `exampleWorld` into a `BootstrapResponse`), `monthInputFor(local, "2026-12", "2026-12-10")` equals `buildMonthInput` field by field; with a queued 42,50 € expense the input holds it; today 2027-01-04 the input holds this week's janvier rows; a past month outside the 13 → null; a future month builds from the plan. `it.todo` (orchestrator turns on): `leftToSpend` of that input = 78565, and 74315 after the queued expense.
- [x] **Step 2:** implement `monthInputFor` and `useMonthFigures` (cached month: local; otherwise `monthSummary` online, `offline` state when not connected), and `deviceToday()` (Decisions) with a test that the override is ignored outside `__DEV__`; switch the `todayIn` call sites inside `data/**` to it (mobile-home switches the screens' in 3b; mobile-plan-setup's files aren't touched here). Commit `feat(mobile): the month input, due operations and month fetch`.

---

## Lane mobile-plan-setup (wave 3a)

**Owns:** `apps/mobile/src/app/setup/**`, `apps/mobile/src/ui/setup/**`, `apps/mobile/src/app/(tabs)/plan.tsx`, `apps/mobile/src/ui/plan/**`, `apps/mobile/src/app/plan/**` (`line/[id]`, `group/[id]`), the first-run redirect in `apps/mobile/src/app/_layout.tsx` (only that).

**Reads:** setup.md (all, Android layout), patterns § First-run setup, § Saving states, § Leaving unsaved changes, § Editing plan amounts from a month; plan.md (Android: lines, line editor, group editor, month overrides, states); pocket-components § Setup progress, Line row, Group header, Schedule summary; the web's setup and plan code (`apps/web/src/app/setup/**`, `apps/web/src/ui/plan/**`) for the pure logic to mirror; `apps/mobile/AGENTS.md`; pocket-controls.md.

**Interfaces:** consumes `api` (settings, setup, accounts, pots, groups, lines, overrides, `setupBeforePocket`), `useLocalData`, `refresh()`, the mobile kit. Produces `/setup/[step]` (start-day, accounts, pots, groups, lines, already), the editable Plan tab, `/plan/line/[id]` (and `new?group=<id>`), `/plan/group/[id]`.

### Task P1: setup

- [x] **Step 1:** pure step logic in `ui/setup/*.ts` with tests (mirror the web's where it is pure): which step to resume from `settings.setupStep`; step 6 skipped on the budget month's first day (five steps shown); lines due before today pre-checked, due today unchecked, later ones absent; the step-6 body for `setupBeforePocket`.
- [x] **Step 2:** the six screens per setup.md § Android, writes online through `api` (offline: _Pas de connexion. Les premiers pas se font en ligne._), save failures at the top of the form with _Réessayer_ (R13), _Commencer_ → `refresh()` then Home. An unfinished setup opens `/setup/<step>` on launch, and bootstrap's empty `months` (wave 2c) shows no figures, never a crash.

### Task P2: Plan editing

- [x] **Step 1:** pure draft logic for the line and group editors with tests (kind rules: weekly only for spending, due day for dated kinds, a savings line needs a pot; _Changer pour ce mois seulement_ / _pour tous les mois_ defaults per patterns § Editing plan amounts from a month; switching to or from weekly drops overrides).
- [x] **Step 2:** the line editor screen, the group editor sheet, _Changer pour un mois_, archive and delete flows per plan.md § Android, online writes then `refresh()`; offline every write control disabled with _Disponible en ligne_ / _Pas de connexion. Le plan se modifie en ligne._. Plan reads lines and overrides from the cache for any month (a plan needs no transactions); a past month outside the cache shows its actuals from `useMonthFigures` (mobile-month-data) once 3a is merged, and _Disponible en ligne_ until then.
- [x] **Step 3:** emulator (lock): a fresh lane database → setup on the phone to the end, timed; screenshots light and dark of each step, Plan, the line editor and the group sheet. Commit `feat(mobile): setup on Android and Plan editing`.

---

## Orchestrator, between waves

Merge 3a into `phase-3` (engine-month first). Turn on the `it.todo`s that waited for the engine (api-month A1, mobile-month-data D3) and run them. Run the offline-equals-online check: the seeded server's `summary` for `2026-12` against `leftToSpend(monthInputFor(...))` from a real bootstrap of the same database, before and after a queued expense, validate and skip. Land contract change requests in one commit. Write _Outcome of wave 3a_. Then cut 3b.

---

## Lane web-home (wave 3b)

**Owns:** `apps/web/src/app/(app)/page.tsx` (and removing `apps/web/src/app/page.tsx`), `apps/web/src/ui/home/**`, the `onBrand` text button in `apps/web/src/ui/system/`, the line header in `apps/web/src/ui/activity/line-header.tsx` and its mount in the Activity page, `/setup/already`'s _Reste à dépenser aujourd’hui_ and _Commencer_ → `/`, the R37 section's removal from Plan, `apps/web/e2e/home.spec.ts`.

**Reads:** home.md (all), patterns § Month navigation, § Overspending and moving money, § Due and automatic items, § List-detail on web, § Empty loading and error states; pocket-components § Hero amount, Summary figures, Line progress, Line row, Upcoming row, Move money sheet; pocket-controls § On a brand surface; activity.md § Filtered by a line; setup.md § Step 6; 04-layout § Home on expanded web; `apps/web/AGENTS.md`.

**Interfaces:** consumes `getMonthSummary`, `listMonths`, `loadMonthInput`, `moveSources` (sources computed server-side for the dialog), `api.dueValidate`, `dueSkip`, `planMove`, `linesOverridesPut`/`Delete` (undo), the home-shared helpers, the web kit. Produces `/` and `/?month=`.

### Task W1: Home

- [x] **Step 1:** the page per home.md § Web layout from `getMonthSummary`: month switcher with _Ce mois-ci_, hero (brand pocket, swipe, `onBrand` text button), per day and this week, _Dépenses courantes_ rows (bar inline from a 600px main column), _À venir ce mois-ci_ and _Hors plan_ in the side pane from 1100px, under the main column below; every state of home.md § States except the Phase 5 buttons (Decisions); empty before setup → _Prépare ton premier mois_ / _Reprendre les premiers pas_; offline per patterns.
- [x] **Step 2:** the breakdown popover (hero is a button _Voir le détail_), rows linking to Plan and Activity; line rows → `/activity?line=<id>&month=`; Hors plan → Activity filtered to _Hors plan_; upcoming row → `/plan?line=<id>`.

### Task W2: validate, skip, move

- [x] _Valider_ popover per patterns § À valider (_Montant réel_ prefilled, _Prévu : 68 €_, date, account, _Compte pour_ when it applies), snackbar _Électricité validée : 71,20 €_ with _Annuler_; the row's `more_vert` menu (_Valider_, _Pas ce mois-ci_ with undo, _Modifier la ligne_); the move-money dialog from an overspent row and from a negative hero, sources from `moveSources`, capped, snackbar with _Annuler_ restoring `previous`. Due confirmed and bar motions per 06 (reduced motion respected).

### Task W3: line header, step 6, landing

- [x] Activity filtered by one line shows its progress header with _Modifier la ligne_ and _Prendre sur une autre ligne_ (activity.md § Filtered by a line); `/setup/already` shows _Reste à dépenser aujourd’hui_ from `leftToSpend` over the checked entries; _Commencer_ lands on `/`; Plan's R37 section removed; tests on any pure logic.

### Task W4: E2E and screenshots

- [x] `e2e/home.spec.ts` on the seed with the clock at 2026-12-10: the golden figures; validate Électricité at 71,20 € → hero 782,45 €, _Annuler_ back to 785,65 €; skip Provision assurance auto and undo; move 20 € Cadeaux → Sorties and undo; axe on each state visited. Screenshots compact and expanded, light and dark, plus zero, negative, closed (novembre), future (janvier). Commit `feat(web): Home, validate, skip and move money`.

---

## Lane mobile-home (wave 3b)

**Owns:** `apps/mobile/src/app/(tabs)/index.tsx`, `apps/mobile/src/ui/home/**`, the `onBrand` text button in `apps/mobile/src/ui/system/`, the splash wiring in `apps/mobile/src/app/_layout.tsx` (`awaitTarget`, `ready`), the line header in `apps/mobile/src/ui/activity/line-header.tsx` and its mount, step 6's _Reste à dépenser aujourd’hui_ in `apps/mobile/src/app/setup/` (after mobile-plan-setup).

**Reads:** as web-home, Android sections; 06-motion-haptics § The signature moment, § Other changes, haptics table; the rebrand plan Task O7 (Step 5's Phase 3 note) and `ui/splash/target.tsx`; patterns § Sync status; `apps/mobile/AGENTS.md`.

**Interfaces:** consumes `useMonthFigures`, `monthInputFor`, the engine month functions, `validateDue`/`undoValidate`, `skipDue`/`undoSkip`, `moveMoneyOnline`/`undoMove`, `useSyncStatus`, the home-shared helpers, `useSplashTarget`, the snackbar host. Produces the Home tab.

### Task MH1: Home

- [x] **Step 1:** the tab per home.md § Android layout from the engine over `useMonthFigures`: the month switcher as the bar's title, `today` icon on another month, sync status icon, the sync-failed banner, hero with swipe and `onBrand` button, summary figures, line rows, upcoming rows, Hors plan, the extended Add button collapsing on scroll, pull to refresh; every Phase 3 state; empty before setup → `/setup`.
- [x] **Step 2:** the number settles after a save from Add (and a validate), per 06 (reduced motion: cross-fade), polite announcement of the new value; `CONFIRM` on _Valider_, `SEGMENT_TICK` on month switch.
- [x] **Step 3:** the hero calls `useSplashTarget`; `_layout.tsx` passes `awaitTarget` when the first screen is Home, and Home's first figures set `ready`.

### Task MH2: sheets

- [x] Taps per home.md § Interactions: a line row and _Hors plan_ → Activity filtered for the month, an upcoming row → `/plan/line/[id]`. Breakdown sheet; _Valider_ sheet (decimal keyboard, _Prévu_ in pencil, snackbar with _Annuler_), the long-press menu with _Pas ce mois-ci_ and undo; move-money sheet (online only, _Disponible en ligne_ offline); line header in Activity filtered by a line; step 6's _Reste à dépenser aujourd’hui_.

### Task MH3: emulator

- [x] Lock. On the lane's seeded database, server and app both pinned to 2026-12-10 (`POCKET_TODAY`, `EXPO_PUBLIC_POCKET_TODAY`): Home's figures equal the web's; airplane mode on, log 42,50 € → 743,15 €, validate Électricité at 71,20 € → 739,95 €; airplane mode off, sync, the server's summary equals the phone's; a cold start's splash flies into the hero. Screenshots light and dark, the states. Commit `feat(mobile): Home with offline figures, validate, skip and move money`.

---

## Lane subscriptions (wave 3b)

**Owns:** `apps/web/src/app/(app)/subscriptions/**`, `apps/web/src/ui/subscriptions/**`, `apps/mobile/src/app/subscriptions.tsx`, `apps/mobile/src/ui/subscriptions/**`; the `autorenew` icon in Android Plan's top app bar; the _Voir tous les abonnements_ helper link in both apps' line editors (`apps/web/src/ui/plan/`, `apps/mobile/src/app/plan/line/`); `apps/web/e2e/subscriptions.spec.ts`.

**Reads:** subscriptions.md (all), pocket-components § Subscription totals, Line row, Schedule summary, Empty state.

**Interfaces:** consumes `listSubscriptions` (web, Server Component), `subscriptionTotals` and `useLocalData` (Android, offline readable), `subscriptionRows`, `subscriptionTotalsView`.

### Task S1: both pages

- [x] Web `/subscriptions` (720px reading page, rows link to `/plan?line=<id>`) and Android `/subscriptions` (pushed from Plan, rows open the line editor), totals then rows sorted by monthly equivalent, the footer sentence, the end-month note, loading, none and offline states; E2E on the seed (_31,98 € par mois_, _383,75 € par an_, _3 abonnements_, axe); emulator screenshots light and dark (lock). Commit `feat: subscriptions on the web and Android`.

---

## Orchestrator, after wave 3b

Merge, `pnpm verify --docker` in a clean worktree, the gate checks above (emulator and web screenshots one at a time, by a subagent that returns a verdict), _Outcome of wave 3b_ and _Gate_ sections, then ask the owner before pushing, merging into `main`, deploying (backup first) and publishing the APK.

### Outcome of wave 3b (orchestrator, 9 December)

All three lanes ran in isolated worktrees (`wf_28474178-38a`), with one fix round each, and are merged into `phase-3`. `main` (`865f8e9`, the splash hand-off fix) went in first, as `1564c98`.

- **web-home** (`850e31e`): `b9a4458` Home, validate, skip and move money; `fcc95dd` the line header in Activity, step 6's preview, and setup landing on Home; `bf79ef5` _Valider_ idempotent on retry, and a validated row collapsing only in its own month.
- **subscriptions** (`02e3eee`):
  - `2b95bb0` the web page and `5b78ce6` the Android one;
  - `493b42f`, `52a2a4d` and `e8e94df` the Android line editor (this month's amount, closing in the same tick as the write, every field off while saving);
  - `f0f06e8` the editor's _Voir tous les abonnements_ link asking before it drops changes.
- **mobile-home** (`5770a3f`):
  - `4be7623` the kit;
  - `34c7723` Home with offline figures, validate, skip and move money;
  - `24c95a7` and `7666f0a` the 3a editor nits, the line header, and fixes found on the emulator;
  - `54f6250` the extended Add button;
  - `fb414a1` _Changer pour ce mois seulement_ writing an override for the month shown.

  Conflicts with subscriptions, which both fixed the same editor nits, were resolved by keeping mobile-home's `RadioGroup` (a hidden spoken legend, `disabled` on the group) and subscriptions' month summary. The helpers neither side used any more were dropped.

**Fixed by the orchestrator after review** (test first; each test failed before its fix):

- `ddf5e85` and `1c38a88`: **moving money is not idempotent** (no client id), so a failure that may have landed (no answer, or a 5xx) closes the dialog or sheet, reloads and says what went wrong, instead of offering _Réessayer_. A 4xx keeps the form, with no _Réessayer_. A skip that may have landed reloads Home, so the row leaves and its undo isn't lost to a second skip. The rule is `mayHaveLanded` in `@pocket/shared` (`api/errors.ts`), used by both apps.
- `7918fad`: on the web, _Abandonner_ after the line editor's subscriptions link now resets the form. Next keeps Plan's state in a hidden Activity, so Back used to bring the edits back. Mid-save, the link does nothing.
- `090f39e`: the **Docker image's `next build` failed** on `offline-online.test.ts`, which imports `apps/mobile`, a folder that `turbo prune` leaves out. `next build` now uses `apps/web/tsconfig.build.json` (no tests, no e2e), and `pnpm typecheck` still checks the tests. The Home spec gains the past-month-not-closed state.
- `470a572`, from the web screenshot review:
  - hidden tooltips of end-of-row buttons widened a 390px page by 15 to 80px; they now use `TOOLTIPS_END`;
  - Home before setup showed the Add button; it now marks itself `data-no-add` and the shell's Add buttons step aside;
  - the zero state now reads its sentence above the figures.

  E2E covers all three.

**Open, not blocking** (follow-ups):

- **Web screenshot review:**
  - at 390, the hero's summary figures wrap onto two left-aligned lines, where home.md says compact matches Android's two columns;
  - _À venir_ and _Hors plan_ amounts end about 50px before the line rows' amounts, because the row menu's slot is reserved even when hidden;
  - the Activity line header has no schedule summary and no _Ajouter_, and _Prendre sur une autre ligne_ is inline rather than in the overflow menu. The plan's Task W3 asked for exactly those two buttons; activity.md asks for more.
  - Nits: a subscription row drops _prélevé le 20_; a `schedule` icon on overdue rows; _Modifié après clôture_ shown twice (header and hero); the settings icon drops a line at 390 when _Ce mois-ci_ shows.
- **Review nits not taken:** Home's _Valider_ and move labels as `HOME_COPY` entries; the hero announcing on a month switch; `button.tsx`'s `onNavigate` pass-through; a LineEditor stacked twice on mobile; the lane-wiring tests for `LineActivityScreen`.
- **Android:** the line editor takes about 1.3 s to close after a save on the dev build, whatever the refresh does. That is the dev build's navigation render; measure it again on a release APK.

**Process:**

- Isolated worktrees are cut from `main`, not from `phase-3`, so a lane branch can carry `main`'s commits; merge `main` into the phase branch first.
- ~~The `.claude/workflows/pocket-wave.js` and `.claude/agents/pocket-lane.md` change (isolation) is still waiting for the owner.~~ Done in `a0abf99` (owner, 9 December). The worktree now moves onto `phase-N` itself, so merging `main` into the phase branch first is no longer needed.

---

## Wave 3c: the follow-ups of 3b (orchestrator, 9 December)

The owner asked for every open follow-up of wave 3b to be done before the gate. There are three lanes, one task each. They touch separate files, except `apps/web/e2e/home.spec.ts`, where each lane edits only its own tests. Each lane runs from `phase-3` at the commit that adds this section.

**Answers settled before the wave:**

- **Activity's Add button is extended too.** pocket-controls § Add button lists Home and Activity: _Dépense_, folding to the 56dp pocket on scroll down and extending on scroll up.
- **Summary figures at web compact (< 600px)** use Android's anatomy: two equal columns, figure above label. They stay start-aligned like the rest of the web card (Hero amount: "start on web"). From 600px up they keep the web's one line.
- **_Modifié après clôture_ shows once on Home,** in the hero's status line (home.md § States, closed). Home's month switcher doesn't repeat it there; Plan and Activity keep the switcher's.
- **_Changer pour ce mois seulement_ from Home or Activity opens the override sheet with the month fixed.** plan.md line 25 now agrees with § Month overrides.
- **A _Valider_ whose answer was lost** keeps one transaction. If the user changed _Montant réel_ before _Réessayer_, the stored row is updated to the new amount, so the edit isn't dropped.
- **The line editor's close time** is measured on a release build (lane mobile-polish). The dev build's ~1.3 s says nothing about what the owner will see.

## Lane web-home-polish (wave 3c)

**Owns:** `apps/web/src/ui/home/**`, `apps/web/src/ui/system/navigation-shell.tsx` (the sidebar fill only), `packages/shared/src/ui/home.ts` (`HOME_COPY` entries, granted for this lane), `apps/mobile/src/ui/home/HomeSheets.tsx` (switching to the new `HOME_COPY` labels only), and Home's tests in `apps/web/e2e/home.spec.ts` except the line header test.

### Task F1: Home's open findings

- [x] At compact (< 600px), the summary figures are two equal columns, figure above label (decision above). Test the markup or the E2E layout at 390 and 1440.
- [x] _À venir_ and _Hors plan_ amounts end on the same right edge as the line rows' amounts at 390, 600, 1100 and 1440 (04-layout § Alignment). The row menu stays reachable on hover, focus and touch without reserving room when it's hidden. E2E: compare the amounts' right edges.
- [x] Overdue upcoming rows carry no `schedule` icon (pocket-components § Upcoming row, past due).
- [x] _Modifié après clôture_ shows once on Home (decision above).
- [x] At 390, the `settings` icon stays on the month switcher's row when _Ce mois-ci_ shows (closed, past-open and future months).
- [x] The hero announces its new value only after the user's own change (validate, skip, move or an undo), never on a month switch (home.md § Accessibility). Unit test the announcement rule.
- [x] `HOME_COPY` gets _Montant réel_, _Date_, _Compte_, _Prévu :_ (as a function of the amount), _Montant_ and _Compte pour [mois]_ (moved from `countsForNote`), all from 09-content. Both apps' Valider and move forms use them, with no app copy left.
- [x] _Valider_ after a lost answer with a changed _Montant réel_ updates the stored transaction to the new amount (decision above), test first: an E2E like _Réessayer after a lost answer validates once_, with the amount changed between the two tries.
- [x] Check in a real browser whether the sidebar's fill stops at 900px on a page taller than the window (the 1440 screenshots show it). If it's real, fix it.

## Lane web-plan-activity (wave 3c)

**Owns:** `apps/web/src/ui/activity/**`, the line header's mount in `apps/web/src/app/(app)/activity/`, `apps/web/src/ui/plan/line-editor.tsx` and its tests, `apps/web/src/ui/system/button.tsx` (`onNavigate`), `apps/web/src/ui/subscriptions/**`, the line header test in `apps/web/e2e/home.spec.ts`, and `apps/web/e2e/subscriptions.spec.ts`.

### Task F2: the line header, the editor's leave guard, subscription rows

- [x] Activity filtered by a line, on the web, per activity.md § Filtered by a line:
  - the progress (as now), then the line's schedule summary in pencil (the Plan editor's helper);
  - the text buttons _Modifier la ligne_ (→ `/plan?line=<id>`) and _Ajouter_ (→ `/add?line=<id>`);
  - an overflow menu with _Modifier la ligne_, _Changer pour ce mois seulement_ (the override for the month shown; reuse Plan's month-scope edit) and, when the line is over plan, _Prendre sur une autre ligne_. That last one leaves the inline buttons.
  - The amounts end on one right edge at 1440, and the buttons start on one edge at 390.

  Update the E2E _a line row opens its operations with the line's header_.
- [x] The web line editor registers the app-wide leave guard (`useLeaveGuard`, `apps/web/src/ui/pocket/leave-guard.tsx`) while it is dirty and not saving. Every in-app link, Back and Forward then ask, not only _Voir tous les abonnements_. _Abandonner_ still resets the form before leaving: `7918fad`'s E2E must still pass. Then keep `button.tsx`'s `onNavigate` only if something still needs it. E2E: with changes, a sidebar link asks.
- [x] A subscription row on the web shows its whole schedule when it fits, for example _Tous les ans, en mars, prélevé le 20_ (subscriptions.md § Web layout). It truncates only when there isn't room.

## Lane mobile-polish (wave 3c)

**Owns:** `apps/mobile/src/ui/activity/**` (LineActivityScreen and the Activity list), `apps/mobile/src/ui/system/AddButton.tsx`, `apps/mobile/src/ui/plan/LineEditorScreen.tsx`, `apps/mobile/src/ui/subscriptions/**` and `apps/mobile/src/app/subscriptions.tsx`. The emulator needs the lock.

### Task F3: Android's open findings

- [x] Activity's Add button is extended (_Dépense_), folds to the 56dp pocket on scroll down and extends again on scroll up, like Home (decision above).
- [x] The extended label is clipped to the pocket while the button folds and extends: nothing shows past its right edge mid-spring.
- [x] Wiring tests for `LineActivityScreen`:
  - _Changer pour ce mois seulement_ opens the OverrideSheet with the month fixed;
  - saving calls `api.lineOverridesPut({ id, month })` and never patches the line;
  - offline shows _Disponible en ligne_;
  - a move that may have landed (`onUncertain`) closes the sheet, refreshes and shows the message.
- [x] From `/subscriptions`, opened from a line editor, tapping that same line's row goes back to the editor already open instead of pushing a second one. Tapping another line's row pushes as now. Test first.
- [x] Measure the line editor's close after a save on a **release** build on emulator-5554. Hold the lock throughout.
  - Build it the way the project builds its APK (see `apps/mobile/AGENTS.md` and the README).
  - Measure from the write's answer to the editor gone, in logs and on screen, 3 tries.
  - Over 500 ms: find where the time goes and fix it.
  - Reinstall the dev client afterwards, and say so in the report.

### Gate checks on `470a572` (orchestrator, 9 December)

**Web screenshots** (subagent review): FAIL on the first pass, with two blocking issues: a 390px page widened by hidden tooltips, and Add shown before setup. Both are fixed in `470a572`, with E2E. The should-fix and nit findings became wave 3c.

**Emulator** (subagent, emulator-5554, server and app pinned to 2026-12-10): PASS on all six checks.

1. The seed's Home equals the server: 785,65 €, 30,21 €, 120,86 €.
2. In airplane mode, 42,50 € gives 743,15 €, then Électricité at 71,20 € gives 739,95 €. One `POST /api/sync` returned 200, and the server's figure is then 73995 (the phone shows 739,95 €).
3. _Changer pour ce mois seulement_ at 80 € writes Sorties' 2026-12 override at 8000.
4. Moving 20 € from Cadeaux to Sorties works, and _Annuler_ deletes both overrides.
5. A cold start's splash exits into the hero.
6. A fresh database, then Android setup, gives a Home figure equal to the server's and to the web page (1 955,00 €).

What it found along the way:

- **`apps/mobile/.env`'s `EXPO_PUBLIC_*` win over the shell's**, because Expo SDK 58's dev bundle spreads `.env` over `process.env`. That is why two emulator runs talked to the wrong server. The workaround is to run the server on the port `.env` names, or edit the worktree's `.env`, then check the first `GET /api/bootstrap` in the server log. It is in `apps/mobile/AGENTS.md` since `47f5dc0`.
- On Android, `Close sheet` and `Drag handle` come from Material's own resources and follow the device language. The emulator runs in English, so this is not an app bug.
- Step 6 pre-ticking Salaire is as specified: lines due before today are listed pre-checked (setup.md § Step 6).
- The override sheet shows no snackbar after a save, as specified: 09-content has a snackbar only for a removed override. The move's snackbar lasts 8 s (`UNDO_MS`). It arrived 1 to 4 s late on the debug build, which is the round trip.

### Task F4 (orchestrator, after wave 3c merges)

- [x] Android reads "today" through `deviceToday()` everywhere. Add, the transaction screen, Activity and the sync sheet still use `todayIn(…, new Date())`, so under `EXPO_PUBLIC_POCKET_TODAY` an expense was dated 9 December and listed under _Hier_. Add a test that no screen reads the clock directly.
- [x] Android line editor: an invalid save scrolls to the first field to fix and focuses it (patterns R14). A new income line with _Reçu le_ empty used to show its error below the fold, and _Enregistrer_ seemed to do nothing.
- [x] Reproduce and fix: over-scrolling at the top of Home switched the month to Novembre.
- [x] The black gap (2.5 to 7 s) between the native splash and the animated one on the debug build. Check it on the release build that lane mobile-polish makes; fix it if it shows there.

### Outcome of wave 3c and Task F4 (orchestrator, 9 December)

All three lanes ran in isolated worktrees (`wf_f7af4956-27e`, 12 agents). Each had one fix round, and each was ready to merge with only nits open.

**web-home-polish** (`cc11ed7`):

- `35eb6e2`: Home's open findings: summary figures in two columns at compact; amounts on one right edge, with the row menu over the row instead of in its own slot; no `schedule` icon on overdue rows; _Modifié après clôture_ once; settings on the switcher's row at 390; the hero speaks only after the user's change (`heroVoice`). `HOME_COPY` gets _Montant réel_, _Montant_, _Date_, _Compte_, _Prévu :_ and _Compte pour_, used by both apps. A _Valider_ retried with a changed amount corrects the stored row.
- The sidebar's fill stopping at 900px exists only in full-page screenshots: it is sticky and full height in a real window.

**web-plan-activity** (`2a86516`):

- `f68dbcf`: Activity's line header has its schedule summary, _Modifier la ligne_ and _Ajouter_ (`/add?line=`), and the overflow menu with _Changer pour ce mois seulement_, which opens Plan's override dialog with the month fixed.
- `0109abb` and `5849462`: the line editor registers the app-wide leave guard, so every in-app link, Back and Forward ask before leaving; the guard never cancels its own undo of a Back.
- `a9f05d6`: a subscription row shows its whole schedule when it fits.

**mobile-polish** (`739c496`):

- `ee51134`: a subscription row of the editor's own line goes back to that editor.
- `df85e02`: wiring tests for Activity filtered by a line.
- `47d319e`, `8bc2947` and `0940bdd`: Activity's extended Add button. The label is clipped at the pocket's right edge, and its room is as tall as the pocket, so a 200% font isn't cut.
- `04ced83`: the line editor leaves with every field still off, so it no longer redraws for 120 to 170 ms before it goes.
- **Release build measured on emulator-5554:** the editor unmounts 51 to 159 ms after the write's answer and is gone on screen 0.25 to 0.4 s after it. That is under the 500 ms bar, so the dev build's 1.3 s was the dev build.

**Orchestrator, Task F4 and the 3c review nits:**

- `f34c5c4` and `4e68d2e`: every Android screen reads today through `deviceToday()`, and a test fails if a source file calls `todayIn()` itself.
- `85f5ceb`: an invalid line save scrolls to the first field to fix and sends it accessibility focus (`FieldAnchor`, `revealOffset` tested).
- `114ea81`: the hero stays silent after a server answer that kept its figure (`heroVoice` _answered_), and a _Valider_ correction keeps its account, because a plain upsert skips due/validate's `transferSameAccount`.
- `5a1e5bf`: the plan's own formatting.
- `735e38b`: pulling Home's list refreshes it. Home's scroll view lacked `nestedScrollEnabled`, so Compose's `PullToRefreshBox` never saw the pull (Activity's had it). The F4 emulator check found this; a test now covers every list under `<Refreshable>`.
- `0a4b109`: an icon button presses only if the finger lifts on it. React Native's default 30dp retention below the button turned a short pull that started on Home's _Mois précédent_ chevron into a switch to novembre.
- `78b2e6d`: TalkBack focus after an invalid save lands on the field's own input or select, not the anchor's wrapper, which TalkBack can't focus.
- `7979ff7`: Plan's first content shows without a month switch. The month view's custom entering animation returned nothing to animate on the first mount, and Android left the content laid out but invisible (seen twice on a fresh launch). Entering is attached only after a switcher change. The emulator check passed 4 fresh launches out of 4, and the slide still plays both ways.
- `5aa1311`: the pull-to-refresh indicator is centred. expo/ui aligns the box's children topStart, so `contentAlignment="topCenter"` is set; the lists still fill the width (pixel diff 0).

**F4 emulator checks** (emulator-5554, server pinned to 10 December):

- Add is dated by the pinned day, listed under _Aujourd’hui_ and stored with `date = 2026-12-10`.
- An invalid save scrolls _Reçu le_ and its message into view.
- At 200% font, the extended Add label never shows outside the pocket's curved edge mid-fold, so the 3c clip nit doesn't hold.
- **Splash on a release build:** no black frames on 3 cold launches. The native splash hands over to the animated one on the same frame, and the first coin frame comes at 2.9 to 3.1 s. The debug build's gap was the dev build. The debug client was reinstalled after the check.
- A drag that starts on the left-edge chevron and goes right fires Android's own back gesture. That chevron sits in the system's edge zone, which is platform behaviour, not ours.

## Gate (orchestrator, 9 December, on `5aa1311`)

**Local CI:** `pnpm verify --docker` was run in a clean worktree, detached at `5aa1311`. It passed (exit 0):

| Step                                                                      | Result              |
| ------------------------------------------------------------------------- | ------------------- |
| Lint, typecheck                                                           | ✓                   |
| tokens                                                                    | 44 passed           |
| shared                                                                    | 621 passed, 24 todo |
| mobile                                                                    | 934 passed          |
| db                                                                        | 24 passed           |
| web                                                                       | 931 passed          |
| Web build                                                                 | ✓                   |
| Playwright                                                                | 44 + 21 passed      |
| Android bundle (Metro)                                                    | ✓                   |
| Production Docker images, throwaway migration, one start of the web image | ✓                   |

**End-to-end check:** the emulator gate on `470a572` covered the roadmap's end-to-end check, with all six checks passing: the golden figures 785,65 € → 743,15 € → 739,95 € offline, then synced, with the server at 73995. The re-checks after Task F4 ran on emulator-5554 at `78b2e6d` and on `5aa1311`'s mobile changes, and all passed:

- pull-to-refresh on Home and Activity, with the indicator centred;
- a short drag from the chevron no longer switches the month, and a tap still does;
- after an invalid save, TalkBack focus lands on _Reçu le_;
- Plan's first view shows its content without a month switch, and the month slide still plays.

**Screenshots:** web at 390 and 1280 were reviewed for wave 3b (two blocking issues, fixed in `470a572`). The F4 emulator screenshots are in the session scratchpad (`f4-emulator/`, `f4b-emulator/`, `f4c-emulator/`).

**Still open:**

- After a month switch on Plan, the group icons, chevrons and ⋮ show as blank circles for a few hundred ms before they fill in. These changes didn't cause it, and it needs its own look.
- Focus on a required select after an invalid save can't be exercised: every select the editor validates comes pre-filled (Groupe, Vers la poche). The code path is the same as for text fields.
- ~~The `apps/mobile/AGENTS.md` note on `.env` precedence needs the owner: this session's edit was refused.~~ Done in `47f5dc0` (owner's session, 9 December).

**Needs the owner before ship:**

- ~~the push of `phase-3`;~~ done;
- ~~the merge into `main`;~~ done;
- ~~the deploy, after a production backup on pocket-vps if a migration is destructive;~~ done, see _Deployed_;
- ~~the APK;~~ done, see _Shipped_;
- ~~the `.claude/` isolation change for `pocket-wave.js` and `pocket-lane.md`, which this session can't write.~~ Done in `a0abf99`.

**Merged** (9 December, on the owner's word): `phase-3` was pushed, and `main` was fast-forwarded to `17989f8`, as phase 2 was. The production backup, deploy, APK and production check followed (below).

**Deployed** (9 December, 15:17 Paris, on the owner's word):

- **Before:** production ran `865f8e9`. A standalone backup was taken first (`/opt/pocket-backups/pocket-20261209-141509.sql.gz`) with 1 transaction, 5 lines, 3 accounts, 2 `sync_ops` and 4 migrations. Phase 3 changes nothing in `packages/db`, so there was no new migration.
- **Deploy of `53a33e1`:** `deploy/deploy.sh` tagged the `865f8e9` images `:previous`, built, and took its own backup (`pocket-20261209-141704.sql.gz`). The migrate step left 4 migrations. The web container was recreated healthy, and `/api/health` reports `{"status":"ok","db":"ok","version":"53a33e1"}`.
- **After:** the row counts are unchanged. `/`, `/plan`, `/activity`, `/add`, `/accounts`, `/subscriptions` and `/api/bootstrap` answer 200; `/add?edit=<unknown>` answers 404. The web logs show no errors. To roll back, retag `pocket-web:previous` and `pocket-migrate:previous` (deploy/README.md, Rollback).

**Shipped** (9 December, on the owner's word):

- Production runs `53a33e1`.
- The APK was built from `53a33e1` by `deploy/publish-apk.sh` in a clean worktree with no `apps/mobile/.env` (arm64, 45 MB). It is published at `https://pocket.matthieu-mnz.fr/pocket.apk` (200, `application/vnd.android.package-archive`). Its bundle calls `https://pocket.matthieu-mnz.fr` only, and the served file's SHA-256 matches the build (`e0e3bcc352dfdb55…`).
- **Still open:** the phase gate itself. Home on both apps showing the owner's real _left to spend_, and agreeing, needs the owner's real plan, like the Phase 1 and 2 gates.
- **Moved to the roadmap:** the follow-ups a later phase picks up are under Phase 4, _Carried from Phase 3_, along with what the Decisions hand on (Home's banners and hero buttons, the reopen after a purge).
- **Task boxes:** every task box in this plan was ticked at close (61 of them). Where a task went differently from its card, the _Outcome_ sections say how.
- **Cleaned up** (9 December):
  - the 11 lane worktrees, with `scripts/swarm/lane.sh rm`, which dropped each lane's database;
  - the 18 workflow worktrees of waves 3a, 3b and 3c, with their `worktree-wf_*` branches. The last one held only two logs of a passing web test run (904 tests), so nothing was kept;
  - the 11 `p3/*` branches, all merged into `main`;
  - the scratch CI worktree.

  `phase-3` stays, locally and on origin, as `phase-1` and `phase-2` did. No Phase 3 container, volume, port, `adb reverse` or emulator lock is left. `pocket-test-pg` is `pnpm verify`'s shared test database, not a lane's.
