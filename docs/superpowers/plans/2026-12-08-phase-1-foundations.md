# Phase 1: Foundations (M1) Implementation Plan

> **Superseded in places (8 December 2026).** Login was removed (no auth until Google sign-in). The book (pocket-components § Money) and the shipped `@pocket/shared` API supersede this plan's money interface and test snippets: `formatMoney(cents, { sign, centsMode })`, `spokenMoney(cents, { planned, sign, centsMode })`. The [design-system repass](2026-12-08-ds-repass.md) supersedes anything here that the reworked book changed. The completed steps are left as they were.

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax.

**Goal:** the owner can sign in on the web, go through setup steps 1 to 5, and enter and edit their whole plan; the Android app signs in and shows the plan read-only.

**Architecture:** the schedule engine (pure, `packages/shared/src/engine/schedule.ts`) turns lines and overrides into a month's plan. Server services in `apps/web/src/server/services/` are the only database code; thin `/api` route handlers wrap them with `withSession`. The web screens read through services in Server Components and write through `createApiClient()` from Client Components. The mobile app reads through the same client with a Bearer token.

**Tech Stack:** Next.js 16 (App Router, Tailwind 4, `@pocket/tokens/css`), Playwright 1.65.2 (Chromium 1255 is already in `~/Library/Caches/ms-playwright`, no download), Expo SDK 58 (expo-router, `@expo/ui`, expo-secure-store), Drizzle on Postgres 18, Vitest 5, zod 4.

**Spec:** [docs/spec/](../../spec/README.md), [docs/design/](../../design/README.md), and the frozen contracts in [roadmap §2](2026-12-08-v1-roadmap.md#2-frozen-contracts-phase-0-output). Each lane's section lists the files it must read.

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) applies. In particular, for this phase:

- Money is integer cents; weekly line planned for a month = `Math.round(weekly × days ÷ 7)`; instalments `ceil(total ÷ count)`, the last takes the remainder.
- UI copy only from [09-content.md](../../design/09-content.md). A string you need that isn't there is a contract change request in your report, never an invented string.
- Colors, type, spacing, corners, motion only from `@pocket/tokens`. No raw hex, no Tailwind default palette (the tokens CSS removes it).
- Every `/api` route except `auth/login`, `auth/logout` and `health` is `export const METHOD = withSession(async (request, session, ctx) => …)`.
- Read `apps/web/AGENTS.md` before Next.js code and `apps/mobile/AGENTS.md` before Expo code.
- Do not edit `package.json` or `pnpm-lock.yaml` unless your lane says so. The orchestrator already added `@pocket/tokens` (web and mobile), `@playwright/test` 1.65.2 (web) and `expo-secure-store` (mobile). If you need another dependency, add it to your own app's `package.json` only and say so in your report; the orchestrator regenerates the lockfile at merge.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, your package's tests. Integration tests need `scripts/swarm/test-db.sh up` first.

## Review Focus

1. **Archived lines in later months.** A line archived in décembre must still plan décembre (its history counts) and plan nothing from janvier on; unarchiving brings the later months back. Test: Task E4.
2. **Due day past a month's end and before the start day.** Due day 31 in a budget month starting 5 février lands on 28 février; due day 1 with start day 5 lands in the next calendar month. Test: Task E3.
3. **Deleting things that have history.** Deleting a line with transactions keeps the transactions with `lineId: null`; deleting a group with lines is refused (409, _Ce groupe a encore des lignes_). Tests: Task A4, A5.
4. **Start day during setup vs after it.** In setup, step 1 can be redone and replaces the only rule; after setup, a change only takes effect from the month after next (`changeStartDay`). Test: Task A2.
5. **Expired session in the middle of editing.** A 401 from any API call on the web sends the user to `/login?next=<current path>` with _Ta session a expiré. Reconnecte-toi._; on Android the login screen covers everything and the token is cleared. Tests: Task K5, M3.

## Waves

| Wave | Lanes (parallel)                               | Starts after           |
| ---- | ---------------------------------------------- | ---------------------- |
| 1a   | engine-schedule, api-plan, web-kit, mobile-kit | this plan is committed |
| 1b   | web-plan, mobile-plan-read                     | wave 1a merged         |

Gate: `pnpm verify` green in a clean worktree; `pnpm --filter @pocket/web e2e` green (login and the plan entered by hand); web screenshots compact and expanded, light and dark; emulator screenshots of login and the read-only plan.

## Decisions taken for this phase (orchestrator)

- **Archive.** `occursIn` reads the schedule only (frequency, anchor, start, end). `plannedAmount` and `planFor` also drop an archived line from every budget month after its archive month: `budgetMonthOf(todayIn(POCKET_TIME_ZONE, new Date(line.archivedAt)), ctx.rules)`. Archiving never rewrites `endMonth`, so unarchive is an exact undo.
- **Occurrence rule.** A line occurs in month `m` when `m ≥ startMonth`, `m ≤ endMonth` (if set), and, by frequency: `monthly` and `weekly` every month; `every2`/`every3`/`every6`/`yearly` when `m ≥ anchor` and `monthsBetween(anchor, m) % N === 0` (N = 2, 3, 6, 12), with `anchor = anchorMonth ?? startMonth`; `once` only when `m === anchorMonth`.
- **Plan totals.** New engine function `planSummary(planned)` (stub, type and todo committed with this plan; roadmap §2.3 updated). Décembre in the example world: income 2 580,00, expenses 2 027,65 (bills 1 188,48 + savings 329,17 + spending 480 + Cadeaux carry 30), margin 552,35.
- **Settings row.** No migration inserts it. `ensureSettings(db)` inserts the singleton on first read with `DEFAULT_REMINDERS`, `setupStep: "start-day"`, `defaultAccountId: null` (insert … on conflict do nothing, then select).
- **Start day.** `POST settings/start-day` while setup is not done replaces all rules with one rule `{ fromMonth, startDay }` where `fromMonth = budgetMonthOf(today, [{ fromMonth: addMonths(monthOf(today), -1), startDay }])` (the budget month today falls in). After setup it stores `changeStartDay(rules, today, startDay)`. `today = todayIn(POCKET_TIME_ZONE, new Date())`, read once in the route handler and passed down.
- **Default account.** Creating the first non-loan account sets `settings.defaultAccountId` when it is null (roadmap §2.5).
- **Balances in Phase 1.** `GET accounts` and `GET pots` answer `balance = startingBalance` and `owedBack = 0` through one function in `services/balances.ts`; Phase 2 (engine-balances, api-transactions) replaces its body. Nothing in Phase 1 displays a real balance.
- **Setup in Phase 1** has steps 1 to 5. After step 5, _Continuer_ sends `PATCH setup { done: true }` and opens `/plan` (Home arrives in Phase 3). The progress shows _Étape N sur 5_ until Phase 2 adds step 6.
- **Setup and login pages sit outside the `(app)` shell** (no sidebar): `apps/web/src/app/setup/[step]/` and `apps/web/src/app/login/`.
- **New copy** (added to 09-content § Errors and `@pocket/shared`): `ERROR_MESSAGES.not_found` _Cet élément n’existe plus_; `CONFLICT_MESSAGES.groupHasLines` _Ce groupe a encore des lignes_; `CONFLICT_MESSAGES.potNeedsSavingsAccount` _Une poche doit être dans un compte épargne_.
- **Mobile Plan** moves from mobile-kit to its own wave 1b lane, mobile-plan-read, because it needs `planFor` and the plan API.

### Decisions after wave 1a (apply to wave 1b)

- **`PlanContext.groups`.** `PlanContext` (and so `MonthInput`, `buildMonthInput`) now carries `groups: Group[]`; `planFor` orders by group `sortOrder`, then line `sortOrder`, whatever order the lines come in. Every caller that builds a context passes the groups.
- **`startDayFor`** is exported from `engine/calendar.ts`. `dueDate` compares the due day with the start-day setting (before the 29–31 clamp). A budget month that holds no such day (start-day transition, or start days 29–31) puts the date on its last day.
- **Planned amounts are never negative**, whatever the override.
- **Overrides and weekly.** Switching a line to or from weekly deletes its overrides. Otherwise each one would change meaning: an extra on a weekly line, a replacement on any other. A negative override on a line that isn't weekly is refused with _Le montant ne peut pas être négatif_ (`VALIDATION_MESSAGES.negativeOverride`).
- **Line order.** A new line created without `sortOrder` takes its default place in the group: kind (income, bills, savings, spending), then due day, then name. After that the owner's order (`sortOrder`, drag or _Monter_/_Descendre_) is kept. plan.md is updated to say so.
- **Group archive routes.** `POST groups/[id]/archive` and `/unarchive` exist (`apiRoutes.groupsArchive`, `groupsUnarchive`). Unarchive restores the lines archived with the group or after it, and leaves archived the lines that were archived before.
- **Web routes are the English paths from screens/README** (`/activity`, `/ahead`, `/accounts`, `/reports`, `/subscriptions`, `/settings`), not French ones.
- **Every page that reads data calls `requirePageSession()` itself.** The `(app)` layout's gate doesn't protect a page's data: Next can render a child segment even when the layout redirects. Server Actions check the session too.
- **`useSearchParams` / `usePathname` under Cache Components:** a Client Component using them (including `useApiErrorHandler`) sits inside a `<Suspense>` boundary. The setup pages are outside `(app)`'s boundary, so they add their own.
- **The compact Add button (FAB)** arrives with Add in Phase 2 (web-logging).
- **parseMoney** accepts spaces only as thousands separators (`1 234 567`). `12 5` is invalid, not 1 250 €.

---

## Lane engine-schedule (wave 1a)

**Owns:** `packages/shared/src/engine/schedule.ts`, `packages/shared/src/engine/schedule.test.ts`. Touches nothing else.

**Reads:** [02-concepts.md](../../spec/02-concepts.md) § Line, Weekly lines, Instalment purchase, Plan, Budget month; [plan.md § Data](../../design/screens/plan.md#data); `engine/calendar.ts`, `engine/types.ts`, `domain/lines.ts`, `fixtures/example-world.ts`, `fixtures/month-input.ts`.

**Interfaces:**

- Consumes: `budgetMonthRange`, `budgetMonthOf`, `monthsBetween`, `addMonths` (`engine/calendar.ts`); `todayIn`, `POCKET_TIME_ZONE`, `parseMonthKey`, `lastDayOfMonth`, `makeIsoDate` (`domain/primitives.ts`); `PlanContext`, `PlannedLine`, `PlanSummary` (`engine/types.ts`).
- Produces (signatures frozen, see the file): `occursIn(line, month): boolean`, `plannedAmount(line, month, ctx): Cents`, `dueDate(line, month, rules): IsoDate | null`, `instalmentSchedule(total, count): Cents[]`, `planFor(month, ctx): PlannedLine[]`, `planSummary(planned): PlanSummary`.

Test lines that aren't in the fixture are built with a local `line(overrides: Partial<Line>): Line` helper in the test file (a valid monthly spending line by default).

### Task E1: occursIn

- [ ] **Step 1: Turn these todos into failing tests**

```ts
expect(occursIn(stockage, "2027-03")).toBe(true);
for (const m of [
  "2026-12",
  "2027-01",
  "2027-02",
  "2027-04",
  "2027-06",
  "2028-02",
])
  expect(occursIn(stockage, m)).toBe(false);
const q = line({
  frequency: "every3",
  anchorMonth: "2026-11",
  startMonth: "2026-11",
});
expect(occursIn(q, "2027-02")).toBe(true);
expect(occursIn(q, "2027-01")).toBe(false);
expect(occursIn(q, "2026-08")).toBe(false); // before the anchor
expect(
  occursIn(line({ frequency: "once", anchorMonth: "2027-04" }), "2027-04"),
).toBe(true);
expect(
  occursIn(line({ frequency: "once", anchorMonth: "2027-04" }), "2027-05"),
).toBe(false);
expect(occursIn(line({ startMonth: "2027-01" }), "2026-12")).toBe(false);
expect(occursIn(line({ endMonth: "2027-02" }), "2027-03")).toBe(false);
expect(occursIn(line({ endMonth: "2027-02" }), "2027-02")).toBe(true);
expect(
  occursIn(
    line({ frequency: "every2", anchorMonth: null, startMonth: "2026-07" }),
    "2026-09",
  ),
).toBe(true); // anchor defaults to startMonth
```

- [ ] **Step 2:** `pnpm --filter @pocket/shared test schedule` fails with `NotImplementedError`.
- [ ] **Step 3:** implement `occursIn` with the occurrence rule from _Decisions_ (archive is not read here).
- [ ] **Step 4:** the tests pass.
- [ ] **Step 5:** commit `feat(engine): occursIn for every frequency`.

### Task E2: instalmentSchedule

- [ ] **Step 1: failing tests**

```ts
expect(instalmentSchedule(89999, 4)).toEqual([22500, 22500, 22500, 22499]);
expect(instalmentSchedule(120000, 4)).toEqual([30000, 30000, 30000, 30000]);
expect(instalmentSchedule(100, 3)).toEqual([34, 34, 32]);
expect(instalmentSchedule(5, 1)).toEqual([5]);
expect(() => instalmentSchedule(100, 0)).toThrow(RangeError);
expect(() => instalmentSchedule(2, 3)).toThrow(RangeError); // a payment would be 0 or negative
```

- [ ] **Step 2–4:** fail, implement (`ceil(total ÷ count)` for each but the last, the last is the remainder; `RangeError` when `count < 1` or the remainder is ≤ 0), pass.
- [ ] **Step 5:** commit `feat(engine): instalmentSchedule`.

### Task E3: dueDate

- [ ] **Step 1: failing tests** (rules: start day 5 from `2026-07`, as the fixture)

```ts
expect(dueDate(line({ kind: "bill", dueDay: 5 }), "2026-12", W.rules)).toBe(
  "2026-12-05",
);
expect(dueDate(line({ kind: "bill", dueDay: 31 }), "2026-12", W.rules)).toBe(
  "2026-12-31",
);
expect(dueDate(line({ kind: "bill", dueDay: 1 }), "2026-12", W.rules)).toBe(
  "2027-01-01",
); // before the start day: next calendar month
expect(dueDate(line({ kind: "bill", dueDay: 4 }), "2026-12", W.rules)).toBe(
  "2027-01-04",
);
expect(dueDate(line({ kind: "bill", dueDay: 30 }), "2027-02", W.rules)).toBe(
  "2027-02-28",
); // clamped
expect(
  dueDate(line({ kind: "spending", dueDay: null }), "2026-12", W.rules),
).toBeNull();
// start day 31 (clamped to 28 in février): due day 30 in budget month 2027-02 (28 Feb → 30 Mar) falls on 2027-03-30
const r31 = [{ fromMonth: "2026-07", startDay: 31 }];
expect(dueDate(line({ kind: "bill", dueDay: 30 }), "2027-02", r31)).toBe(
  "2027-03-30",
);
```

- [ ] **Step 2–4:** fail, implement per the doc comment in `schedule.ts` (compare the due day with the month's actual start day from `budgetMonthRange`, then clamp to the target calendar month's last day), pass. The result always lies within `budgetMonthRange(month, rules)`; add a property-style loop over every due day 1–31 and the months `2026-07` → `2028-06` with start days 1, 5, 28, 31 asserting that.
- [ ] **Step 5:** commit `feat(engine): dueDate`.

### Task E4: plannedAmount

- [ ] **Step 1: failing tests**

```ts
const ctx = buildMonthInput(W, "2026-12");
expect(plannedAmount(courses, "2026-12", ctx)).toBe(15500); // 3500 × 31 ÷ 7
expect(
  plannedAmount(line({ frequency: "weekly", amount: 4000 }), "2026-12", ctx),
).toBe(17714);
expect(plannedAmount(stockage, "2027-03", ctx)).toBe(2999);
expect(plannedAmount(stockage, "2026-12", ctx)).toBe(0);
const skip = {
  ...ctx,
  overrides: [...ctx.overrides, override(loyer.id, "2027-01", 0)],
};
expect(plannedAmount(loyer, "2027-01", skip)).toBe(0);
expect(plannedAmount(loyer, "2027-01", ctx)).toBe(78000);
const extra = { ...ctx, overrides: [override(courses.id, "2026-12", 2000)] };
expect(plannedAmount(courses, "2026-12", extra)).toBe(17500); // weekly: the override is an extra
const less = { ...ctx, overrides: [override(courses.id, "2026-12", -5500)] };
expect(plannedAmount(courses, "2026-12", less)).toBe(10000);
// an override on a month the line doesn't occur in plans nothing
expect(
  plannedAmount(stockage, "2026-12", {
    ...ctx,
    overrides: [override(stockage.id, "2026-12", 1000)],
  }),
).toBe(0);
// archived on 2026-12-20 (Paris): plans décembre, nothing from janvier
const archived = { ...loyer, archivedAt: "2026-12-20T10:00:00.000Z" };
expect(plannedAmount(archived, "2026-12", ctx)).toBe(78000);
expect(plannedAmount(archived, "2027-01", ctx)).toBe(0);
// archived on 4 janvier 23:30 Paris (22:30 UTC) is still in budget month décembre
expect(
  plannedAmount(
    { ...loyer, archivedAt: "2027-01-04T22:30:00.000Z" },
    "2027-01",
    ctx,
  ),
).toBe(0);
expect(
  plannedAmount(
    { ...loyer, archivedAt: "2027-01-04T23:30:00.000Z" },
    "2027-01",
    ctx,
  ),
).toBe(78000);
```

(`override(lineId, month, amount)` is a local test helper building a `LineOverride`.)

- [ ] **Step 2–4:** fail, implement, pass. A weekly line's planned amount can't go below 0 when a negative extra exceeds it: clamp at 0 and add `expect(plannedAmount(courses, "2026-12", { …, overrides: [override(courses.id, "2026-12", -20000)] })).toBe(0)`.
- [ ] **Step 5:** commit `feat(engine): plannedAmount with overrides, weekly rounding and archive`.

### Task E5: planFor and planSummary

- [ ] **Step 1: failing tests**

```ts
const plan = planFor("2026-12", buildMonthInput(W, "2026-12"));
// plan order: group sortOrder, then line sortOrder; Ordinateur absent (baselineExcludes); Stockage and Assurance auto absent (don't occur)
expect(plan.map((p) => p.line.name)).toEqual(expectedDecemberOrder); // build it from W.groups / W.lines sorted, filtered by occursIn
expect(plan.find((p) => p.line.id === X.lines.courses)).toMatchObject({
  planned: 15500,
  override: null,
  carried: 0,
  dueDate: null,
});
expect(plan.find((p) => p.line.id === X.lines.cadeaux)).toMatchObject({
  planned: 12000,
  carried: 3000,
});
expect(plan.find((p) => p.line.id === X.lines.loyer)?.dueDate).toBe(
  /* Loyer's due day in décembre */
);
expect(planSummary(plan)).toEqual({
  income: 258000,
  expenses: 202765,
  margin: 55235,
});
expect(planSummary([])).toEqual({ income: 0, expenses: 0, margin: 0 });
// a month whose plan exceeds income gives a negative margin
```

- [ ] **Step 2–4:** fail, implement, pass. `planFor` keeps lines whose `plannedAmount` is 0 because of an override (a skipped month still shows, at 0) but drops lines that don't occur or are archived before the month. `carried` = Σ `ctx.carried` with `reason: "rollover"`, `lineId === line.id`, `intoMonth === month`. `override` = the month's override amount or null. `planSummary` sums `planned + carried`; income lines into `income`; bills with `paidFromPotId` are left out; everything else into `expenses`.
- [ ] **Step 5:** replace every `it.todo` in `schedule.test.ts` by its real test and delete the "is a stub until Phase 1" test. Run `pnpm --filter @pocket/shared test`, `pnpm typecheck`, `pnpm lint`. Commit `feat(engine): planFor and planSummary`.

---

## Lane api-plan (wave 1a)

**Owns:** `apps/web/src/server/api.ts` (+ test), `apps/web/src/server/services/{settings,setup,accounts,pots,groups,lines,balances}.ts` (+ tests), `apps/web/src/app/api/{settings,setup,accounts,pots,groups,lines}/**/route.ts` (except `setup/before-pocket` and `accounts/[id]/correct`, Phase 2; `lines/instalment` and `lines/set-aside`, Phase 4). Touches nothing in `packages/`.

**Reads:** roadmap §2.2, §2.4, §2.5; `packages/shared/src/api/{routes,settings,setup,accounts,pots,groups,lines,errors}.ts`; `packages/shared/src/domain/*`; `packages/db/src/schema.ts`; `apps/web/src/server/auth/request.ts` and `routes.test.ts` (how the auth lane tests route handlers); [plan.md § Archive and delete](../../design/screens/plan.md#archive-and-delete); [setup.md § Data](../../design/screens/setup.md#data).

**Interfaces:**

- Consumes: `withSession`, `apiError` (`server/auth/request.ts`); `getDb()` (`server/db.ts`); `Db` (`@pocket/db`); `createTestDb` (`@pocket/db/testing`); `apiRoutes`, the domain schemas, `checkLineRules`, `lineSchema`, `ERROR_MESSAGES`, `CONFLICT_MESSAGES`, `changeStartDay`, `budgetMonthOf`, `addMonths`, `monthOf`, `todayIn`, `POCKET_TIME_ZONE`, `newId` (`@pocket/shared`).
- Produces, used by web-plan and later lanes:
  - `apps/web/src/server/api.ts`: `class ServiceError extends Error { status; code; }` with helpers `notFound()`, `conflict(message)`, `invalid(message)`; `parseJson<S extends z.ZodType>(request, schema): Promise<z.infer<S>>` and `parseQuery(request, schema)` (both throw `ServiceError(400, "invalid", <first issue's message>)`); `json(data, schema, status = 200): Response` (parses through the response schema before sending); `serviceRoute(handler)`: like `withSession`, and also turns a thrown `ServiceError` into `apiError(status, code, message)`. Every route in this lane is `export const GET = serviceRoute(async (request, session, ctx) => …)`.
  - Services (all take `db: Db` first, return domain types, throw `ServiceError`):
    - `settings.ts`: `ensureSettings(db): Promise<Settings>`, `getSettingsResponse(db): Promise<SettingsResponse>`, `patchSettings(db, patch): Promise<SettingsResponse>`, `listRules(db): Promise<MonthStartRule[]>`, `setStartDay(db, startDay, today: IsoDate): Promise<MonthStartRule[]>`.
    - `setup.ts`: `getSetupState(db): Promise<SetupState>`, `patchSetup(db, patch): Promise<SetupState>`.
    - `accounts.ts`: `listAccounts(db, { archived }): Promise<AccountWithBalance[]>`, `createAccount(db, body)`, `patchAccount(db, id, patch)`, `archiveAccount(db, id)`, `unarchiveAccount(db, id)` (each returns `Account`).
    - `pots.ts`: `listPots(db, { archived }): Promise<PotWithBalance[]>`, `createPot`, `patchPot`, `archivePot`.
    - `groups.ts`: `listGroups(db, { archived })`, `createGroup`, `patchGroup`, `deleteGroup(db, id): Promise<void>`.
    - `lines.ts`: `listLines(db, { archived }): Promise<LinesListResponse>`, `createLine`, `patchLine`, `deleteLine`, `archiveLine`, `unarchiveLine`, `putOverride(db, lineId, month, amount): Promise<LineOverride>`, `deleteOverride(db, lineId, month): Promise<void>`, `countLineTransactions(db, lineId): Promise<number>` (for the delete dialog's _Ses 46 opérations…_).
    - `balances.ts`: `withAccountBalances(db, accounts: Account[]): Promise<AccountWithBalance[]>`, `withPotBalances(db, pots: Pot[]): Promise<PotWithBalance[]>` (Phase 1 body per _Decisions_).

Lists come in sort order (`sortOrder`, then `createdAt`). A create without `sortOrder` goes last (max + 1 within its scope: accounts, pots per account, groups, lines per group). `archivedAt` is the server time; `archived: true` lists only archived rows, default only active ones.

### Task A1: api.ts helpers

- [ ] **Step 1: failing tests** in `apps/web/src/server/api.test.ts`: `parseJson` of a body failing `lineCreateSchema` with a weekly bill answers 400 `{ error: { code: "invalid", message: "Seule une dépense courante peut se prévoir par semaine" } }`; malformed JSON answers 400 `invalid`; `serviceRoute` with no session answers 401 `unauthorized`; a handler throwing `notFound()` answers 404 with _Cet élément n’existe plus_; a handler throwing a plain `Error` is rethrown.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** commit `feat(api): service errors and request parsing`.

### Task A2: settings and setup

- [ ] **Step 1: failing integration tests** (`services/settings.test.ts`, `services/setup.test.ts`, one `createTestDb()` per file, `afterAll(drop)`):
  - `ensureSettings` on an empty database returns `{ setupStep: "start-day", setupDoneAt: null, defaultAccountId: null, reminders: DEFAULT_REMINDERS }`; two concurrent calls leave exactly one row.
  - `setStartDay(db, 5, "2026-12-10")` during setup → rules `[{ fromMonth: "2026-12", startDay: 5 }]`; then `setStartDay(db, 15, "2026-12-10")` → `[{ fromMonth: "2026-11", startDay: 15 }]` (replaced, today is in the month starting 15 novembre).
  - After `patchSetup(db, { done: true })`: `setStartDay(db, 1, "2026-12-10")` → `[{ "2026-12", 5 }, { "2027-02", 1 }]` (same as `changeStartDay`).
  - `patchSetup(db, { step: "pots" })` → `{ step: "pots", doneAt: null }`; `{ done: true }` → `{ step: null, doneAt: <timestamp> }`.
  - `patchSettings(db, { reminders: { dailyEnabled: false } })` keeps the other reminder fields.
- [ ] **Step 2–4:** fail, implement services and the routes `settings` (GET, PATCH), `settings/start-day` (POST), `setup` (GET, PATCH), pass.
- [ ] **Step 5:** commit `feat(api): settings, start day and setup state`.

### Task A3: accounts and pots

- [ ] **Step 1: failing integration tests:**
  - Creating `Compte courant` (current) on an empty database sets `settings.defaultAccountId` to it; creating a second account doesn't change it; a loan account never becomes the default.
  - `listAccounts` returns `balance === startingBalance`; `archiveAccount` hides it from the default list and shows it with `archived: true`; `unarchiveAccount` brings it back.
  - `createPot` in a `current` account → 409 _Une poche doit être dans un compte épargne_; in `Livret A` (savings) → created, listed with `balance = startingBalance`, `owedBack = 0`.
  - `patchAccount` on an unknown id → 404.
- [ ] **Step 2–4:** fail, implement services and routes `accounts` (GET, POST), `accounts/[id]` (PATCH), `accounts/[id]/archive`, `accounts/[id]/unarchive`, `pots` (GET, POST), `pots/[id]` (PATCH), `pots/[id]/archive`, pass.
- [ ] **Step 5:** commit `feat(api): accounts and pots`.

### Task A4: groups

- [ ] **Step 1: failing integration tests:** create, patch (name, icon, color, sortOrder), list in sort order; `deleteGroup` of an empty group → gone; of a group with a line (archived or not) → 409 _Ce groupe a encore des lignes_; unknown id → 404.
- [ ] **Step 2–4:** fail, implement `groups` (GET, POST), `groups/[id]` (PATCH, DELETE), pass.
- [ ] **Step 5:** commit `feat(api): groups`.

### Task A5: lines and overrides

- [ ] **Step 1: failing integration tests:**
  - `createLine` with a weekly bill → 400 _Seule une dépense courante peut se prévoir par semaine_; a savings line without `potId` → 400 _Choisis la poche_; a `groupId` that doesn't exist → 404.
  - `patchLine` merges into the stored line and re-checks with `lineSchema`: patching a weekly spending line to `kind: "bill"` → 400 with the weekly message.
  - `archiveLine` sets `archivedAt`, the default list drops it, `unarchiveLine` clears it; `listLines` returns the overrides of the listed lines.
  - `putOverride(lineId, "2027-01", 0)` then `putOverride(lineId, "2027-01", 5000)` leaves one override with 5000; `deleteOverride` removes it; an override on an unknown line → 404.
  - `deleteLine` of a line with two transactions (insert them directly with Drizzle in the test) → the line and its overrides are gone, both transactions remain with `lineId: null`; `countLineTransactions` before the delete returned 2 (soft-deleted transactions don't count).
- [ ] **Step 2–4:** fail, implement `lines` (GET, POST), `lines/[id]` (PATCH, DELETE), `lines/[id]/archive`, `lines/[id]/unarchive`, `lines/[id]/overrides/[month]` (PUT, DELETE), pass. There is no route for the transaction count: web-plan calls `countLineTransactions` from a Server Component or Server Action.
- [ ] **Step 5:** commit `feat(api): lines and month overrides`.

### Task A6: route-level auth and contract checks

- [ ] **Step 1:** one test file `apps/web/src/app/api/phase1-routes.test.ts` that, for every `apiRoutes` key this lane implements, imports the route module and checks: the exported method matches `apiRoutes[key].method`; without a session it answers 401 `unauthorized`; with a session (create one with `createSession` from `server/auth/sessions.ts` on a `createTestDb()` database, as `routes.test.ts` does) a happy-path call's body parses with `apiRoutes[key].response`.
- [ ] **Step 2:** run all web tests, `pnpm typecheck`, `pnpm lint`. Commit `test(api): every Phase 1 route answers 401 without a session and matches its schema`.

---

## Lane web-kit (wave 1a)

**Owns:** `apps/web/src/ui/**`, `packages/shared/src/format/**` (+ its export line in `packages/shared/src/index.ts`), `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/app/page.tsx`, `apps/web/src/app/(app)/layout.tsx`, `apps/web/src/app/login/**`, `apps/web/src/server/auth/page.ts`, `apps/web/src/lib/api.ts`, `apps/web/playwright.config.ts`, `apps/web/scripts/e2e.ts`, `apps/web/e2e/login.spec.ts`, and the `e2e` script in `apps/web/package.json`.

**Reads:** `apps/web/AGENTS.md` and the Next 16 docs it points to; [01-direction](../../design/01-direction.md) through [11-platforms](../../design/11-platforms.md) (skim; read 03 typography, 04 layout, 09 content, 10 accessibility in full); [system-components.md](../../design/components/system-components.md) (buttons, text fields, dialogs, menus, snackbars, navigation bar/rail/sidebar, top app bars); [pocket-components.md](../../design/components/pocket-components.md) (month switcher, money text / amounts, empty state, offline banner); [screens/README.md § Web](../../design/screens/README.md#web); [login.md](../../design/screens/login.md); `packages/tokens/css/tokens.css` header comment; `apps/web/src/proxy.ts`.

**Interfaces:**

- Consumes: `@pocket/tokens/css`; `createApiClient`, `ApiError`, `ERROR_MESSAGES`, `rateLimitedMessage`, `SESSION_COOKIE` (`@pocket/shared`); `readSession` (`server/auth/sessions.ts`); `getDb()`.
- Produces:
  - `packages/shared/src/format/`: `formatMoney(cents: Cents, opts?: { sign?: "auto" | "always"; decimals?: "auto" | "always" }): string` (French: U+202F thousands, U+00A0 before €, U+2212 minus; `decimals: "auto"` drops `,00`), `parseMoney(input: string): Cents | null` (accepts `12,5`, `12.50`, `1 234,56`, `1234`; null for empty or invalid; rejects more than 2 decimals), `spokenMoney(cents): string` (for `aria-label`; screen readers read the digits, so it is the formatted amount with U+202F/U+00A0 replaced by plain spaces and U+2212 by _moins_), `formatMonth(m: MonthKey, style: "long" | "short"): string` (_décembre 2026_ / _déc. 2026_; the year is dropped by the caller when it is the current year), `formatDayMonth(d: IsoDate): string` (_5 déc._), `formatRange(r: DateRange): string` (_5 déc. → 4 janv._). Export from `@pocket/shared` as `format` namespace-free named exports. The old `formatMoney` in `money.ts` becomes a re-export of the new one (same name, now French-typographic) so nothing else changes.
  - `apps/web/src/ui/system/`: `Button` (`variant: "filled" | "tonal" | "outlined" | "text"`, `icon?`), `IconButton`, `TextField` (label, supporting text, error text, `inputMode`), `MoneyField` (a `TextField` using `parseMoney`, value in cents), `Select`, `RadioGroup`, `Switch`, `Checkbox`, `Dialog` (native `<dialog>`, `open`, `onClose`, title, actions), `Menu` (popover API, anchored), `Snackbar` with `useSnackbar(): { show(message, action?) }` and `SnackbarProvider`, `TopAppBar`, `NavigationShell` (04-layout § Web: bottom bar < 600 px, rail 600–839 px, sidebar 248 px from 840 px; items _Accueil_ `/`, _Activité_ `/activite`, _Plan_ `/plan`, _À venir_ `/a-venir`, _Comptes_ `/comptes`, _Rapports_, _Abonnements_, _Réglages_ per screens/README; links to pages that don't exist yet are fine), `Icon` (Material Symbols Rounded per 07-iconography).
  - `apps/web/src/ui/pocket/`: `MoneyText` (`cents`, `style: "plain" | "pencil"`, tabular figures, `aria-label` from `spokenMoney`), `MonthSwitcher` (`month`, `min`, `max`, `onChange` / `hrefFor(month)`), `EmptyState` (icon, title, body, action), `OfflineBanner` + `useOnline(): boolean` (the banner _Pas de connexion. Les modifications ne sont pas enregistrées._ and a `data-offline` attribute on `<html>` that `Button` and fields read to disable writes).
  - `apps/web/src/lib/api.ts`: `api` = `createApiClient({ baseUrl: "" })` for Client Components, plus `useApiErrorHandler()` that sends a 401 to `/login?next=<current path>&expired=1`.
  - `apps/web/src/server/auth/page.ts`: `requirePageSession(): Promise<Session>` for Server Components and layouts (reads the cookie with `cookies()`, `redirect("/login?next=…&expired=1")` when the session is missing or expired).
  - `(app)/layout.tsx`: calls `requirePageSession()`, renders `NavigationShell`, `SnackbarProvider`, `OfflineBanner` around children.
  - E2E harness: `pnpm --filter @pocket/web e2e` runs `scripts/e2e.ts`, which creates a `createTestDb()` database, hashes the password `e2e-mot-de-passe` with `hashPassword` from `server/auth/password.ts`, runs `playwright test` with `DATABASE_URL`, `POCKET_PASSWORD_HASH` and a free port in the environment (Playwright's `webServer` starts `next dev` on it), and drops the database afterwards whatever the result. `e2e/fixtures.ts` exports `test` with a `loggedIn` fixture (logs in through the form) for later specs.

### Task K1: format helpers

- [ ] **Step 1: failing tests** `packages/shared/src/format/format.test.ts`:

```ts
expect(formatMoney(123456)).toBe("1 234,56 €");
expect(formatMoney(-1200)).toBe("−12 €");
expect(formatMoney(-1200, { decimals: "always" })).toBe("−12,00 €");
expect(formatMoney(1800, { sign: "always" })).toBe("+18 €");
expect(formatMoney(0)).toBe("0 €");
expect(parseMoney("12,5")).toBe(1250);
expect(parseMoney("12.50")).toBe(1250);
expect(parseMoney("1 234,56")).toBe(123456);
expect(parseMoney("1 234,56")).toBe(123456);
expect(parseMoney("12,345")).toBeNull();
expect(parseMoney("")).toBeNull();
expect(parseMoney("abc")).toBeNull();
expect(spokenMoney(-123456)).toBe("moins 1 234,56 €");
expect(formatMonth("2026-12", "long")).toBe("décembre 2026");
expect(formatRange({ start: "2026-12-05", end: "2027-01-04" })).toBe(
  "5 déc. → 4 janv.",
);
```

(Check every expected string against 09-content and pocket-components before trusting this list; where the docs differ, the docs win and the test follows them.)

- [ ] **Step 2–4:** fail, implement without `Intl` currency output (it varies across ICU versions; build the string from digits), pass. Existing `money.test.ts` keeps passing or is updated to the French output.
- [ ] **Step 5:** commit `feat(shared): French money, date and spoken-money formatting`.

### Task K2: tokens, fonts, root layout

- [ ] **Step 1:** `globals.css` = `@import "tailwindcss"; @import "@pocket/tokens/css";` plus base styles (body `bg-background text-on-background font-sans`, tabular figures utility). Load Google Sans Flex per 03-typography § Font files (`next/font/google` if it supports the axes, else the `<link>` from the doc). Root `layout.tsx`: `lang="fr"`, no Geist. `page.tsx`: redirect to `/plan` for now (Home is Phase 3).
- [ ] **Step 2:** a Vitest test `apps/web/src/app/globals.test.ts` that reads `globals.css` and asserts it imports the tokens and contains no hex color.
- [ ] **Step 3:** commit `feat(web): tokens and Google Sans Flex`.

### Task K3: system and Pocket components

- [ ] **Step 1:** build the components listed in _Produces_, each in its own file, styled only with token utilities. Where a component has logic (`MoneyField` parse/format round trip, `useOnline` reacting to `online`/`offline` events, the safe `next` check), keep it in a plain function and unit-test that; no DOM test environment in Phase 1.
- [ ] **Step 2:** a dev-only gallery page `apps/web/src/app/kit/page.tsx` (add it to the lane's owned files), rendered only when `process.env.NODE_ENV !== "production"` (`notFound()` otherwise). It shows every component in its states.
- [ ] **Step 3:** screenshots of `/kit` at 390 px and 1440 px, light and dark (Playwright `page.screenshot` with `colorScheme`, or the in-app browser). Keep them out of git: save them under `/private/tmp/pocket-shots/<lane>/` and list the paths in the report.
- [ ] **Step 4:** commit `feat(web): system and Pocket components`.

### Task K4: shell and navigation

- [ ] **Step 1:** `(app)/layout.tsx` with `requirePageSession()` and `NavigationShell` (breakpoints above). The active item follows the path; the Add button is present but disabled until Phase 2.
- [ ] **Step 2:** commit `feat(web): app shell with sidebar, rail and bottom bar`.

### Task K5: login page and session expiry

- [ ] **Step 1:** `login/page.tsx` per [login.md](../../design/screens/login.md): password field, _Se connecter_, wrong password (_Mot de passe incorrect_), rate limit (`rateLimitedMessage(retryAfterSeconds)`), server down, `?expired=1` shows _Ta session a expiré. Reconnecte-toi._, success goes to `next` (only same-origin relative paths; anything else goes to `/`).
- [ ] **Step 2:** the E2E harness (`scripts/e2e.ts`, `playwright.config.ts`, `e2e/fixtures.ts`) and `e2e/login.spec.ts`: wrong password shows the message; right password lands on `/plan`; clearing the cookie and reloading `/plan` goes to `/login?next=%2Fplan`; an unsafe `next=https://example.com` lands on `/`.
- [ ] **Step 3:** `pnpm --filter @pocket/web e2e` green. Commit `feat(web): login page and E2E harness`.

---

## Lane mobile-kit (wave 1a)

**Owns:** `apps/mobile/src/ui/**`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/app/index.tsx`, `apps/mobile/src/app/(tabs)/**` (the shell and placeholder screens), `apps/mobile/src/app/login.tsx`, `apps/mobile/src/data/auth.ts`, `apps/mobile/src/data/api.ts` (replaces `src/lib/api.ts`, which it deletes).

**Reads:** `apps/mobile/AGENTS.md` and the SDK 58 docs it points to (Expo UI, native tabs, secure store); [02-color](../../design/02-color.md), [03-typography](../../design/03-typography.md) (Android fonts are already in `apps/mobile/assets/fonts/`), [11-platforms](../../design/11-platforms.md); [screens/README.md § Android](../../design/screens/README.md#android); [login.md](../../design/screens/login.md); `packages/tokens/src/theme.ts`.

**Interfaces:**

- Consumes: `colors`, `pocket`, `groups`, `type`, `space`, `corner`, `size`, `elevation` (`@pocket/tokens`); `createApiClient`, `ApiError`, `ERROR_MESSAGES`, `rateLimitedMessage`, `formatMoney` (`@pocket/shared`).
- Produces:
  - `src/data/api.ts`: `API_URL` (from `EXPO_PUBLIC_API_URL`, as today), `api` = `createApiClient({ baseUrl: API_URL, getToken })`.
  - `src/data/auth.ts`: `getToken(): Promise<string | null>`, `signIn(password): Promise<void>` (`POST auth/login` with `client: "mobile"`, stores the token with expo-secure-store), `signOut(): Promise<void>`, `useSession(): { status: "loading" | "signedOut" | "signedIn"; expired: boolean }`, `onUnauthorized()` (clears the token, flips `expired`; the API client wrapper calls it on any 401).
  - `src/ui/theme.tsx`: `PocketThemeProvider` (light, dark, high contrast from the device; the full role map handed to Expo UI's `Host`), `useTheme()`.
  - `src/ui/system/`, `src/ui/pocket/`: `MoneyText`, `EmptyState`, `Screen` (safe area + top app bar), and the Expo UI wrappers the login screen needs (text field, filled button).
  - `(tabs)/_layout.tsx`: native tabs _Accueil_, _Activité_, _Plan_, _Comptes_ (screens/README § Android), each a placeholder screen with `EmptyState` until its phase; `(tabs)/plan.tsx` is left as a placeholder for mobile-plan-read.

### Task M1: theme and fonts

- [ ] **Step 1:** `PocketThemeProvider` mapping `@pocket/tokens` roles into Expo UI's `Host` color scheme (every role, not a subset). A unit test is not possible without a renderer: keep the mapping a pure function `toHostColors(scheme): Record<string, string>` in `src/ui/theme-map.ts` and type-check it covers every `ColorRole` (`satisfies Record<ColorRole, string>`).
- [ ] **Step 2:** fonts loaded by the `expo-font` plugin already in `app.json`; `MoneyText` uses `fontVariant: ["tabular-nums"]`.
- [ ] **Step 3:** commit `feat(mobile): theme provider with the full role map`.

### Task M2: native tabs shell

- [ ] **Step 1:** `_layout.tsx` (theme provider, session gate: signed out → `login`), `(tabs)/_layout.tsx` with native tabs and their icons per 07-iconography, placeholder screens.
- [ ] **Step 2:** commit `feat(mobile): native tabs shell`.

### Task M3: login and session expiry

- [ ] **Step 1:** `login.tsx` per login.md (Android layout); wrong password, rate limit and server-down messages from `@pocket/shared`; the expired state shows _Ta session a expiré. Reconnecte-toi._ over everything.
- [ ] **Step 2:** against the lane's web server: in the worktree, `pnpm --filter @pocket/web dev` (port `WEB_PORT` from the lane's `.env`), `EXPO_PUBLIC_API_URL=http://10.0.2.2:$WEB_PORT`. The lane's database needs `POCKET_PASSWORD_HASH`: set one with `pnpm auth:set-password` writing to the worktree's `apps/web/.env.local` only.
- [ ] **Step 3: emulator (serialized).** Before installing, check `adb devices` shows the emulator and no other lane is using it: create the lock `mkdir /private/tmp/pocket-emulator.lock` (fails if it exists: wait and retry every 30 s, up to 20 minutes), run `pnpm --filter @pocket/mobile android`, take screenshots with `adb exec-out screencap -p > <scratchpad>/mobile-login-light.png` (then dark: `adb shell cmd uimode night yes`), sign in, screenshot the tabs, then `rmdir /private/tmp/pocket-emulator.lock`. If no emulator is available, say so in the report and skip this step; do not install one.
- [ ] **Step 4:** `pnpm --filter @pocket/mobile typecheck`, `pnpm lint`. Commit `feat(mobile): login with a secure-store token and session expiry`.

---

## Lane web-plan (wave 1b)

**Owns:** `apps/web/src/app/setup/**`, `apps/web/src/app/(app)/plan/**`, `apps/web/src/ui/plan/**` (Plan-specific components: group header, line row, schedule summary, summary figures, line editor, group editor, setup progress), `apps/web/e2e/plan.spec.ts`, and one additive change to `apps/web/src/app/(app)/layout.tsx`: redirect to `/setup/<step>` while `settings.setupDoneAt` is null.

**Reads:** [setup.md](../../design/screens/setup.md) (steps 1–5), [plan.md](../../design/screens/plan.md) (all but Instalment purchase and Set-aside, which are Phase 4), [patterns.md](../../design/patterns.md) § First-run setup, Forms and validation, Confirmations and destructive actions, Leaving unsaved changes; pocket-components § Summary figures, Group header, Line row, Schedule summary, Setup progress, Avatars; 09-content § Schedules, subscriptions, setup, and the Plan screen copy; the web-kit components (`apps/web/src/ui/**`) and the api-plan services.

**Interfaces:**

- Consumes: everything web-kit and api-plan produce; `planFor`, `planSummary`, `budgetMonthOf`, `budgetMonthRange`, `addMonths`, `todayIn` (`@pocket/shared`).
- Produces: the routes `/setup/[step]` (steps 1–5), `/plan` (with `?month=YYYY-MM`, `?line=<id>` opening the line editor in the detail pane, `?archived=1`).

### Task P1: setup steps 1–5

- [ ] **Step 1:** `setup/[step]/page.tsx` server-loads settings, rules, accounts, pots, groups, lines; each step is a Client Component that writes through `api` and moves on with `PATCH setup { step: <next> }`; _Terminer plus tard_ goes to `/plan`; step 5's _Continuer_ sends `{ done: true }` and opens `/plan`. Starter groups come from setup.md § Step 4 (names, icons, colors exactly as listed). Step 5 shows _Marge prévue en [mois] : …_ from `planSummary(planFor(currentMonth, ctx))`.
- [ ] **Step 2:** commit `feat(web): setup steps 1 to 5`.

### Task P2: Plan list-detail

- [ ] **Step 1:** `(app)/plan/page.tsx`: month switcher (first month to 12 months ahead), summary figures (_Revenus prévus_, _Dépenses prévues_, _Marge prévue_, pencil), groups in order with totals and their lines with the schedule summary sentence; empty state; future-month footer (_2 lignes ne commencent qu’en mars_) with reveal; negative margin sentence. Closed months: Phase 5 adds snapshots; for now every month comes from `planFor`.
- [ ] **Step 2:** line editor in the detail pane (expanded) or full page (compact): fields by kind (plan.md § Fields by kind), validation messages from the zod issues, _Changer pour un mois_ (override PUT/DELETE), archive with snackbar _Ligne archivée_ + _Annuler_ (calls unarchive), delete with the confirmation dialog when `countLineTransactions > 0`, delete with undo otherwise (undo re-creates the line with the same id and fields through `POST lines`).
- [ ] **Step 3:** group editor dialog (name, icon, color from the 10 group colors), archive group (_Archiver « Sorties » et ses 2 lignes ?_ archives the group and its active lines), delete only when empty, _Déplacer_ (Monter / Descendre: patch `sortOrder`).
- [ ] **Step 4:** commit `feat(web): Plan with line and group editors`.

### Task P3: E2E: the example plan entered by hand

- [ ] **Step 1:** `e2e/plan.spec.ts` (uses the `loggedIn` fixture on the harness's fresh database): step 1 keeps the 5th; step 2 creates the example world's accounts (Compte courant, Livret A, Titres-restaurant, the two loans) with their balances; step 3 the pots; step 4 the example groups; step 5 every line of the example world except Ordinateur, with the fixture's amounts, frequencies, anchors, due days, pots; finish. The test's clock: the app reads today from `todayIn(POCKET_TIME_ZONE, new Date())`; drive the test for month `2026-12` with `?month=2026-12` so the date doesn't matter. Then on `/plan?month=2026-12`: _Revenus prévus_ 2 580 €, _Dépenses prévues_ 2 027,65 € **minus** the Cadeaux carry, which a fresh database doesn't have: expect **1 997,65 €** and _Marge prévue_ **582,35 €** (the value setup.md's wireframe shows, since a first month has nothing carried). Courses reads _35 € chaque semaine, soit 155 € en décembre_.
- [ ] **Step 2:** also: clearing the session cookie, then saving a line, lands on `/login?next=%2Fplan…&expired=1` with _Ta session a expiré. Reconnecte-toi._ (Review Focus 5). And: a weekly bill can't be saved (the message shows under _Fréquence_); _Changer pour un mois_ on Loyer for janvier 2027 to 0 shows 0 in janvier and 780 € in février.
- [ ] **Step 3:** screenshots of setup step 5 and `/plan` at 390 and 1440 px, light and dark (scratchpad). Commit `test(web): the example plan entered by hand matches the fixture`.

---

## Lane mobile-plan-read (wave 1b)

**Owns:** `apps/mobile/src/app/(tabs)/plan.tsx`, `apps/mobile/src/ui/plan/**`.

**Reads:** plan.md § Android layout: lines, § Data, § States (offline: readable); pocket-components § Group header, Line row, Schedule summary, Summary figures; the mobile-kit code.

**Interfaces:** consumes `api` (`src/data/api.ts`), `apiRoutes.groupsList`, `linesList`, `settingsGet`, `planFor`, `planSummary`, `budgetMonthOf`, `todayIn`, the mobile-kit theme and components. Produces the read-only Plan tab (no editing, no _À venir_ segment yet: Phase 3 and Phase 5).

### Task R1: read-only Plan

- [ ] **Step 1:** the Plan tab loads groups, lines and rules, builds a `PlanContext` (empty transactions, carried, closes; Phase 2 brings the cache), shows the month switcher, summary figures, groups with totals and lines with their schedule sentence, pencil style. Loading, empty and error states per plan.md.
- [ ] **Step 2:** pure helpers (the context builder, the schedule sentence) get Vitest tests in `apps/mobile/src/ui/plan/*.test.ts` if the mobile package has a test runner; it doesn't today: add `"test": "vitest run"` and a minimal `vitest.config.ts` (node environment, only `*.test.ts`), and say so in the report.
- [ ] **Step 3:** emulator screenshots light and dark of the Plan tab on the lane's seeded database (the emulator lock as in Task M3). Commit `feat(mobile): read-only Plan tab`.

---

## Gate (written 9 December, from git history)

Phase 1 had no _Outcome_ sections; this is rebuilt from the commits on `phase-1` and the VPS's checkout history, for the next phase session.

- **Waves.** 1a merged at `eb66670`, `6203c62`, `2328d24`, `b98d29b` (engine-schedule, web-kit, mobile-kit, api-plan), then the review fixes and contract requests (`0c467a0`). 1b merged at `25079cd` (mobile-plan-read) and `67a763c` (web-plan), then the orchestrator's fixes: a retried account save keeps the sheet's latest values, new pots, groups and lines take a client id once, setup steps 2 and 4 can be saved again after a failure, Plan lists only the lines the month plans, archived groups total up on web Plan.
- **Checked.** The E2E that enters the example world's plan by hand and compares the Plan totals with the fixture (`26c5f59`), and `pnpm verify` now runs the Playwright E2E (`f2e7b19`).
- **Not recorded.** The `pnpm verify` output, the screenshots, and the roadmap's gate itself: the owner entering their real plan on the web in about ten minutes. Treat that as still open.
- **Superseded since.** Login, the session expiry handling and the 401 tests were removed on 8 December (`0003_drop_auth`, see the note under the title).

## Shipped

`phase-1` was merged into `main` as `e134ed8` and deployed on 8 December 2026 at 14:46 Paris time (the VPS checkout's reflog). No _Shipped_ line was written then. Phase 2 work was deployed over it the same day (see the Phase 2 plan).
