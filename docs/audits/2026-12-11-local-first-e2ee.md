# Local-first and end-to-end encryption: architecture audit

11 December 2026. Report only: no code, spec or design file was changed. It answers one question for every piece of Pocket's data and logic: **where does it live and run today, does that need the server to read plaintext, and what does it become once the server only holds ciphertext?** The design that answers the gaps is [2026-12-11-local-first-e2ee-design.md](../superpowers/specs/2026-12-11-local-first-e2ee-design.md).

## How this was checked

- **Code:** this worktree at `d0fd07a`, which is `main` (`3f8ad52`, production runs `2d0528f` plus docs) plus Phase 6's contract commit (Task K1). Branch `phase-6` (`77db87c`) was read with `git show`, not checked out. Paths are relative to the repo root; `services/` means `apps/web/src/server/services/`.
- **Method:** `graphify query` to locate code, then the files themselves. Two delegated reads (the mobile data layer, the web client and ops) were spot-checked against the cited lines.
- **Production:** not touched. Row counts come from the Phase 5 ship report (11 December: 14 transactions, 10 lines, 3 accounts, 1 pot, 20 `sync_ops`, 7 migrations, then `0007_habits` with Phase 6).

## The short version

1. **The server is the brain today.** It holds the only complete copy of the data, runs every write rule, and computes every figure the web shows. Of the 64 routes in `apiRoutes`, every one except `health` and the coming `app/release` reads or writes plaintext rows. Many also write on a GET: `ensureAutomaticLogged` materializes automatic entries before the summary, bootstrap, the close, ahead and reports.
2. **Postgres enforces correctness.** Nine unique keys (two of them partial), six CHECK constraints, about twenty foreign keys with RESTRICT, SET NULL or CASCADE, advisory locks around sync and the close, and repeatable-read snapshots. Under E2EE none of this can run on the server.
3. **The phone is a cache, not a store.** Its SQLite holds the last `GET bootstrap` as **one JSON blob** (13 budget months, plus server-computed balances) and a queue of six op kinds. Every plan, account, pot, group, setup, settings, close, reopen, move-money and pending-transfer write is online-only. The phone never materializes automatic entries, never purges, and never computes a balance from scratch: it moves the server's figure by what its queue changes.
4. **The web has no local data at all.** Every page is a Server Component reading Postgres through `load-*.ts` loaders, and writes go to a route then `router.refresh()`.
5. **The engine is the asset.** `packages/shared/src/engine` (13 modules, about 3,600 lines) is pure, and the phone already runs most of its figure functions offline, proven equal to the server's (`offline-online.test.ts`). The write-side rules, by contrast, live in about 5,600 lines of Drizzle services: the transaction write path, close and reopen, late-change carries, automatic materialization, start day, move money, set-aside and instalment. Those must be ported to code that runs on the clients.
6. **Phase 6 has added no server code yet.** It has its contracts, migration `0007_habits` (`check_ins`, `closed_month_edits`), two sync kinds the server answers `unsupported`, and placeholders. Its check-in route, export routes and closed-month log are still to be written, so they can be written in the shape local-first needs. See [§8](#8-what-phase-6-adds).
7. **Plaintext copies outside Postgres:** nightly `pg_dump` files in `/opt/pocket-backups` (gzip, unencrypted, 14 days, no offsite copy); Cloudflare, which terminates TLS and sees every body; Docker logs, where a failed Drizzle query prints its bound parameters; and the phone's `pocket.db`, which Android may copy to Google's cloud backup (`allowBackup` is left at Expo's default, true).

---

## 1. Data inventory: every table

All tables are in `packages/db/src/schema.ts` (16 tables, migrations `0000`–`0007`). "Plaintext need" says why the server reads the column today. "Under E2EE" says where it goes under the recommended design: an **encrypted record** in the client's store, synced as ciphertext.

| Table | What it holds | Who reads it on the server today | Plaintext need today | Under E2EE |
| --- | --- | --- | --- | --- |
| `settings` | singleton: default account, `reminders` jsonb, `setup_step`, `setup_done_at` | every service through `ensureSettings`, setup, the automatic loop (default account), the Phase 6 banner (reminder day and time) | yes: setup gating (409 `setupNotStarted`), automatic entries' fallback account | encrypted record with a fixed id (`settings`). Setup state is local. |
| `month_start_rules` | `from_month`, `start_day` | every budget-month computation (`budgetMonthRange`), `setStartDay` | yes: every figure depends on it | encrypted records keyed by `from_month` (deterministic id) |
| `accounts` | name, kind, starting balance and date, archive, `checked_on` | balances, pot checks, loan rules, close (`endedBy`) | yes | encrypted records |
| `pots` | account, name, icon, starting balance, target | pot coverage on every write (`availableIn`), balances | yes | encrypted records |
| `groups` | name, icon, color, order | plan, reports by group, `deleteGroup` (409 when it has lines) | yes | encrypted records; "has lines" checked on the client |
| `lines` | kind, amount, frequency, week day, anchor, due day, start/end, flags, pot links, loan link, instalment | the whole engine (`planFor`), automatic entries, due items, close | yes | encrypted records |
| `line_overrides` | `line_id`, `month`, `amount`, unique (`line_id`, `month`) | plan, skip, move, close (skips) | yes | encrypted records keyed by (`line_id`, `month`) (deterministic id) |
| `transactions` | type, amount, date, `counts_for`, account and pot refs, line, description, name, emoji, source, `occurrence_month`, `deleted_at`, `client_op_id` | everything: summary, search, balances, pot coverage, close, late changes, reports | yes | encrypted records; automatic ones get a deterministic id from (`line_id`, `occurrence_month`) |
| `tags`, `transaction_tags` | tag names (unique case-insensitive), links | search, write path (`resolveTags`) | yes | tags as encrypted records keyed by the folded name; the links fold into the transaction record (`tags: Id[]`) |
| `pending_transfers` | kind, from/to account and pot, amount, source transaction, done, deleted | the pot rules, _C’est fait_, the close's leftover | yes | encrypted records |
| `carried_entries` | `into_month`, signed amount, reason, `from_month`, line | `leftToSpend` (carried in), reopen | yes | `rollover` and `leftover` stay records written by the close; `lateChange` becomes **derived** (computed from the snapshot and the current rows, not stored) |
| `month_closes` | month (unique), closed/reopened, leftover choice, `snapshot` jsonb, `effects` jsonb | close, reopen, `automaticReach`, months list | yes | encrypted records keyed by month |
| `closed_month_edits` (Phase 6) | month, transaction, kind (`added` … `restored`) | not written yet | yes | encrypted records keyed by (month, transaction), written by the client's command layer |
| `check_ins` (Phase 6) | `week` (unique), `done_at` | not written yet | yes | encrypted records keyed by week |
| `sync_ops` | `op_id`, `received_at`, `result` jsonb | the sync endpoint's idempotency ledger | holds results, not user data, but the results carry French reasons about the user's rows | replaced by the relay's change log: idempotent by (record slot, device, clock), no results to store |

**Nothing in today's schema is account information or a metric.** There is no `users`, `sessions` or device table: login was dropped in `0003_drop_auth`, and the Google accounts design adds `users`, `identities`, `pockets`, `pocket_members`, `sessions` and `auth_attempts` later. Under the owner's point 4, those are exactly what stays in plaintext on the server (design § Data split).

## 2. Data inventory: every route

Every handler goes through `serviceRoute` (`apps/web/src/server/api.ts:147-164`), parses with the shared zod contract and answers without credentials (`api.ts:13`). 64 routes are declared and 58 implemented. The six missing are `pots/[id]/unarchive`, `check-in` GET and POST, `export.json`, `export.zip` and `app/release`, all owned by Phase 6.

**Plaintext need, in one line:** every route but `health` and `app/release` reads plaintext rows, and every write checks other rows (foreign keys, pots in their accounts, closed months) or computes amounts (pot coverage, late-change carries). Grouped:

| Group | Routes | What the server does beyond storing | Under E2EE |
| --- | --- | --- | --- |
| Health | `GET health` | `select 1`, the deployed commit | unchanged, public |
| Settings, setup | `GET/PATCH settings`, `POST settings/start-day`, `GET/PATCH setup`, `POST setup/before-pocket` | creates the settings row on first read; `setStartDay` (`settings.ts:130-174`) runs `changeStartDay` under a row lock; before-pocket deletes and reinserts the month's entries under an advisory lock | client commands; no route |
| Accounts, pots | list, create, patch, archive, unarchive, `correct`; pots likewise | balances over the full history (`balances.ts:40-109`); a pot needs a savings account; an account's kind is locked once used; the default account can't be a loan; `correctBalance` writes an adjustment | client commands; balances computed locally over the full local history |
| Groups, lines, overrides | CRUD, archive, `overrides/[month]`, `instalment`, `set-aside` | delete refused when a group has lines (FK RESTRICT); a line's frequency switch deletes its overrides; `instalmentSchedule`; set-aside may create a pot | client commands |
| Transactions, tags | `GET transactions` (search), `PUT`/`DELETE`/`restore` | **search in SQL** with accent folding over names and amounts (`transactions.ts:284-330`); the write path (below) | search over the local store; writes are client commands |
| Bootstrap, sync | `GET bootstrap`, `POST sync` | bootstrap **writes**: automatic entries, the 30-day purge, the 90-day ledger prune, the settings row; sync applies ops through the services in one locked batch, then runs `ensureAutomaticLogged` | replaced by the encrypted relay (`GET/POST sync/changes`) |
| Months, due, move | `GET months`, `summary`, `due/validate`, `due/skip`, `plan/move`, `GET subscriptions` | summary runs `ensureAutomaticLogged` then `leftToSpend`, `planFor`, `lineProgress`, `dueItems`; skip and move refuse a closed month | engine on the client (already true on the phone) |
| Transfers | `GET pending`, `done`, `PATCH`, `DELETE`, `restore` | pot ceilings (`potAvailable`), no future date, a restore checks the expense is still live | client commands |
| Close | `GET/POST months/[m]/close`, `reopen` | the whole close (§3.4) under an advisory lock | client command, with a "caught up" precondition (design § Sync) |
| Ahead, reports | `GET ahead`, `ahead/year`, `reports/monthly`, `reports/groups` | each **writes** automatic entries first, then `comingMonths`, `milestones`, `yearGrid`, `monthlyTotals`, `spendingByGroup` over every month | engine on the client |
| Phase 6 (declared) | `GET check-in`, `POST check-in/done`, `GET export.json`, `export.zip`, `GET app/release`, `POST pots/[id]/unarchive` | planned: `weekReview` with Paris time; an idempotent upsert per week; every table read in one repeatable-read transaction, CSVs zipped with `fflate`; the APK's release record | check-in and export on the client; `app/release` unchanged (no user data) |
| Outside `/api` | `GET /pocket.apk`, `proxy.ts` on `/add?edit=` | `proxy.ts` reads `transactions.type` to 404 a row that can't be edited | the APK stays; the proxy check moves into the client page |

## 3. Server-side computation and the rules it enforces

Each item: where it runs, what it needs, and what it becomes. The moves are designed in the spec's § Commands and § Sync.

### 3.1 `loadMonthInput` / `loadWithRules` (`services/months.ts:76-147`)

Builds the engine's `MonthInput` from Postgres: the month's range, the transactions counting for it (plus this week's rows from neighbouring months), the **whole plan**, every carried entry, pending transfer and close, accounts, and pots with balances over every transaction. Called by the summary, close, `carryLateChanges`, `ensureAutomaticLogged`, move, subscriptions, reports and ahead.
**Plaintext:** yes. **Under E2EE:** the phone's `monthInputFor` (`apps/mobile/src/data/month-input.ts:24-49`) already builds the same input from its cache. It moves to `packages/shared` and reads the full local store instead of a 13-month cache.

### 3.2 `ensureAutomaticLogged` (`services/automatic.ts:73-139`)

Logs every due automatic line, from the month after the last close to today, as a `source: "automatic"` transaction with a **server-generated id**. It runs on GET requests and after every sync batch, so entries appear "whether or not anyone opened the app". The partial unique index `transactions_automatic_occurrence_key` (`schema.ts:314-316`) with `onConflictDoNothing` makes concurrent web and phone calls write one row. A deleted entry is never logged again, because the engine skips an occurrence with any row, deleted or not, and the purge spares those rows. A month with a close row, closed or reopened, is never materialized (Phase 5).
**Plaintext:** yes. **Under E2EE:** each client materializes, with a **deterministic id** derived from (`line_id`, `occurrence_month`) so two devices produce the same record and merge, and a delete is a tombstone with that same id. Entries now appear only when a device opens. That is already how the phone shows them offline (counted at the planned amount, `docs/superpowers/plans/2026-12-08-v1-roadmap.md` §2.4), so nothing visible changes.

### 3.3 The transaction write path (`services/transactions.ts:913-1051`)

In order: lock the pots in id order; `checkPots` (a pot belongs to its account); the line, or `lineId = null` with the note `lineGone`; `countsFor`; tags created on the fly (unique case-insensitive); refuse a future date. Then the pot payment sized by `spendFromPot` over **every** row touching the pot plus its undone pending transfers (`availableIn`, `:634-665`), the insert (idempotent on id), `carryLateChanges`, and the `closedMonth` note. FK violations map to 404, the automatic key to 409.
**Plaintext:** yes. **Under E2EE:** the same rules run in a client command over the local store. Two cases can't be refused at write time any more, because two offline devices each saw a valid state: a pot overdrawn by two concurrent expenses, and a write into a month the other device closed. Both already have a defined outcome (the pot covers what it has, a late change is carried), so they become merge-time recomputations, not rejections.

### 3.4 Month close and reopen (`services/close.ts:335-537`)

The close: automatic entries first, an advisory lock, months close in order (not the current or a future month), `closePreview` then `closeSnapshot`, skip unresolved due items (overrides 0, the replaced ones kept in `effects`), rollover carries, the leftover (pending transfer `leftoverToPot`, `coverFromPot`, or a carry), archive a paid-off loan and ended instalment lines, then the `month_closes` row. The reopen: only the latest live close; delete the month's carries and its late changes; soft-delete the undone leftover transfer; restore overrides; unarchive; set `reopened_at`.
**Plaintext:** yes. **Under E2EE:** a client command writing several records at once (one local transaction, one batch of changes). Every record it writes gets a deterministic id (the close by month, its carries by (month, line) or (month, `leftover`), its pending transfer by (month, kind)), so two devices closing the same month offline produce the same records and merge. The precondition "this device has every change" is new (spec § Sync, Closing a month).

### 3.5 `carryLateChanges` (`services/close.ts:539-594`)

Called inside every write that touches a closed month (transactions, due validation, transfers). It recomputes `closePreview().lateChange` for that month, subtracts what was already carried elsewhere, and upserts one `lateChange` carry into today's month on the partial unique index `carried_entries_late_change_key`.
**Plaintext:** yes. **Under E2EE:** stored, it would diverge: two devices writing into one closed month offline would each upsert a different net. It becomes **derived**: the engine already has `lateChange(snapshot, recomputed)`, so a closed month's late change is computed when read. Which open month it lands in becomes a rule (the month open when it was first seen, recorded once as a small record keyed by (from month, into month)) rather than "today's month at write time". Spec § Commands, Derived values.

### 3.6 The sync endpoint (`services/sync.ts`)

One DB transaction per batch, a 15 s lock timeout, a global advisory lock, each op in a savepoint, replayed results from `sync_ops`, failures mapped to `rejected` with a code. **No base version or clock:** an upsert carries the full row and the later write wins. After the batch, `ensureAutomaticLogged`.
**Plaintext:** yes, it runs the services. **Under E2EE:** an encrypted relay that stores changes without applying them. Idempotency by (slot, device, clock) stays on the server; validation, rejection and merging move to the clients.

### 3.7 Bootstrap (`services/bootstrap.ts:58-179`)

Writes first (automatic entries, the purge, the ledger prune, the settings row), then reads, in one repeatable-read transaction, 13 months of transactions (plus rows counting later and every instalment-line row), the whole plan, accounts and pots **with server-computed full-history balances**, and all pending transfers, carried entries and closes.
**Plaintext:** yes. **Under E2EE:** a new device downloads every encrypted record (spec § Sync, A new device). There is no 13-month window: the local store holds everything, which the full-history balances and pot coverage need anyway.

### 3.8 The 30-day purge (`transactions.ts:1177-1193`, only from bootstrap)

Hard-deletes soft-deleted transactions older than 30 days, except rows on lines in months the automatic loop can still reach.
**Under E2EE:** a purged row that another device still holds would come back at its next sync. Tombstones stay forever: the record keeps its id, `deletedAt` and clock, and its contents are wiped after 30 days. That costs a few dozen bytes per deleted row.

### 3.9 Other server-only computation

| Computation | Where | Under E2EE |
| --- | --- | --- |
| Reports | `services/reports.ts` (`monthlyTotals`, `spendingByGroup`, `plannedByGroup`, `lateChangeRows`, `liveClose`) | engine on the client; the web had them server-side, the phone has none yet |
| Ahead, year grid | `services/ahead.ts` | engine on the client (the phone already runs `comingMonths` and `milestones`) |
| Move money | `services/move.ts:38-108` (`moveSources`, `moveMoney`, refuses a closed month) | client command |
| Subscriptions | `services/subscriptions.ts` | engine on the client (the phone already does) |
| Line operation count | `services/lines.ts:630` | local count |
| `createOnce` idempotent creates | `services/create-once.ts:28-58` | not needed: a client-chosen id written twice is the same record |

## 4. Rules Postgres enforces today

Under E2EE the server stores opaque blobs, so every rule below moves to the clients. The spec's § Commands lists how each one is kept.

| Kind | Rule | Where | How it is kept client-side |
| --- | --- | --- | --- |
| Unique | one settings row | `schema.ts:160` | fixed record id |
| Unique | one start-day rule per `from_month` | `:167` | deterministic id from `from_month` |
| Unique | one override per (line, month) | `:270` | deterministic id |
| Partial unique | one live automatic entry per (line, occurrence) | `:314-316` | deterministic id; a delete is a tombstone with that id |
| Unique | tag names case-insensitive | `:333` | deterministic id from the folded name |
| Unique | one close per month | `:419` | deterministic id from the month |
| Partial unique | one late-change carry per (from, into) | `:411-413` | late change becomes derived (§3.5) |
| Unique | one check-in per week (Phase 6) | `:458` | deterministic id from the week |
| Unique | `sync_ops.op_id` | `:467` | the relay's idempotency key |
| CHECK | amounts > 0 (adjustments ≠ 0); due day 1–31; week day 1–7; start day 1–31; pending transfer amount > 0 | `:171-174`, `:250-252`, `:320-323`, `:389` | already in the zod schemas (`packages/shared/src/domain`); every record is parsed on write and on read |
| FK RESTRICT | accounts, pots and groups can't be deleted while used | about 12 FKs | command checks; at merge, a dangling reference reads as absent (below) |
| FK SET NULL | a deleted line makes its rows _hors plan_; deleted pots and transactions null their references | 8 FKs | readers treat an unknown id as null ("tolerant reads"), which is what SET NULL produced |
| FK CASCADE | overrides with their line, tag links with their transaction | 3 FKs | readers ignore children of a deleted parent; the command deletes them too |
| Locks | sync batch, close and reopen, before-pocket (advisory); pots → transaction → pending transfers row order; repeatable-read snapshots | `transactions.ts:33-37` and others | one local writer per device (a serial command queue); deterministic ids across devices |

## 5. The phone (`apps/mobile/src/data/**`)

| Piece | Today | Plaintext on the server? | Under E2EE |
| --- | --- | --- | --- |
| Storage | `pocket.db`: table `cache` holds the whole bootstrap as **one JSON blob** under key `bootstrap`; table `ops` the queue (JSON per row); `ops_unreadable` rows set aside (`sqlite-storage.ts:56-73`). `LOCAL_SCHEMA_VERSION = 1`; a bump drops the cache, never the queue | n/a | a real local store: one row per record (id, kind, clock, JSON body, deleted flag), in a SQLCipher database; the queue becomes the outbox of encrypted changes |
| Contents | 13 budget months of transactions (plus later-counting and instalment rows), the whole plan, server-computed balances, all pending transfers, carries and closes | the server computes the balances and decides the window | everything, all history; balances computed locally from scratch |
| Refresh | full replace from `GET bootstrap`, never a merge (`store.ts:790-827`) | yes | merge of pulled changes by record |
| Queue | six kinds queued (`tx.upsert`, `tx.delete`, `tx.restore`, `due.validate`, `due.skip`, `transfer.done`); reducer rules (an edit replaces a queued create, an undo of an unsent delete removes both, `parked`); failure after a rejection or three 5xx; batches of 100 | the server applies them | every write is a local command; the outbox holds record changes; no rejection by the server on content |
| Optimistic figures | `applyQueue(cache, queue)` (`view.ts`) then `monthInputFor`; balances as `f(merged) − f(cached)` over the server's figure (`view.ts:4-9`) | needs the server's balance | no optimism needed: the local store is the truth |
| Online-only writes | move money, undo of a sent skip, pending-transfer edit/delete/restore, close, reopen (store); every plan, account, pot, group, setup and settings write (screens, through `api`) | yes | all work offline |
| Not covered | months before the window (live `monthSummary`, `transactionsList` kept in memory), search (server SQL), reports and year grid (not on the phone) | yes | all local |
| Identity and keys | none: no token, no device id, no `expo-secure-store`; `crypto.ts` only polyfills `getRandomValues` | n/a | device id, session token, keys in the Keystore through `expo-secure-store` |
| Backup | `allowBackup` left at Expo's default (true): the plaintext `pocket.db` is eligible for Google's cloud backup; `usesCleartextTraffic` true | n/a | `allowBackup: false` (spec § At rest) |

**Engine functions the phone does not run today:** `automaticToLog`, `closeSnapshot`, `moveMoney`, `changeStartDay`, `monthlyTotals`, `spendingByGroup`, `plannedByGroup`, `lateChangeRows`, `yearGrid`, `yearGridColumns`, `weekReview` (a stub). These are the ones the move adds.

**Side finding:** `deviceStorage()` (`apps/mobile/src/data/device.ts:29-34`) doesn't forward `unreadableCount`, so unreadable queue rows are never counted in the sync status on a device. A small bug, independent of this project.

## 6. The web

| Piece | Today | Under E2EE |
| --- | --- | --- |
| Reads | every page is a Server Component reading Postgres through `load-*.ts` (`/`, accounts, activity, add, ahead, close, plan, reports, subscriptions, setup, the `(app)` layout's setup check) | the page shell is static; a client-side store (decrypted in memory, encrypted at rest in the browser) feeds the same props through the same `load-*` shapes, run in the browser |
| Writes | 89 client files write through `createApiClient` (about 45 methods) then `router.refresh()` (47 call sites) | local commands, then local reactivity; `router.refresh()` disappears |
| Engine | in the browser only for drafts and view helpers; every figure on load is computed on the server | every figure computed in the browser (as the phone does) |
| Local data | none (localStorage holds UI preferences only: banner dismissal, `pocket.activity.seen`, `pocket.plan.collapsed`) | an encrypted copy of every record in IndexedDB or OPFS; the key in memory or wrapped by a non-extractable device key |
| Offline | online only by design (patterns.md § Web: online only: "two queues on two devices is how conflicts start") | this decision reverses: the web gets the same outbox as the phone |
| Auth | none | Google sign-in (the accounts design), then the key unlock |

## 7. Ops and infrastructure

| Item | Today | Plaintext? | Under E2EE |
| --- | --- | --- | --- |
| Backups | `deploy/backup.sh`: `pg_dump` gzip into `/opt/pocket-backups`, 14 days, nightly cron and before each migration; no encryption, no offsite copy, no umask | **yes, the owner's real budget** | dumps hold ciphertext plus account rows; the plaintext dumps from before the migration are deleted on a schedule the owner approves (spec § Migration) |
| Transport | Cloudflare Tunnel terminates TLS; Cloudflare sees every request and response body | yes | Cloudflare sees ciphertext and metadata only |
| Logs | no app log line holds money, but `serviceRoute` rethrows non-`ServiceError` errors and a `DrizzleQueryError` message includes its bound parameters, so a failed query can print names and amounts to the Docker logs | sometimes | the data routes are gone; the relay logs sizes and ids only (spec § Metadata) |
| Analytics | no Sentry, no PostHog; `NEXT_TELEMETRY_DISABLED=1` | n/a | if added later: an allowlist of events with no amounts, names or descriptions |
| Health | `select 1` and the commit | no | unchanged |
| Secrets | `.env.production` (mode 600) holds the Postgres password | n/a | adds the Google client secret and the cookie secret (accounts design); no data key ever reaches the server |
| APK | `publish-apk.sh` builds against production and uploads `/opt/pocket/downloads/pocket.apk`; Phase 6 adds `pocket.apk.json` and a private release key | no | unchanged; the release key (off the VPS) becomes the trust anchor for the Android client |

## 8. What Phase 6 adds

Phase 6 is in progress on `phase-6`, in the main checkout. As of `77db87c` it has contracts and copy, no services.

| Phase 6 item | Plan (Phase 6 Decisions) | Plaintext need | Under E2EE | Rework if built as planned |
| --- | --- | --- | --- | --- |
| `check_ins` table, `POST check-in/done`, sync kind `checkIn.done` | idempotent upsert per week; `bootstrap` carries 8 weeks | yes | encrypted record keyed by week | the route and the sync case are dropped; the record and the phone's queued _Terminer_ carry over |
| `GET check-in` | server runs `weekReview(input, week, today, next?)` with Paris time | yes | the web computes it as the phone does | the route is dropped; `weekReview` (pure) is kept whole |
| `settings.reminders` sync kind | partial reminders, last write wins | yes | field of the settings record | the sync case is dropped |
| `closed_month_edits` table and log | written by the transactions service beside `carryLateChanges`, in the same DB transaction | yes | encrypted records written by the client command | the writing moves from the service to the shared command layer |
| Month summary's `checkIn` banner input | computed on the server | yes | computed on the client (the phone already will) | the summary field disappears |
| `GET export.json`, `export.zip` | server reads every table in one snapshot, zips 12 CSVs with `fflate` | yes | export built on the client from the local store | **small if the CSV and JSON builders are pure functions in `packages/shared`** taking the dataset; large if they are written against Drizzle in the service |
| `GET app/release`, `pocket.apk.json` | the APK's record | no | unchanged | none |
| APK update, private release key | download, SHA-256, system installer; the Phase 6 APK is the last installed by hand (uninstall, then install, the cache rebuilt from the server) | no | unchanged | none. **Ordering matters:** that uninstall wipes the phone's data, which is safe only while the server still holds everything. It must happen before local-first ships, as Phase 6 plans |
| The update dialog's copy | _Elle s’installe par-dessus l’actuelle. Tes données restent sur le serveur._ | n/a | data stays **on the phone** | one string in 09-content |
| Notifications | local, scheduled from the cache after each sync and save | no | unchanged (read from the local store) | none |
| `pots/[id]/unarchive` | new route | yes | client command | the route is dropped |

**Cheap now, expensive later.** Three things the Phase 6 session can do at no cost to its own plan, so less is thrown away: write the export's CSV and JSON builders as pure functions in `packages/shared` (the route only loads and calls them); write the closed-month log's "which months a write touches" rule as a pure function beside `lateChange`; and keep `weekReview` taking a `MonthInput` (it does). The spec repeats these as a message for the coordinator to relay.

## 9. Size of the move

| Measure | Figure |
| --- | --- |
| Tables | 16 (14 domain tables become encrypted record kinds; `sync_ops` is replaced) |
| Routes | 64 declared; after the move about 15 remain (auth, account, devices, sync relay, key envelopes, pairing, data home, health, release) |
| Server services to port to client commands | 23 files, about 5,600 lines of non-test code; the largest: `transactions.ts` 1 193, `lines.ts` 641, `close.ts` 594, `transfers.ts` 383, `months.ts` 298, `sync.ts` 252 |
| Engine | 13 modules, about 3,600 lines, pure: kept as is |
| Phone data layer | rewritten around a record store; the queue's reducer rules and failure states carry over |
| Web | every `load-*.ts` loader and 47 `router.refresh()` call sites |
| Production data to migrate | small: 14 transactions, 10 lines, 3 accounts and 1 pot on 11 December, growing with daily use until the migration |
