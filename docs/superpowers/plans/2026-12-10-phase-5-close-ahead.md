# Phase 5: Close and look ahead (M5) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** the monthly loop is complete, on the web and on Android: a past month is closed in order (due items resolved, planned vs real per line, rollover carries, the leftover sent to a pot, kept for next month or covered from a pot), stored as a snapshot and shown read-only afterwards; a write into a closed month is accepted, marks it _Modifié après clôture_ and carries the difference into the open month; a month can be reopened and closed again; Les mois à venir projects the margin, the pots and the loans from the plan; the web has the year grid and the two reports; Plan shows a closed month from its snapshot.

**Architecture:** three pure engine modules (`close.ts`, `projection.ts`, `reports.ts`) compute every figure from `MonthInput` / `PlanContext`, so the server, the phone's offline views and the tests agree. The server's new close service is the only code that writes a close's effects (snapshot, carried entries, the leftover's pending transfer, the skips of unresolved due items, archiving what ended); the transactions service calls one function of it (`carryLateChanges`) inside every write that touches a closed month. Closing and reopening are online only on both apps; reading a closed month, coming months and the late-change note work offline on the phone from its cache. Wording both apps show comes from one new `@pocket/shared` module (lane close-shared).

**Tech Stack:** as the owner round. No new dependency is planned; a lane that needs one says so in its report.

---

## What this phase takes from earlier ones

- **`main` is at `42a1144`** (the owner round, merged and pushed). `phase-5` is cut from it. Production runs `42a1144` with its APK ("Ship without it"). The owner round's _Shipped_ notes (`0d277d9`, roadmap and round plan) were committed by another session onto `phase-5` during this kick-off, so they reach `main` with this phase, not before.
- **Phase 0** froze this phase's contracts: `closePreview`, `closeSnapshot`, `lateChange`, `comingMonths`, `milestones`, `yearGrid`, `monthlyTotals`, `spendingByGroup` (stubs with `it.todo`); the routes `closePreview`, `closeMonth`, `reopenMonth`, `ahead`, `aheadYear`, `reportsMonthly`, `reportsGroups` in `apiRoutes`; `month_closes` (`snapshot`, `leftover_choice`, `reopened_at`), `carried_entries` (`rollover` \| `leftover` \| `lateChange`), `pending_transfers` kinds `leftoverToPot` and `coverFromPot`. The fixture has July–November closes with totals-only snapshots and December's carried entries (Cadeaux +30, late change −12).
- **Phase 2** answers note `closedMonth` on a write into a closed month (`transactions.ts`, "Phase 5 carries the difference") and the phone shows _[Mois] est clôturé. La différence sera reportée sur [mois courant]._
- **Phase 3** built `loadMonthInput`, `leftToSpend`, `dueItems`, `ensureAutomaticLogged` (the purge keeps rows in `automaticReach`), `bannerFor({ syncFailed, monthToClose, checkIn, pendingTransfers })` with `monthToClose` not yet switched on, and Home's hero buttons for later phases (_Clôturer novembre_, _Voir la clôture_, _Voir les mois à venir_).
- **Phase 4** hands on: `potTargetPace`'s month walk for pot projections; `loanProgress.projectedEnd` for loan milestones; creating `leftoverToPot` / `coverFromPot` rows (the lifecycle and screens already handle every kind, the Home banner reads _1 virement à faire_ for them); archiving a paid-off loan or a finished instalment at close; closed months' _Couvert par la poche_ line.
- **The owner round** hands on: `comingMonths`, `yearGrid` and the snapshot read planned amounts through `plannedAmount`, so a weekly line with a day projects its real weeks; engine tests can use Courses on Wednesdays (14000 in `2026-12`, 17500 in `2027-01`) to prove it.
- **Carried into this phase** (roadmap, Phase 5 card): the owner's loans in production (Phase 4 gate); 2 medium Dependabot alerts (`minimatch`); the reopen after the 30-day purge; a font-size change right after a display-size change (emulator only). From the owner round (roadmap working copy): its Android screens never ran on the emulator; three questions for the owner; wave B without reviewers and wave A's nits; six Expo patch updates. See [Where the carried items go](#where-the-carried-items-go).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 4 plan's constraints](2026-12-09-phase-4-savings-loans.md#global-constraints) applies. In particular, for this phase:

- Integer cents; leftover and carries are signed cents. _Reste du mois_ = _Reste à dépenser_ on the month's last day − Σ rollover carries. A pot never goes below zero (its _available_ is `balance − owedBack`).
- **A closed month's stored snapshot never changes** while the month stays closed. Late changes are recomputed from data, never accumulated by hand.
- Pencil for planned and projected (coming months, the year grid's future cells, a pending transfer), ink for real (closed months' actuals, the year grid's past cells). No red near money; a negative leftover or margin is ink (pencil for projected) with U+2212.
- Tokens only. UI copy only from 09-content, with French typography; a missing string is a contract change request. Text both apps show comes from `packages/shared/src/ui/close.ts` (lane close-shared).
- Don't edit `package.json`, `pnpm-lock.yaml`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/shared/src/fixtures/**`, `packages/tokens/**` (orchestrator). `packages/shared/src/ui/**` is orchestrator-owned except the files lane close-shared owns.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, its package's tests (`scripts/swarm/test-db.sh up` first for integration tests); web lanes also the E2E specs they touch, with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to the scratchpad, `rmdir` when done.

## Review Focus

1. **Closed months edited** (roadmap Review Focus 5). Edit, delete, restore, re-date or change _counts for_ of a transaction in a closed month, including a move between two closed months. Expected: each closed month shows its own _Modifié après clôture_, the net is carried into the open month, the leftover choice is not redone, the stored snapshot is unchanged. Tests: Task A2 (one integration test per case), Task E2.
2. **Offline replays into a closed month** (roadmap Review Focus 2). An expense queued offline for a month that gets closed before it syncs; the same op replayed twice. Expected: one row, one late-change carry of the right amount, the phone's optimistic figure equals the server's after sync. Tests: Task A2, Task D2.
3. **Close and reopen, replayed.** `POST close` twice (a retry after a timeout) gives one close, one set of carried entries, one pending transfer; reopen then close again rechooses only the difference when the leftover's transfer was done (_Déjà mis dans la poche Voyage : 126,40 €_), and removes it when it wasn't; closing out of order is refused. Tests: Task A1, Task A3.
4. **Automatic lines and closes** (roadmap Review Focus 3). A reopened month, even past the 30-day purge, never logs a deleted automatic entry again; an unlogged one shows _à valider_. Tests: Task A3.
5. **Projections to the cent.** The design's coming-months table (janvier 582,35 € … juillet 782,35 €), Voyage 1 820 € → 2 820 € in juin, the provision's 0,04 € in juillet, Prêt étudiant 0 in décembre 2027, and the reports' table (novembre _Dépenses_ 2 106,43 €, _Reste du mois_ 126,40 €). Tests: Tasks E1, E3, E4.

## Waves

| Wave | Lanes (parallel)                                                                       | Starts after                                                |
| ---- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| K    | orchestrator: Task K1 (contract changes), Task K2 (fixture and copy), Task K3 (alerts) | the owner's review of this plan                             |
| 5a   | engine-close, engine-ahead, close-shared                                               | K1 to K3 committed on `phase-5`                             |
| 5b   | api-close, api-ahead, mobile-close-data                                                | 5a merged                                                   |
| 5c   | web-close, web-ahead, mobile-close, mobile-ahead                                       | 5b merged and the orchestrator's between-waves step (below) |

Lane branches `p5/<lane>` from `phase-5` (`scripts/swarm/lane.sh new 5 <lane>`), run with the `pocket-wave` workflow (`phase: 5`), merged into `phase-5` by the orchestrator after review. In 5c, the two mobile lanes take the emulator lock in turn; web-close and web-ahead both touch Home's page only through `bannerFor`'s input and one hero button each (merge web-close first).

Why three waves, not the roadmap card's four lanes in one: the API's integration tests need the engine's real figures (Phase 3's first 3a run showed the cost of coding against stubs), and the UI lanes need the routes and the shared wording. The owner can fold 5b into 5a to save a wave; then api-close and api-ahead start from stubs and merge last.

Gate: `pnpm verify --docker` green in a clean worktree. Web E2E, with axe: close novembre on a seed where it is reopened (step 1 with Électricité, step 2's lines, _Mettre dans une poche_ Voyage, the snackbar, the banner switching to _1 virement à faire_), the closed summary, reopen and close again; a 12 € expense dated 3 December added after close shows _Modifié après clôture : −12 €_ and décembre's _Reste à dépenser_ moves by −12 €; Les mois à venir and the year grid on the seed (figures below); the two reports. Emulator, seed pinned to 10 December: the same close on the phone, equal to the web; airplane mode on, the close button reads _Disponible en ligne_, À venir still shows; an expense queued into the closed month, airplane mode off, one sync, the carry equals the web's. Screenshots shown to the owner. Then the roadmap's gate: **the owner closes a real month on the phone**, which needs Phase 5 in production and a real month over (see Decisions, The owner's gate).

**Seed figures the lanes check against** (example world, today 2026-12-10, after Task K2):

- **Novembre close** (5 nov. → 4 déc.): Revenus 2 580,00 €; Charges 1 191,68 € (Électricité validated at 71,20 €); Dépenses courantes 390,70 € of 475 €; Épargne 329,17 €; Hors plan 512,05 €; _Reste à dépenser_ on 4 déc. 156,40 €; Cadeaux rollover 90 of 120 → +30,00 € carried into décembre; _Reste du mois_ **126,40 €**; sent to Voyage, transfer done 7 déc.; 12 € hors plan dated 3 déc. added 8 déc. → _Modifié après clôture : −12 €_, carried into décembre (the golden test's carried 18,00 € = +30 − 12).
- **Coming months** from janvier 2027, Courses with no day: margins 582,35 / 597,35 / 552,36 / 587,35 / 582,35 / 587,35 / 782,35 €, then 782,35 or 787,35 €; Voyage 1 820 € (janvier) +200 €/month to 2 820 € (juin, chip none: short of 3 000 €); Épargne générale 4 180 € then +100 €; Provision 175,02 € (janvier) … 320,87 € (juin), 0,04 € (juillet, chip _Assurance auto payée par la provision_), 29,21 € (août); Prêt auto 3 024 € then −216 €; Prêt étudiant 1 045 € then −95 €, 0 in décembre 2027 (chip _Prêt étudiant terminé_). With Courses on Wednesdays, janvier's margin is 562,35 € (17500 instead of 15500).
- **Reports** (juillet → décembre): the table in [reports.md § The example](../../design/screens/reports.md#the-example) (novembre _Dépenses_ 2 106,43 € ✎, _Épargné_ 455,57 €, _Reste du mois_ 126,40 €; décembre en cours 1 290,70 € and 300,00 €).

## Decisions taken for this phase (orchestrator)

- **Lanes.** The roadmap's four become ten, as in Phases 3 and 4. **engine-close** (close and reports) and **engine-ahead** (projections) split one engine card by file. **close-shared** writes the wording both apps show. **api-close** and **api-ahead** split the server by route family. **mobile-close-data** gives the phone its close mutations, the optimistic late change and the projections' input, so the mobile 5c lanes are only screens. The roadmap's Phase 5 card is updated in the commit of this plan.
- **Months close in order, from the first month.** The first month is `rules[0].fromMonth` (the month setup started; the fixture's juillet). `GET close` answers `closeFirst` = the earliest month before it with no live close (null otherwise); `POST close` on such a month is 409 `conflict` (_Clôture d’abord [mois]._). The current month (or a later one) can't be closed: 409 (_[Mois] se termine le [date]._). The engine returns `closeFirst: null`; the close service fills it (the engine has no notion of the first month).
- **What the close writes**, in one database transaction with the month's `month_closes` row locked, idempotent (a second `POST` on a closed month answers the stored close, 200):
  1. every due item still unresolved is **skipped for real**: an override 0 for that line and month (`due.skip`'s write), so a planned amount never enters the closed figures and a later recompute needs no resolutions;
  2. the snapshot `closeSnapshot(closePreview(input, []))`, with per-line rows;
  3. one `rollover` carried entry per rollover line with a non-zero carry, into the next month, `line_id` set;
  4. the leftover: positive with `{ kind: "pot", potId }` → a `leftoverToPot` pending transfer from the default account (`settings.defaultAccountId`, else the first current account) to the pot, for the leftover (`sourceMonth` = the month); positive with `{ kind: "carry" }` → a `leftover` carried entry; negative with `{ kind: "carry" }` → a negative `leftover` entry; negative with `{ kind: "pot" }` → a `coverFromPot` pending transfer pot → default account (see Open questions, point 2, when the pot holds less); zero → no choice, `leftoverChoice: null`;
  5. archiving what ended: a loan account whose remaining is ≤ 0 at the month's end, with its bill line; an instalment line whose `endMonth` ≤ the month.
     The ids written in 1 and 5 are kept on the close (new column, Task K1) so a reopen can undo them.
- **Late changes.** `lateChange(snapshot, recomputed)` = `recomputed.leftToSpend − snapshot.leftToSpend` (signed; a 12 € expense → −1200). After every write that touches a closed month (transaction upsert, delete, restore, re-date, _counts for_, `due.validate` into a closed month, _C’est fait_ dated in one; through the route or the sync), the transactions service calls `carryLateChanges(tx, months, today)` in the same database transaction, for the old and the new counted month. For each closed month M it recomputes the snapshot from data and keeps **one** `lateChange` carried entry from M into the current open month (`budgetMonthOf(today)`) whose amount is M's total late change minus what M already carried into earlier months; 0 deletes it. A unique partial index on (`from_month`, `into_month`) where `reason = 'lateChange'` makes the upsert safe under concurrency (Task K1). So a replay, an edit back to the original amount or a move between two closed months always lands on the right net. The closed month shows _Modifié après clôture : [Σ of its lateChange entries]_.
- **Reopen** (`POST reopen`): only the latest live close can be reopened (409 otherwise, see Open questions, point 1). In one transaction: `reopened_at` set; the close's `rollover` and `leftover` entries and every `lateChange` entry from that month deleted (they all go into open months, since no later month is closed); its undone `leftoverToPot` / `coverFromPot` soft-deleted, a done one kept; the overrides the close wrote (point 1 above) deleted; what it archived unarchived. Closing again recomputes everything; a done leftover transfer from the previous close is subtracted first (_Déjà mis dans la poche [poche] : [montant]_), so only the difference is chosen (positive or negative).
- **Automatic lines and closes.** `ensureAutomaticLogged` never materializes in a month that has a `month_closes` row, closed or reopened: a reopened month's unlogged automatic line shows as _à valider_ (`dueItems` already does this for a missing entry). This closes the reopen-after-purge item: nothing older than the purge can be re-logged silently.
- **Closed months in Plan and Home.** A month with a live close reads its planned amounts per line from the snapshot (`snapshotPlanned(close, lineId)`, close-shared), not from today's plan; a line absent from the snapshot doesn't show. Home on a closed month shows _Voir la clôture_; on a past unclosed month _Clôturer [mois]_; on a future month _Voir les mois à venir_ (switch on what Phase 3 left off). The banner _[Mois] est terminé_ (priority 2) turns on with `monthToClose` = the earliest unclosed past month.
- **Offline (Android).** Closing and reopening need the server (_Disponible en ligne_, _Pas de connexion. La clôture se fera en ligne._); queued operations are sent before the close request. Reading a closed month, the steps of an unclosed one (from local data), coming months and the late-change note work offline. An op queued into a month closed meanwhile shows the late change optimistically (`lateChange` on the cached snapshot and the phone's recompute), replaced by the server's carry after sync.
- **Projections.** `comingMonths` starts from each pot's available today plus the current month's unsettled occurrences, then walks month by month (reusing `potTargetPace`'s walk): + planned savings into it, − pot-paid bills from it, never below zero (the shortfall counts in that month's margin, milestone `potShort`). Loans: remaining today − each planned payment until 0 (`loanEnd` in the month it reaches 0). Pending transfers count from the month they were created. Year grid: web only; closed months show today's actuals over the snapshot's planned (a changed cell gets `edit_calendar`), _Fin du mois_ is the leftover as closed.
- **Reports** are web only (spec). `monthlyTotals` reads a closed month from its snapshot plus the late changes into _Dépenses_; _Épargné_ adds the leftover sent to a pot at that month's close; _Reste du mois_ stays the snapshot's.
- **The fixture** (Task K2) gets per-line snapshots for juillet–novembre, so the year grid and the reports have real per-line figures (roadmap § 2.5 left this to Phase 5); the totals don't change.
- **The owner's gate.** "The owner closes a real month on the phone" needs a real month that is over. If the owner's first budget month in production ends after this phase ships, the gate waits for it; the session records that and the coordinator picks it up.
- **Not in Phase 5:** the close reminder notification and its deep link (Phase 6, notifications); settings' start-day change and its transition month (Phase 6, settings-archive); unarchiving by hand (Phase 6); the year grid on Android (web only by design); reports on Android (web only by spec).

### Open questions for the owner

**Settled (10 December):** the owner approved the plan as written ("Approve as written"), so each point below is taken with its recommendation, and its new strings go into 09-content in Task K2. The Expo patch updates (Task K3, Step 2) still wait for the owner's explicit word. Wave K starts after the deferred checks below, once the quota resets.

Each has a recommendation; the plan is written with it.

1. **Reopening a month that isn't the latest closed one.** Recommended: refused; only the latest closed month can be reopened, and the reopen menu item of an older one reads _Rouvre d’abord [mois]._ (new string). Reopening an older month would have to reopen every later one, since their carries depend on it. Alternative: reopening a month reopens every later one too, after a dialog that names them.
2. **Covering a negative leftover with a pot that holds less.** Recommended: the pot covers what it has, the rest is kept for next month as a negative carry; the option's sentence reads _La poche [poche] couvre [montant], les [montant] restants sont gardés pour [mois]._ (new string). Alternative: only pots that cover the whole deficit are offered.
3. **Archiving at close.** Recommended as in the Decisions: a paid-off loan and a finished instalment move to the archive when the month they end in is closed, and a reopen brings them back. Alternative: nothing is archived automatically (they stay in Comptes with _Remboursé_ until archived by hand).
4. **The new strings** in points 1 and 2 go into 09-content in Task K2 once approved.

### Where the carried items go

| Carried                                                            | Goes to                                                                                                                                                                                                        |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The owner's loans in production (Phase 4 gate)                     | Phase 5's gate: checked once the owner adds them (Comptes and the loan detail, web and phone), or says there are none                                                                                          |
| 2 medium Dependabot alerts (`minimatch`)                           | orchestrator, Task K3: bump through the lockfile if a patched version fits, else record why not                                                                                                                |
| Reopen after the 30-day purge                                      | api-close, Task A3 (Decisions, Automatic lines and closes)                                                                                                                                                     |
| Font-size change right after a display-size change (emulator only) | Phase 7 polish (no lane here touches the config plugin)                                                                                                                                                        |
| Owner round: its Android screens never ran on the emulator         | mobile-close's emulator task (MC4) checks the _Jour_ select; Add's name row, emoji sheet, the offline Pharmacie 💊 run and TalkBack on the emoji grid moved to the quick-add redesign (see below)              |
| Owner round: three questions for the owner                         | coordinator (they belong to the owner round); _Corriger le solde_ at 200 % goes to Phase 7 polish if not answered before                                                                                       |
| Owner round: wave B without reviewers, wave A's nits               | orchestrator, between 5b and 5c: one `pocket-reviewer` pass over wave B's web-plan-week and mobile-plan-week commits (the Add name parts moved to the quick-add redesign), findings into 5c's lanes or Phase 7 |
| Six Expo patch updates                                             | orchestrator, Task K3, only on the owner's word (a native change needs a new dev build and APK)                                                                                                                |

**Moved out of Phase 5 (10 December, the owner's decision, relayed by the quick-add session):** the emulator checks of Add's name row and emoji sheet (360 dp, 100 % and 200 %), the offline Pharmacie 💊 run, TalkBack on the emoji grid, and the wave B reviewers' pass over web-add-name and mobile-add-name. They belong to the quick-add redesign (branch `feat/quick-add`, cut from `main`, design `docs/superpowers/specs/2026-12-10-quick-add-design.md` on that branch), which rewrites Add, merges after Phase 5 and ships on its own. Phase 5 keeps the six Expo patch updates, the _Jour_ check, the three owner-round questions and wave A's nits.

**Shared emulator:** the quick-add session uses `emulator-5554` only inside `/private/tmp/pocket-emulator.lock`, as Phase 5's mobile lanes do.

### What this phase hands on

- **Phase 6:** the close reminder opens `/close/[month]` (the route exists); the check-in's _[Mois] modifié après clôture : [montant] reportés sur [mois]._ reads the `lateChange` entries; the export carries `month_closes` (with the new column) and `carried_entries`; settings' start-day change must keep `closeFirst` and the first month right.
- **Phase 7:** the a11y pass includes the year grid's ARIA grid and the close steps under TalkBack.

---

## Orchestrator, Wave K

### Task K1: contract changes

- [x] **Step 1:** `month_closes.effects` jsonb, not null, default `{}`: `{ skippedLineIds: Id[], archivedLineIds: Id[], archivedAccountIds: Id[] }` (`monthCloseSchema.effects`, `.default(...)` so a cached bootstrap still parses: Phase 4's lesson). A unique partial index on `carried_entries (from_month, into_month) where reason = 'lateChange'`. `pnpm db:generate`, commit `0006_*.sql`.
- [x] **Step 2:** `closePreviewSchema` gains `alreadySent: { potId, amount } | null` (the done leftover transfer of a previous close) and `lateChange: Cents` (0 when never closed). `reopenResponseSchema` unchanged. A `conflict` error code for out-of-order closes and reopens if `ERROR_CODES` lacks it.
- [x] **Step 3:** engine signatures unchanged except a doc note: `closePreview` returns `closeFirst: null`. Add `carryLateChanges` to the services' contract notes in roadmap §2.4 when the roadmap is free.
- [x] **Step 4:** `pnpm --filter @pocket/shared test`, `pnpm --filter @pocket/db test`, `pnpm typecheck`. Commit `feat(contracts): close effects and one late-change carry per month pair`.

### Task K2: fixture and copy

- [x] **Step 1:** per-line snapshots for juillet–novembre in `example-world.ts` (totals unchanged; novembre's lines match month-close.md § The example: Électricité 71,20 €, Cadeaux 90 of 120 with carry 3000). Its `effects` `{}`. A fixture test: each snapshot's lines sum to its totals.
- [x] **Step 2:** 09-content: the strings of Open questions 1 and 2 once approved; check that every string in month-close.md, ahead.md and reports.md § Copy is in 09-content (a missing one is added here, not by a lane).
- [x] **Step 3:** commit `feat(fixture): per-line snapshots for juillet to novembre` and `docs(content): close strings`.

### Task K3: alerts and updates

- [x] **Step 1:** triage the two `minimatch` alerts: `pnpm why minimatch`; bump through `pnpm.overrides` or the parent if a patched version fits, else record why not here.
- [x] **Step 2 (only on the owner's word):** `npx expo install --check` from `apps/mobile`, apply the six patch updates, one commit; the emulator needs a new dev build.

### Outcome of wave K (10 December)

The owner asked to start wave K the same day ("Start wave K now"), still in budget mode: only the targeted checks below ran.

- **K1** (`0006_close_effects_and_late_change_key`): `month_closes.effects` jsonb, not null, default empty lists (`closeEffectsSchema`, `EMPTY_CLOSE_EFFECTS`, defaulted in `monthCloseSchema` so a cached bootstrap from before still parses); the unique partial index `carried_entries_late_change_key` on (`from_month`, `into_month`) where `reason = 'lateChange'`; `closePreviewSchema` gains `alreadySent` (default null) and `lateChange` (default 0). `conflict` already existed in `ERROR_CODES`. Engine signatures unchanged. Roadmap §2.2/§2.4 not edited yet: the orchestrator adds `effects` and `carryLateChanges` there with wave 5b's outcome.
- **K2:** juillet–octobre now have per-line snapshots (`atPlan`): bills, income and savings at plan, every spending line at plan (Courses 155 € in 31 days, 150 € in 30), and the rest of the month's day-to-day spending is **hors plan** (`unplanned`). Before, it was all in `spending`. `spending + unplanned`, `leftToSpend` and `leftover` are unchanged, so the reports' figures hold. The design gives no count of those hors plan expenses, so `unplannedCount` stays 0 for these four months. Novembre already had its lines. New fixture test: every snapshot's lines sum to its totals, its rollover carries to `rolloverCarried`, and its `effects` are empty. Novembre's transactions aren't in the fixture (only its stored snapshot), so deferred check 2 (does the seed give 156,40 €?) has nothing to compute: it is closed. The two approved strings are in 09-content § Month close and month-close.md (§ Step 3, § States).
- **K3:** the open Dependabot alerts are now five: two on `minimatch` 10.2.6 (fixed only in 11.0.1 / 11.0.8) and three new ones on `css-what` 6.2.2 (fixed only in 8.1.0). None is bumped. `minimatch` comes only through `@expo/fingerprint` 0.22.0, its latest release, which asks `^10.2.6`, and it is a build-time tool run on the project's own globs. `css-what` comes through `css-select` 5.2.2 under `react-native-svg` 15.16.0 (Expo-pinned), which asks `^6`; it only parses the app's own SVGs. Forcing either major with an override risks breaking a parser for no exposure. Recheck after the Expo patch updates (Task K3 Step 2, still waiting for the owner's word). The alerts are left open on GitHub, not dismissed.
- **Checks:** `pnpm typecheck` ✓ (every package, web and mobile included), `pnpm lint` ✓, `@pocket/shared` tests ✓ (817 passed + 19 todo, then `close.test.ts` again after its fix), `@pocket/db` tests ✓ (24, migrations on the test Postgres). Not run: web and mobile tests, E2E, `pnpm verify` (budget; added to the deferred checks).

---

## Lane engine-close (wave 5a)

**Owns:** `packages/shared/src/engine/close.ts`, `reports.ts` and their tests.

**Reads:** 02-concepts § Month close, § Rollover, § First month after setup; month-close.md § The example, § Data, § States; reports.md § The example, § Data; this plan's Decisions (What the close writes, Late changes, Reports).

**Interfaces:** consumes `leftToSpend`, `lineProgress`, `dueItems`, `planFor`, `potCovered`, `buildMonthInput`. Produces the K1 signatures, implemented.

### Task E1: the preview and the snapshot

- [x] **Step 1:** turn on the `it.todo`s and add, on the example world with novembre reopened (its close removed from `closes`, Électricité unresolved): `closePreview(input, [{ lineId: Électricité, resolution: "validated", amount: 7120 }])` gives the totals of the seed figures above, Cadeaux's `rolloverCarry` 3000, `leftover` 12640, `unresolved` empty; with no resolution, Électricité counts as skipped (actual 0, planned 0) and `unresolved` lists it; a rollover line 30 € over plan carries −3000; a pot-paid bill counts only its uncovered part; before-Pocket entries count (first month). `closeSnapshot` drops `unresolved`, `closeFirst`, `alreadySent`, `lateChange`.
- [x] **Step 2:** implement.

### Task E2: late changes

- [x] **Step 1:** tests: novembre's snapshot vs a recompute with a 12 € hors plan expense dated 3 déc. → −1200; the expense moved to décembre → 0 for novembre; edited to 20 € → −2000; a refund in a closed month → positive; an expense on Cadeaux after close changes `leftToSpend` (the carry already made is not redone: the test pins that `lateChange` reads `leftToSpend`, not `leftover`).
- [x] **Step 2:** implement.

### Task E3: reports

- [x] **Step 1:** `monthlyTotals(ctx, "2026-07", "2026-12")` equals reports.md's table to the cent (novembre's _Dépenses_ 210643 with the late change, _Reste du mois_ 12640; décembre in progress); `spendingByGroup` for novembre and décembre: each group's real excludes pot-paid, planned excludes pot-paid bills. Check line of reports.md § Data holds for juillet and novembre.
- [x] **Step 2:** implement. `pnpm --filter @pocket/shared test`. Commit `feat(shared): the month close, late changes and reports in the engine`.

## Lane engine-ahead (wave 5a)

**Owns:** `packages/shared/src/engine/projection.ts` and its tests.

**Reads:** 02-concepts § Coming months; ahead.md § The example, § Data, § States; 03-features § Looking ahead; this plan's Decisions (Projections); Phase 4's `potTargetPace` and `loanProgress` (`engine/pots.ts`).

**Interfaces:** consumes `planFor`, `plannedAmount`, `weeklyBase`, `potTargetPace`'s walk (extract a shared helper inside `pots.ts` only if needed, and say so in the report: `pots.ts` is engine-pots' file from Phase 4, no lane owns it now), `loanRemaining`, `isSettled`. Produces `comingMonths`, `milestones`, `yearGrid`.

### Task E4: coming months and milestones

- [x] **Step 1:** turn on the `it.todo`s: the seed figures above (margins, pots, loans) for 13 months from `2027-01`; Courses on Wednesdays → janvier 56235; milestones: `loanEnd` Prêt étudiant `2027-12`, `potPaysBill` Assurance auto `2027-07`, no `potTarget` for Voyage, `potShort` when the bill comes before the last saving (ahead.md § States: 320,87 € covered, 29,13 € in juillet's margin), `overPlanned` with its amount for a negative margin.
- [x] **Step 2:** implement.

### Task E5: the year grid

- [x] **Step 1:** `yearGrid(ctx, 2026, "2026-12-10")`: columns juillet–novembre `closed` (actuals over the snapshot's planned, novembre's hors plan cell marked changed), décembre `current` (real so far / planned), no later column in 2026; `2027` → 12 `future` columns, pencil; a past month without a close → `toClose`; rows per group, line and hors plan in plan order; _Fin du mois_ = leftover as closed / _Reste à dépenser_ / _Marge prévue_.
- [x] **Step 2:** implement. Commit `feat(shared): coming months, milestones and the year grid`.

## Lane close-shared (wave 5a)

**Owns:** `packages/shared/src/ui/close.ts` (new), its tests, its export from `@pocket/shared`.

**Reads:** 09-content (close, ahead and reports strings: the lines quoted in this plan's Decisions), month-close.md § Copy, ahead.md § Copy, home.md § Banners.

### Task S1: helpers

- [x] **Step 1:** tests then code, French typography included: `leftoverExplanation(snapshot, lines, rules)` (_156,40 € restaient le 4 déc., moins 30 € reportés sur Cadeaux._, the no-carry and _sur 2 lignes_ forms); `rolloverCarryText` (_30 € reportés sur décembre_ / _… en moins sur …_); `leftoverTitle` (positive, _Comment couvrir ces 150 € ?_, _Rien à reporter._); `closeSnackbar` (_Novembre clôturé. Virement à faire : 126,40 €._ / _Novembre clôturé_); `lateChangeNote` (_Modifié après clôture : −12 €_); `closedMonthStatus` (_Clôturé, envoyé à la poche Voyage_, _Clôturé, gardé pour décembre_, _Clôturé le [date]_); `milestoneText` per kind; `yearColumnLabel` (_[mois], clôturé_ / _à clôturer_ / _en cours_); `snapshotPlanned(close, lineId)`; `monthToClose(closes, rules, today)` (the earliest past unclosed month from the first month, for `bannerFor`).
- [x] **Step 2:** commit `feat(shared): the wording of a month close and of the months ahead`.

---

### Outcome of wave 5a (10 December)

- **Run.** `pocket-wave` run `wf_84437864-d48`, 12 agents, no errors, one fix round each. All three lanes were ready to merge with nits only, and merged into `phase-5` with no conflict: engine-close `65f8815` (last commit `dc733f3`), engine-ahead `a20b52d` (`bab74b1`), close-shared `8d0b9d5`. No contract change requests. Every engine `it.todo` of this phase is on; only `checkin.test.ts`'s 6 remain (Phase 6).
- **engine-close.** `closePreview`, `closeSnapshot`, `lateChange`, `monthlyTotals`, `spendingByGroup` (tests share `close.testkit.ts`). Fix round: _Épargné_ for a closed month nets the month's live `leftoverToPot` (+) and `coverFromPot` (−) transfers, done or not, whatever the latest close chose, so a reclose with _carry_ after a done transfer still counts the 126,40 € sent to Voyage. A month with no such rows (the fixture's juillet, septembre and octobre) falls back to the snapshot's leftover when the choice was a pot, which keeps reports.md's table.
- **engine-ahead.** `comingMonths`, `milestones`, `yearGrid`; nothing added to `pots.ts`. Fix round: the projections need `ctx` to be **the MonthInput of today's month** (pots and loans start from today's balances and walk every month up to `from`). Without `ctx.month`, or with a `from` before it, they throw `RangeError`. The signature stays `PlanContext` (frozen), so callers must follow the doc.
- **close-shared.** `packages/shared/src/ui/close.ts`: the helpers of Task S1, plus `reopenFirstText` and `partialCoverText` for the two strings approved today. `leftoverExplanation(snapshot, lines)` takes no `rules`: the date is `snapshot.range.end` (_4 décembre_ for novembre, written in full). Callers in 5c don't pass `rules`. Fix round: carries of each sign are listed separately, never netted, so an overspend stays visible.
- **For api-ahead and mobile-close-data (wave 5b, passed in their lane notes):** pass `loadMonthInput` of today's month (the phone: today's month input) to `comingMonths` and `milestones`. Answer 400 for a `from` before today's month, so the `RangeError` never becomes a 500. Load every transaction of the loans' payment lines, because `loanRemaining` reads them all and `loadMonthInput` loads only the months a formula reads. A `MonthInput` for another month passes the check and gives wrong pots (reviewer nit).
- **For the owner (copy):** an overspent rollover has no approved wording in the leftover explanation. close-shared uses _156,40 € restaient le 4 décembre, plus 12,50 € en moins sur Cadeaux._, which reuses the approved clause _[montant] en moins sur [ligne]_ joined by _plus_. With mixed carries it reads _…, moins 30 € reportés sur Cadeaux, plus 10 € en moins sur Courses._ Approve it (Task K2 then adds it to 09-content) or give another wording. **Approved 10 December** ("Approve wording", relayed by the coordinator): added to 09-content § Month close, Leftover explanation.
- **Nits not taken:** engine-close's fallback still counts a negative leftover with a pot choice and no cover row in _Épargné_. That can't happen if api-close always writes a `coverFromPot` when the choice is a pot (an empty pot isn't offered), so api-close's note says so. close-shared's early return when the carries net to 0 hides a mixed pair that cancels out. Rare; Phase 7 polish.
- **CI on `8d0b9d5`:** `@pocket/shared` 923 passed + 6 todo, `pnpm typecheck` ✓, `pnpm lint` ✓. The web 1227 and mobile 1342 unit tests passed on `b01b97b` (deferred check 5, before the merge; 5a touches only `packages/shared`). Not run: E2E, Android bundle, `pnpm verify` (budget).

## Lane api-close (wave 5b)

**Owns:** `apps/web/src/server/services/close.ts` (new) and its tests, `apps/web/src/app/api/months/[month]/{close,reopen}/`, the call to `carryLateChanges` in `services/transactions.ts`, `services/due.ts` and the transfers service, the closed-month guard in `ensureAutomaticLogged`.

**Reads:** this plan's Decisions (Months close in order, What the close writes, Late changes, Reopen, Automatic lines and closes); month-close.md § Data, § States; patterns.md § Month close; Phase 4's transfers service.

### Task A1: preview and close

- [x] **Step 1:** integration tests against `createTestDb()`: `GET close` for novembre reopened equals Task E1's figures, `closeFirst` null; octobre reopened too → novembre's `closeFirst` is octobre and `POST` is 409; décembre → 409; `POST` with Voyage → one close, Cadeaux's rollover entry, one `leftoverToPot` of 12640 from Compte courant, Électricité's override 0 if unresolved, `effects` filled; the same `POST` twice in `Promise.all` → one of each; carry → a `leftover` entry; a negative leftover each way; zero → `leftoverChoice` null; a paid-off loan and a finished instalment archived.
- [x] **Step 2:** implement `closePreview`/`closeMonth` and the routes.

### Task A2: late changes

- [x] **Step 1:** one integration test per case of Review Focus 1, through the route **and** the sync (`tx.upsert` replayed twice): add, edit, delete, restore, re-date into the open month, re-date from one closed month to another, _counts for_ changed, `due.validate` into a closed month, _C’est fait_ dated in a closed month. Each: the stored snapshot unchanged, one `lateChange` entry per closed month into décembre with the right net, décembre's `leftToSpend` moved by it, the note `closedMonth` still answered.
- [x] **Step 2:** implement `carryLateChanges` and call it from every writer.

### Task A3: reopen and automatic lines

- [x] **Step 1:** tests: reopen novembre → its carries and late changes gone, its undone transfer soft-deleted, a done one kept, its skips and archives undone; reopen octobre while novembre is closed → 409; close again → `alreadySent` 12640, only the difference creates a transfer; a reopened month past the purge with a deleted automatic Loyer → `ensureAutomaticLogged` logs nothing, `dueItems` shows Loyer `due`.
- [x] **Step 2:** implement. Commit `feat(api): close, reopen and late-change carries`.

## Lane api-ahead (wave 5b)

**Owns:** `apps/web/src/server/services/{ahead,reports}.ts` (new) and tests, `apps/web/src/app/api/{ahead,reports}/`.

**Reads:** ahead.md § Data, reports.md § Data, roadmap §2.4.

### Task AH1: routes

- [x] **Step 1:** integration tests on the seed: `GET ahead` (default from `2027-01`, count 12) equals Task E4's figures; `GET ahead/year?year=2026` and `2027`; `GET reports/monthly`, `GET reports/groups?month=2026-11`; each response parses with its `apiRoutes` schema.
- [x] **Step 2:** implement (`loadMonthInput` per month where needed; one query per table for the year, not per month). Commit `feat(api): the months ahead, the year grid and reports`.

## Lane mobile-close-data (wave 5b)

**Owns:** `apps/mobile/src/data/**` (close and reopen mutations, closes in the cache, the optimistic late change, the projections' input, `monthToClose` for the banner).

**Reads:** this plan's Decisions (Offline); Phase 2–4 data lanes' code in `apps/mobile/src/data/`.

### Task D1: mutations

- [x] **Step 1:** tests: `closeMonth` sends the queue first, then `POST close`, then writes the answer (close, carries, pending transfer) into the cache; offline → rejected with the online-only marker; `reopenMonth` likewise.
- [x] **Step 2:** implement.

### Task D2: offline figures

- [x] **Step 1:** tests: a queued expense in a closed month → the phone's décembre `leftToSpend` moves by `lateChange` and the closed month's note reads it; after a bootstrap with the server's carry, no double count; `comingMonthsInput` from the cache equals the server's `GET ahead` on the seed.
- [x] **Step 2:** implement. Commit `feat(mobile): close data and offline late changes`.

---

### Outcome of wave 5b (10 December)

- **Run.** `pocket-wave` run `wf_123b616a-7cf`, 8 agents, no errors. api-close had one fix round; api-ahead and mobile-close-data were ready after their first review. All three were ready to merge with nits only, and merged with no conflict: api-close `d3bf8b8` (last `6d8c23b`), api-ahead `c3f4d81` (`64bb871`), mobile-close-data `7defa24` (`0ce10d5`). The merged tree failed typecheck once, on a mobile test missing api-close's new field; fixed in `4c36ec2`.
- **api-close.** `GET/POST months/[month]/close` and `POST months/[month]/reopen` (`services/close.ts`), as in the Decisions. Each close runs in one database transaction under an advisory lock, and two `POST`s at once answer the stored close. A month before the first budget month is a 404; today's month or a later one is a 409 _[Mois] se termine le [date]._ Out of order is a 409 (_Clôture d’abord [mois]._ / _Rouvre d’abord [mois]._). A non-zero leftover with no choice is a 400, and so is an empty pot. A pot short of the deficit covers what it has, and the rest is a negative `leftover` carry. `carryLateChanges` runs inside transaction upsert, delete and restore (route and sync), `due.validate`, and a `potRepay`'s edit, delete and restore. `ensureAutomaticLogged` skips any month with a close row.
  - **Behaviour change:** `due.validate` into a closed month is now accepted and carried as a late change; Phase 3 refused it with a 409. Skip and move money still refuse a closed month. Three Phase 3 tests were updated.
  - **Contract change** (the lane's request, taken): `closeEffectsSchema.replacedOverrides: { lineId, amount }[]` (default `[]`). A close that skips a due item which already had the owner's own override keeps that amount, and a reopen puts it back. No migration: the column default lacks the field, and `reopenMonth` reads it with `?? []` (reviewer nit, accepted).
- **api-ahead.** `GET ahead`, `ahead/year`, `reports/monthly`, `reports/groups` (`services/ahead.ts`, `services/reports.ts`). `loadAheadContext` loads today's month, plus every row on a loan's payment line and every adjustment on a loan account, so `loanRemaining` is right. `from` before today's month, `count` outside 1–60, a year out of range, or `to` after today's month all answer 400. `reports/monthly` adds `leftover`, `lateChange` and `current` per month. Settled here (lane's question): `reports/groups` reads a closed month's real figures, hors plan included, from **live rows**, so changes made after the close show (reports.md's novembre hors plan 524,05 €). On the seed, novembre has no rows (K2), so its groups read nearly empty: web-ahead's E2E checks report 2 on décembre, not novembre.
- **mobile-close-data.** `store.closeMonth` / `reopenMonth` (`data/close.ts`, `store.ts`, `mutations.ts`), online only (the network `ApiError`, shown as _Disponible en ligne_). Each one sends the queue first, then calls the route and patches the cache: close, carries, pending transfer, skip overrides, archives, and the reverse on reopen. Offline, a queued write into a closed month moves the open month's figures through `lateChange` and shows the closed month's note; the next bootstrap replaces it. `comingMonthsInput` is today's month input with every cached loan-line row.
  - Answered (lane's question): a reclose **updates** the month's one `month_closes` row (`month` is unique), so replacing a close by id in the cache is right.
- **Routed to wave 5c** (mobile-close's lane note, in its data files):
  - `writeClose` posts the close even when, after `syncNow`, some ops are still pending or failed (a 5xx, a parked op), which breaks "queued operations are sent first". It must refuse with _[n] opérations pas encore envoyées seront comptées à l’envoi._ or wait.
  - The skip overrides that `withClose` puts in the cache all share one id.
  - Run the D2 parity test against the real `GET ahead` route now that it is merged.
- **Nits not taken** (Phase 7 polish unless a 5c lane touches them):
  - `GET ahead` has no upper bound on `from`. Clamp it to today + 120 months.
  - Three copies of the late-change sum: `months.ts`, `reports.ts` and the engine.
  - `reports/monthly` before the first month answers `[]`, where `reports/groups` answers 404.
  - The web tests import the `month-input` fixture by relative path. Export `@pocket/shared/fixtures/month-input` in Phase 7.
  - `isOnline`'s doc comment moved.
  - Untested: archived lines in mobile `withClose`/`withReopen`, and re-dating a queued row between two closed months.
- **Emulator:** the quick-add session stopped Metro and now uses `emulator-5554` only inside the lock, so 5c's mobile lanes need only `/private/tmp/pocket-emulator.lock`.
- **CI on `4c36ec2`:** `pnpm typecheck` ✓, `pnpm lint` ✓, shared 924 passed + 6 todo, web 1286 (unit and integration on the test Postgres), mobile 1357. Not run: E2E, Android bundle, `pnpm verify` (budget).

## Orchestrator, between waves

After 5b merges: run the owner round's wave B review of the plan-week lanes only (one `pocket-reviewer` over `7e4ef40` and `c4aa240`; the Add name lanes moved to the quick-add redesign), route its findings into 5c's lanes or Phase 7; check the phone's late change against the server on the seed (one subagent, a verdict only); write _Outcome of waves 5a and 5b_.

## Lane web-close (wave 5c)

**Owns:** `apps/web/src/app/(app)/close/**`, `apps/web/src/ui/close/**` (new), Home's `monthToClose` input and its _Clôturer_ / _Voir la clôture_ buttons, Plan's closed months from snapshots.

**Reads:** month-close.md in full, home.md § Banners, plan.md (closed months), patterns.md § Month close, close-shared's helpers.

- [x] **Task W1:** the three steps and the summary per month-close.md § Web layout, every state of § States, the reopen dialog, the snackbar; keyboard per § Interactions.
- [x] **Task W2:** Home's banner and hero buttons; Plan on a closed month from its snapshot.
- [x] **Task W3:** `e2e/close.spec.ts`: the gate's close, reopen, late change, with axe; screenshots 375 and 1280, light and dark.

## Lane web-ahead (wave 5c)

**Owns:** `apps/web/src/app/(app)/ahead/**`, `(app)/reports/**`, `apps/web/src/ui/ahead/**`, `apps/web/src/ui/reports/**` (new); _Voir la projection_ on the pot and loan details; Home's _Voir les mois à venir_.

**Reads:** ahead.md and reports.md in full, 08-data-viz, the dataviz rules in 08.

- [x] **Task WA1:** Les mois à venir (table with pots and loans, milestone chips, negative margin).
- [x] **Task WA2:** the year grid `<table>` as an ARIA grid (roving tabindex, the keys in ahead.md), ink for closed and pencil for future, `edit_calendar` on changed cells, compact web scroll.
- [x] **Task WA3:** the two reports per reports.md and 08-data-viz.
- [x] **Task WA4:** `e2e/ahead.spec.ts` and `e2e/reports.spec.ts` on the seed figures, with axe; screenshots.

## Lane mobile-close (wave 5c)

**Owns:** `apps/mobile/src/app/close/[month].tsx`, `apps/mobile/src/ui/close/**` (new), Home's banner and hero buttons on Android, Plan's closed months from snapshots.

**Reads:** month-close.md § Android layout and every state, home.md § Banners, close-shared's helpers.

- [x] **Task MC1:** the three steps (shared axis X between steps, back to the previous step), the summary with _Rouvrir_ in the overflow, the reopen dialog, offline states.
- [x] **Task MC2:** Home's banner and hero buttons; Plan on a closed month from its snapshot.
- [x] **Task MC3:** component tests for each state.
- [x] **Task MC4 (emulator, lock):** first the owner round's _Jour_ select at 360 dp, 100 % and 200 % (Add's name row and emoji sheet moved to the quick-add redesign); then close novembre on the seed (equal to the web), airplane mode (_Disponible en ligne_), an expense queued into the closed month and synced. Screenshots.

## Lane mobile-ahead (wave 5c)

**Owns:** Plan's _À venir_ segment on Android (`(tabs)/plan` view switch and `apps/mobile/src/ui/ahead/**`, new), _Voir la projection_ on the pot and loan details.

**Reads:** ahead.md § Android layout, § States.

- [x] **Task MA1:** the coming months list with margins and milestone chips, offline from the cache; tap a month → Home's future-month view.
- [x] **Task MA2:** component tests; emulator screenshots (after mobile-close, the lock in turn).

---

### Wave 5c, stopped by the usage limit (10 December, 14:40)

The owner asked to run wave 5c the same day, in budget mode: E2E with axe on the web, no screenshots, and no emulator, so MC4 is deferred. `pocket-wave` run `wf_08a42679-d17` stopped at about 14:40. The web-close and web-ahead implement agents failed with 429 `extra_usage_out_of_credits`, and mobile-close stopped mid-task at the same time. The run was stopped (`TaskStop`). Its worktrees are **kept**, and the uncommitted work was committed as `wip:` on each branch.

| Lane         | Branch (worktree `.claude/worktrees/wf_08a42679-d17-<n>`) | State                                                                                                                                                                                                                                                                                                                               |
| ------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mobile-ahead | `worktree-wf_08a42679-d17-6`                              | **Merged** (`53df8d2`): implemented, reviewed, fixed, re-reviewed, nits only. Plan's _À venir_ segment from the cache (`84cff1d`, `5f7fb01`). Nits for Phase 7: ahead.md's motion (bars growing in a 20 ms stagger, shared axis X between _Lignes_ and _À venir_) isn't built; `incomeText`/`expensesText` are computed but unused. |
| web-close    | `worktree-wf_08a42679-d17-1`                              | W1 and W2 committed (`5bff511`, `52b2fbb`): the close steps, the summary, Home's banner and hero buttons, Plan on a closed month. **W3 (`e2e/close.spec.ts`) not done.** Not reviewed.                                                                                                                                              |
| web-ahead    | `worktree-wf_08a42679-d17-2`                              | WA1–WA3 committed (`181a394`, `6d977f0`, `3a3a71a`): coming months, the year grid, the reports. A `wip:` commit (`2c8532e`) holds an edit to `e2e/plan.spec.ts`. **WA4 (its E2E specs) not done.** Not reviewed.                                                                                                                    |
| mobile-close | `worktree-wf_08a42679-d17-3`                              | `8423f9f`: the 5b data fixes (close waits for every queued op; one id per skip override). `747d0bc`: the close model, Home's banner and hero buttons, Plan's closed months. A `wip:` commit (`310c2d8`) holds `CloseScreen.tsx`, `CloseParts.tsx` and model edits. **MC1's screen unfinished, MC3 partial.** Not reviewed.          |

**To resume (next session, once the quota resets):** a new `pocket-wave` run for web-close, web-ahead and mobile-close. Each lane's note names its branch above as the branch to continue from, in place of `p5/<lane>` (the workflow's fix-round path does the same). Its tasks are the remaining ones: W3 for web-close; WA4 for web-ahead (check the `wip:` commit first); finish MC1, then MC2 and MC3 for mobile-close. Then review and fix as usual. Don't use `resumeFromRunId`: it would replay cached agents and start the failed ones from scratch in fresh worktrees, losing the commits above. Remove the five `wf_08a42679-d17-*` worktrees once their branches are merged.

**Owner round plan-week review** (between waves, done 10 December): `7e4ef40` and `c4aa240` meet their plan sections; no important finding. Nits for Phase 7:

- Android's _Jour_ has no error slot for a `weekDay` 400 (the app can't send one today).
- The web keeps the day in its form after leaving weekly, where Android clears it.
- The web _Jour_ (and _Fréquence_) select isn't read-only while saving.

**CI on `53df8d2`:** mobile typecheck ✓, mobile tests 1386 ✓, `pnpm lint` ✓. The rest of the tree is unchanged since `4c36ec2` (wave 5b's CI).

### Outcome of wave 5c (11 December)

The owner lifted the budget limit. The three stopped lanes were resumed from their saved branches: `p5/<lane>` fast-forwarded onto them, then `pocket-wave` run `wf_fc4a51c2-f5d` (old script; `workflow-economy` was merged after it, `f22d54b`).

- **web-close** (merged `ba593ad`, no fix round): W1–W2 reviewed and completed (`1cedd69`):
  - compact web uses the Android steps (_Étape n sur N_, _Continuer_, back arrow, focus to the step's heading); the compact table drops _Différence_ under each line;
  - a reclose with _Garder pour décembre_ after an earlier close's done transfer showed the whole leftover as kept; it now shows only the kept difference;
  - the summary's overflow tooltip no longer widens the page at 375.
  - W3: `e2e/close.spec.ts` with axe (summary, reopen, close with _Déjà mis dans la poche Voyage : 126,40 €_, reopen and close again with _Garder pour décembre_, the 12 € late change), in a `close` project after `home`. 28 screenshots in the session scratchpad (`web-close-shots/`).
- **web-ahead** (merged `15d8d38`, one fix round): the year grid ran past 12 months ahead and a row first seen in a later year put its cells under the wrong months; `mergeYears` now cuts at current + 12 and lines cells up by month. WA4: `ahead.spec.ts` and `reports.spec.ts` on the seed figures with axe, in a `seed-figures` project that runs first. The wip edit to `plan.spec.ts` was kept (its "unbuilt destination" check moved from /reports, now built, to /settings). 20 screenshots in `/private/tmp/pocket-shots/p5-web-ahead/`.
- **mobile-close** (merged `9b592fd`, two fix rounds, the second outside the workflow): the close route, its steps, summary and states (`1f1f522`…`0cd1030`); every CloseScreen state tested through `close-actions.ts`; rows press; the summary says what was chosen. Second round (`9deeab0`, `8393c1e`): step 2 shows _[n] opérations pas encore envoyées seront comptées à l’envoi._ and _Clôturer_ waits for the queue (queued and failed ops); the post-close pause leaves once; a reclose that moved nothing reads _Déjà mis dans la poche_. D2 parity: the web route test shows `GET ahead` equals `comingMonths(buildMonthInput(...))`, and the mobile test shows the phone computes that same expression (the route can't run under mobile's vitest).
- **MC4 on emulator-5554** (seed pinned to 10 December): the _Jour_ select at 360 dp, 100 % and 200 %; novembre −132,00 € with _Déjà mis dans la poche Voyage : 126,40 €_; airplane mode gives _Disponible en ligne_; closed with _Garder pour décembre_ (server carry −25840); a 5 € expense queued offline into novembre showed _Modifié après clôture : −5 €_ and, after sync, the server's lateChange carry −500 and décembre's leftToSpend 62425 equal the phone's; reopen offline refused, octobre's reopen gives _Rouvre d’abord novembre._; Plan's _À venir_ shows janvier–décembre 2027 with its chips. 28 screenshots in the session scratchpad (`mc4-*.png`).

Merge conflicts (web-close × web-ahead): `playwright.config.ts` (both projects kept: `seed-figures` → `home` → `close`), `hero-card.tsx` and `home-screen.tsx` (both buttons: _Clôturer_ / _Voir la clôture_ and _Voir les mois à venir_).

**CI on the merges:** after `15d8d38`: lint ✓, typecheck ✓, web 1361 ✓, E2E both passes ✓ (47 and 58). After `f22d54b`: lint ✓, typecheck ✓, shared 924 + 6 todo ✓, mobile 1460 ✓.

**Nits for Phase 7** (no fix this phase):

- web: the overflow labelled _Plus d’options_ (09-content: _Plus d’actions pour [nom]_); `remainingNotCounted` returns nothing for one item (09-content has no singular); `CLOSE_TEXT` labels should move into shared `CLOSE_COPY`; the override list on a closed month isn't read-only with _Clôturé_; `closedPlanView`'s `carriedIn` is always 0 (Plan's ctx has no carried); focus falls to `<body>` when the last due item leaves step 1 on compact; step 1's note sits above _Continuer_ on compact; a netted negative `alreadySent` (an earlier cover) reads _Déjà mis dans la poche X : −150 €_.
- web-ahead: the year grid's `onlyBeyond` drop rule has no test.
- mobile: a partial cover's summary shows only the cover wording; the shared `closedMonthStatus` has the reclose-cover wording issue (mobile no longer uses it).
- mobile-ahead: ahead.md's motion isn't built; `incomeText`/`expensesText` unused.
- plan-week (owner round): Android's _Jour_ has no error slot; the web keeps the day after leaving weekly; the web _Jour_/_Fréquence_ selects aren't read-only while saving.

**Questions for the owner:**

1. _Modifié après clôture_ should filter Activity to _Ajoutée après clôture_ (month-close.md); Activity has no such filter. Phase 6 or Phase 7?
2. With a **failed** op (not just queued), _Clôturer_ stays disabled until _Réessayer_ in the sync sheet. Should the close screen point to it?

## Wave 5d: every finding left (11 December)

The owner, after the gate's screenshots: "Fix every findings, make decision and aim for full close of phase 5". So nothing found in waves 5a–5c or at the gate goes to Phase 7: wave 5d fixes it, then the gate runs again and the phase ships.

**Decisions taken by the orchestrator** (the owner delegated them):

1. **_Modifié après clôture_ filters Activity now** (not Phase 6 or 7), on web and Android. The filter is _Ajoutée après clôture_: the closed month's operations created or edited after its `closedAt`. A deleted one can't be listed; the figure still counts it. A link (`?month=…&afterClose=1` on the web) that the summary's line, the month switcher's line and Home's line open. It shows as a set chip and in the filter summary row like the other filters.
2. **A failed op during the close:** step 2's note and the waiting _Clôturer_ stay. When one of the waiting ops has failed, the note adds a _Réessayer_ text button that retries them (the sync sheet's action), so the close never waits on something the user can't see.
3. **Report 2 on a closed month** reads the close's snapshot (per-line `actual` with the hors-plan total), like report 1, not live rows. Live rows are still read for open months. On the seed, novembre then reads _2 106,43 € sur 1 663,48 € prévus_. This replaces wave 5b's decision "reports/groups reads closed months from live rows". The owner confirmed it on 11 December ("Keep the fix"), over an earlier "Leave it" given before wave 5d.
4. **Step 3's pot figure** follows month-close.md: the pot's **balance** after the move (Android's figure), on both platforms (gate fix, before wave 5d).
5. **After closing**, both platforms follow month-close.md § Flow: the screen returns to where it was opened (Home in most cases), with the close banner gone. Each lane checks its platform does exactly that; the gate saw the web land on décembre and Android on novembre, so at least one of them doesn't.
6. **A line with no spending in the close** reads _0,00 €_ with _Rien dépensé_ under it, as month-close.md draws it (step 2's Coiffeur row), on both platforms; the platform that shows _–_ or misses _Rien dépensé_ changes.
7. **Close labels move into `@pocket/shared`**: one `CLOSE_COPY` that web and Android both read. 09-content gains the singular _Le dernier élément restant ne sera pas compté._

### Lane close-web-fix (wave 5d)

Web close, Plan and Activity: the overflow's label (_Plus d’actions pour [mois]_); `remainingNotCounted` for one item (decision 7, with the shared `CLOSE_COPY`); on a closed month, the overrides list is read-only with _Clôturé_; `closedPlanView` gets the carried amounts (_dont 30 € reportés de novembre_); focus moves to the next step's heading when the last due item leaves step 1, and back to the trigger after a reopen; step 1's note goes under _Continuer_ on compact; a negative netted `alreadySent` reads _Déjà couvert par la poche X : 150 €_ (add the wording to 09-content); the selected leftover choice card in dark mode uses the palette; the pot select's value text is centred (the shared web `Select`); decision 1 on the web (filter, chip, summary row, the three links); the plan-week nits (the day cleared when leaving weekly; _Jour_ and _Fréquence_ read-only while saving). E2E for decision 1, axe at 375 and 1280.

### Lane ahead-web-fix (wave 5d)

Web ahead and reports: decision 3 (`getGroupsReport` on a closed month from the snapshot, with a route test on the seed's novembre); the year grid's `onlyBeyond` rule gets its test; a group with a single line shows as its own row in the year grid (not indented under the group above), per ahead.md; reports E2E on novembre for report 2. At 600 px the reports page scrolls 9 px sideways: report 2's month switcher's hidden _Mois suivant_ tooltip; fix it and check the whole page width at 600.

### Lane mobile-fix (wave 5d)

Android: decision 1 (Activity's filter, its chip, the summary's line opens it); decision 2 (_Réessayer_ in step 2's note); decision 5; decision 6; decision 7 (read the shared `CLOSE_COPY`); the leftover choice as outlined cards with the pot select inside the card (month-close.md step 3); a partial cover's summary names the cover and what was carried; the shared `closedMonthStatus` fixed for reclose covers (or removed if nothing uses it); ahead.md's motion (bars grow in a 20 ms stagger, the shared axis X between _Lignes_ and _À venir_, reduced motion respected); `incomeText` / `expensesText` used by the row, or dropped; the plan-week nit (an error slot under _Jour_). Emulator check of each under the lock.

### Outcome of wave 5d (11 December)

`pocket-wave` run `wf_847e73e4-a6a`, the first on the new script (`workflow-economy`, merged `f22d54b`). Both agent types loaded; all 10 agents returned structured reports, starting at 10–14k tokens. `wave-cost.py`: **total: weighted 12.00M (cache read 86.93M, cache write 1.28M, output 0.34M), 10 agents** (implement 10.66M, review 0.86M, fix 0.27M, re-review 0.21M).

Before the wave, the gate fixes (`e63fc9e`): report 1 at compact is one row per month (reports.md), so nothing scrolls and axe passes at 375 and 600; step 3's pot line is the pot's balance after the move on both apps, through the shared `potAfterMoveText`.

- **close-web-fix** (merged `2cc477d`): decisions 1, 6 and 7 on the web: Activity's _Ajoutée après clôture_ filter (`afterClose`, rows created or edited after `closedAt`, deleted ones left out) with its chip, summary row and the three links (summary, month switcher, Home's hero as an on-brand text button); _0,00 €_ with _Rien dépensé_; the shared `CLOSE_COPY` (keys added, none renamed) with the singular _Le dernier élément restant ne sera pas compté._; and every web nit of wave 5c and the gate.
- **ahead-web-fix** (merged `43d8231`): decision 3 (report 2 on a closed month from its snapshot; on the seed, novembre reads _2 106,43 € sur 1 663,48 € prévus_), the year grid's single-line groups as their own rows, the `onlyBeyond` test, the reports page at 600 px.
- **mobile-fix** (merged `309da74`): decisions 1, 2, 5, 6; the leftover choice as outlined cards with the pot select inside; a partial cover's summary; `closedMonthStatus` removed (unused); ahead.md's motion; the _Jour_ error slot; checked on the emulator except what needs motion or a failed op.
- **Last fix round, outside the workflow** (reviewers' remaining nits; owner: "fix every finding"):
  - web (`2db3d01`, `413db2b`): close focus moves scoped to the URL (`?reopened=1`, read once); the close replaces its history entry and returns only to app screens; tests for a closed Plan's carried amounts, the read-only selects while saving, report 2's pot cover; **report 1 and report 2 count a closed month's late changes row by row** through the shared `lateChangeRows`, so a late income no longer lowers _Dépenses_ or _Hors plan_ and the two reports agree; Home's banner keeps its room from the server render (the page jumped 96 px at hydration, which made a click on the hero miss: the cause of a flaky `home.spec` and `close.spec`).
  - Android (`04f4eef`): the close reads the shared `CLOSE_COPY`; the coming month bars morph to a changed plan; back to _Lignes_ plays only the slide; step 2's _Réessayer_ is the sync sheet's (shared `retryPending`, busy state); the pot select expands inside its card; TalkBack's hint on _Modifié après clôture_ (added to 09-content, `b9a6f33`); the filter lists a row an unsent edit moved out of the closed month.

**Decisions and limits recorded:**

- Decision 3 kept on the owner's word (`94cb7d6`).
- **An operation moved out of a closed month** stays in _Ajoutée après clôture_ only until its edit syncs: the server keeps no record that it left (the close stores figures, not operation ids; a lateChange entry has no operation). Listing it for good needs a per-operation late-change log on the server, or the close's operation ids. **Carried to Phase 6** (data), with the roadmap.

**CI on the lanes:** each lane's `check.sh` green (web+shared 2331, mobile+shared 2425, all three 3838 at `8867f34`) and the close, reports, plan and home E2E specs green.

### Gate (11 December)

- **First pass** on `43ae373` (pass with nits): the close end to end on web and Android, figures equal to the cent, airplane mode, a queued op, the 12 € late change carried. Its findings (reports at 375, step 3's pot figure, report 2 on a closed month, and nits) went to the gate fixes and wave 5d.
- **Second pass** on `413db2b` (every functional check passes): wave 5d's decisions on both platforms, a failed op's _Réessayer_ on the device, reports 1 and 2 agreeing on novembre. Its nine findings were fixed (`ab83f14`, `4ac0e47`, `552702e`): the _À venir_ bars grow once measured and Plan gets pull to refresh (system-components § Pull to refresh); a close's first step registers no entering animation and its Back listener only while focused; the after-close list is pushed over the summary (`/after-close/[month]`), so Back returns to it; a reopen refused for unsent ops has its own words with _Réessayer_; a select's menu is as wide as its field; _rien dépensé_; Home's footer can't shift at 375 (CLS 0); the year grid's year label is sticky. Not reproduced on the device, fixed from the code: the blank step 1 and the Back loop after a reopen in place.
- **Merged before the ship:** `main` (quick add, shipped this morning, `2c93be6`) and, on the owner's word ("Yes merge, clean and aim for full shipping"), `e2e/faster` (`8ca4a04`): `pnpm e2e` ≈ 1:50 instead of ≈ 7:30, `pnpm verify --docker` ≈ 2 min instead of ≈ 9.
- **Final `pnpm verify --docker`** on `670cf0f` in a clean worktree: all checks passed in 127 s (112 E2E, the unit suites, the Android bundle, Docker images and migrations). It caught three things first, fixed: a test file differing from `Refreshable.tsx` only by case, a plain space before a colon in the reopen refusal, and Home's CLS test matching three navigations.

### Shipped (11 December, on the owner's word: "Yes merge, clean and aim for full shipping")

**Merged:** `phase-5` pushed to origin; `main` fast-forwarded to `670cf0f` and pushed.

**Deployed** (11 December, 12:39 Paris):

- **Before:** production ran `41a7add` (quick add). `.env.production` sets neither `POCKET_E2E` nor `POCKET_TODAY` (checked by name), so the date pin and `/kit` stay off. A standalone backup first (`pocket-20261211-113833.sql.gz`): 14 transactions, 10 lines, 3 accounts, 1 pot, 0 pending transfers, 0 month closes, 0 carried entries, 20 `sync_ops`, 6 migrations.
- **Deploy of `670cf0f`:** `deploy/deploy.sh` (its own backup `pocket-20261211-113944.sql.gz`), migration `0006_close_effects_and_late_change_key`, web container healthy; `/api/health` reports `670cf0f`.
- **After:** 7 migrations; `month_closes.effects` exists with its default; `carried_entries_late_change_key` exists; row counts unchanged. `/`, `/plan`, `/activity`, `/accounts`, `/ahead`, `/ahead/year`, `/reports`, `/close/2026-11`, `/api/bootstrap`, `/api/ahead`, `/api/reports/monthly`, `/api/reports/groups?month=2026-12` answer 200; `GET /api/months/2026-12/close` answers _Décembre se termine le 4 janvier._ (409, right); novembre's close and report 2 answer 404 because the owner's plan starts in décembre. No error in the web logs.

**APK:** built from `670cf0f` by `deploy/publish-apk.sh` in a clean worktree with no `apps/mobile/.env` (46 MB), published at `https://pocket.matthieu-mnz.fr/pocket.apk` (200, `application/vnd.android.package-archive`); the served file's SHA-256 matches the build (`df3e2187ef43d07a…`).

**Still open, on the roadmap:**

- **The owner's gate:** closing a real month on the phone. The owner's first month in production is décembre, which ends on 4 janvier 2027: the gate waits for it (Decisions, The owner's gate).
- **The Phase 4 loans check:** production still has no loan account; it waits for the owner's real loans.
- **To Phase 6:** an operation moved out of a closed month stays in _Ajoutée après clôture_ only until its edit syncs (needs a server-side late-change log or the close's operation ids).
- **Unchanged:** the five Dependabot alerts have no fix that fits (K3); the six Expo patch updates wait for the owner's word; the font-size-after-display-size relaunch goes to Phase 7.

**Cleaned up:** every lane (`lane.sh rm`, databases dropped), every workflow, agent, gate and ship worktree of waves 5a–5d and the gates. Lane branches stay locally.

## Orchestrator, after wave 5c

Merge (web-close before web-ahead), fix what the reviewers left (one worktree each, test first), `pnpm verify --docker` in a clean worktree, the gate checks (emulator and web screenshots by a subagent that returns a verdict), _Outcome of wave 5c_ and _Gate_ sections. Show the screenshots to the owner and ask before pushing `phase-5`, merging into `main`, deploying (a backup first: migration `0006` adds a column with a default and an index) and publishing the APK. After the ship: check production (health, the routes, row counts unchanged, `effects` present), write _Shipped_, add the roadmap's **Shipped** line, then the owner's real close on the phone (the roadmap's gate) and the loans check.

## Deferred checks (run tomorrow)

Budget mode on 10 December (the owner's instruction, until the quota resets): this kick-off wrote docs only and ran no CI. To run once the quota resets, before or with wave K:

1. **Reads skipped at kick-off** (the lanes read them anyway; the orchestrator should before wave K): patterns.md § Month close; home.md § Banners and the hero on past, closed and future months; plan.md on closed months; accounts.md _Voir la projection_; 03-features § Looking ahead and § Reports; 08-data-viz; the full Decisions and Outcomes of Phases 0–3 (only grepped for Phase 5 items here). Check that nothing there contradicts this plan's Decisions.
2. **The fixture's novembre** against month-close.md's example before Task K2: that the seed's transactions really give 156,40 € on 4 déc. and Cadeaux 90 of 120 (assumed here from the design, not computed).
3. **The owner round's emulator check** (carried): the _Jour_ select at 360 dp, 100 % and 200 % (in MC4).
4. **The owner round's wave B review** of the plan-week lanes (carried), planned between 5b and 5c above.
5. **Wave K ran only typecheck, lint and the shared and db tests.** Before wave 5a: `pnpm verify` on `phase-5` (web 1227 and mobile 1342 unit tests, both Playwright runs, the Android bundle), since `monthCloseSchema` gained `effects` and the seed's juillet–octobre snapshots changed shape (any web or mobile test that reads those closes' `spending` or `lines`).
6. **Before the ship:** `pnpm verify --docker` (migration `0006` on a throwaway Postgres with production-like data: the column default fills existing closes).
