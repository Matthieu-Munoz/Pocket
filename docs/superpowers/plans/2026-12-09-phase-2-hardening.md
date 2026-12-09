# Phase 2 hardening (wave 2c) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** close every bug and gap the 9 December audit of Phases 0 to 2 found, before Phase 3 builds on them. Phase 2 is in production (`c3e0b33`); several findings lose or misstate money (a wiped offline queue, a sync batch that never drains, a web page left unclickable after Add). Nothing here adds a feature: each task makes shipped behaviour match the spec, the design and the plans that already describe it.

**Architecture:** unchanged. The fixes stay inside the files each lane owns. The contract changes they need were landed by the orchestrator first (commit `9b1b2f2`, see Decisions), so the lanes run in parallel without touching `packages/shared/src/{domain,api}`.

**Spec:** the same as Phase 2 ([phase 2 plan](2026-12-08-phase-2-logging.md)), plus [02-concepts.md § Budget month](../../spec/02-concepts.md) for the start-day change.

**Source:** six audits run on `main` at `16f8369` (shared and db, web server, web client, mobile data, mobile UI, plans and tooling), each finding confirmed with a temporary test or a browser repro. Findings are cited by lane below; the audit notes are not committed.

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 2 plan's constraints](2026-12-08-phase-2-logging.md#global-constraints). In particular:

- **Test first.** Every bug below gets a failing test that reproduces the audit's case before the fix. A fix without a test that failed first is not done.
- Integer cents; UI copy only from 09-content; tokens only; no red near money; Europe/Paris civil dates.
- Do not edit `package.json` or `pnpm-lock.yaml`, `packages/db/src/schema.ts`, `packages/db/drizzle/`, `packages/shared/src/domain/` or `packages/shared/src/api/`. A change there is a contract change request in your report.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, your package's tests. Web lanes that touch E2E run the specs they touched.
- Mobile: the emulator lock from the Phase 2 plan applies (`mkdir /private/tmp/pocket-emulator.lock`).

## Review Focus

1. **Nothing the phone queued is ever lost or wedged.** A corrupt or unreadable stored queue, an op the server can't apply, a 5xx, a delete behind a rejected create, a network that never "validates". Tests: H-data D1–D4, H-server S1.
2. **A batch can't land out of order or half-applied.** Two batches at once, a batch resent after a timeout while the first still runs. Tests: H-server S1.
3. **The current budget month never moves.** A second start-day change during a transition month keeps the open month's dates. Test: H-engine E1.
4. **What the web shows is what the server has.** Add leaves the page usable; a search with page 2 loaded matches its summary after a refresh. Tests: H-web W1, W2 (E2E).
5. **A row is where its month is.** A transaction counting for next month is in the phone's cache and in that month's Activity list. Tests: H-server S8, H-mobile-ui U1.

## Waves

| Wave | Lanes (parallel)                                      | Starts after                                     |
| ---- | ----------------------------------------------------- | ------------------------------------------------ |
| 2c   | H-engine, H-server, H-web, H-data, H-mobile-ui, H-ops | this plan and commit `9b1b2f2` on `p2/hardening` |

Lane branches `p2/hd-<lane>` are cut from `p2/hardening`; the orchestrator merges them back into `p2/hardening`, runs `pnpm verify`, and the owner decides when it goes to `main` and production.

## Decisions taken for this wave (orchestrator)

- **Contract changes, landed first (`9b1b2f2`).** Free text refuses U+0000 (`hasNoNul`, a 400 `La requête est invalide.`); `sortOrderSchema` is capped at 2 147 483 647; `transactionSchema` (a stored row) no longer runs the write rules, so a foreign key set to null later can't make a bootstrap fail to parse, and the rules stay on `transactionUpsertSchema`; new `CONFLICT_MESSAGES.setupNotStarted` _Choisis d’abord le jour de début du mois_ (09-content § Errors).
- **Sync runs one batch at a time, each op on its own savepoint.** `runSync` opens one DB transaction, takes `pg_advisory_xact_lock` on a fixed key, then runs each op in a savepoint with its ledger row. An op that throws anything is answered on its own: Postgres classes 22 and 23 (bad data, a constraint: 23505 on the automatic-occurrence index, 23503, 23514) as `rejected` with code `conflict` or `invalid` and recorded; anything else (40P01, a lost connection) as `rejected` `invalid` _without_ a ledger row, so a resend retries it. The rest of the batch goes on. A batch holds at most **100 ops** (`SYNC_BATCH_MAX`, 400 above); the phone sends at most 100 per request.
- **A 5xx is not "offline".** The phone shows _Synchronisation…_ while it backs off after a 5xx (5 s, 30 s, 2 min); after the third consecutive 5xx the ops in that batch become failed (_[n] opérations n’ont pas pu être envoyées._, _Réessayer_), patterns.md § Sync failed after retries. Network errors keep today's behaviour.
- **Online means connected.** The phone sends when `isConnected` is true; whether the server answers decides the rest. `isInternetReachable` is not consulted (Android's "validated" flag is false on many working VPNs and private-DNS setups).
- **Before setup's start day** (no `month_start_rules`): writes that need a budget month answer 409 `conflict` `setupNotStarted`; `GET bootstrap` answers a normal bundle with `months: []` and no transactions, and the phone treats an empty `months` as "nothing to show yet" (no crash, no figures).
- **Bootstrap carries next month too.** Besides the 13 cached months it sends every transaction whose `counts_for` is after the current budget month (they can only be a few days old: no future dates). The phone's Activity lists a future month from those rows and shows the empty future state only when there are none.
- **A second start-day change during a transition month** keeps the pending rule at `current + 1` and puts the new one at `current + 2` (02-concepts § Budget month: "the current month keeps its dates"). The Phase 0 plan's Task 2 wording is superseded.
- **Pots and accounts agree.** A write whose `potId` / `toPotId` / `paidFromPotId` names a pot outside its account (`accountId` / `toAccountId`) is a 400 `invalid`. The default account can't be a loan (`PATCH settings`, `PATCH accounts/[id]` making the default a loan), and an account with transactions can't change between `loan` and another kind: 409 `conflict` with `ERROR_MESSAGES.invalid`'s text until 09-content has a sentence for it.
- **Correct balance on a future-dated account** (`startingDate` after today) dates the adjustment on `startingDate`, so it counts. The _Vérifié le_ note stays in Phase 4 (web-accounts, it needs a column).
- **Ledger pruning.** `sync_ops` rows older than 90 days are deleted with the 30-day purge at `GET bootstrap`.
- **Exact recency ties.** `likelyLines` sums recency weights as `bigint` over the common denominator lcm(7…36) = 144 403 552 893 600, so equal fractions tie and plan order decides, on both apps.
- **Instalments.** `instalmentSchedule(total, count)` throws `RangeError` when the ceil rule can't give `count` payments above 0 (`ceil(total ÷ count) × (count − 1) ≥ total`); Phase 4's instalment route refuses those with a 400. `plannedAmount` taking the last payment's remainder is Phase 4 (engine-pots), noted in its card.
- **No usable account in Add.** Both apps fall back to the first open non-loan account when the default is archived, a loan or null, and always show the _Compte_ chip. With no open non-loan account at all, Add keeps today's behaviour (setup creates one; Android setup is Phase 3).
- **Moved to later phases** (H-ops writes them into the roadmap's cards): the _Vérifié le_ note and the instalment remainder (Phase 4); line progress in Activity and _Reste à dépenser aujourd’hui_ on setup step 6 (Phase 3, web-home and mobile-home); `due.*` sync kinds (Phase 3 api-month) and `transfer.done` (Phase 4 api-pots); Plan's closed months from snapshots (Phase 5); the _Modifiée ailleurs_ note and inline editing in the web detail pane (post-v1 backlog); mobile token literals, the select menu width, the Add icon in the arc and `Screen`'s scroll props (Phase 7 polish).

---

## Lane H-engine

**Owns:** `packages/shared/src/engine/**`, `packages/shared/src/format/**`, `packages/shared/src/money.ts` and their tests.

**Reads:** 02-concepts § Budget month, § Transaction (counts-for); Phase 0 plan Task 2; Phase 2 plan Task L2, L3 and "Decisions after wave 2a".

### Task E1: start-day change during a transition month

- [ ] Failing tests in `calendar.test.ts`: (a) rules `[{2026-01, 5}]`, `changeStartDay(…, "2026-01-10", 1)`, then `changeStartDay(…, "2026-02-10", 15)` → février still runs 2026-02-05 → 2026-02-28; (b) rules `[{2026-01, 1}]`, change to 28 on 2026-01-10, then to 15 on 2026-03-10 → février still runs 2026-02-01 → 2026-03-27 and `budgetMonthOf("2026-03-10")` stays `2026-02`. Implement per Decisions (`kept = fromMonth <= addMonths(current, 1)`, new rule at `current + 2` when a pending rule sits at `current + 1`). Commit.

### Task E2: counts-for across a transition, and archived lines

- [ ] Failing tests in `balances.test.ts`: rules `[{2026-01, 5}, {2026-03, 1}]`, a bill due on the 3rd, paid 2026-02-26 → counts for `2026-02` (its own occurrence, clamped to 02-28, is still ahead); a line archived this month, paid within 7 days of next month's due date → counts for the date's own month. Fix `countsForMonth`: keep the date's month when its own occurrence's due date is on or after the date, and never move to a month where the line isn't planned. Commit.

### Task E3: exact recency ties

- [ ] Failing test in `logging.test.ts`: refund mode, today 2026-12-31, Courses used 5 and 29 days ago (7/12 + 7/36 = 7/9) and Carburant used 2 days ago (7/9) → Courses first (plan order). Implement per Decisions. Commit.

### Task E4: search folds decomposed accents

- [ ] Failing test in `format/search.test.ts`: `searchKey("vétérinaire")` equals `searchKey("vétérinaire")` and matches `veterinaire`. `normalize("NFC")` first. Commit.

### Task E5: instalments and the money module cycle

- [ ] Failing test: `instalmentSchedule(9, 4)` throws `RangeError`; `instalmentSchedule(89999, 4)` unchanged. Implement per Decisions.
- [ ] Break the import cycle `format/money.ts ↔ money.ts` (graphify § Import Cycles): one module owns the helpers, the other re-exports; no behaviour change, the existing money tests stay green. Commit `fix(shared): start-day transition, counts-for, exact ties, NFC search, instalment guard`.

### Task E6: pin the time zone edges

- [ ] Tests for `todayIn("Europe/Paris", …)` at the DST changes (2026-03-29 01:59/02:00 UTC+1→+2, 2026-10-25) and at New Year (`2026-12-31T23:30:00Z` → `2027-01-01`). Commit.

---

## Lane H-server

**Owns:** `apps/web/src/server/**`, `apps/web/src/app/api/**` and their tests.

**Reads:** Phase 2 plan lanes api-transactions and api-sync, Review Focus 1, 2, 5; patterns.md § Offline and sync, § Retries; accounts.md § Correct balance; this plan's Decisions.

### Task S1: one bad op never fails the batch

- [ ] Failing tests in `services/sync.test.ts`: (a) `[ok upsert, a restore that hits Postgres 23505 (a soft-deleted automatic entry while a live one exists for the same line and month; insert both rows directly), ok upsert]` → results `ok, rejected(conflict), ok`, the third row written, the ledger has the first and second; (b) an op whose service throws a plain `Error` → `rejected invalid`, no ledger row, the next op applied, a resend applies it once the cause is gone; (c) two batches sent at once with the same ops → one row each and identical results (serialized by the lock); (d) 101 ops → 400. Implement per Decisions (batch transaction, advisory lock, savepoint per op, `SYNC_BATCH_MAX`). The route keeps answering 200 with per-op results. Commit.

### Task S2: crafted input answers 400, not 500

- [ ] Failing route tests: a cursor whose id isn't a UUID or whose date is `2026-13-45` → 400 (validate `decodeCursor`'s parts with `idSchema` / `isoDateSchema`); `q` with U+0000 → 400; `POST groups {sortOrder: 2147483648}` → 400 (the contract already refuses it: check the route answers 400). Commit.

### Task S3: tags never deadlock

- [ ] Failing test: two concurrent upserts with new tags `[A, B]` and `[B, A]` (20 runs) → both succeed, two tags. Insert the folded names in sorted order in one `insert … on conflict do nothing`. Commit.

### Task S4: before the start day

- [ ] Failing tests with no `month_start_rules`: `PUT transactions/:id`, `GET transactions?month=…`, `POST setup/before-pocket` → 409 `conflict` `setupNotStarted`; `GET bootstrap` → 200 with `months: []` and `transactions: []`. Commit.

### Task S5: restore and automatic entries

- [ ] Failing tests: restoring (REST and sync) or upserting a soft-deleted automatic entry while a live automatic entry exists for the same line and occurrence → 409 `conflict` (REST) / `rejected conflict` (sync), nothing written. Map the `transactions_automatic_occurrence_key` violation in the transactions service. Commit.

### Task S6: pots belong to their account; the default account is never a loan

- [ ] Failing tests per Decisions: a transfer from Compte courant with `potId: Voyage` → 400; an expense with `paidFromPotId` of a pot whose account isn't `accountId` → 400; `PATCH settings {defaultAccountId: <loan>}` → 400; `PATCH accounts/[default] {kind: "loan"}` → 409; `PATCH accounts/[id] {kind}` between loan and non-loan on an account with transactions → 409. Lines: `potId` must be a pot, `loanAccountId` a loan account (400). Commit.

### Task S7: correct balance on a future-dated account

- [ ] Failing test: Espèces with `startingDate` 2026-12-15, today 2026-12-10, `correct {balance: 12345}` → one adjustment dated 2026-12-15, `GET accounts` shows 123,45 €; the same call again answers `transaction: null`. Commit.

### Task S8: bootstrap carries next month, prunes the ledger, purges in its snapshot

- [ ] Failing tests: a transaction dated today with `countsFor` = next month is in `transactions`; `sync_ops` rows older than 90 days are gone after `GET bootstrap`, newer ones kept; purging a soft-deleted expense removes its `transaction_tags` and nulls `pending_transfers.source_transaction_id` (FK rules). Move the purge and `ensureSettings` into the same DB transaction as the reads (read-write, repeatable read). Commit.

### Task S9: search folds what the client folds

- [ ] Failing tests in `transactions-list.test.ts`: `q` with NFD accents finds _Vétérinaire_; `q` = `%` and `_` match literally; accent folding on line, group, account and pot names; `œ` folds to `oe`. Apply `normalize(…, NFC)` in `folded()`. Commit `fix(web): sync never wedges, crafted input is a 400, pots match accounts, bootstrap carries next month`.

### Task S10: small gaps

- [ ] `GET health` uses `serviceRoute` like every route (roadmap §2.4). A delete then restore keeps `clientOpId` (test: a row written by sync comes back byte-identical). Commit.

---

## Lane H-web

**Owns:** `apps/web/src/app/**` except `app/api/**`, `apps/web/src/ui/**`, `apps/web/e2e/**`.

**Reads:** add.md (Routes, Edit mode), activity.md (Search, Data), patterns.md § Leaving unsaved changes, § Saving states, § Web: online only; `apps/web/AGENTS.md` and `node_modules/next/dist/docs/app/guides/preserving-ui-state.md` § Dialog.

### Task W1: Add never leaves the page blocked

- [ ] Failing E2E (`e2e/add.spec.ts`): 375 px, `/add` loaded directly with no referrer, type 4, ✓ → Plan renders, a Plan button takes focus and a click, and the _Dépense enregistrée_ snackbar's _Annuler_ works; the same after _Fermer_ → _Abandonner_. Fix `AddDialog` per the Next guide: close the `<dialog>` in a layout-effect cleanup and guard `onClose` so it doesn't leave twice. Commit.

### Task W2: Activity's extra pages follow a refresh

- [ ] Failing test (component or E2E): 60 matching rows, page 2 loaded, add a matching expense → 61 rows listed and the summary says 61; edit a row from page 2 → its new amount shows. Reset (or refetch) the pages loaded by `loadMore` whenever the server data changes. Commit.

### Task W3: nothing leaves while a save is in flight

- [ ] Failing E2E with a delayed PUT: during the save, _Fermer_, _Annuler_ and Escape do nothing (read-only per patterns § Saving states); after it the snackbar and its undo are there. This also closes the known "Escape during a save closes the dialog and loses _Annuler_". Commit.

### Task W4: smaller Add fixes

- [ ] Tests then fixes: `goBack` replaces when there is no history to go back to (a new tab); edit mode keeps `paidFromPotId` of the original; `/add?edit=<unknown>` answers HTTP 404 (call `notFound()` before the shell streams, as setup does); the `/add` page title is _Ajouter – Pocket_ (known follow-up); the default account falls back per Decisions and the _Compte_ choice is always shown. Commit.

### Task W5: offline and undo

- [ ] Tests then fixes: the override row's _Supprimer_ is disabled offline like _Changer pour un mois_; an undo after a later filter change keeps the current URL (known follow-up). Commit.

### Task W6: the gate's missing checks

- [ ] E2E: axe on the Activity detail pane (1280 px), the compact detail page and with a snackbar showing; the "≤ 3 interactions after typing the amount" count on the compact keypad path; a manual _Compte pour_ kept through an edit (Review Focus 3, end to end); editing a before-Pocket entry (amount and line only); undoing Add's snackbar while on Activity removes the row; Add and Activity write controls disabled offline with the banner. Screenshots of Add and Activity, compact and expanded, light and dark (`e2e/shots.spec.ts`), the Phase 2 gate's missing set. Commit `fix(web): Add closes cleanly, Activity pages follow refreshes, saves can't be abandoned midway`.

---

## Lane H-data

**Owns:** `apps/mobile/src/data/**` and its tests.

**Reads:** Phase 2 plan lane mobile-data, Decisions after wave 2a, Outcome of wave 2b; patterns.md § Offline and sync, § Retries, § Sync status; this plan's Decisions.

### Task D1: a stored queue is never wiped

- [ ] Failing tests (node:sqlite storage as in `storage.test.ts`): one stored op row is `'{'` → the other ops load, the bad row is kept aside (not deleted), a new op is appended, all good ops are still on disk; `loadQueue` rejecting once → no `saveQueue` runs until a load succeeds, then the new op and the loaded ones are all kept. `init()` rejecting surfaces as the failed sync state instead of every write failing silently. Commit.

### Task D2: 5xx, batches of 100, unsupported reasons

- [ ] Failing tests per Decisions: a 500 shows _Synchronisation…_ (not _Pas de connexion_) and backs off; the third consecutive 500 marks that batch's ops failed; 150 queued ops go in two requests (100 + 50); a rejected op whose `reason` is `unsupported` shows `ERROR_MESSAGES.invalid`, never the English word. Commit.

### Task D3: a delete behind a rejected create

- [ ] Failing test with a held fake server: create C sent and timed out → delete D queued → batch `[C, D]` answers `C rejected`, `D not_found` → C's failed op is dropped with D, the transaction stays deleted, nothing is left in the queue, the balance is unchanged. Commit.

### Task D4: online means connected

- [ ] Failing test: `isConnected: true, isInternetReachable: false` → the queue sends. Implement per Decisions. Commit.

### Task D5: the cache's shape and the refresh race

- [ ] Local schema version: `PRAGMA user_version`; a version bump migrates or rebuilds the cache (never the queue), tested with a fake older database. The cached bootstrap is parsed with `bootstrapResponseSchema` on load; a parse failure drops the cache (the next bootstrap refills it), never the queue. An empty `months` (before setup) renders nothing and doesn't throw.
- [ ] Failing test for the refresh race (audit B5): an op acknowledged while the bootstrap request is in flight, for a transaction counting outside the cached months → the balance counts it once. Commit `fix(mobile): the queue survives a bad row, 5xx isn't offline, deletes clean up rejected creates`.

---

## Lane H-mobile-ui

**Owns:** `apps/mobile/src/app/**`, `apps/mobile/src/ui/**`, `apps/mobile/plugins/**`, `apps/mobile/app.json`.

**Reads:** add.md, activity.md, plan.md (read-only Plan), patterns.md § Month navigation, § Undo, § Sync status, § Snackbars; 09-content line 5 (typography); this plan's Decisions.

### Task U1: a future month shows its rows

- [ ] Failing test: Activity on next month with one cached transaction counting for it → that row is listed (day grouping as usual); with none → the future empty state. Build the list from `monthTransactions` for every month. Commit.

### Task U2: edit only what Add can edit

- [ ] Failing tests: _Modifier_ and the tap-to-edit rows are hidden for an adjustment (Correct balance is Phase 4); a transaction from a month older than the cache opens Add with the fetched row (or edit is hidden if Add can't take it, decide by reading AddScreen). Deleting a fetched row from its transaction screen removes it from the month's list (shared hidden set, as the swipe does). Commit.

### Task U3: the account is always visible

- [ ] Failing `draft.test.ts` cases: default account archived, a loan, or null → the draft falls back to the first open non-loan account and the _Compte_ chip shows. A manual _Compte pour_ that a date change takes out of `countsForChoices` resets to the suggestion. `today` is read when saving, not when Add mounts (a save after midnight is dated the new day). Commit.

### Task U4: the sync sheet tells the truth

- [ ] Failing `sync-status.test.ts` cases: a queued delete is shown as a deletion (or left out of the rows, and the badge matches the rows: pick one, state it in the report); a queued delete of a fetched older-month row is counted the same way. The sheet stays open while a retry is sending. Open the sheet at full height like the filter sheets (known follow-up). Commit.

### Task U5: month navigation

- [ ] Move the month Activity and Plan share out of `ui/activity/session.ts` into a neutral module, and reset it to the current month after 30 minutes in the background (patterns.md § Month navigation; known follow-up). Test with a fake clock and `AppState`. Commit.

### Task U6: small fixes

- [ ] Each with a test where it can have one: `copy.ts` `discardTitle` uses U+202F before `?`; handle the rejections at `AddScreen.tsx` (undo's `deleteTransaction`), `TransactionScreen.tsx` and `SyncSheet.tsx` (`.finally` without a handler), `sheets.tsx` (`hide().then(onClose)` → close even if `hide` rejects) and the snackbar host's `.then` (known follow-up); a tag typed but not submitted is added when the options sheet is dismissed; the keypad's save key shows pressed with its check filling while saving (add.md § Interactions); the selected chip swapped into the last slot is re-measured (known follow-up); an edit whose original disappeared while Add was open is refused with `ERROR_MESSAGES.not_found` instead of saving a new transaction (known follow-up); the launcher shortcut on a warm start over Activity or Plan behaves like the cold start (add.md:20). Plan for a month older than the cache shows _Disponible en ligne_ instead of zero actuals until it fetches. Commit `fix(mobile): future months list their rows, Add always shows the account, the sync sheet and month navigation follow the design`.

### Task U7: emulator check

- [ ] In the lock: Activity on next month with a salary counting for it; Add with the default account archived; the sync sheet with a queued delete; screenshots light and dark to the scratchpad. Report the paths.

---

## Lane H-ops

**Owns:** `scripts/**`, `deploy/**`, `.claude/agents/**`, `.claude/workflows/**`, `README.md`, `turbo.json`, `docs/superpowers/plans/2026-12-08-*.md` and `docs/superpowers/phase-sessions.md`. Not this plan file.

**Reads:** roadmap (all), the Phase 0, 1, 2, rebrand and ds-repass plans, `deploy/README.md`, the memory note on the VPS (shared VPS, Cloudflare Tunnel, `pocket-vps`).

### Task O1: deploy can be undone

- [ ] `deploy/deploy.sh` runs `deploy/backup.sh` before migrating and stops if it fails; it tags the running image `pocket-web:previous` (and the migrate image) before building, and `deploy/README.md` gains a rollback section (retag `previous`, restart; restore the backup). `backup.sh` dumps with `--clean --if-exists` so the README's restore works on a live database. `bash -n` and `shellcheck` (if installed) on every script. Do not run them against production.

### Task O2: local CI catches what it missed

- [ ] `scripts/verify.sh`: a schema-drift step (`drizzle-kit generate` into a temp copy of `packages/db/drizzle`, fail if it writes a migration); `turbo.json` `test` without cache (`"cache": false`) so a re-run tests again. `--docker`: after building, run the migrate image against a throwaway Postgres and start the web image once against it, curl `/api/health`.
- [ ] `scripts/swarm/test-db.sh` and `lane.sh` wait with `pg_isready -h 127.0.0.1` (TCP, not the init socket); `test-db.sh up` tolerates a concurrent `up` (the container already exists or is starting); `testing.ts`'s default admin URL honours `TEST_DB_PORT` (contract-free: it's `packages/db/src/testing.ts`, owned by this lane for this one line). `lane.sh`: reserve the port in the lane's `.env` as soon as it's chosen (parallel `new`), say so when `rm` can't drop the database, and remove the half-made worktree when `new` fails.
- [ ] `deploy/publish-apk.sh` refuses a dirty tree or a HEAD that isn't the version `/api/health` reports; README's `build:apk` line says it needs a production `apps/mobile/.env`.

### Task O3: agents and the wave workflow

- [ ] `pocket-lane.md`: `packages/shared/src/ui/**` is orchestrator-owned too. `pocket-reviewer.md`: drop "missing auth check on a route" (no auth in v1). `pocket-wave.js`: when only the checks failed (no important finding), the fix prompt says which checks failed instead of an empty list.

### Task O4: the roadmap and the plans say what is true

- [ ] Roadmap: §1 and §2.1 lose the login wording (`auth API`, _Android logs in_, `secure token`) and §2.1 gains `packages/shared/src/ui/`, `brand.ts`, web `ui/{add,activity,plan}`, mobile `ui/{add,activity,sync,splash}`; §2.3 lists `startDayFor`; §2.4 shows `code?` in sync results and notes `GET health`; the Phase 1 cards drop `401`, login page and login E2E, mobile-kit's `login`/`auth.ts`/secure store; Phase 6 settings-archive drops _log out (with unsent ops dialog)_.
- [ ] Write every "Moved to later phases" item of this plan's Decisions into its card (Phase 3 web-home, mobile-home, api-month; Phase 4 engine-pots, api-pots, web-accounts; Phase 5 web-close-ahead; Phase 7 a new **polish** lane for the mobile literals and layout items), and add a **Backlog (after v1)** section for the _Modifiée ailleurs_ note and inline detail editing.
- [ ] Phase 0 plan: a banner under the title saying Task 7 (auth) and its gate item were removed by `0003_drop_auth` and the [Google accounts design](../specs/2026-12-08-google-accounts-design.md) replaces them; the same one-line note where Task 4 lists `sessions`/`loginAttempts`. Phase 2 plan: api-transactions' `auth/request.ts` struck. ds-repass: the helpers are exported from `@pocket/shared` (no `./ui` subpath); line 122's `apps/mobile/android/**` struck (CNG, see `apps/mobile/AGENTS.md`).
- [ ] Phase 1 and Phase 2 plans get the _Gate_ and _Shipped_ sections phase-sessions.md asks for, written from git history and the Outcome sections: what was checked, what is not recorded (Phase 1: the owner entering the real plan; Phase 2: the day of real logging), and the production commit. The rebrand plan gets a short _Outcome_ (what shipped; O6, the published design-system artifact, can't be checked from the repo).
- [ ] README: the current milestone (M2 shipped, M3 next), `docs/superpowers/` described as plans and specs, what `pnpm verify` runs (tokens, E2E, schema drift), `pnpm db:seed` in Develop, Expo Go vs a dev build (the shortcut, the French locale plugin and `pocket-contrast` need a dev build), and the backup step in Deploy. Commit `docs: plans, roadmap and README match the code after the phase 2 audit`.

### Task O5: production checks (read-only, over SSH)

- [ ] On `pocket-vps`, read only: the production Postgres `lc_collate` / `lc_ctype` (tags fold case with `lower()`: a `C` locale would keep _Été_ and _été_ apart), and whether `sync_ops` and soft-deleted transactions exist. Write the answers in the report; change nothing.

---

## Orchestrator, after the wave

Merge the six lanes into `p2/hardening`, run the full `pnpm verify` in a clean worktree, run the web screenshots and the emulator check (one at a time), write the _Outcome of wave 2c_ below, and ask the owner before merging into `main`, deploying and publishing the APK (a backup first; no migration in this wave).

## Outcome of wave 2c

Run on 9 December 2026 from the owner's request to audit phases 0 to 2, hunt bugs and close every gap. Integration branch `p2/hardening`, cut from `main` at `16f8369`; `main`'s brand mark retouch (`5d90f3a`) merged in as `ac1081e`.

**Before the lanes (orchestrator).** `dce6ce5` wires graphify into every session and lane (`.graphifyignore`, Claude Code hooks, a `graphify-out` symlink in each lane worktree, the `## graphify` rule in CLAUDE.md and both swarm agents). `9b1b2f2` hardens the contract: NUL refused in free text, `sortOrderSchema` capped at the int4 maximum, `transactionSchema` (a stored row) without write rules, `CONFLICT_MESSAGES.setupNotStarted`.

**Contract changes during the wave (orchestrator, on lane request).** `d3130d4`: `SYNC_BATCH_MAX = 100` in `@pocket/shared`, `syncRequestSchema` capped with it; `CONFLICT_MESSAGES.automaticEntryExists`, `accountKindLocked`, `defaultAccountLoan` with their 09-content rows. `424a107`: `DEVICE_MESSAGES.storage` (_Le téléphone n’a pas pu l’enregistrer. Réessaie._). `b45f943`: the counts-for boundary test on a clamped due date.

**Lanes.** Each lane implemented its tasks test first, was reviewed by `pocket-reviewer`, and fixed every important finding and most minor ones before its merge.

| Lane        | Merge                | What it closed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| H-engine    | `adc0535`            | `changeStartDay` during a transition month keeps the open month's dates; counts-for stays in its own month when the own due date is not past; exact BigInt recency ties; NFC before search folding; the `money.ts` import cycle; Paris DST and New Year pinned.                                                                                                                                                                                                                                                                                                                |
| H-ops       | `0463676`            | Deploy tags `:previous`, backs up (starting a stopped database, stopping on any failure, and on an unreadable project name) before it migrates; `--clean` dumps; a rollback order that works with a new foreign key (reproduced on postgres:18); schema-drift and docker smoke steps in `verify`; uncached tests; `test-db.sh`, `lane.sh` and `publish-apk.sh` guards; agents and wave workflow; roadmap and plans brought in line.                                                                                                                                            |
| H-data      | `966fb57`, `8bcb5b6` | A stored queue is never wiped (unreadable rows set aside in `ops_unreadable`, nothing saved before the queue is read); 5xx backoff then failure after three, only 5xx and unreadable answers count; batches of 100; a delete is never held behind a rejected create; online means connected; `PRAGMA user_version` migrations that never touch the queue nor lower the version; the cache validated on load; the refresh race; storage failures surfaced and retried offline (`retryStorage()`).                                                                               |
| H-server    | `7f81d39`            | Sync batch in one transaction behind an advisory lock (15 s bound) with a savepoint per op and per-op error mapping; `setupNotStarted` checked before row lookups and never recorded; cursor validation; tag inserts in sorted order; the automatic-occurrence unique as a 409; pot, account and loan agreement (one locked transaction); the correct-balance adjustment dated on a future `startingDate` and still editable; bootstrap with next-month rows, retrying 40001 and 40P01; `sync_ops` pruned after 90 days; NFC folding; `clientOpId` kept on delete and restore. |
| H-mobile-ui | `82bea6c`            | Future months list their rows; fetched older-month rows hidden on delete and not editable; the account falls back to the first open non-loan account; the sync sheet counts transactions, reads in full and opens a failed delete; storage trouble shown with _Réessayer_; the month resets after 30 min in the background; Add's today refreshed; TalkBack no longer reads info rows as disabled; the Android shortcut exits to Home. Emulator: Hermes has `BigInt` and `String.prototype.normalize`.                                                                         |
| H-web       | `961ea83`            | The compact direct `/add` no longer leaves an invisible modal over Plan; Activity's extra pages reload on content change only; nothing closes Add while it saves, and a stalled save times out after 15 s; Add leaves by history when there is one; `/add?edit=<unknown>` is a real 404 through `proxy.ts` (one shared pool, matcher limited to `?edit=`); undo after leaving Activity doesn't pull you back; the gate E2E checks.                                                                                                                                             |

**Production (read-only, H-ops O5).** Postgres 18.7, UTF8, `en_US.utf8` (libc), `lower('Été') = lower('été')`. Production runs `c3e0b33`; 4 migrations; backups from 8 Dec 22:01 and 9 Dec 03:15. One transaction (soft-deleted) and two `sync_ops` rows from 8 Dec 22:06 UTC, apparently a post-deploy test: left for the 30-day purge and the 90-day prune.

**Accepted, not fixed.**

- A phone offline for more than 90 days with an unacknowledged op re-applies it once its ledger row is pruned; a `tx.upsert` would then overwrite later web edits of that row.
- A sync batch's tag inserts and a concurrent web PUT can still deadlock; the loser answers 500, or its op is rejected unrecorded and a resend retries it (comment at the tag insert).
- Under the counts-for rule, a bill paid early just before a transition can count for the earlier month (février shows two payments, mars none); the counts-for month stays editable.
- The phone's balances don't reflect an edit or delete of a fetched out-of-cache row, so those rows are read-only on the phone.
- Plan on the phone shows _Disponible en ligne_ for a month outside the cache until Phase 3's month route.
- Rows set aside in `ops_unreadable` are counted (`status.unreadable`) but not shown: 09-content has no sentence for them yet.

**Gate.** `pnpm verify --docker` on `ac1081e`, 9 December 09:37 Paris: all checks passed. Install, tokens, schema drift (no changes), ignored and case-clash checks, Biome, typecheck; tests: tokens 44, shared 464 (3 skipped, 28 todo), db 24, mobile 609, web 787; web build; Playwright 39 passed; Metro bundle; both Docker images built, a throwaway Postgres migrated and the web image answered `/api/health` `{"status":"ok","db":"ok"}`. Emulator (H-mobile-ui U7 and its fix round) and web screenshots (H-web W6) were taken on the lane branches; the screenshots are not committed.

**Shipped (9 December, on the owner's word).**

- `main` fast-forwarded to `1e871fe` after `pnpm verify --docker` passed on that exact commit (same counts as above, 39 Playwright tests, docker smoke `ok`).
- First deploy of `1e871fe` (09:42 Paris): tagged `:previous`, built, backed up (`pocket-20261209-084244.sql.gz`), then stopped silently with exit 0, production left on `5d90f3a`. Cause: `deploy.sh` feeds its remote script to `bash -s` over stdin, and `backup.sh`'s `docker compose exec -T` forwards stdin, so `pg_dump` swallowed the rest of the script. The lane had tested the steps outside the SSH pipe. Reproduced locally (`bash -s` with a stdin-reading `docker run`).
- `ccbcb57` fixes it: every docker and script call in the remote part reads `</dev/null`, and the deploy fails unless `/api/health` reports the version it shipped.
- Deploy of `ccbcb57` (09:44 Paris): backup `pocket-20261209-084427.sql.gz`, migrate (no new migration: still 4), web recreated and healthy, `/api/health` `{"status":"ok","db":"ok","version":"ccbcb57"}`. Rows unchanged (1 transaction, 5 lines, 3 accounts, 1 start-day rule, 2 `sync_ops`). `/plan`, `/activity`, `/add` and `/api/bootstrap` answer 200; `/add?edit=<unknown>` answers 404. No error in the web logs. `pocket-web:previous` and `pocket-migrate:previous` are the `5d90f3a` images.
- APK built from `ccbcb57` against production (arm64, 44 MB) and published at `https://pocket.matthieu-mnz.fr/pocket.apk` (200, `application/vnd.android.package-archive`); its bundle calls `https://pocket.matthieu-mnz.fr` only.
- The Phase 1 and Phase 2 gates (the real plan entered; a day of real logging) stay open.
