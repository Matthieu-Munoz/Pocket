# Pocket: code inventory for a move to local-first + E2EE

Read-only audit of worktree `owner-round-2-9ae93f` (HEAD `d0fd07a`, which is `main` (`3f8ad52`) plus the Phase 6 contract commit) and of branch `phase-6` (`77db87c`). Paths are relative to the repo root.

**Phase 6 status.** `git log main..phase-6` has five commits: two plan docs, the contracts commit `d0fd07a` (Task K1), the design copy `77db87c`, and a merge. `git diff main...phase-6 --stat` touches 29 files. **No new service or route file exists yet.** `services/checkin.ts`, `services/export.ts`, `services/release.ts`, `app/api/check-in/**`, `app/api/export.*` and `app/api/app/release` are all absent. What exists is:

- migration `0007_habits.sql`, which adds the `check_ins` and `closed_month_edits` tables;
- zod contracts in `packages/shared/src/api/{checkin,export,app,sync,months,routes}.ts` and `domain/habits.ts`;
- `weekReview` as a stub (`engine/checkin.ts:15-22`, `notImplemented`);
- empty placeholders: `checkIns: []` and `closedMonthEdits: []` in bootstrap (`services/bootstrap.ts:171-174`), and `checkIn: null` in the month summary (`services/months.ts:291`).

The intended server behaviour comes from the plan, `docs/superpowers/plans/2026-12-11-phase-6-habits-data.md` (on `phase-6`): Decisions at lines 64-81, lane api-habits at 176-195, lane api-export at 197-216.

The inventory has seven sections:

1. [Every API route](#1-every-api-route)
2. [Server-side computation and invariants](#2-server-side-computation-and-invariants)
3. [Database constraints relied upon for correctness](#3-database-constraints-relied-upon-for-correctness)
4. [The mobile data layer](#4-the-mobile-data-layer-appsmobilesrcdata)
5. [The web client](#5-the-web-client)
6. [Ops and infra that touch data](#6-ops-and-infra-that-touch-data)
7. [Size and shape facts](#7-size-and-shape-facts)

---

## 1. Every API route

**Common to every route:**

- Every handler is wrapped in `serviceRoute` (`apps/web/src/server/api.ts:147-164`). A `ServiceError` becomes `{error}`; any other error is rethrown, and Next logs it.
- Bodies and queries are parsed with the shared zod contract (`parseJson` / `parseQuery`, `api.ts:86-112`).
- "today" is `serverToday()` in Europe/Paris (`apps/web/src/server/today.ts`).
- There is no auth on any route (`api.ts:13`).

**Columns of the table:**

- **Calls** is the service function the route calls.
- **R/W** is what the route reads and writes.
- **Server computes** lists the engine functions called.
- **Invariants checked server-side** lists the cross-row checks.
- **Needs plaintext?** says whether those checks need to read plaintext user data.

> **Every route below needs plaintext**, except `health`. All reads return plaintext rows or engine results. Each write validates against other rows (FK existence, pot-account matching, closed months) or computes amounts (pot coverage, late-change carries).

### Health, settings and setup

| Route                           | Calls                                              | R/W                                                                                              | Server computes                     | Invariants checked server-side                                                 |
| ------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------ |
| GET `/api/health`               | `getDb().execute(select 1)` (`health/route.ts:11`) | none                                                                                             | none                                | none (no user data)                                                            |
| GET `/api/settings`             | `getSettingsResponse` (`services/settings.ts:76`)  | R settings + rules; creates the settings row on first read (`ensureSettings`, `:39-57`)          | none                                | singleton row (`settings_singleton`)                                           |
| PATCH `/api/settings`           | `patchSettings` (`settings.ts:81`)                 | W settings (defaultAccountId, reminders, …)                                                      | none                                | default account must exist and not be a loan (`:98-100`); FK → 404 (`:117`)    |
| POST `/api/settings/start-day`  | `setStartDay` (`settings.ts:130-174`)              | W month_start_rules (delete + upsert) under `FOR UPDATE` on settings                             | `changeStartDay`, `budgetMonthOf`   | rules unique per `from_month`; first-rule and closed-month guards (see §2.11)  |
| GET `/api/setup`                | `getSetupState` (`setup.ts:20`)                    | R settings                                                                                       | none                                | none                                                                           |
| PATCH `/api/setup`              | `patchSetup` (`setup.ts:29`)                       | W settings.setupStep / setupDoneAt                                                               | none                                | none                                                                           |
| POST `/api/setup/before-pocket` | `setBeforePocket` (`before-pocket.ts:35`)          | deletes, then inserts, the month's `beforePocket` transactions; advisory lock `hashtext` (`:44`) | `budgetMonthOf`, `budgetMonthRange` | default account must exist (`:48`); lines exist, locked `key share` (`:69-71`) |

### Accounts, pots and groups

| Route                                          | Calls                                                  | R/W                                                                                                           | Server computes                                                | Invariants checked server-side                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET `/api/accounts`                            | `listAccounts` (`accounts.ts:29`)                      | R accounts + every transaction and pending transfer for balances                                              | `accountBalance`, `loanRemaining` (`balances.ts:40-109`)       | none                                                                                                                     |
| POST `/api/accounts`                           | `createAccountOnce` → `createOnce` (`accounts.ts:53`)  | W accounts; may claim `settings.defaultAccountId` (`settings.ts:176`)                                         | `nextSortOrder`                                                | idempotent on PK (§2.10)                                                                                                 |
| PATCH `/api/accounts/:id`                      | `patchAccount` (`accounts.ts:92`)                      | W account, `FOR UPDATE`                                                                                       | none                                                           | kind locked once used (`:130`); a pot needs a savings account (`:113`); the default account can't become a loan (`:119`) |
| POST `/api/accounts/:id/archive`, `/unarchive` | `archiveAccount` / `unarchiveAccount` (`:143`, `:155`) | W `archived_at`                                                                                               | none                                                           | exists                                                                                                                   |
| POST `/api/accounts/:id/correct`               | `correctBalance` (`correct.ts:43`)                     | R balances; W an `adjustment` transaction via `upsertTransaction`/`deleteTransaction`; W `accounts.checkedOn` | `balanceOfAccount`, `balanceOfPot` (balance over full history) | account and pot exist, locked `no key update` (`:59-82`); plus every transaction-upsert invariant (§2.3)                 |
| GET `/api/pots`                                | `listPots` (`pots.ts:29`)                              | R pots + balances                                                                                             | `potBalance`                                                   | none                                                                                                                     |
| POST `/api/pots`                               | `createPotOnce` (`pots.ts:42`)                         | W pots                                                                                                        | none                                                           | account exists and is savings (`:59-61`); FK → 404 (`:78`); idempotent on PK                                             |
| PATCH `/api/pots/:id`                          | `patchPot` (`pots.ts:93`)                              | W pot                                                                                                         | none                                                           | exists                                                                                                                   |
| POST `/api/pots/:id/archive`                   | `archivePot` (`pots.ts:115`)                           | W `archived_at`                                                                                               | none                                                           | exists                                                                                                                   |
| GET `/api/groups`                              | `listGroups` (`groups.ts:31`)                          | R                                                                                                             | none                                                           | none                                                                                                                     |
| POST `/api/groups`                             | `createGroupOnce` (`groups.ts:42`)                     | W                                                                                                             | none                                                           | idempotent on PK                                                                                                         |
| PATCH `/api/groups/:id`                        | `patchGroup` (`groups.ts:74`)                          | W                                                                                                             | none                                                           | exists                                                                                                                   |
| DELETE `/api/groups/:id`                       | `deleteGroup` (`groups.ts:97`)                         | hard delete                                                                                                   | none                                                           | refused if it has lines (`:107`), backed by FK `lines.group_id` RESTRICT (`:112-113`)                                    |
| POST `/api/groups/:id/archive`, `/unarchive`   | `archiveGroup` / `unarchiveGroup` (`:125`, `:145`)     | W                                                                                                             | none                                                           | exists                                                                                                                   |

### Lines and overrides

| Route                                       | Calls                                                    | R/W                                                                                                     | Server computes                                | Invariants checked server-side                                                                                                       |
| ------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/api/lines`                            | `listLines` (`lines.ts:134`)                             | R lines + overrides                                                                                     | none                                           | none                                                                                                                                 |
| POST `/api/lines`                           | `createLineOnce` → `insertLine` (`lines.ts:161`, `:178`) | W lines                                                                                                 | `defaultPlace` sort order (`:110`)             | group exists (`:183`); loan account is a loan (`:69-79`); FK → 404 (`:59`); idempotent on PK; CHECKs on amount, due day and week day |
| PATCH `/api/lines/:id`                      | `patchLine` (`lines.ts:493`)                             | W line; deletes its overrides when the frequency switches to or from weekly (`:528-531`)                | none                                           | exists; merged-line schema check                                                                                                     |
| DELETE `/api/lines/:id`                     | `deleteLine` (`lines.ts:551`)                            | hard delete. FK effects: overrides CASCADE, transactions `line_id` SET NULL, carried `line_id` SET NULL | none                                           | exists                                                                                                                               |
| POST `/api/lines/:id/archive`, `/unarchive` | `archiveLine` / `unarchiveLine` (`:560`, `:572`)         | W                                                                                                       | none                                           | exists                                                                                                                               |
| PUT `/api/lines/:id/overrides/:month`       | `putOverride` (`lines.ts:588-612`)                       | upsert on `line_overrides_line_month_key`                                                               | none                                           | negative only on weekly lines (`:599`); line exists. **No closed-month refusal**                                                     |
| DELETE `/api/lines/:id/overrides/:month`    | `deleteOverride` (`lines.ts:615`)                        | delete                                                                                                  | none                                           | line exists                                                                                                                          |
| POST `/api/lines/instalment`                | `createInstalmentOnce` (`lines.ts:254`)                  | W line + overrides                                                                                      | `instalmentSchedule`, `addMonths` (`:205-240`) | idempotent on PK (two tables)                                                                                                        |
| POST `/api/lines/set-aside`                 | `createSetAsideOnce` (`lines.ts:354-470`)                | W line, maybe a pot, maybe pot→account                                                                  | none                                           | pot and account exist and are savings (`:375-395`); idempotent                                                                       |

### Transactions and tags

| Route                                | Calls                                                    | R/W                                                                                                                                                                              | Server computes                                                                                                                                                                | Invariants checked server-side                                                                                                                                            |
| ------------------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/api/transactions`              | `listTransactions` (`transactions.ts:333`) + `listRules` | R; **full-text search in SQL** over description, name, line/group/tag/account/pot names and amount ranges (`matchesQuery`, `:303-330`, accent folding `:284-299`); cursor paging | `budgetMonthOf` (counted month)                                                                                                                                                | none                                                                                                                                                                      |
| PUT `/api/transactions/:id`          | `putTransaction` (`transactions.ts:913-1051`)            | W transaction, tags, potRepay pending transfers, `carried_entries` (late change)                                                                                                 | `countsFor = budgetMonthOf(date)`; `spendFromPot` / `potAvailable` over the pot's full history (`availableIn`, `:634-665`); `closePreview().lateChange` via `carryLateChanges` | see §2.3: pots in accounts, line gone → `lineGone`, no future dates, closed-month note + carry, automatic unique key → 409, tag names unique case-insensitively, FK → 404 |
| DELETE `/api/transactions/:id`       | `deleteTransaction` (`:1150`) → `setDeletedIn`           | soft delete, plus its undone repays; reopens the pending transfer that _C’est fait_ wrote                                                                                        | `carryLateChanges`                                                                                                                                                             | exists                                                                                                                                                                    |
| POST `/api/transactions/:id/restore` | `restoreTransaction` (`:1159`)                           | un-delete; repays re-checked against what the pot holds now (`restoreRepays`, `:868`)                                                                                            | `potAvailable`, `carryLateChanges`                                                                                                                                             | exists; pot coverage                                                                                                                                                      |
| GET `/api/tags`                      | `listTags` (`tags.ts:15`)                                | R                                                                                                                                                                                | none                                                                                                                                                                           | none                                                                                                                                                                      |

### Bootstrap, sync, months and plan

| Route                            | Calls                                       | R/W                                                                                                                                         | Server computes                                                                                   | Invariants checked server-side                                                                                                           |
| -------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/api/bootstrap`             | `getBootstrap` (`bootstrap.ts:58-179`)      | **W**: `ensureAutomaticLogged`, 30-day purge, `sync_ops` prune, creates settings. R: 13-month bundle                                        | `automaticToLog`; balances (`withAccountBalances` / `withPotBalances`)                            | §2.7                                                                                                                                     |
| POST `/api/sync`                 | `runSync` (`sync.ts:208-224`)               | W through the transactions, due and transfers services; `sync_ops` ledger; then `ensureAutomaticLogged`                                     | everything those services compute                                                                 | §2.6; every per-kind invariant                                                                                                           |
| GET `/api/months`                | `listMonths` (`months.ts:214-235`)          | R rules, closes, carried                                                                                                                    | `budgetMonthRange`, status, `lateChange`                                                          | none                                                                                                                                     |
| GET `/api/months/:month/summary` | `getMonthSummary` (`months.ts:266-296`)     | **W** `ensureAutomaticLogged` first; R `loadWithRules` (repeatable read)                                                                    | `leftToSpend`, `planSummary(planFor())`, `lineProgress`, `dueItems`, `unplannedOf` (`potCovered`) | 404 before the first month; 409 before setup                                                                                             |
| GET `/api/months/:month/close`   | `getClosePreview` (`close.ts:146-163`)      | **W** `ensureAutomaticLogged`; R                                                                                                            | `closePreview`, `closeFirstOf`                                                                    | none                                                                                                                                     |
| POST `/api/months/:month/close`  | `closeMonth` (`close.ts:335-459`)           | W overrides (skips), `month_closes` snapshot + effects, rollover / leftover carries, leftover pending transfer, archives lines and accounts | `closePreview`, `closeSnapshot`, `endedBy` (`loanRemaining`, instalment end)                      | §2.4: in order, not current/future, leftover choice required, advisory lock, `month_closes.month` unique                                 |
| POST `/api/months/:month/reopen` | `reopenMonth` (`close.ts:461-537`)          | W: deletes carries, soft-deletes the undone leftover transfer, restores overrides, unarchives                                               | none                                                                                              | latest live close only (409)                                                                                                             |
| POST `/api/due/validate`         | `putDueValidation` (`due.ts:99-176`)        | W transaction `source:"due"` (+ pot payment)                                                                                                | `planBillFromPot`, `carryLateChanges`, `budgetMonthOf`                                            | line exists, not spending (`:62-65`); savings needs a pot (`:82-90`); no future date (`:122`); PK idempotent (`:157`); FK → 404 (`:172`) |
| POST `/api/due/skip`             | `skipDue` (`due.ts:187-215`)                | upsert override 0                                                                                                                           | none                                                                                              | **refuses a closed month** (`:196`); line locked `FOR UPDATE`                                                                            |
| POST `/api/plan/move`            | `moveMoneyService` (`move.ts:38-108`)       | upsert overrides                                                                                                                            | `moveSources`, `moveMoney` over `loadWithRules`                                                   | lines exist, locked (`:63-64`); **refuses a closed month** (`:67`); amount within the source's room                                      |
| GET `/api/subscriptions`         | `listSubscriptions` (`subscriptions.ts:21`) | R                                                                                                                                           | `subscriptionTotals`                                                                              | none                                                                                                                                     |

### Pending transfers

| Route                                     | Calls                                       | R/W                               | Server computes                  | Invariants checked server-side                                                        |
| ----------------------------------------- | ------------------------------------------- | --------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| GET `/api/transfers/pending`              | `listPendingTransfers` (`transfers.ts:138`) | R                                 | none                             | none                                                                                  |
| POST `/api/transfers/pending/:id/done`    | `putTransferDone` (`transfers.ts:170-238`)  | W transfer transaction + `doneAt` | `carryLateChanges` (`:130`)      | exists and not deleted (`:182-196`); no future date (`:202`); conflict (`:208`)       |
| PATCH `/api/transfers/pending/:id`        | `updatePendingTransfer` (`:268-302`)        | W amount                          | `potAvailable` (ceiling, `:254`) | not done (`:281`); pot can't be overdrawn (`:291`)                                    |
| DELETE `/api/transfers/pending/:id`       | `deletePendingTransfer` (`:304`)            | soft delete                       | none                             | not done (`:318`)                                                                     |
| POST `/api/transfers/pending/:id/restore` | `restorePendingTransfer` (`:338-383`)       | un-delete                         | `potAvailable`                   | expense still live (`:355`); no other repay (`:362`); pot can't be overdrawn (`:368`) |

### Ahead and reports

| Route                      | Calls                                    | R/W                                                                  | Server computes                                                | Invariants checked server-side |
| -------------------------- | ---------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------ |
| GET `/api/ahead`           | `getAhead` (`ahead.ts:96-119`)           | **W** `ensureAutomaticLogged` (`:106`); R                            | `comingMonths`, `milestones` (projection)                      | none                           |
| GET `/api/ahead/year`      | `getAheadYear` (`ahead.ts:135`)          | **W** `ensureAutomaticLogged` (`:140`); R                            | `yearGrid`, `yearGridColumns`                                  | none                           |
| GET `/api/reports/monthly` | `getMonthlyReport` (`reports.ts:71-111`) | **W** `ensureAutomaticLogged` (`:76`); R every month since the first | `monthlyTotals`, `liveClose`, `closePreview`, `lateChangeRows` | none                           |
| GET `/api/reports/groups`  | `getGroupsReport` (`reports.ts:113-166`) | **W** `ensureAutomaticLogged` (`:118`); R                            | `spendingByGroup`, `plannedByGroup`, `closedGroups`            | none                           |

### Outside `/api`

| Route                                | Calls                                                         | R/W                                             | Server computes | Invariants checked server-side |
| ------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------- | --------------- | ------------------------------ |
| GET `/pocket.apk` (not under `/api`) | `apps/web/src/app/pocket.apk/route.ts`, `server/apk.ts:11-29` | R file                                          | none            | none (no user data)            |
| `proxy.ts` on `/add?edit=`           | `apps/web/src/proxy.ts:14-38`                                 | R `transactions.type` to 404 a non-editable row | none            | needs plaintext (type)         |

### Declared in `apiRoutes` but not implemented (main and phase-6)

| Route                          | Contract                                             | Planned behaviour (phase-6 plan)                                                                 |
| ------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| POST `/api/pots/:id/unarchive` | `routes.ts:227-228`                                  | 404; 409 if the account is archived; idempotent (lane api-habits A3)                             |
| GET `/api/check-in?week=`      | `routes.ts:475-476`, `checkin.ts` `weekReviewSchema` | server computes `weekReview(input, week, today, next?)` with Paris time                          |
| POST `/api/check-in/done`      | `routes.ts:481-482`                                  | idempotent upsert into `check_ins` (unique `week`; the first `done_at` is kept)                  |
| GET `/api/export.json`         | `routes.ts:487-488`, `export.ts`                     | every table in one repeatable-read transaction (soft-deleted rows included, `sync_ops` excluded) |
| GET `/api/export.zip`          | `routes.ts:492-493`                                  | 12 French CSVs built server-side with `fflate` (BOM, `;`, decimal comma, dd/mm/yyyy)             |
| GET `/api/app/release`         | `routes.ts:500-501`, `app.ts`                        | reads `pocket.apk.json` beside the APK; no user data                                             |

**Sync kinds added by Phase 6:** `checkIn.done` and `settings.reminders` (`packages/shared/src/api/sync.ts:56-103`). The server answers them `unsupported` today because they are not in `SUPPORTED_KINDS` (`services/sync.ts:70-77`).

---

## 2. Server-side computation and invariants

### 2.1 `loadMonthInput` / `loadWithRules`

**Where:** `apps/web/src/server/services/months.ts:76-147`.

**What it does.** It builds the engine's `MonthInput` from Postgres:

- the month's range from `month_start_rules`;
- the transactions that count for the month, plus those dated in the week nearest to today, from up to three budget months (`:93-107`). Soft-deleted rows are included;
- **the whole plan**: groups, lines and overrides, archived rows included;
- every carried entry, every pending transfer and every close;
- pots **with balances computed over every transaction** (`withPotBalances`, `:132-138`);
- accounts.

**Callers:** summary, close preview, close, `carryLateChanges`, `ensureAutomaticLogged` (once per month in its loop), move, subscriptions, reports, ahead.

**Under E2EE this becomes** a client query over a local store holding the full plan, every transaction (pot balances span all history), carried entries and closes. The phone's `monthInputFor` already does this from its cache, but it only covers 13 months (§4).

### 2.2 `ensureAutomaticLogged` (automatic lines materialized server-side)

**Where:** `services/automatic.ts:73-139`. The header (`:1-27`) is the spec.

**What it does:**

- It runs before summary, bootstrap, close preview, close, ahead, ahead/year and both reports, and after every sync batch (`sync.ts:221-222`).
- It loops from `automaticReach` (the month after the latest month ever closed, `firstOpenMonth`, `:48-57`) to the current month. For each month it calls `loadWithRules` and then `automaticToLog(input, today)` from the engine.
- For each entry it inserts a `source:"automatic"` transaction. The account is the line's default account, else the settings' default account; if there is neither, nothing is logged. A pot-paid bill also gets its potRepay (`planBillFromPot` + `lockPots`).
- The insert uses `.onConflictDoNothing()` against the **partial unique index** `transactions_automatic_occurrence_key (line_id, occurrence_month) WHERE source='automatic' AND deleted_at IS NULL` (`schema.ts:314-316`). Concurrent web and phone calls therefore write one row.
- It writes server-generated ids (`newId()`) on GET requests.
- The engine skips an occurrence when the line already has any row for the month, deleted ones included. That is why the purge spares those rows (§2.8).

**Under E2EE this becomes** client-side materialization. Two devices can each log the same occurrence, so a deterministic id is needed (for example a hash of line + occurrence month) or a merge rule that collapses duplicates. A device must also be online or open for entries to appear. Today the server logs them "whether or not anyone opened the app".

### 2.3 The transaction write path (`putTransaction`)

**Where:** `services/transactions.ts:913-1051`. The header (`:1-37`) lists the rules.

**Checks, in order:**

1. Lock the pots involved (`lockPots`, `:612-632`, `FOR NO KEY UPDATE`, in id order).
2. `checkPots`: `potId` must belong to `accountId` and `toPotId` to `toAccountId`; an unknown pot is a 404 (`:577-605`).
3. The line, locked `key share`. If it is gone, `lineId=null` and the note `lineGone` (`:941-953`).
4. Resolve `countsFor` (`budgetMonthOf`).
5. Resolve tags, creating them if needed (`resolveTags`, `:490`). Names are unique case-insensitively through `tags_name_lower_key`.
6. Refuse a future date (`:974-976`).

**Writes:**

- `planPotPayment` (`:703-807`) sizes the potRepay with `spendFromPot` over `availableIn` (`:634-665`). `availableIn` reads **every** transaction touching the pot, plus its undone pending transfers.
- The insert uses `onConflictDoNothing` on the id (idempotent).
- An update is skipped when nothing changed.
- Then `carryLateChanges(months)` and the `closedMonth` note (`closedNote`, `:470-484`).

**Errors:** `mapWriteErrors` maps an FK violation to 404 and the automatic unique key to 409 (`:559-570`).

**Under E2EE this becomes** client-side validation only. A pot overdraw from two offline devices, or a write into a month the other device closed, cannot be refused at write time and needs a merge-time rule.

### 2.4 Month close and reopen

**Where:** `services/close.ts`. The header (`:1-31`) is the spec.

**`closeMonth` (`:335-459`):**

1. Validate the body, then `ensureAutomaticLogged`.
2. Take the advisory lock (`lockCloses`, `:103`).
3. Lock the chosen pot, then the close row (`:165`).
4. If a live close already exists, return it (idempotent).
5. `closeFirstOf` (`:128`): months close in order, and not the current or a future month.
6. `closePreview(data, [])` → `closeSnapshot(preview)`.
7. Skip unresolved due items: overrides set to 0, with the replaced overrides kept in `effects`.
8. Insert the rollover carries.
9. `writeLeftover` (`:269-333`): a `leftoverToPot` pending transfer, `coverFromPot`, or a `leftover` carry.
10. `endedBy` (`:215-267`): archive a paid-off loan with its lines, and instalment lines that have ended.
11. Write `month_closes` (`snapshot` and `effects` as jsonb, unique `month`).

**`reopenMonth` (`:461-537`):**

- Only the latest live close can be reopened.
- It deletes the month's carries and every late-change carry from the month.
- It soft-deletes the undone leftover transfer.
- It restores the replaced overrides, deletes the skip overrides, and unarchives lines and accounts (`effects`).
- It sets `reopenedAt`.

**Under E2EE this becomes** a client-side multi-row transaction over the local store. The "in order" rule, the "one close per month" rule and the skip/archive effects need a single-writer or conflict rule, because two devices can close or reopen concurrently. The snapshot already sits in a jsonb blob.

### 2.5 `carryLateChanges`

**Where:** `close.ts:539-594`.

**Callers:** `putTransaction`, `setDeletedIn`, `putDueValidation` (`due.ts:161`), and the transfers service (`transfers.ts:130`). All of them call it inside their own database transaction.

**What it does.** For each closed month a write touches (rows locked `FOR UPDATE`, in month order):

1. Compute `closePreview(loadWithRules(month)).lateChange`.
2. Subtract the late-change carries already sent into other months.
3. Upsert one `lateChange` carry into today's month on the partial unique index `carried_entries_late_change_key (from_month, into_month) WHERE reason='lateChange'` (`schema.ts:411-413`). An amount of 0 deletes it.

**Under E2EE this becomes** a derived value. It must be recomputed client-side after merge, or stored as an op whose amount is recomputed. Two devices writing into one closed month offline will each upsert a different net.

### 2.6 The sync endpoint (`/api/sync`)

**Where:** `services/sync.ts`. The header is at `:1-31`, `runSync` at `:208-224`, `applyBatch` at `:226-252`, `runOne` at `:167-206`.

**How a batch is applied:**

- One DB transaction per batch. It sets a `lock_timeout` of 15 s, then takes `pg_advisory_xact_lock(0x706f636b)`, so batches never interleave.
- Each op is checked against `SUPPORTED_KINDS` (`:70-77`), then parsed with `syncOpSchema`. An op that fails either check is rejected `invalid` and not recorded.
- `storedResult(opId)` replays the result from the ledger `sync_ops` (unique `op_id`).
- Otherwise the op runs in a savepoint with its ledger row, through the transactions, due or transfers service (`write`, `:115-133`).

**Failure mapping (`failure`, `:135-165`):**

| Error                            | Answer                                   | Recorded in `sync_ops`?       |
| -------------------------------- | ---------------------------------------- | ----------------------------- |
| `ServiceError`                   | rejected with its code and French reason | yes, except `setupNotStarted` |
| Postgres 23505 / 23503           | rejected `conflict`                      | yes                           |
| Postgres classes 22 / 23 (other) | rejected `invalid`                       | yes                           |
| anything else                    | rejected `invalid`                       | no                            |

**Conflict model.** There is **no base version or vector clock**:

- An upsert carries the full row and the later write wins ("upsert on a soft-deleted row restores it", `transactions.ts:6-7`).
- The response carries no data.
- After the batch, `ensureAutomaticLogged` runs.

**Ledger pruning:** `sync_ops` rows are pruned after 90 days in bootstrap (`bootstrap.ts:53`, `:107-111`).

**Under E2EE this becomes** a ciphertext op relay. Idempotency by opId can stay server-side, but the server can no longer validate or reject on content, and it cannot run the services or `ensureAutomaticLogged`. Each client must replay others' ops through local services.

### 2.7 Bootstrap

**Where:** `services/bootstrap.ts:58-179`.

**Before reading:**

- `ensureAutomaticLogged`.
- A retry loop on 40001/40P01 (`:72-83`).

**In one repeatable-read read-write transaction:**

- Purge soft-deleted transactions older than 30 days (`purgeDeletedBefore`, `transactions.ts:1177`). Rows on lines in months that automatic entries can still reach are kept (`keepLineRowsFrom: automaticReach`).
- Prune `sync_ops` rows older than 90 days.
- `ensureSettings`, which creates the settings row.
- Read the bundle:
  - `months`: the current month and the 12 before it (`CACHED_MONTHS_BEFORE = 12`, `:56`);
  - transactions counting for those months, plus those counting for later months, plus every transaction on an instalment line (`:116-127`);
  - the whole plan, accounts and pots, archived rows included;
  - accounts and pots **with server-computed full-history balances** (`loadBalanceInputs`, `withAccountBalances`, `withPotBalances`);
  - tags, pending transfers, carried entries and closes, all of them;
  - `checkIns: []` and `closedMonthEdits: []` (Phase 6 placeholders, `:171-174`).

**Under E2EE this becomes** an encrypted snapshot plus op-log download. The 13-month window, the purge and the balances become client concerns.

### 2.8 The 30-day purge of soft-deleted rows

**Where:** `transactions.ts:1177-1193`, called only from bootstrap (`bootstrap.ts:99-101`).

**What it does.** It hard-deletes transactions whose `deleted_at` is older than the cutoff. Rows on lines in months that `ensureAutomaticLogged` can still reach are spared, so a deleted automatic entry is not logged again. Transaction tags cascade.

**Under E2EE this becomes** client-side compaction (tombstone GC). It has to be coordinated across devices, because a device that is offline for more than 30 days could resurrect a row.

### 2.9 Closed-month edit log (Phase 6, planned, not implemented)

**Where:** the table `closed_month_edits` (`schema.ts:439-451`; migration `0007_habits.sql`), with an index on `month` and `transaction_id` → transactions ON DELETE SET NULL.

**Planned behaviour** (phase-6 plan, line 71 and lane A2):

- The transactions service writes one row (`added`, `edited`, `movedOut`, `deleted` or `restored`) per closed month that a write touches. It is written beside `carryLateChanges`, in the same DB transaction, through both the route and sync.
- A reopen deletes the month's rows.
- Bootstrap carries the rows for its 13 months.
- The export carries them.
- The `afterClose` filter reads them. It does not exist in `transactions.ts` today; the phone owns it client-side.

Today nothing writes this table.

**Under E2EE this becomes** a client-derived log. It is only consistent if every device derives it from the same merged op history.

### 2.10 `createOnce` and the idempotent upserts

**Where:** `services/create-once.ts:28-58`.

**What it does:**

- It finds the row by the client's id. If it is absent, it inserts.
- On a 23505 on `<table>_pkey` it returns the winner's row.
- It is used by the creates for accounts, pots, groups, lines, instalment and set-aside.

**Other idempotent writes:**

| Write               | Mechanism                                  | Where                                      |
| ------------------- | ------------------------------------------ | ------------------------------------------ |
| Transaction upserts | `onConflictDoNothing` on id                | `transactions.ts:1000`                     |
| Due validate        | `onConflictDoNothing` on id                | `due.ts:157`                               |
| Overrides           | `onConflictDoUpdate` on `(line_id, month)` | `lines.ts:604`, `due.ts:207`, `move.ts:98` |
| Late-change carries | upsert on the partial unique index         | `close.ts:589`                             |
| Start-day rules     | upsert on `from_month`                     | `settings.ts:166`                          |
| Settings            | `onConflictDoNothing` on the singleton     | `settings.ts:49`                           |

**Under E2EE this becomes** client-chosen ids everywhere (most already are), with uniqueness on `(line, month)` and similar keys enforced by a merge rule.

### 2.11 `setStartDay` guards

**Where:** `settings.ts:130-174`.

**What it does:**

- It locks the settings row (`FOR UPDATE`).
- In setup it writes a single rule. After setup it uses `changeStartDay(stored, today, day)` from the engine, which keeps past months' rules.
- It deletes the rules that are not kept and upserts on `from_month`.

The Phase 6 lane A3 adds tests: `rules[0]` is never moved, `closeFirst` and `monthToClose` are unchanged, closed months keep their dates.

**Under E2EE this becomes** a client op. Concurrent start-day changes need a last-writer-wins rule on the rule set.

### 2.12 Export (Phase 6, planned)

**Contracts:** `exportJsonSchema` (`packages/shared/src/api/export.ts`, `version: 1`); routes declared at `routes.ts:487-493`.

**Planned behaviour:**

- The server reads every table in one repeatable-read transaction.
- The zip is built server-side with `fflate`.
- The phone sends its queue first, then downloads through the Storage Access Framework.

**Under E2EE this becomes** client-side generation from the local store. The engine-free CSV formatting would move to a shared package.

### 2.13 App release record (Phase 6, planned)

**Contract:** `packages/shared/src/api/app.ts` (`versionCode`, `versionName`, `commit`, `sha256`, `size`, `publishedAt`), with `GET /api/app/release` declared.

**Status:** no implementation; `publish-apk.sh` does not write `pocket.apk.json` yet. It holds no user data, so E2EE does not affect it.

### 2.14 Other server-only computations

These are all read paths, and they read plaintext:

| Computation                | Where                     | Engine functions                                                                                                      |
| -------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Reports                    | `reports.ts`              | `monthlyTotals`, `spendingByGroup`, `plannedByGroup`, `lateChangeRows`, `liveClose` / `closePreview` over every month |
| Ahead                      | `ahead.ts`                | `comingMonths`, `milestones`, `yearGrid`                                                                              |
| Transaction search         | `transactions.ts:284-330` | none; SQL `LIKE` with accent folding over names and amounts                                                           |
| Line operation count       | `lines.ts:630`            | none                                                                                                                  |
| Balances over full history | `balances.ts:40-109`      | n/a                                                                                                                   |

`weekReview` (check-in) is still a stub (`engine/checkin.ts:15-22`).

---

## 3. Database constraints relied upon for correctness

Sources: `packages/db/src/schema.ts` and `packages/db/drizzle/0000…0007`. Under E2EE the server cannot enforce any of these on ciphertext.

### Unique and partial unique indexes

| Constraint                                                                                                                               | Where                | What it guards                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------- |
| `settings_singleton` UNIQUE on `(true)`                                                                                                  | `schema.ts:160`      | one settings row                                                                         |
| `month_start_rules.from_month` UNIQUE                                                                                                    | `:167`; `0002:107`   | one start-day rule per month                                                             |
| `line_overrides_line_month_key` UNIQUE `(line_id, month)`                                                                                | `:270`               | one override per line and month; the upsert target for skip, move, putOverride and close |
| **`transactions_automatic_occurrence_key`** partial UNIQUE `(line_id, occurrence_month) WHERE source='automatic' AND deleted_at IS NULL` | `:314-316`           | one live automatic entry per occurrence; materialization races                           |
| `tags_name_lower_key` UNIQUE `lower(name)`                                                                                               | `:333`               | case-insensitive tag names                                                               |
| `transaction_tags` PK `(transaction_id, tag_id)`                                                                                         | `:352`               | no duplicate tag links                                                                   |
| **`carried_entries_late_change_key`** partial UNIQUE `(from_month, into_month) WHERE reason='lateChange'`                                | `:411-413`; `0006:2` | one late-change carry per pair; the upsert target                                        |
| `month_closes.month` UNIQUE                                                                                                              | `:419`; `0002:98`    | one close row per month (reopened rows are reused)                                       |
| `check_ins.week` UNIQUE (Phase 6)                                                                                                        | `:458`; `0007:8`     | one check-in per week                                                                    |
| `sync_ops.op_id` UNIQUE                                                                                                                  | `:467`; `0002:170`   | op idempotency ledger                                                                    |
| `<table>_pkey` on client-chosen UUIDv7 ids                                                                                               | every table          | `createOnce` relies on it                                                                |

### CHECK constraints

| Constraint                                                 | Where      |
| ---------------------------------------------------------- | ---------- |
| `month_start_rules_start_day_check` (1-31)                 | `:171-174` |
| `lines_amount_check` (> 0)                                 | `:250`     |
| `lines_due_day_check` (1-31)                               | `:251`     |
| `lines_week_day_check` (1-7)                               | `:252`     |
| `transactions_amount_check`: adjustment ≠ 0, otherwise > 0 | `:320-323` |
| `pending_transfers_amount_check` (> 0)                     | `:389`     |

Enums (Postgres types): `account_kind`, `group_color`, `line_kind`, `frequency`, `transaction_type`, `transaction_source` (`manual` / `automatic` / `due`), `pending_transfer_kind` (`potRepay` / `leftoverToPot` / `coverFromPot`), `carried_reason` (`rollover` / `leftover` / `lateChange`), `closed_month_edit_kind`.

### Foreign keys and their on-delete behaviour

| Child column → parent                                                               | On delete | Effect relied on                                    |
| ----------------------------------------------------------------------------------- | --------- | --------------------------------------------------- |
| `settings.default_account_id` → accounts                                            | RESTRICT  | `:149`                                              |
| `pots.account_id` → accounts                                                        | RESTRICT  | `:185`                                              |
| `lines.group_id` → groups                                                           | RESTRICT  | `deleteGroup` → 409 _groupHasLines_ (`:213`)        |
| `lines.default_account_id`, `lines.loan_account_id` → accounts                      | RESTRICT  | `:230`, `:240`                                      |
| `lines.pot_id`, `lines.paid_from_pot_id` → pots                                     | RESTRICT  | `:234`, `:236`                                      |
| `line_overrides.line_id` → lines                                                    | CASCADE   | `:266`                                              |
| `transactions.account_id`, `to_account_id` → accounts                               | RESTRICT  | `:286`, `:288`                                      |
| `transactions.pot_id`, `to_pot_id`, `paid_from_pot_id` → pots                       | SET NULL  | `:287`, `:291`, `:299`                              |
| `transactions.line_id` → lines                                                      | SET NULL  | deleting a line makes its rows _hors plan_ (`:294`) |
| `transaction_tags` → transactions, tags                                             | CASCADE   | `:341`, `:344`                                      |
| `pending_transfers.from_account_id`, `to_account_id` → accounts                     | RESTRICT  | `:365`, `:371`                                      |
| `pending_transfers.from_pot_id`, `to_pot_id` → pots                                 | SET NULL  | `:366`, `:372`                                      |
| `pending_transfers.source_transaction_id`, `transfer_transaction_id` → transactions | SET NULL  | `:376`, `:382`                                      |
| `carried_entries.line_id` → lines                                                   | SET NULL  | `:405`                                              |
| `closed_month_edits.transaction_id` → transactions                                  | SET NULL  | survives the purge (`:445`)                         |

**How the services use them:**

- They map FK violations (23503) to 404 through `isForeignKeyViolation` (`api.ts:185`) in lines, pots, groups, settings, due and transactions.
- Sync maps 23503 and 23505 to `conflict` (`sync.ts:151-156`).

**Locks** are not constraints, but correctness relies on them:

- advisory locks: sync batch, close/reopen, before-pocket;
- `FOR UPDATE` / `NO KEY UPDATE` / `KEY SHARE` ordering on pots → transaction → pending transfers (`transactions.ts:33-37`);
- repeatable-read snapshots for the summary, close preview and bootstrap.

---

## 4. The mobile data layer (`apps/mobile/src/data/**`)

This section comes from a delegated read of the code; its line numbers were spot-checked against the files cited.

### SQLite

**Database:** `pocket.db`, opened by `device.ts:19-28`. If it can't open, the app falls back to memory and the queue is not kept.

**Tables** (`sqlite-storage.ts:56-73`):

| Table            | Columns                                                                         | Holds                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `cache`          | `key PK`, `value TEXT`                                                          | key `'bootstrap'`: **the whole bootstrap as one JSON blob**, `{version: CACHE_VERSION=1, bootstrap}` (`:197`); key `'parked'` |
| `ops`            | `position PK`, `list` (`pending` \| `sent`), `op_id`, `value` (JSON `QueuedOp`) | the op queue                                                                                                                  |
| `ops_unreadable` |                                                                                 | rows that don't parse, set aside and never deleted (`:230-260`)                                                               |

`saveQueue` rewrites every `ops` row in one transaction (`:280-296`). Apart from `position`, `list` and `op_id`, there are no columns: everything is JSON.

**Versions:**

- `LOCAL_SCHEMA_VERSION = 1` lives in `PRAGMA user_version` (`:35`).
- A bump runs `migrate` (`:117-137`). By default it drops only the cached bootstrap, never the queue, and it migrates no rows.
- A database from a newer app version drops the cache and keeps the queue.
- A parse failure of the cache drops it (`:181-193`).

### The cache

**What it holds:** the last `GET /api/bootstrap`, whole (`packages/shared/src/api/sync.ts:30-53`):

- the whole plan, accounts and pots, archived rows included;
- transactions for 13 budget months, plus later-counting rows and instalment-line rows;
- **server-computed balances** for accounts and pots;
- all pending transfers, carried entries and closes;
- `checkIns` and `closedMonthEdits`, currently empty.

**Refresh** (`store.ts:790-827`) is a **full replace, never a merge**:

1. Send the queue.
2. `cache = bootstrap`.
3. `forgetSent`.
4. Save.

Online writes patch the cache meanwhile (`patchCache`, `patchOverrides`, `foldSent`, `store.ts:837-887`) and then trigger a bootstrap.

**Limits:**

- Months older than the window are simply absent.
- The phone has no purge of its own (it relies on the server's).
- It does not compute balances from scratch: it applies deltas of the engine's balance functions on top of the server's figures, `f(merged) − f(cached)` (`view.ts:4-9`, `:89-93`).

### The op queue

**Kinds:** the contract defines eight (`sync.ts:56-103`). The phone queues six: `tx.upsert`, `tx.delete`, `tx.restore`, `due.validate`, `due.skip`, `transfer.done`. It never queues `checkIn.done` or `settings.reminders` yet, and `view.ts:328-364` ignores them.

**State** (`queue.ts:40-67`):

- `QueuedOp {op, queuedAt, attempted, earlierAttempt, failure}`.
- `QueueState {pending[], sent[], parked}`. `sent` means acknowledged by the server but not yet in a bootstrap.

**Reducer rules:**

| Op                                 | Rule                                                                                         | Where              |
| ---------------------------------- | -------------------------------------------------------------------------------------------- | ------------------ |
| upsert                             | replaces the last queued upsert of the same transaction, keeping its opId if never attempted | `queue.ts:153-176` |
| `due.validate`                     | is the create of `transactionId`                                                             | `:182-195`         |
| `transfer.done`                    | replaces an unsent one for the same row                                                      | `:203-232`         |
| `due.skip`                         | replaces a skip for the same line and month; undo drops an unsent skip                       | `:245-291`         |
| delete of a never-sent transaction | removes all its ops into `parked`                                                            | `:301-323`         |
| any other delete                   | appends `tx.delete`                                                                          | `:301-323`         |
| undo delete                        | splices the parked ops back, or queues `tx.restore`                                          | `:333-353`         |

**Op ids:**

- Every op carries a client `opId`, and an attempted opId is never reused for other content (`queue.ts:5-9`, `:163`).
- The attempted flag is persisted before sending (`store.ts:661-671`).
- A retry gets a new opId (`queue.ts:461-479`).

**Failure states:**

- `failure` is set by a rejection, after three 5xx answers, or on a storage failure.
- `parked` has a single slot.
- The UI offers _Réessayer_ / _Supprimer_ (`queue.ts:488-525`).
- `sendable()` keeps queue order and holds back ops behind a failed op of the same transaction (`:134-145`).
- Batches carry at most 100 ops (`SYNC_BATCH_MAX`).
- **No version or conflict detection: last write wins.**

### The sync runner

**Triggers:**

- after each mutation (`store.ts:780-788`);
- when the network comes back (`device.ts:69-75`, `store.ts:1015-1020`);
- on foreground (`device.ts:76-78`): a full refresh if the last bootstrap is more than 5 minutes old, otherwise a sync only (`store.ts:115`, `:1242-1246`);
- at launch (`device.ts:79`);
- on manual pull-to-refresh.

There is no interval timer.

**Backoff and errors:**

| Situation                | Behaviour                                                   | Where                     |
| ------------------------ | ----------------------------------------------------------- | ------------------------- |
| network failure          | retries at 5 s, 30 s, 2 min                                 | `store.ts:98`, `:634-643` |
| 401/403/404/429          | treated as offline                                          | `:709-715`                |
| 5xx three times in a row | the batch's ops are failed                                  | `:101`, `:717-727`        |
| 400 / `invalid`          | each op is re-validated locally and the bad ones are failed | `:688-707`                |
| request timeout          | 30 s                                                        | `device.ts:21`            |

**Answer handling:** results are applied per op, and the answer carries no data and does not trigger a re-bootstrap.

### Optimistic figures

**How the phone builds them:**

- `computeLocal()` (`store.ts:489-499`) returns `applyQueue(cache, queue, engine, today)` (`view.ts:405+`). It replays `sent`, then `pending`:
  - upserts, deletes and restores;
  - `due.validate` creates the `source:"due"` row (`view.ts:138-178`);
  - `transfer.done` creates the transfer;
  - pot repays come from `settleRepay` / `spendFromPot`;
  - skips become 0 overrides (`:373-399`).
- `monthInputFor` (`month-input.ts:24-49`) assembles the engine's `MonthInput` from the merged data. It returns null before `data.months[0]` (`:32-33`); those months are fetched online through `monthSummary`.

**Engine functions the phone calls:**

| File                    | Functions                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `view.ts`               | `accountBalance`, `potBalance`, `loanRemaining`, `spendFromPot`, `potAvailable`, `budgetMonthOf` |
| `month-input.ts`        | `budgetMonthRange`                                                                               |
| `close.ts`              | `liveClose`, `closePreview`, `lateChange`, `comingMonths`, `milestones`                          |
| `ui/home/home-model.ts` | `leftToSpend`, `planFor`, `planSummary`, `dueItems`, `lineProgress`, `moveSources`, `potCovered` |
| add screen              | `whatSuggestions`, `likelyLines`, `lineLeft`, `countsForMonth`                                   |
| ahead                   | `plannedAmount`                                                                                  |
| subscriptions           | `subscriptionTotals`                                                                             |
| activity                | `activitySummary`                                                                                |
| accounts                | `loanProgress`, `instalmentProgress`, `potTargetPace`                                            |
| plan forms              | `setAsideProposal`, `instalmentSchedule`, `monthsBetween`                                        |

**Not called on the phone:** `automaticToLog` (automatic entries are not materialized locally), `weekReview`, `closeSnapshot`, `moveMoney`, `monthlyTotals`, `spendingByGroup`, `plannedByGroup`, `lateChangeRows`, `yearGrid`, `yearGridColumns`.

### Online-only writes (not queued)

**Through the store** (each throws `offlineError` when offline):

| Write                                                              | Where                |
| ------------------------------------------------------------------ | -------------------- |
| move money and its undo                                            | `store.ts:1087-1100` |
| undo of a sent skip                                                | `store.ts:1069-1085` |
| pending-transfer edit, delete, restore                             | `store.ts:1119-1126` |
| correct balance (offline, a gap is queued as an adjustment upsert) | `store.ts:1135-1189` |
| close month                                                        | `store.ts:1192-1205` |
| reopen month                                                       | `store.ts:1207-1218` |

**From screens, through the plain `api` client** (`data/api.ts:11`):

| Area                  | Calls           | Where                                                                    |
| --------------------- | --------------- | ------------------------------------------------------------------------ |
| lines                 | CRUD, overrides | `ui/plan/LineEditorScreen.tsx:328-436`, `ui/activity/line-actions.ts:54` |
| set-aside, instalment | create          | `SetAsideScreen.tsx:141`, `InstalmentScreen.tsx:112`                     |
| groups                | CRUD            | `PlanScreen.tsx:493,501`, `GroupSheetRoute.tsx:44-55`                    |
| accounts, pots        | CRUD            | `AccountDetails.tsx`, `AccountForms.tsx:261-476`                         |
| settings              | patch           | `AccountForms.tsx:261-476`                                               |
| setup                 | every step      | `ui/setup/**`, `StartDayStep.tsx:49`, `AlreadyStep.tsx:83`               |

In short, **every plan, account, pot, group, setup and settings write is online-only**. Only transactions, due items and _C’est fait_ are queued.

### Auth and keys

- **There is no auth**: no token, no device id.
- `crypto.ts` only polyfills `getRandomValues` with `expo-crypto` so that `newId()` works (`crypto.ts:1-16`).
- There is no `expo-secure-store`, AsyncStorage or MMKV (`package.json:13,20,23` has `expo-crypto`, `expo-network` and `expo-sqlite`).

### Data that bootstrap and the cache don't cover

| Data                                       | How the phone gets it                                               | Where                                |
| ------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------ |
| months before the 13-month window: summary | live `monthSummary`                                                 | `data/month.ts:50`                   |
| months before the window: transactions     | live `transactionsList` (500 per page), kept in session memory only | `ui/activity/useOlderMonth.ts:34-46` |
| line operation count                       | live paginated `transactionsList`                                   | `ui/plan/plan-actions.ts:20-38`      |
| reports, year grid, weekly review          | not on the phone at all                                             |                                      |
| search                                     | the server's SQL                                                    |                                      |

### Android backup and telemetry

- `app.json` sets no `allowBackup`. The Expo default manifest has `android:allowBackup="true"` and `usesCleartextTraffic="true"`; the `android/` folder is gitignored. The plaintext `pocket.db` is therefore eligible for Google auto-backup.
- There is no Sentry or PostHog.

**Under E2EE this becomes:**

- the cache becomes the source of truth and needs the full history (all months and balances from scratch), its own purge, local materialization of automatic entries, and local close/reopen and plan writes;
- keys go in the Keystore through secure-store;
- backup is excluded or the database encrypted at rest.

---

## 5. The web client

This section comes from a delegated read of the code; its line numbers were spot-checked against the files cited.

**No local data store.** There is no IndexedDB, service worker or Cache API. localStorage holds only UI preferences:

- banner dismissal (`ui/home/home-banner.tsx:44`);
- `pocket.activity.seen` (up to 500 transaction ids, `activity-screen.tsx:70,229,238`);
- `pocket.plan.collapsed` (`plan-screen.tsx:117,171,181`).

**Every page is a Server Component reading Postgres** through `getDb()` and the services, via `load-*.ts` loaders:

| Page                    | Loader                                                      |
| ----------------------- | ----------------------------------------------------------- |
| `/`                     | `ui/home/load-home.ts:18-31`                                |
| `/accounts/**`          | `load-accounts.ts:21-37`                                    |
| `/activity`             | `load-activity.ts:18-33`                                    |
| `/add`                  | `load-add.ts:16-30`                                         |
| `/ahead`, `/ahead/year` | `load-ahead.ts:16-20`                                       |
| `/close/[month]`        | `load-close.ts:20-29`                                       |
| `/plan`                 | `load-plan.ts:17-29`, plus `countLineTransactions` per line |
| `/reports`              | services called directly in the page (`page.tsx:61-93`)     |
| `/subscriptions`        | `load-subscriptions.ts:11-16`                               |
| `/setup/*`              | `setup-step.tsx` → `loadPlanData`                           |
| `(app)/layout.tsx`      | `getSetupState`                                             |

No page reads through the API client. There are no Server Actions.

**Writes:**

- The 89 `"use client"` files write through `createApiClient` (`apps/web/src/lib/api.ts`, `packages/shared/src/api/client.ts:178`), about 45 methods, then call `router.refresh()` (47 call sites) to re-render from the database.
- `proxy.ts:22-38` opens its own DB handle to check `transactions.type`.

**Where the engine runs.** In the browser it is limited to draft and view helpers:

- `planFor`, `whatSuggestions`, `likelyLines`, `lineLeft`, `spendFromPot`, `potAvailable`;
- `dayTotals`, `potCovered`;
- `closeSnapshot`, `dueDate`;
- `setAsideProposal`, `loanProgress`, `planSummary`.

**Only on the server:** every figure shown on load, plus `automaticToLog`, `closePreview`, `moveMoney`, `dueItems`, `lateChangeRows`, the reports functions, `yearGrid`, `comingMonths` and the server loaders' `liveClose`, `activitySummary`, `milestones`, `lineProgress`.

**Auth: none.**

- `0003_drop_auth.sql` dropped `sessions` and `login_attempts`.
- `api.ts:13` says every route answers without credentials.
- `deploy/README.md:54-58` says anyone with the URL can use the app.
- No table has a user or tenant id; the database holds a single household.
- Google sign-in is only planned (`docs/superpowers/specs/2026-12-08-google-accounts-design.md`).

**What has to change for local compute.**

- Every `load-*.ts` loader, the reports page, `proxy.ts` and the services' business logic (balances, close, ahead, months, reports, transactions' validation and pot payments) must be ported from Drizzle/Postgres to a local store (IndexedDB or OPFS SQLite), in the way the mobile `view.ts` / `month-input.ts` work.
- Pages become client components behind a key-unlock step.
- `router.refresh()` becomes local reactivity.
- Writes go to a local op queue.
- Next becomes a static shell plus a ciphertext relay.

---

## 6. Ops and infra that touch data

This section comes from a delegated read of the code; its line numbers were spot-checked against the files cited.

### `deploy/backup.sh`

| Aspect       | Fact                                                                                     | Where                       |
| ------------ | ---------------------------------------------------------------------------------------- | --------------------------- |
| Command      | `pg_dump -U pocket -d pocket --clean --if-exists` inside the db container, piped to gzip | `:18-19`                    |
| Destination  | `/opt/pocket-backups/pocket-YYYYMMDD-HHMMSS.sql.gz`, written as `.partial` then renamed  | `:8-20`                     |
| Retention    | `find -mtime +14 -delete`                                                                | `:21`                       |
| Encryption   | **none** (plaintext SQL plus gzip)                                                       |                             |
| Offsite copy | **none**; the dumps stay on the shared VPS                                               |                             |
| Permissions  | no umask is set                                                                          |                             |
| Schedule     | cron `15 3 * * *`                                                                        | `deploy/setup-vps.sh:33-34` |

`deploy.sh` runs `backup.sh` before every migration (`:70-82`).

### Health route

`GET /api/health` runs `select 1` and returns `{status, db, version, time}`. It touches no user data.

### Logging

- There are no application log lines with money or names. The only `console.*` calls are in `db/src/migrate.ts` and `db/src/seed.ts`.
- **Leak path:** `serviceRoute` rethrows non-`ServiceError` errors (`api.ts:157-161`), and Next prints them. Drizzle's `DrizzleQueryError` message includes `params: …`, so a failed query writes its bound parameters (names, amounts, notes, emoji) to the Docker logs.
- On mobile: `ui/settle.ts:22` logs error objects, and `sqlite-storage.ts:233` has a `console.warn`.

### Analytics

There is no Sentry, PostHog or other telemetry in any `package.json` or source file. `NEXT_TELEMETRY_DISABLED=1` is set in the Dockerfile.

### Android

- `allowBackup="true"` comes from the Expo default; there are no backup rules.
- `usesCleartextTraffic="true"`.
- There is no `expo-secure-store`.

### Transport

Cloudflare Tunnel terminates TLS, so Cloudflare sees every request and response body in plaintext (`deploy/README.md:65-78`). `web` binds `127.0.0.1:3500`.

### Secrets

`.env.production` holds `POSTGRES_PASSWORD` (mode 600, `setup-vps.sh:23-30`). There is no secret manager.

### APK release flow

- `publish-apk.sh` builds against `EXPO_PUBLIC_API_URL` = production and uploads `/opt/pocket/downloads/pocket.apk`.
- The record `pocket.apk.json` is not written yet (Phase 6, X3).

---

## 7. Size and shape facts

### Database

- **Tables: 16.** accounts, settings, month_start_rules, pots, groups, lines, line_overrides, transactions, tags, transaction_tags, pending_transfers, carried_entries, month_closes, closed_month_edits (P6), check_ins (P6), sync_ops.
- **Migrations:** 8 (`0000`-`0007`).

### Routes

- **Contract:** 64 routes in `apiRoutes` (`packages/shared/src/api/routes.ts`).
- **Implemented:** 58 handlers in 46 `route.ts` files under `apps/web/src/app/api`, plus `/pocket.apk` and `proxy.ts`.
- **Declared but unimplemented:** 6 (pots unarchive, check-in GET and POST, export.json, export.zip, app/release).

### Sync and services

- **SyncOp kinds:** 8 in the contract. The server handles 6; the phone queues 6.
- **Services:** 23 files, about 5,600 lines of non-test code. The largest are `transactions.ts` (1,193), `lines.ts` (641), `close.ts` (594), `transfers.ts` (383), `months.ts` (298) and `sync.ts` (252).

### Engine

The engine has 13 modules in `packages/shared/src/engine` (about 3,600 lines of non-test code):

| Module           | Lines |
| ---------------- | ----- |
| `balances`       | 172   |
| `calendar`       | 135   |
| `checkin` (stub) | 22    |
| `close`          | 336   |
| `logging`        | 248   |
| `month`          | 619   |
| `pots`           | 427   |
| `projection`     | 620   |
| `reports`        | 262   |
| `schedule`       | 271   |
| `what`           | 254   |
| `types`          | 247   |
| `stub`           | 7     |

**Purity:**

- The engine is pure. It imports only `../domain/*` and sibling engine modules, with no I/O, `fetch`, `process` or `Math.random`.
- The only clock use is `todayIn(POCKET_TIME_ZONE, new Date(<stored timestamp>))`, which converts a given timestamp to a Paris date (`month.ts:282`, `schedule.ts:155`).
- Europe/Paris is hard-coded through `POCKET_TIME_ZONE`.

**On the phone.** It runs most figure functions (§4). It lacks the "write-side" engine calls the server makes: `automaticToLog`, `closeSnapshot`, `moveMoney`, `changeStartDay`, `instalmentSchedule` (used only in forms), the reports functions, `yearGrid` and `weekReview` (a stub).
