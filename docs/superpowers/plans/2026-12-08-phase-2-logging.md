# Phase 2: Logging (M2) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax.

**Goal:** the owner logs expenses, income, refunds and transfers on the web and on Android (offline on Android), finds and fixes them in Activity, and records what already happened this month at setup step 6. Account and pot balances become real.

**Architecture:** the engine gains balances (`engine/balances.ts`) and the logging helpers both apps share (`engine/logging.ts`: likely lines, day totals, filter summary). The server's transactions service is the only code that writes transactions; `PUT transactions/:id`, `DELETE`, `restore` and `POST sync` all go through it. The phone keeps a SQLite cache filled by `GET bootstrap` and a queue of operations sent by `POST sync`; every screen reads the cache with the queue applied on top, so figures move offline exactly as online.

**Tech Stack:** as Phase 1, plus on Android `expo-sqlite`, `expo-network`, `expo-haptics`, `expo-clipboard` (already added on `phase-2` by the orchestrator, lockfile included).

**Spec:** [docs/spec/02-concepts.md](../../spec/02-concepts.md) (Transaction, Account, Pot, First month after setup), [docs/design/patterns.md](../../design/patterns.md) (Adding an expense, Editing deleting and undo, Offline and sync, Search and filter), [screens/add.md](../../design/screens/add.md), [screens/activity.md](../../design/screens/activity.md), [screens/setup.md § Step 6](../../design/screens/setup.md#step-6-already-happened-this-month), [components/pocket-components.md](../../design/components/pocket-components.md) (Keypad, Amount entry, Line picker, Entry options, Transaction row, Day header, Sync status), and the frozen contracts in [roadmap §2](2026-12-08-v1-roadmap.md#2-frozen-contracts-phase-0-output).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 1 plan's constraints](2026-12-08-phase-1-foundations.md#global-constraints) applies. In particular, for this phase:

- Money is integer cents. A transaction's `amount` is > 0 and its sign comes from its type; only an adjustment is signed (never 0).
- No future-dated transaction: a date after today (Europe/Paris) is refused with _La date ne peut pas être dans le futur_ (`VALIDATION_MESSAGES.futureDate`); the date pickers don't offer future days.
- UI copy only from [09-content.md](../../design/09-content.md). A string you need that isn't there is a contract change request in your report, never an invented string.
- Colors, type, spacing, corners, motion only from `@pocket/tokens`. No red near money: unsent and failed markers use the sync icons, never `error` on an amount.
- No auth for now: every `/api` route answers without credentials and is written with `serviceRoute(async (request, ctx) => …)`. Google sign-in is planned in the [Google accounts design](../specs/2026-12-08-google-accounts-design.md).
- Do not edit `package.json` or `pnpm-lock.yaml`. The dependencies above are installed. If you need another one, say so in your report; don't add it.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, your package's tests (`scripts/swarm/test-db.sh up` first for integration tests).
- Mobile lanes: the emulator is shared. Install on it only inside the lock: `mkdir /private/tmp/pocket-emulator.lock` (fails if taken: retry every 30 s, up to 20 minutes), work, `rmdir /private/tmp/pocket-emulator.lock`. Screenshots with `adb exec-out screencap -p > <scratchpad>/<name>.png`, dark with `adb shell cmd uimode night yes`. No emulator: say so and skip; never install one.

## Review Focus

1. **The same operation twice.** A sync batch resent after a timeout, or two identical batches at once, gives one row and the same `results` both times; a `PUT transactions/:id` repeated gives the same row. Tests: Task S2, Task T2.
2. **Editing the queue.** Editing a transaction still queued replaces its queued upsert; undo of a delete whose create was never sent removes both; undo of a sent delete queues a restore; a failed op stops alone and the others go on. Tests: Task D2, Task D4.
3. **Counts-for at the edges.** Salary paid Friday 4 June 2027 on a line due the 5th counts for June; paid 28 May (8 days before) counts for May; set back by hand to the date's month, it stays there after an edit of the description. Tests: Task L2 (engine), Task W1 and Task M1 (the draft keeps a manual choice).
4. **Search the way people type.** `12,90`, `12.90` and `12` (12,00 € to 12,99 €) match amounts; `veterinaire` finds _Vétérinaire_ (case and accents ignored), on the server and in the phone's offline search alike. Tests: Task T1, Task T3, Task V2.
5. **Writes against things that changed.** An upsert on a line deleted meanwhile is saved _Hors plan_ with note `lineGone`; an upsert on a transaction soft-deleted meanwhile restores it with the edit (last write wins); delete then restore gives back the identical row, tags included. Tests: Task T2.

## Waves

| Wave | Lanes (parallel)                                                                                                               | Starts after                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| 2a   | engine-logging, api-transactions, mobile-data                                                                                  | this plan is committed                                                                          |
| R    | rb-docs, rb-web, rb-mobile ([rebrand plan](2026-12-08-rebrand.md))                                                             | its foundations O1–O3 committed                                                                 |
| DS   | ds-shared, ds-docs, then ds-web-kit, ds-web-screens, ds-mobile-kit, ds-mobile-screens ([repass plan](2026-12-08-ds-repass.md)) | wave R merged and the owner's design-system rework                                              |
| 2b   | api-sync, web-add, web-activity, mobile-add, mobile-activity                                                                   | wave 2a merged, the orchestrator's 2a follow-ups, wave R and wave DS merged, and the owner's go |

**Wave 2b builds on the rebrand** ([plan](2026-12-08-rebrand.md), [spec](../specs/2026-12-08-rebrand-design.md)). Every 2b UI lane also reads [components/pocket-controls.md](../../design/components/pocket-controls.md) and uses the controls in its app's `ui/system` (buttons with `variant: "primary" | "secondary" | "tonal" | "text"`, `AddButton`, `TextField`, `MoneyField`/`AmountField`, `SelectField`/`Select`, `DateField` with `max` = today, `SearchField`, `NotesField`, `Chip`, `SegmentedButtons`, `Checkbox`, `RadioGroup`, `Switch`, `PocketShape`) and in its `ui/pocket` (`EmptyState`, `MoneyText`, `MonthSwitcher`). Text both apps show (month title and range, schedule summary, spoken row labels, group icon names) comes from the `@pocket/shared` helpers the repass added, never an app copy. No lane builds its own chip, field or button, and no mobile lane uses Expo UI's chips, segmented buttons, text fields or buttons: Expo UI stays for bottom sheets, dialogs, menus and the date picker dialog. The keypad keys use `PressBase` (`variant: "key"`, save key `"keySave"`) on Android and the `press` classes (`pressClasses(pressLook(...))`) on web.

Gate: `pnpm verify` green in a clean worktree (the E2E includes logging an expense and deleting with undo, and the web E2E's axe check finds no violation on Add and Activity); web screenshots of Add and Activity, compact and expanded, light and dark; emulator: airplane mode on, log 3 expenses, airplane mode off, they sync once (no duplicate on the server); the launcher shortcut opens a keypad that takes input within 1.5 s of a cold start.

## Decisions taken for this phase (orchestrator)

- **Lanes.** The roadmap card's web-logging and mobile-logging are split in two each (Add, Activity) and the API in two (api-transactions in 2a; api-sync in 2b, because sync, bootstrap, `accounts/[id]/correct` and real balances need the engine's balances and the transactions service). engine-balances becomes **engine-logging**: it also writes `engine/logging.ts`. The roadmap's Phase 2 card is updated.
- **New engine module `engine/logging.ts`** (signatures below, Task L3), exported from `@pocket/shared`. Roadmap §2.3 is updated.
- **Counts-for is stored resolved.** The clients compute the suggestion with `countsForMonth` and send `countsFor`. The server stores `countsFor ?? budgetMonthOf(date, rules)` for every write, so a stored row always says which month it counts for and a manual choice of the date's own month survives edits. A month's transactions are those with `counts_for = m`, or `counts_for is null` and the date in `budgetMonthRange(m)` (older rows, the seed). The UI shows _Compte pour …_ only when the month differs from `budgetMonthOf(date)`.
- **Before-Pocket entries** (`POST setup/before-pocket`) are transactions with `beforePocket: true`, `source: "manual"`, dated today, `countsFor` the current budget month, on `settings.defaultAccountId` (the schema needs an account; balances ignore before-Pocket entries). `lines[]` become `income` (income lines) or `expense` entries on their line; `spent[]` become `expense` entries on their line, or with `lineId: null` (_Hors plan_). Calling it again replaces the previous before-Pocket entries of that month (setup can be redone).
- **Not in Phase 2:** paying from a pot (_Payé avec la poche…_, its pending transfer and shortfall line: Phase 4, api-pots), validating and skipping due items and the _Électricité validée_ snackbar (Phase 3; choosing a due line in Add simply logs a transaction on it), the closed-month note and late-change carry (Phase 5; the server already answers note `closedMonth` when the counted month has an open `month_closes` row), line progress in Activity filtered by a line (Phase 3, `lineProgress`), the _Modifiée ailleurs, puis remplacée par cette version._ note (needs a base version the contract doesn't carry; noted for later), _Reste à dépenser aujourd’hui_ on setup step 6 (Phase 3, `leftToSpend`). Clients don't show these controls yet.
- **Transaction detail.** Both apps follow activity.md's detail layout (read-only rows, _Modifier_ opens Add in edit mode, delete in the bar) at every width; patterns.md § Opening a transaction is updated to match. Inline editing in the web's expanded detail pane is left for later.
- **Sync kinds not implemented yet** (`due.validate`, `due.skip`, `transfer.done`) answer `{status: "rejected", reason: "unsupported"}`; the phone doesn't send them in Phase 2.
- **Creating with an id that already exists** (accounts, pots, groups, lines: the Phase 1 review's 500) answers the stored row with 200: a retried create is idempotent. Done in api-transactions (Task T6).
- ~~**Origin check.**~~ Removed with login: there is no session cookie to protect, so no 403 `forbidden` either.
- **Tags.** Names are unique case-insensitively; the stored spelling is the first one used. `GET tags` answers them by last use (newest first), then name.
- **Purge.** Soft-deleted transactions older than 30 days are deleted for good when `GET bootstrap` runs (api-sync).

### Decisions after the design-system repass (apply to wave 2b)

The [repass plan](2026-12-08-ds-repass.md) settles where the book disagreed with itself (R1 to R38); the book now says the same. For these lanes:

- **Snackbars (R2).** One at a time; a new snackbar replaces the current one and a replaced undo's action stands. 8 s for _Annuler_. mobile-add builds the Android snackbar host (indefinite duration with its own 8 s timer, kept while TalkBack focuses it, the system's _Time to take action_ honoured) in `apps/mobile/src/ui/system/snackbar/**`; mobile-activity uses it.
- **Edits (R3).** Saving an edit closes Add with no snackbar and no undo.
- **Transaction detail (R4).** Read-only rows; _Modifier_ and _Supprimer_ in the bar (already decided above).
- **Routes (R8, R9).** Web Activity is `/activity` with the selection in `?tx=<id>`, list-detail from large (1200px), the detail a page below. The Add deep link is `pocket://ajouter` (R25).
- **Amount cap (R28).** Keypad and the web parser refuse more than 99 999,99 € for a transaction.
- **Before-Pocket entries (R29).** Edited in Add's edit mode: amount and line only.
- **Delete without swipe (R30).** The row's `more_vert` menu (web) and the transaction screen; on Android a TalkBack custom action _Supprimer_; long-press does nothing.
- **Listbox (R32).** Activity's list on web is a listbox with roving focus (↑/↓, one tab stop), like Plan's.
- **Search** matches description, line, group, pot, tag and account names and amounts. Tags filter by id. Pages of 50.

### Decisions after wave 2a (apply to wave 2b)

- **Sync results carry a code.** `syncResultSchema` gains `code?: ErrorCode` beside `reason` (French). A rejected op answers both, e.g. `{status: "rejected", code: "not_found", reason: "Cet élément n’existe plus"}`. `tx.delete` of an id the server doesn't have answers `code: "not_found"`; the phone treats that delete as done and does not count it as evidence that the row was ever on the server. Unsupported kinds answer `code: "invalid", reason: "unsupported"`.
- **Undo brings back exactly what was there.** Deleting a transaction drops its failed ops from the queue, but keeps them with the delete, so _Annuler_ puts them back (patterns.md § Undo: _restores the transaction exactly_).
- **Balances and the starting date.** A transaction dated before its account's `startingDate` doesn't change the account's (or its pot's, or a loan's) balance: the starting balance already includes it, as with before-Pocket entries. The same day counts.
- ~~**Origin check behind the tunnel.**~~ Removed with the Origin check.
- **Line suggestions.** Expense mode offers bills only when due (pocket-components § Line picker wins over patterns.md § Likely lines). Due lines tie by plan order; recency weights compare as exact fractions so the web and the phone give the same order.
- **New copy** (added to 09-content § Errors and `@pocket/shared`): `VALIDATION_MESSAGES.futureDate` _La date ne peut pas être dans le futur_.

---

## Lane engine-logging (wave 2a)

**Owns:** `packages/shared/src/engine/balances.ts`, `packages/shared/src/engine/logging.ts`, their tests.

**Reads:** 02-concepts § Transaction, § Account, § Pot, § Loan, § First month after setup; pocket-components § Line picker; activity.md § Data; patterns.md § Likely lines, § Counts-for suggestion; the example world (`fixtures/example-world.ts`).

**Interfaces:** consumes `budgetMonthOf`, `budgetMonthRange`, `dueDate`, `occursIn`, `plannedAmount`, `addMonths` (Phase 0–1). Produces the four `balances.ts` functions as already declared, and `logging.ts` below.

### Task L1: balances

- [ ] **Step 1:** turn the five `it.todo` in `balances.test.ts` into tests with the values they state (Compte courant 148235; Livret A 620000 with 20332 not in a pot; Voyage 180000 with 18000 owed back; Prêt auto 324000, Prêt étudiant 123500), and delete the stub test. Add: a before-Pocket entry changes no balance; a soft-deleted transaction changes no balance; a transfer moves money out of `accountId`/`potId` and into `toAccountId`/`toPotId`; a signed adjustment on a pot changes the pot and its account; `asOf` excludes later dates.
- [ ] **Step 2:** implement `accountBalance`, `potBalance`, `loanRemaining` per their doc comments and the spec. Run `pnpm --filter @pocket/shared test`.

### Task L2: countsForMonth

- [ ] **Step 1:** tests: the two salary `it.todo` (rules with start day 1; Salaire due the 5th: 2027-06-04 → `2027-06`, 2027-05-28 → `2027-05`); a stored `countsFor` always wins, even when it is the date's own month; a line without a due day never moves; a transaction 7 days before the due date counts for the next month, 8 days before doesn't; a due date that `dueDate` clamps (due day 31, start day 5) uses the clamped date.
- [ ] **Step 2:** implement. "Next budget month" is `addMonths(budgetMonthOf(date), 1)`; the line must occur in it.

### Task L3: logging helpers

- [ ] **Step 1:** create `logging.ts` exporting:

```ts
export type LikelyMode = "expense" | "refund" | "income" | "transfer";
export type LikelyLine = { line: Line; due: boolean; planned: Cents };
/** All candidate lines in chip order (the UI shows the first five). */
export function likelyLines(input: {
  mode: LikelyMode;
  month: MonthKey;
  today: IsoDate;
  ctx: PlanContext;
  /** Transfer mode: the destination pot; only its savings lines are offered. */
  toPotId?: Id | null;
}): LikelyLine[];
/** Money that left that day (expenses − refunds, any line; not pot-paid, transfers, income, adjustments) and income. */
export function dayTotals(txs: Transaction[]): { spent: Cents; income: Cents };
export type ActivitySummary = {
  count: number;
  amount: Cents;
  /** total: only expenses/refunds; spending: others mixed in (_de dépenses_); income / transfers: only those. */
  form: "total" | "spending" | "income" | "transfers";
};
export function activitySummary(txs: Transaction[]): ActivitySummary;
/** Live transactions on line L that count for `month` (settles a due line). */
export function isSettled(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): boolean;
```

- [ ] **Step 2:** tests in `logging.test.ts` on the example world at today `2026-12-10`: expense mode puts Électricité (due the 10th, automatic off, unsettled) first with `due: true, planned: 6800`; then recency weighting `1 ÷ (1 + daysAgo ÷ 7)` over the last 30 days, ties in plan order; no archived lines, no lines inactive in the month, no income lines; refund mode only spending lines; income mode income lines, due ones first; transfer mode with `toPotId` = Provision assurance auto offers its savings line (due the 28th: `due: false`); with no history at all, spending lines in plan order. `dayTotals` for 2026-12-05 = `{ spent: 78000, income: 258000 }`; `activitySummary` forms for each case of activity.md § Data.
- [ ] **Step 3:** implement; due = income or bill (savings in transfer mode), automatic off, occurs in the month, planned > 0, `dueDate ≤ today`, not `isSettled`. Export from `engine/index.ts`. `pnpm --filter @pocket/shared test`. Commit `feat(shared): balances, counts-for and logging helpers`.

---

## Lane api-transactions (wave 2a)

**Owns:** `apps/web/src/server/services/{transactions,tags,before-pocket}.ts` and tests, `apps/web/src/app/api/{transactions,tags}/**`, `apps/web/src/app/api/setup/before-pocket/**`, `packages/shared/src/format/search.ts` and its test; for Tasks T6–T7 also `services/{accounts,pots,groups,lines}.ts` (their create functions only) and ~~`apps/web/src/server/auth/request.ts`~~ (removed with login).

**Reads:** roadmap §2.2 `transactions`, `tags`; §2.4 transactions; 02-concepts § Transaction; patterns.md § Editing deleting and undo, § Conflicts, § Search and filter; activity.md § Search and filters; setup.md § Step 6; the Phase 1 services and `serviceRoute` for the house style.

**Interfaces:** consumes `apiRoutes.transactions*`, `tagsList`, `setupBeforePocket`, `budgetMonthOf`, `budgetMonthRange`, `todayIn`. Produces (api-sync and the web lanes rely on these names):

```ts
// services/transactions.ts
listTransactions(db, query: TransactionsListQuery, rules: MonthStartRule[]): Promise<TransactionsListResponse>
getTransaction(db, id: Id): Promise<Transaction | null>
transactionsForMonths(db, months: MonthKey[], rules: MonthStartRule[]): Promise<Transaction[]> // deleted ones included
upsertTransaction(db, id: Id, body: TransactionUpsert, opts: { today: IsoDate; clientOpId?: Id }): Promise<TransactionResponse>
deleteTransaction(db, id: Id, opts?: { clientOpId?: Id }): Promise<TransactionResponse>
restoreTransaction(db, id: Id, opts?: { clientOpId?: Id }): Promise<TransactionResponse>
purgeDeletedBefore(db, cutoff: Date): Promise<number>
// services/tags.ts
listTags(db): Promise<Tag[]>
// format/search.ts (exported from @pocket/shared)
searchKey(text: string): string // lower case, accents removed (à â ä é è ê ë î ï ô ö ù û ü ÿ ç œ→oe æ→ae)
amountQuery(q: string): { min: Cents; max: Cents } | null // "12,90"|"12.90" → 1290..1290, "12" → 1200..1299, else null
```

### Task T1: search helpers

- [ ] **Step 1:** `format/search.test.ts`: `searchKey("Vétérinaire")` = `"veterinaire"`, `searchKey("ŒUF")` = `"oeuf"`; `amountQuery` for `12,90`, `12.90`, `12`, `1 234,5` (→ 123450), `abc` (null), `12,999` (null). Implement, export from the shared index. Commit.

### Task T2: upsert, delete, restore

- [ ] **Step 1:** integration tests (`createTestDb()`, seeded accounts and lines): PUT creates (201 on first write, 200 after), the same PUT twice gives one row with identical fields; tags created case-insensitively and reused; a future date → 400 `futureDate`; `countsFor` stored resolved (Decisions); an unknown `lineId` (line deleted) → saved with `lineId: null` and note `lineGone`; an archived line is accepted; an unknown account → 404; upsert on a soft-deleted row restores it with the new values; delete is soft (`deletedAt` set, listed only with `deleted=true`); restore gives back the identical row with its tags; `clientOpId` stored; note `closedMonth` when the counted month (before or after the edit) has a `month_closes` row with `reopenedAt` null; the server sets `source: "manual"`, `beforePocket: false`, `occurrenceMonth: null` on new rows and keeps them on edits of automatic rows.
- [ ] **Step 2:** implement the service (one DB transaction per write; tags through `transaction_tags`), the three routes with `serviceRoute`; `today` read once in the route (`todayIn(POCKET_TIME_ZONE, new Date())`). Add `futureDate` to `VALIDATION_MESSAGES` only if the orchestrator's contract commit hasn't (it has: check first).

### Task T3: list and search

- [ ] **Step 1:** tests: `month` alone → that month's rows (Decisions), newest first by `(date desc, createdAt desc, id desc)`; `q` matches description, line name, tag, account name (via `searchKey`, SQL `translate(lower(…))` with the same map) and amounts via `amountQuery` (amount for expenses; absolute value for adjustments); any of `q`/`lineId`/`tag`/`accountId`/`min`/`max`/`unplanned` without `from`/`to` searches all months; `from`/`to` bound dates; `unplanned` = `lineId is null` and type expense/refund; `cursor` + `limit` (default 100, max 500) pages without gaps or repeats; deleted rows only with `deleted=true`.
- [ ] **Step 2:** implement `listTransactions` and `transactionsForMonths`, the GET route.

### Task T4: tags

- [ ] `GET tags` per Decisions, with a test. Commit `feat(web): transactions and tags API`.

### Task T5: before-Pocket entries

- [ ] **Step 1:** tests per Decisions: the example's step 6 (Salaire 240000 and Titres-restaurant 18000 checked, Loyer, Électricité… checked at their planned amounts, spent 27670 with no line) creates those entries with `beforePocket: true`; a second call replaces them; balances are untouched (check through `accountBalance` once engine-logging lands; until then assert the rows' flags). Implement service and route. Commit.

### Task T6: idempotent creates

- [ ] Tests: `POST accounts|pots|groups|lines` twice with the same `id` → 201 then 200 with the stored row (not a 500). Implement by catching the primary-key violation (`23505` on `<table>_pkey`) and returning the stored row. Commit.

### Task T7: Origin check (removed)

Built in wave 2a, then removed with login: it only guarded the session cookie.

---

## Lane mobile-data (wave 2a)

**Owns:** `apps/mobile/src/data/**` except `auth.ts`.

**Reads:** patterns.md § Offline and sync (all of it), § Undo across the offline queue; roadmap §2.4 sync; `api/sync.ts`; `apps/mobile/AGENTS.md`; the expo-sqlite and expo-network docs for SDK 58.

**Interfaces:** consumes `apiRoutes.bootstrap`, `apiRoutes.sync`, `BootstrapResponse`, `SyncOp`, `TransactionUpsert`, `newId`, the Phase 1 `api.ts` client. Produces (mobile-add and mobile-activity code against these names; report any change):

```ts
// data/local.ts — what screens read
type Delivery = "sent" | "queued" | "failed";
type LocalData = BootstrapResponse & {
  /** Transactions with the queue applied (queued creates and edits in, queued deletes marked deletedAt). */
  transactions: Transaction[];
  delivery: Record<Id, Delivery>;
  failures: Record<Id, { opId: Id; reason: string }>;
};
function useLocalData(): {
  data: LocalData | null;
  loading: boolean;
  error: ApiError | null;
};
// data/mutations.ts — what screens write; each returns at once (queued), then syncs if online
function saveTransaction(
  id: Id,
  body: TransactionUpsert,
): Promise<{ queuedOffline: boolean }>;
function deleteTransaction(id: Id): Promise<void>;
function undoDelete(id: Id): Promise<void>; // the three cases of the undo table
function retryFailed(id: Id): Promise<void>;
function discardFailed(id: Id): Promise<void>;
// data/sync.ts
function syncNow(): Promise<void>;
function refresh(): Promise<void>; // sync, then bootstrap into the cache (pull to refresh)
function useSyncStatus(): {
  state: "idle" | "offline" | "sending" | "failed";
  queued: number;
  failed: number;
};
```

### Task D1: storage

- [ ] **Step 1:** a `Storage` interface (`loadCache`, `saveCache(bootstrap)`, `loadQueue`, `saveQueue`) with an in-memory implementation for tests and an expo-sqlite one (`pocket.db`: a `cache` table holding the bootstrap JSON by key, an `ops` table in queue order).

### Task D2: queue reducer (pure)

- [ ] **Step 1:** `queue.test.ts`: enqueue upsert; an upsert of an id whose upsert is queued replaces that op's body (one op, the original `opId` kept only if not yet attempted, else a new op); a delete of an id whose create is queued and unsent removes both; undo of that delete restores the create; undo when the delete is queued and the create sent removes the delete; undo when the delete was sent queues `tx.restore`; failed ops stay in place with their reason and don't block the ones after them.
- [ ] **Step 2:** implement `queue.ts`.

### Task D3: optimistic view (pure)

- [ ] `applyQueue(bootstrap, queue): LocalData` with tests: a queued create appears with delivery `queued`; a queued edit replaces fields; a queued delete sets `deletedAt`; account and pot balances in `LocalData` are recomputed with `accountBalance`/`potBalance` over the merged transactions (engine-logging; until it merges, structure the code so it compiles against the declared signatures and mark those tests `it.todo` with a note in the report).

### Task D4: sync runner

- [ ] **Step 1:** pure `nextRetryDelay(attempt)` = 5 s, 30 s, 2 min, then none (wait for a trigger), tested. The runner sends the whole queue in order as one `POST sync`; `ok` removes the op; `rejected` marks it failed with the reason and continues; a network error keeps everything and schedules the retry; Triggers: after each mutation if online, network back (expo-network), app foreground (`AppState`), `refresh()`.
- [ ] **Step 2:** `useSyncStatus` per patterns.md § Sync status. Tests with a fake API and the in-memory storage, including "the same batch resent after a timeout" (results replayed by the server: ops removed once).

### Task D5: wiring

- [ ] `useLocalData` loads the cache at once (no spinner when a cache exists), then refreshes in the background; first launch with no cache shows loading, then the bootstrap. Clear cache and queue on logout. `pnpm --filter @pocket/mobile test`, typecheck, lint. Commit `feat(mobile): SQLite cache, operation queue and sync`.

---

## Orchestrator, between waves

After 2a merges into `phase-2`: run the full shared, web and mobile tests; turn mobile-data's `it.todo` (Task D3) on; land any contract change requests in one commit; then cut the 2b lanes.

---

## Lane api-sync (wave 2b)

**Owns:** `apps/web/src/server/services/{sync,bootstrap,balances}.ts` and tests, `apps/web/src/app/api/{sync,bootstrap}/**`, `apps/web/src/app/api/accounts/[id]/correct/**` and an `accounts` service function `correctBalance` (add it in `services/correct.ts`).

**Reads:** roadmap §2.4 sync, `SyncOp`; patterns.md § Offline and sync, § Conflicts; accounts.md § Correct balance; the Phase 2 transactions service.

**Interfaces:** consumes the transactions service (wave 2a), `accountBalance`, `potBalance`, `loanRemaining`. Produces the routes.

### Task S1: real balances

- [ ] Replace the bodies in `services/balances.ts`: load live transactions and undone pending transfers, answer `accountBalance` (loans: `loanRemaining` over the lines) and `potBalance`. Integration test on the seeded example world: the figures of Task L1. Commit.

### Task S2: sync

- [ ] **Step 1:** tests: ops applied in order through the transactions service; each op's `opId` and result recorded in `sync_ops` in the same DB transaction as the write; a resent op answers its stored result without writing; two identical batches at once → one row each, the unique violation on `sync_ops.op_id` caught and the stored result returned; a rejected op (validation, unknown account) answers `rejected` with the French message and the next ops still run; unsupported kinds per Decisions; `tx.upsert` passes `clientOpId: opId`.
- [ ] **Step 2:** implement. Commit.

### Task S3: bootstrap

- [ ] Tests: `months` = the current budget month and the 12 before it, oldest first; transactions of those months, deleted ones included; accounts and pots with balances; everything else per `bootstrapResponseSchema`; soft-deleted rows older than 30 days are purged first. Implement. Commit.

### Task S4: correct balance

- [ ] Tests per accounts.md § Correct balance: a new balance creates one signed `adjustment` for the difference (on the pot when `potId`), dated today; the same balance answers `transaction: null`; `transactionId` edits that adjustment instead of adding one. Implement. `pnpm --filter @pocket/web test`. Commit `feat(web): sync, bootstrap, balances and correct balance`.

---

## Lane web-add (wave 2b)

**Owns:** `apps/web/src/app/(app)/add/**`, `apps/web/src/app/(app)/@modal/**` (the intercepting route that shows Add as a dialog), `apps/web/src/app/(app)/layout.tsx` (only to render the `modal` slot), `apps/web/src/ui/add/**`, `apps/web/src/app/setup/**` (step 6), `apps/web/e2e/add.spec.ts`; the _Ajouter_ entries in `navigation-shell.tsx` if they don't open `/add` yet.

**Reads:** add.md (all), patterns.md § Adding an expense, § Leaving unsaved changes, § Saving states, § Parsing French numbers, § Web: online only; pocket-components § Keypad, Amount entry, Line picker, Entry options; setup.md § Step 6, § Web layout; `apps/web/AGENTS.md` and the Next 16 docs on parallel and intercepting routes.

**Interfaces:** consumes `api.transactionsUpsert`, `transactionsList`, `tagsList`, `linesList`, `groupsList`, `accountsList`, `settingsGet`, `setupBeforePocket`, `likelyLines`, `countsForMonth`, `budgetMonthOf`, the web kit. Produces `/add` (query parameters per add.md), `/add?edit=<id>`, setup step 6.

### Task W1: Add

- [ ] **Step 1:** pure draft logic in `ui/add/draft.ts` with tests: type switch keeps amount and date, resets a line that doesn't fit; the account follows a selected line's default unless picked by hand; counts-for suggestion appears for the salary case and a manual choice stays through later edits of other fields; future dates refused; save body built for each type (expense, refund, income, transfer with `toAccountId`/`toPotId`).
- [ ] **Step 2:** the dialog (medium and up) and the full page (compact, with the on-screen keypad) per add.md § Web layout, opened by `/add` over the current page through `@modal/(.)add`, and as a page on direct load; chips from `likelyLines` computed once on open; entry rows (account, date with _Aujourd’hui_ / _Hier_ / _Autre date…_, description, tags with recent tags and type-to-create, _Plus d’options_: refund switch, _Compte pour_); transfer mode with _De_ / _Vers_ (pots under their account). Offline: _Enregistrer_ disabled with the banner copy. Save error keeps the values and shows _Réessayer_. After saving: close, snackbar per add.md § Entry points (_Dépense enregistrée_ with _Annuler_ deleting it). The web amount parser refuses more than 99 999,99 € (R28).
- [ ] **Step 3:** screenshots compact and expanded, light and dark (scratchpad).

### Task W2: edit mode

- [ ] `/add?edit=<id>`: pre-filled, titles _Modifier la dépense_ etc., type limits per add.md § Edit mode (transfer, adjustment and before-Pocket entries can't change type; before-Pocket: amount and line only), _Abandonner les modifications ?_ on leaving with changes, no snackbar after saving (R3). When the operation has a line, the line picker shows _Hors plan_ first so the line can be removed (pocket-components § Line picker). Tests on the draft logic.

### Task W3: setup step 6

- [ ] `/setup/already` (_Avant Pocket_) per setup.md § Step 6 without the _Reste à dépenser aujourd’hui_ line (Decisions): lines due before today pre-checked, due today unchecked, later ones absent; unchecked lines show their amount in pencil, checked in ink; editable amounts; the day-to-day total with _Détailler par ligne_; _Passer_; the last button is _Commencer_, which sends `setupBeforePocket`, finishes setup and lands on Plan (Home from Phase 3). On the first day of the budget month the step is skipped automatically and the progress shows five steps; otherwise six (_Étape N sur 6_). The step list and `firstRunRedirect` follow. A save failure shows the message at the top of the form with _Réessayer_ (R13). `/setup/<unknown>` answers a real 404 (call `notFound()` before anything streams). Tests on the step's pure logic.

### Task W4: E2E

- [ ] `e2e/add.spec.ts` on the harness's database with the example plan (reuse the plan spec's setup helper or seed through the API): open Add from the sidebar, type `12,90`, pick _Courses_, save: at most 3 interactions after typing the amount; the transaction is listed by `GET transactions`; a transfer Compte courant → Voyage saves; a future date can't be chosen. Commit `feat(web): Add dialog, edit mode and setup step 6`.

---

## Lane web-activity (wave 2b)

**Owns:** `apps/web/src/app/(app)/activity/**`, `apps/web/src/ui/activity/**`, `apps/web/e2e/activity.spec.ts`.

**Reads:** activity.md (all), patterns.md § Search and filter, § Editing deleting and undo, § Empty loading and error states, § List-detail on web; pocket-components § Transaction row, Day header, Month switcher; `apps/web/AGENTS.md`.

**Interfaces:** consumes `listTransactions` (Server Components), `api.transactionsList`, `transactionsDelete`, `transactionsRestore`, `tagsList`, `dayTotals`, `activitySummary`, `searchKey`, `budgetMonthOf`, the web kit. Produces `/activity` (`?tx=<id>` for the selection).

### Task A1: the month's list

- [ ] **Step 1:** pure grouping in `ui/activity/days.ts` with tests: rows grouped by day newest first; headers _Aujourd’hui_, _Hier_, then _Mardi 8 décembre_; totals from `dayTotals` (a transfers-only day has none); before-Pocket entries under _Avant Pocket_ at the bottom; row primary/secondary text and meta per activity.md § Row anatomy.
- [ ] **Step 2:** the page per activity.md § Web layout: month switcher, list (48px dense rows) as a listbox (R32), list-detail from large with `/activity?tx=<id>`, page below that; empty, future-month and loading states.

### Task A2: search and filters

- [ ] The always-visible search field (250 ms debounce) and the chip row (_Période_, _Ligne_ with _Hors plan_, _Étiquette_, _Compte_, _Type_), all in the query string (tags by id); search over description, line, group, pot, tag and account names and amounts, pages of 50; results across months grouped under month headers; the summary row from `activitySummary`; _Effacer les filtres_; no-results state. Tests on the query-string parsing and summary wording.

### Task A3: detail, delete and undo

- [ ] The detail per activity.md § Transaction detail (Decisions: read-only rows; _Modifier_ → `/add?edit=<id>`); delete from the detail and from the row's `more_vert`, no confirmation, snackbar _Dépense supprimée_ / _Opération supprimée_ with _Annuler_ (8 s) → restore; a second delete replaces the snackbar and the first stands (R2); offline: read-only with the write controls disabled; keyboard per activity.md § Interactions. Screenshots compact and expanded, light and dark.

### Task A4: E2E

- [ ] `e2e/activity.spec.ts`: log two expenses through the API, open `/activity`, search `12,9` finds one, delete it, _Annuler_ restores it in place. Commit `feat(web): Activity list-detail with search, filters and undo`.

---

## Lane mobile-add (wave 2b)

**Owns:** `apps/mobile/src/app/add.tsx`, `apps/mobile/src/app/ajouter.tsx` (or `+native-intent.tsx`) for the shortcut deep link, `apps/mobile/src/ui/add/**`, `apps/mobile/src/ui/system/snackbar/**` (the snackbar host, Decisions after the repass), `apps/mobile/src/ui/splash/mode.ts` (the deep link only), `apps/mobile/plugins/**` and the `plugins`/shortcut entries of `apps/mobile/app.json`.

**Reads:** add.md (all), patterns.md § Adding an expense, § Leaving unsaved changes, § Android: predictive back; pocket-components § Keypad, Amount entry, Line picker, Entry options; 06-motion-haptics § Touch reactions, haptics table; `apps/mobile/AGENTS.md`; components/pocket-controls.md; Expo UI docs for bottom sheets and the date picker dialog; Android static shortcuts.

**Interfaces:** consumes `useLocalData`, `saveTransaction`, `deleteTransaction` (undo of a new expense), `likelyLines`, `countsForMonth`, the mobile kit. Produces `/add` (modal, query parameters as on the web, `edit=<id>`), the launcher shortcut _Dépense_ → `pocket://ajouter`.

### Task M1: Add

- [ ] **Step 1:** pure draft logic in `ui/add/draft.ts` with the same cases as Task W1 Step 1, plus the keypad reducer: `1`, `12`, `12,`, `12,4`, `12,40`; a third decimal and a second comma refused; a first key `0` or `00` refused; a comma first gives `0,`; `00` fills as many zeros as fit; backspace; long-press backspace clears; cap 99 999,99 € with the max helper shown once per session for 3 s; haptic on press, commit on release (pocket-components § Keypad).
- [ ] **Step 2:** the screen per add.md § Android layout: keypad panel accepting input from the first frame, amount entry, line chips (two rows max, _Autre…_ → _Toutes les lignes_ sheet), entry options chip row (account, date, description, tags; refund and _Compte pour_ in the options sheet), segmented type switch, transfer _De_/_Vers_; haptics per the spec; save → `saveTransaction` → close; the first offline save shows _Enregistrée sur le téléphone. Envoi dès que possible._; back with an amount asks _Abandonner les modifications ?_.

### Task M2: edit mode

- [ ] `/add?edit=<id>` from the transaction screen: pre-filled from the local data (queued ones too), type limits as Task W2, content description _Modifier la dépense_, the edit replaces a queued op (through `saveTransaction`); the _Hors plan_ chip first when the operation has a line; no snackbar after saving (R3).

### Task M3: quick-add shortcut

- [ ] A static launcher shortcut _Dépense_ (a local config plugin if `app.json` can't declare it) opening `pocket://ajouter` → `/add` over Home, or setup when it is unfinished. Narrow the splash skip in `ui/splash/mode.ts` to `ajouter` and drop the `pocket://add` case and its test (R25). Measure on the emulator (lock): `adb shell am force-stop`, then start through the shortcut intent and time to first frame of the keypad; report the number. Screenshots light and dark of expense, income and transfer modes. Commit `feat(mobile): Add with keypad, likely lines and the launcher shortcut`.

---

## Lane mobile-activity (wave 2b)

**Owns:** `apps/mobile/src/app/(tabs)/activity.tsx`, `apps/mobile/src/app/transaction/[id].tsx`, `apps/mobile/src/ui/activity/**`, `apps/mobile/src/ui/sync/**`, `apps/mobile/src/app/(tabs)/plan.tsx` and `apps/mobile/src/ui/plan/plan-data.ts` (read from the cache).

**Reads:** activity.md (all), patterns.md § Editing deleting and undo (swipe, undo across the queue), § Pending markers on rows, § Sync status, § Search and filter; pocket-components § Transaction row, Day header, Sync status; `apps/mobile/AGENTS.md`.

**Interfaces:** consumes `useLocalData`, `deleteTransaction`, `undoDelete`, `retryFailed`, `discardFailed`, `refresh`, `useSyncStatus`, `dayTotals`, `activitySummary`, `searchKey`, `amountQuery`, the mobile kit. Produces the Activity tab, the transaction screen, the sync status icon and sheet (Home reuses it in Phase 3).

### Task V1: the month's list

- [ ] Pure grouping and row text (same cases as Task A1 Step 1; consider importing the web's `days.ts` logic only if it is pure and has no DOM: otherwise write `ui/activity/days.ts` here with the same tests). The tab per activity.md § Android layout from `useLocalData`: the existing month switcher over the book's range (first budget month to 12 months ahead; a future month shows the Future month state; a month outside the cache needs a fetch, or the offline note), sticky day headers, rows with pending markers (`sync` _Pas encore envoyée_, `sync_problem` _Pas envoyée_), pull to refresh → `refresh()`, the `AddButton` (extended, collapses on scroll, moves above the snackbar, hidden during search) → `/add`, empty and future-month states.

### Task V2: search and filters (offline)

- [ ] The search view and the chip row filtering the cached months in memory: `searchKey` on description, line, group, pot, tag and account names; `amountQuery` on amounts; summary row; filters last for the session and reset on a cold start. Tests on the filter function, including `veterinaire` and `12`.

### Task V3: delete, undo, transaction screen

- [ ] Swipe end-to-start with the 40% threshold and the TalkBack custom action _Supprimer_ (R30); snackbar (the mobile-add host) with _Annuler_ → `undoDelete`, a second delete replacing it (R2); `transaction/[id]` per activity.md § Transaction detail (Decisions) with _Modifier_ → `/add?edit=<id>` and delete; a failed row shows the reason with _Réessayer_ and _Supprimer_.

### Task V4: sync status, Plan from the cache

- [ ] The sync status icon in Activity's top app bar with its badge and the _Pas encore envoyées_ sheet per patterns.md § Sync status. The Plan tab reads `useLocalData` instead of fetching (offline readable). Emulator (lock): screenshots light and dark of Activity, a search, the transaction screen and the sync sheet with an op queued in airplane mode. Commit `feat(mobile): Activity with search, swipe to delete and sync status`.

---

## Outcome of wave 2b (orchestrator, 8 December)

All five lanes merged into `phase-2`. `pnpm verify --docker` passed on `52de4b4` (tokens 44, shared 450, mobile 496, db 24, web 721, E2E 23).

**Fixed by the orchestrator after the merge:**

- Hermes has no Web Crypto, so `newId()` threw on a phone and nothing could be saved, deleted or undone. `apps/mobile/src/data/crypto.ts` installs expo-crypto's `getRandomValues` first thing in the root layout.
- The queue and cache writes hung on Android: expo-sqlite's exclusive transaction opens a second connection per write. They now use a transaction on the one connection (the storage already runs writes one at a time).
- `potBalance` now takes the account's `startingDate` (roadmap §2.3), so the phone's offline pot figures match the server's.
- Web Activity: deleting the last row left now puts focus in the search field (E2E added).
- `ui/add/keypad.ts` became `keypad-input.ts` (it differed from `Keypad.tsx` only in case).

**Gate, on the emulator, against a local server:** airplane mode on, three expenses logged (the first shows _Enregistrée sur le téléphone. Envoi dès que possible._, the sync icon counts 3), airplane mode off: one `POST /api/sync`, the server goes from 19 to 22 transactions, no duplicates. Swipe to delete shows _Dépense supprimée_ with _Annuler_ above the Add button, and _Annuler_ restores the row on the phone and the server. The launcher shortcut's keypad is visible about 0.95 s after a cold start (screen recording). Web: Add saved from the sidebar dialog with _Dépense enregistrée_ / _Annuler_; Activity checked at 1280px and at compact width in dark mode.

**Follow-ups (not blocking):**

- Bootstrap caches only the transactions counting for the 13 cached months: one logged this month that counts for next month drops out of the phone's offline search after the next bootstrap (api-sync review).
- Android Activity shares its month with Plan through `ui/activity/session.ts`; move it to a neutral module, and add the reset after 30 minutes in the background (patterns § Month navigation).
- The sync sheet opens half-open; RN views in a Compose sheet can stop taking taps after a drag to full height (the filter sheets open full height).
- Android Add: the selected chip swapped into the last slot isn't re-measured for the two-row fit; an edit whose original disappears while Add is open would save as a new transaction; the snackbar host's `.then` has no rejection handler.
- Web Add: `/add` has the tab title _Pocket_ only; Escape during a save closes the dialog and loses the _Annuler_ snackbar (both predate the wave).
- Web Activity: an undo after a later filter change restores the URL from before the change.

## Gate (written 9 December, from the wave 2b outcome and git history)

- **Checked.** `pnpm verify --docker` green on `52de4b4` (tokens 44, shared 450, mobile 496, db 24, web 721, E2E 23). On the emulator against a local server: three expenses logged in airplane mode synced in one `POST /api/sync` with no duplicates; swipe to delete and _Annuler_ restore on the phone and the server; the launcher shortcut's keypad shows about 0.95 s after a cold start. Web: Add from the sidebar dialog with its snackbar, Activity at 1280px and compact in dark mode (wave 2b outcome above).
- **Not recorded.** The roadmap's gate: one full day of real logging on the phone, offline at least once. Treat it as still open.
- **Then audited.** The 9 December audit of Phases 0 to 2 found the bugs the [hardening plan](2026-12-09-phase-2-hardening.md) (wave 2c) fixes before Phase 3.

## Shipped

Production runs `c3e0b33`, deployed on 8 December 2026 at 23:01 Paris time, with a backup taken at the same minute (`/opt/pocket-backups/pocket-20261208-220107.sql.gz`). Earlier Phase 2 states went out the same day (VPS reflog): `cbc6f61`, `d5c6729`, `a917819`, `c518200`, `33b3db7`, `b1db0fd`, `6755ee1` and `cb28cc8`, carrying the APK download, login's removal (`0003_drop_auth`), the rebrand and the repass. An APK is served at `/pocket.apk`; the commit it was built from is not recorded (from now on `deploy/publish-apk.sh` only builds the deployed commit).
