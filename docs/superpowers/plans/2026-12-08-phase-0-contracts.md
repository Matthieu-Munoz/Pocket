# Phase 0: Contracts. Implementation plan

> **Login removed.** Task 7 (auth) and its Review Focus item (login brute force) no longer describe the code: migration `0003_drop_auth` dropped the `sessions` and `login_attempts` tables and the routes went with them. Pocket has no login for now; the [Google accounts design](../specs/2026-12-08-google-accounts-design.md) replaces them. The rest of this plan stands as written.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** freeze everything the v1 swarm codes against: swarm tooling, test database, primitives and the budget-month calendar, every domain and API contract, the full data model with an example-world seed, design tokens, engine signatures, and auth.

**Architecture:** see [the roadmap](2026-12-08-v1-roadmap.md), §2 (frozen contracts) and §3 (swarm protocol). This phase implements §2; the tables, columns, routes and signatures there are the requirements of these tasks and are not repeated here.

**Tech stack:** as in the roadmap. New dev dependencies: `vitest` in `@pocket/db` and `@pocket/web`; nothing else without a reason in the commit.

**Spec:** [02-concepts.md](../../spec/02-concepts.md) (calendar, entities), [components/pocket-components.md § Example data](../../design/components/pocket-components.md#example-data) (fixture), [patterns.md § Authentication](../../design/patterns.md#authentication), [11-platforms.md § One source of tokens](../../design/11-platforms.md#one-source-of-tokens).

## Global Constraints

The roadmap's Global Constraints apply. In addition, for this phase:

- Branch `phase-0` from `main`; lanes `p0/<task-slug>`. Commit per task; nothing is merged to `main` or pushed without the owner's word.
- Docker container names: dev Postgres stays `docker compose` service `db` on 54329; the test container is `pocket-test-pg` on **54339** (`postgres:18`, user/password `pocket`).
- Engine code is pure: no `Date`, no `Intl`, no I/O inside `packages/shared/src/engine/`. Date arithmetic goes through `domain/primitives.ts` helpers.

## Review Focus

1. **Start day 29, 30 or 31** in a short month: February must start on its last day, and the previous month must end the day before. Test in Task 2.
2. **A start-day change** to a later day (1 → 5) and to an earlier one (5 → 1): the current month keeps its dates, the next one is the transition month, the one after starts on the new day. Test in Task 2.
3. **Two lanes creating test databases at the same time**: names never collide, and dropped databases don't leak. Test in Task 1.
4. ~~**Login brute force**: the 6th wrong password within 15 minutes gets 429 with the wait in seconds, even with the right password. Test in Task 7.~~ Removed with login (`0003_drop_auth`).
5. **Fixture drift**: the example world must reproduce the design's figures, or every later golden test lies. Totals checked by plain sums in Task 3, before any engine exists.

## Waves

```
0a  Task 1 ─► 0b  Task 2 ‖ Task 3 ‖ Task 5 ─► Task 4 (needs Task 3's fixture for the seed) ─► 0c  Task 6 ‖ Task 7 ─► 0d  Task 8
```

Task 4's schema half can start alongside Task 3; only `seed.ts` waits for the fixture.

---

### Task 1: Swarm tooling and the test database

**Files:**

- Create: `scripts/swarm/lane.sh`, `scripts/swarm/test-db.sh`, `packages/db/src/testing.ts`, `packages/db/src/testing.test.ts`, `packages/db/vitest.config.ts`
- Modify: `packages/db/package.json` (scripts `test`, devDependency `vitest`, export `./testing`), `scripts/verify.sh`, `turbo.json` (`test.env`: `TEST_DATABASE_ADMIN_URL`), `.env.example`, `README.md` (Develop: swarm and test database)

**Interfaces:**

- Produces: `createTestDb(): Promise<{ db: Db; url: string; drop(): Promise<void> }>` from `@pocket/db/testing`. Reads `TEST_DATABASE_ADMIN_URL` (default `postgres://pocket:pocket@localhost:54339/postgres`), creates `pocket_test_<pid>_<random8>`, applies `packages/db/drizzle` migrations, returns a Drizzle client.
- Produces: `scripts/swarm/test-db.sh up|down` (idempotent; `up` waits for `pg_isready`). `scripts/swarm/lane.sh new <phase> <lane> | rm <lane> | ls`.

- [ ] **Step 1: Write the failing test** `packages/db/src/testing.test.ts`

```ts
it("creates a migrated, isolated database per call", async () => {
  const [a, b] = await Promise.all([createTestDb(), createTestDb()]);
  expect(a.url).not.toBe(b.url);
  const rows = await a.db.execute(
    sql`select count(*)::int as n from drizzle.__drizzle_migrations`,
  );
  expect(rows[0].n).toBeGreaterThan(0);
  await a.drop();
  await b.drop();
});
it("drop() removes the database", async () => {
  const t = await createTestDb();
  const name = new URL(t.url).pathname.slice(1);
  await t.drop();
  // query pg_database through the admin URL: no row named `name`
});
```

- [ ] **Step 2: Run it, expect FAIL** (`createTestDb` missing): `scripts/swarm/test-db.sh up && pnpm --filter @pocket/db test`
- [ ] **Step 3: Implement `test-db.sh` and `createTestDb()`** using `postgres` admin connection with `max: 1`; `drop()` ends the client first, then `drop database … with (force)`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Implement `lane.sh`.** `new`: `git worktree add .claude/worktrees/<lane> -b p<N>/<lane> phase-<N>`; `createdb pocket_<lane>` in the dev container (`docker compose exec -T db`); write `.env` and `apps/web/.env.local` with that `DATABASE_URL` and `WEB_PORT` = first free port from 3001 (check with `lsof -iTCP -sTCP:LISTEN`); `pnpm install --frozen-lockfile`; `pnpm db:migrate`; `pnpm db:seed` if the script exists. `rm`: drop the database, `git worktree remove`. Lane names must match `^[a-z0-9-]+$` (reject otherwise).
- [ ] **Step 6: Verify `lane.sh`:** `scripts/swarm/lane.sh new 0 smoke && scripts/swarm/lane.sh ls && scripts/swarm/lane.sh rm smoke` → worktree listed, then gone; `docker compose exec -T db psql -U pocket -lqt | grep pocket_smoke` prints nothing.
- [ ] **Step 7: Add the test database to `verify.sh`** (`step "Test database"` running `scripts/swarm/test-db.sh up` before unit tests). Run `pnpm verify` → all green.
- [ ] **Step 8: Commit** `chore(swarm): lane worktrees and an isolated test database per test file`.

### Task 2: Primitives and the budget-month calendar

**Files:**

- Create: `packages/shared/src/domain/primitives.ts`, `packages/shared/src/domain/primitives.test.ts`, `packages/shared/src/engine/calendar.ts`, `packages/shared/src/engine/calendar.test.ts`, `packages/shared/src/engine/index.ts`
- Modify: `packages/shared/src/index.ts` (export `domain/primitives`, `engine`)

**Interfaces:**

- Produces (primitives): zod `isoDateSchema` (`YYYY-MM-DD`, a real date), `monthKeySchema` (`YYYY-MM`), `idSchema` (UUID); types `IsoDate`, `MonthKey`, `Id` (branded strings); `newId(): Id` (UUID v7 from `crypto.getRandomValues`); `addDays(d: IsoDate, n: number): IsoDate`; `diffDays(a: IsoDate, b: IsoDate): number` (b − a); `isoWeekday(d): 1..7`; `lastDayOfMonth(year, month1to12): number`; `monthOf(d): MonthKey`; `todayIn(timeZone: string, now: Date): IsoDate` (the one function allowed to use `Intl`, it lives outside `engine/`).
- Produces (calendar): `MonthStartRule = { fromMonth: MonthKey; startDay: number }` and the `calendar.ts` signatures in roadmap §2.3.

- [ ] **Step 1: Write the failing tests.** Pinned cases, rules `R5 = [{fromMonth: "2025-01", startDay: 5}]`:

```ts
expect(budgetMonthRange("2026-12", R5)).toEqual({
  start: "2026-12-05",
  end: "2027-01-04",
  days: 31,
});
expect(budgetMonthOf("2026-12-04", R5)).toBe("2026-11");
expect(budgetMonthOf("2026-12-05", R5)).toBe("2026-12");
expect(weekOf("2026-12-10")).toEqual({
  start: "2026-12-07",
  end: "2026-12-13",
});
expect(daysLeft(budgetMonthRange("2026-12", R5), "2026-12-10")).toBe(26); // today included
// day 29–31 rule
const R31 = [{ fromMonth: "2025-01", startDay: 31 }];
expect(budgetMonthRange("2027-02", R31).start).toBe("2027-02-28");
expect(budgetMonthRange("2027-01", R31).end).toBe("2027-02-27");
// start-day change on 10 Dec 2026, 5 → 1
const R51 = changeStartDay(R5, "2026-12-10", 1);
expect(R51).toContainEqual({ fromMonth: "2027-02", startDay: 1 });
expect(budgetMonthRange("2026-12", R51)).toEqual({
  start: "2026-12-05",
  end: "2027-01-04",
  days: 31,
});
expect(budgetMonthRange("2027-01", R51)).toEqual({
  start: "2027-01-05",
  end: "2027-01-31",
  days: 27,
});
expect(budgetMonthRange("2027-02", R51).start).toBe("2027-02-01");
// 1 → 5 makes a long transition month
const R15 = changeStartDay(
  [{ fromMonth: "2025-01", startDay: 1 }],
  "2026-12-10",
  5,
);
expect(budgetMonthRange("2027-01", R15)).toEqual({
  start: "2027-01-01",
  end: "2027-02-04",
  days: 35,
});
// changing twice in the same month replaces the pending rule instead of stacking
expect(
  changeStartDay(R51, "2026-12-11", 3).filter((r) => r.fromMonth === "2027-02"),
).toEqual([{ fromMonth: "2027-02", startDay: 3 }]);
expect(addMonths("2026-12", 2)).toBe("2027-02");
expect(monthsBetween("2026-11", "2027-02")).toBe(3);
```

Plus primitives: `newId()` matches the v7 pattern and two ids sort in creation order; `isoDateSchema` rejects `2027-02-29`; `todayIn("Europe/Paris", new Date("2026-12-09T23:30:00Z"))` is `2026-12-10`.

- [ ] **Step 2: Run, expect FAIL:** `pnpm --filter @pocket/shared test`
- [ ] **Step 3: Implement.** `budgetMonthRange(m)`: start(m) = rule in force for m (latest `fromMonth ≤ m`), day clamped to the month's last day; end(m) = start(m + 1) − 1 day. `changeStartDay`: `fromMonth = budgetMonthOf(today) + 2`, replacing any rule with `fromMonth` later than the current month.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(shared): primitives and the budget-month calendar`.

### Task 3: Domain schemas, API contracts and the example world

**Files:**

- Create: `packages/shared/src/domain/{settings,accounts,pots,groups,lines,transactions,transfers,months,index}.ts`, `packages/shared/src/api/{errors,auth,settings,setup,accounts,pots,groups,lines,transactions,sync,months,transfers,close,ahead,reports,checkin,export,routes,client,index}.ts`, `packages/shared/src/api/client.test.ts`, `packages/shared/src/fixtures/example-world.ts`, `packages/shared/src/fixtures/example-world.test.ts`
- Modify: `packages/shared/src/index.ts`; move `healthSchema` from `api.ts` into `api/health.ts` (delete `api.ts`)

**Interfaces:**

- Consumes: Task 2 primitives.
- Produces: one zod schema + inferred type per entity in roadmap §2.2, camelCase fields (`Account`, `Pot`, `Group`, `Line`, `LineOverride`, `Transaction`, `PendingTransfer`, `CarriedEntry`, `MonthClose`, `MonthSnapshot`, `Settings`, `MonthStartRule`), with `…CreateSchema` / `…PatchSchema` variants where routes take them. Enums exported as `as const` arrays (`ACCOUNT_KINDS`, `LINE_KINDS`, `FREQUENCIES`, `GROUP_COLORS`, `TRANSACTION_TYPES`, `SYNC_OP_KINDS`).
- Produces: `apiRoutes` — one entry per row of roadmap §2.4: `{ method, path: "/api/lines/:id", request?: ZodType, response: ZodType }`, keyed by a stable name (`linesList`, `linesCreate`, `linesPatch`, …). `createApiClient({ baseUrl, getToken?, fetch? })` returns a typed function per route name that validates the response and throws `ApiError { status, code, message }`.
- Produces: `exampleWorld: ExampleWorld` (`{ today: "2026-12-10"; rules; settings; accounts; pots; groups; lines; overrides; transactions; pendingTransfers; carried; closes }`) with stable hand-written UUIDs.

- [ ] **Step 1: Write the failing fixture test.** The fixture must match [Example data](../../design/components/pocket-components.md#example-data) row by row. Sums by plain reduce over `transactions` in budget month `2026-12` (dates 2026-12-05 … 2026-12-10):

```ts
expect(sum(expensesOn("Courses"))).toBe(6430);
expect(sum(expensesOn("Courses").filter((t) => t.date >= "2026-12-07"))).toBe(
  2200,
);
expect(sum(expensesOn("Sorties"))).toBe(8000);
expect(sum(unplannedExpenses())).toBe(4250); // 3 rows: 740 on the 9th, 1400 and 2110 on the 6th
expect(spentTotal()).toBe(29470);
expect(sum(carriedInto("2026-12"))).toBe(1800); // +3000 rollover Cadeaux, −1200 lateChange
expect(plannedIncomeDec()).toBe(258000);
expect(billsDecAtPlanned()).toBe(118848); // Électricité not yet validated: no transaction on it
expect(savingsDec()).toBe(32917);
expect(258000 + 1800 - (118848 + 32917) - 29470).toBe(78565);
```

Also: Ordinateur exists but is excluded from these totals by a fixture flag `exampleWorld.baselineExcludes = [ordinateurLineId]`; Livret A's pots sum to 5 996,68 € so 203,32 € is unassigned; the one pending transfer is 180 € `potRepay` from Voyage.

- [ ] **Step 2: Write the failing client test:** a fake `fetch` returning `{ id, name, … }` for `linesList` parses; a malformed body throws `ApiError` with `code: "bad_response"`; a 401 throws `status: 401`; `getToken` adds `Authorization: Bearer`.
- [ ] **Step 3: Run, expect FAIL.**
- [ ] **Step 4: Implement schemas, `apiRoutes`, client, fixture.** Validation rules from the spec live in the schemas: `weekly` only for `spending`; `dueDay` required for `income`/`bill`/`savings`; `amount > 0` except `adjustment`; `once` requires `anchorMonth`; `endMonth ≥ startMonth`.
- [ ] **Step 5: Run, expect PASS.** Add a test per schema rule above (a weekly bill fails with path `["frequency"]`).
- [ ] **Step 6: Commit** `feat(shared): domain and API contracts, example world fixture`.

### Task 4: The data model, migration and seed

**Files:**

- Modify: `packages/db/src/schema.ts`, `packages/db/package.json` (script `seed`), root `package.json` (`db:seed`)
- Create: `packages/db/drizzle/0002_*.sql` (generated), `packages/db/src/seed.ts`, `packages/db/src/schema.test.ts`

**Interfaces:**

- Consumes: roadmap §2.2 (tables), Task 1 `createTestDb`, Task 3 `exampleWorld` (seed only).
- Produces: Drizzle tables named as in §2.2 (TS names camelCase: `accounts`, `pots`, `groups`, `lines`, `lineOverrides`, `transactions`, `tags`, `transactionTags`, `pendingTransfers`, `carriedEntries`, `monthCloses`, `monthStartRules`, `settings`, `sessions`, `loginAttempts`, `syncOps`); `seedExampleWorld(db: Db): Promise<void>` (idempotent: truncates domain tables first, leaves `sessions`).
  _Since then: `sessions` and `loginAttempts` were dropped by `0003_drop_auth` (see the note under the title)._

- [ ] **Step 1: Write the failing tests** in `schema.test.ts` against `createTestDb()`:
  - `seedExampleWorld` then row counts equal the fixture's array lengths;
  - inserting a second non-deleted `automatic` transaction for the same (`line_id`, `occurrence_month`) throws a unique violation, while a soft-deleted one plus a new one is allowed;
  - `line_overrides` rejects a duplicate (`line_id`, `month`);
  - a `bigint` amount round-trips as a JS `number` (`mode: "number"`).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Write the schema**, `pnpm db:generate`, read the generated SQL (partial unique index present, foreign keys as in roadmap §2.5 (restrict by default; cascades and set-nulls where history must outlive its target)).
- [ ] **Step 4: Implement `seed.ts`** (`node --env-file-if-exists=../../.env src/seed.ts` calls `seedExampleWorld`).
- [ ] **Step 5: Run, expect PASS;** then `pnpm db:up && pnpm db:migrate && pnpm db:seed` on the dev database.
- [ ] **Step 6: Commit** `feat(db): the v1 data model and the example-world seed`.

### Task 5: Design tokens package

**Files:**

- Create: `packages/tokens/{package.json,tsconfig.json}`, `packages/tokens/scripts/build.ts`, `packages/tokens/src/theme.ts` (generated), `packages/tokens/css/tokens.css` (generated), `packages/tokens/src/theme.test.ts`
- Modify: root `package.json` (`tokens` script), `scripts/verify.sh` (regenerate and `git diff --exit-code packages/tokens`)

**Interfaces:**

- Consumes: `docs/design/tokens.json`, naming table in [11-platforms.md](../../design/11-platforms.md#naming-across-platforms).
- Produces: `@pocket/tokens` exporting `colors.light`, `colors.dark`, `colors.highContrastLight`, `colors.highContrastDark` (full M3 role maps), `pocket.<token>` per scheme, `groups.<color>.<scheme>.<role>`, `type.<role>`, `space`, `corner`, `size`, `motion`; and `@pocket/tokens/css` with custom properties named per the table (`--color-primary`, `--color-on-primary`, `--color-pencil`, `--color-group-menthe-accent`, `--radius-medium`, `--text-body-large`…), light on `:root`, dark under `prefers-color-scheme: dark`, high contrast under `prefers-contrast: more`, inside an `@theme` block usable by Tailwind 4.

- [ ] **Step 1: Write the failing test:** `colors.light.primary === "#3A47E7"`, `colors.dark.primary === "#BEC2FF"`, `colors.light.surface === "#FAF9F9"`, `colors.dark.tertiaryContainer === "#534600"`; the CSS contains `--color-primary: #3A47E7` and no `var(` inside values; every role in `colors.light` exists in the three other maps.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement `build.ts`** (plain Node + TS type stripping, no dependency), run `pnpm tokens`.
- [ ] **Step 4: Run, expect PASS.** `pnpm verify` → the regeneration check passes.
- [ ] **Step 5: Commit** `feat(tokens): generate the mobile theme and web CSS from tokens.json`.

### Task 6: Engine signatures

**Files:**

- Create: `packages/shared/src/engine/{types,schedule,balances,month,pots,close,projection,reports,checkin}.ts` and one `*.test.ts` per module
- Modify: `packages/shared/src/engine/index.ts`

**Interfaces:**

- Consumes: Task 2 calendar, Task 3 domain types, the fixture.
- Produces: every signature in roadmap §2.3 with its result types in `types.ts` (`PlanContext`, `PlannedLine`, `MonthInput`, `LeftToSpend`, `LineProgress`, `DueItem`, `DueResolution`, `AutomaticEntry`, `ClosePreview`, `MonthSnapshot`, `ComingMonth`, `Milestone`, `YearGridRow`, `WeekReview`). Bodies throw `new NotImplementedError("<module>.<fn>")`. `buildMonthInput(world: ExampleWorld, month: MonthKey): MonthInput` (fixture adapter, `fixtures/month-input.ts`) is implemented now.

- [ ] **Step 1:** Write each module's test file with `it.todo` entries copied from the owning lane card's "Proven by" column in the roadmap (exact values), plus one live test per module that the function throws `NotImplementedError`.
- [ ] **Step 2:** Implement the stubs and types; `pnpm --filter @pocket/shared test` → todos listed, live tests PASS; `pnpm typecheck` PASS.
- [ ] **Step 3: Commit** `feat(shared): engine signatures and the golden test list`.

### Task 7: Auth

**Files:**

- Create: `apps/web/src/server/auth/{password,sessions,rate-limit,request}.ts` + tests, `apps/web/src/app/api/auth/{login,logout,session}/route.ts`, `apps/web/src/proxy.ts`, `apps/web/scripts/set-password.ts`, `apps/web/vitest.config.ts`
- Modify: `apps/web/package.json` (`test`, `auth:set-password`, devDependency `vitest`), root `package.json` (`auth:set-password`), `apps/web/src/server/env.ts` (`POCKET_PASSWORD_HASH`), `.env.example`, `.env.production.example`, `deploy/README.md` (how to set the password)

**Interfaces:**

- Consumes: `sessions`, `loginAttempts` tables; `api/auth.ts` schemas.
- Produces: `hashPassword(pw: string): Promise<string>` (`scrypt$N$r$p$salt$hash`), `verifyPassword(pw, hash): Promise<boolean>` (timing-safe); `createSession(db, client): Promise<{ token: string; expiresAt: Date }>`; `readSession(db, token): Promise<Session | null>` (renews `expires_at` when more than a day old); `requireSession(req: Request): Promise<Session>` (cookie `pocket_session` or `Authorization: Bearer`; throws a 401 `Response`); `checkLoginRate(db, now): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }>`. Page requests without a cookie are redirected by `proxy.ts` to `/login?next=<path>`; `/api/*` is guarded per route with `withSession(handler)`: `export const GET = withSession(async (request, session, ctx) => …)` returns the 401 itself; `requireSession` throws a 401 `Response` that must never escape a route handler (Next turns it into an empty 500).

- [ ] **Step 1: Write the failing tests** (route handlers called directly with `Request` objects, database from `createTestDb()`):
  - right password, `client: "web"` → 200 and `Set-Cookie: pocket_session=…; HttpOnly; Secure; SameSite=Lax; Path=/`;
  - `client: "mobile"` → `{ token }`, and `GET /api/auth/session` with `Bearer` → 200;
  - wrong password → 401 `{ error: { code: "bad_password", message: "Mot de passe incorrect" } }`;
  - 5 failures then the right password → 429 `{ error: { code: "rate_limited" } }` with `Retry-After` ≤ 300;
  - expired session → 401; logout deletes the session row;
  - `verifyPassword` false for a tampered hash, never throws.
- [ ] **Step 2: Run, expect FAIL:** `pnpm --filter @pocket/web test`
- [ ] **Step 3: Implement**, reading `node_modules/next/dist/docs/` for the Next 16 proxy and route handler conventions first.
- [ ] **Step 4: Run, expect PASS;** `pnpm build` succeeds; manual: `pnpm auth:set-password` then `curl -i -X POST localhost:3000/api/auth/login -d '{"password":"…","client":"mobile"}'` → 200 with a token.
- [ ] **Step 5: Commit** `feat(web): single-user login with sessions, tokens and rate limiting`.

### Task 8: Contract freeze

**Files:**

- Modify: `README.md` (Develop: `pnpm db:seed`, `pnpm auth:set-password`, the swarm scripts), the roadmap (fix any name that drifted during Phase 0)

- [ ] **Step 1:** Fresh reviewer (`pocket-reviewer`) compares roadmap §2 with the code: every table, column, enum, route and signature exists under the same name. Every mismatch is fixed in code or in §2, in the same commit.
- [ ] **Step 2:** `pnpm verify` in a clean worktree of `phase-0` → green. Record the output in the phase report.
- [ ] **Step 3:** Commit `docs: freeze the v1 contracts`; tag `contracts-v1` once the owner approves the merge into `main`.
