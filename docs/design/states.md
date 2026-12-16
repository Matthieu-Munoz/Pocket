# State machines

[Motion rules and exceptions](06-motion-haptics.md) · [Interaction catalogue](motion/coverage.md)

Every machine Pocket runs, as built after local-first (Phase 7, resilience pass, Task R1): its states, the events that move it, the guards, the file that holds it and the tests that pin it. Below each table, the transitions that are **missing or unreachable**, each with its id in the Phase 7 plan's [findings ledger](../superpowers/plans/2026-12-14-phase-7-release.md#findings-ledger) (`R<n>`). Screens follow [patterns.md](patterns.md); copy comes from [09-content.md](09-content.md). The hostile cases of Review Focus 1 (double submits, kills, the clock, the zone, Paris midnight) are listed per machine with the test that holds each.

Conventions: a state is in `code`; an event is what the code calls or receives; "guard" is the condition the code checks before it moves. "—" means the event is ignored in that state (the machine stays where it is). Files are relative to the repo root.

Contents: [Commands](#commands) · [Corrected clock](#the-corrected-clock) · [Phone local store](#the-phones-local-store-controller) · [Web tabs](#the-webs-tabs-leader-and-followers) · [Sync runners](#the-sync-runners-outbox-and-cursor) · [Keys and launch](#keys-at-launch-android) · [First envelope](#the-first-envelope) · [Pairing](#pairing) · [Sync mode and data home](#sync-mode-and-the-data-home) · [Migration](#the-owners-migration-migratefromlegacy) · [App lock](#the-app-lock) · [In-app update](#the-in-app-update) · [Notification scheduler](#the-notification-scheduler) · [Check-in](#the-check-ins-done-state) · [Add's draft](#adds-draft) · [Snackbar's place](#the-snackbars-place-android) · [Month close](#the-month-close) · [Pending transfers](#pending-transfers) · [Automatic lines and due items](#automatic-lines-and-due-items) · [Setup](#setups-resumable-steps) · [Month switcher](#the-month-switchers-away-state) · [Offline and online](#offline-and-online) · [Export](#the-export)

---

## Commands

`packages/shared/src/commands/` (`runCommand`, one rule per type in `run.ts`). Not a machine of its own: every write is one command, parsed (`commandSchema`), then its rule returns the records to write; the store stamps, seals and persists them. The store runs commands one at a time (its queue), so two taps are two commands in order, never interleaved.

| Property                    | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Pinned by                                                                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Idempotent by a client id   | `transaction.upsert` (its `id`), `due.validate` and `transfer.done` (their `transactionId`), `account.correct` (its `transactionId`), `account.create`, `pot.create`, `group.create`, `line.create` and `instalment.create` (their optional `id`), `setAside.create` (`billId`, `savingsLineId`, a new pot's `id`): a second run with the same id answers the stored row and writes nothing new. A create sent without its id gets one from the rule (`ctx.newId`), so a double submit of that call would make two; every call site on both apps sends its id (checked in wave 7a)                                                                                   | `hostile.test.ts` § a double submit, § a double submit of a create; `due.test.ts`, `late-changes.test.ts`, `set-aside.test.ts`, `accounts.test.ts`                                                              |
| Idempotent by a natural key | `checkIn.done` (the week's Monday), `automatic.materialize` (`idFor("transaction", [line, month])`), `due.skip` and `lineOverride.put` (`[line, month]`), `month.close` (`[month]`; closed again with the same leftover, nothing written)                                                                                                                                                                                                                                                                                                                                                                                                                            | `hostile.test.ts`; `close.test.ts`; `automatic.test.ts`                                                                                                                                                         |
| Idempotent by state         | `*.archive` and `*.unarchive`, `transaction.delete` / `restore`, `transfer.delete` / `restore`, `month.reopen` on a row already in that state: the stored row answered, nothing written (R3). The first `archivedAt` stays. `group.archive` again writes only the lines made active since; a reopen leaves a line or an account brought back by hand as it is. `line.delete` and `group.delete` again: `not_found`                                                                                                                                                                                                                                                   | `hostile.test.ts` § a repeat that changes nothing; `close.test.ts`, `groups.test.ts`                                                                                                                            |
| Idempotent in the store     | `plan.move` is relative (a move of money), so its rule can't tell a repeat: `LocalStore.run` does, by the body's `id`. An id that already ran writes nothing and answers the first result, what undo needs; once the store was opened again (a restart, another tab leading) it answers `conflict`, _Ce montant est déjà déplacé_. The last 20 ids are kept in the store's meta (`movesDone`), in the same commit as the move's rows, of this device alone: never sealed, sent or exported. A refused move keeps no id. Each opened move sheet or dialog makes one id and sends it at every try; its busy guard stays. A move sent without an id runs each time (R2) | `local/move-once.test.ts`; `hostile.test.ts` § a double submit of a create; `tabs.test.ts` (the leader gone before it answers); `MoveSheet.sync.test.tsx`, `store-writes.test.ts` (phone); `home.spec.ts` (web) |
| Today                       | `ctx.today` is the store's corrected clock ([§ The corrected clock](#the-corrected-clock)) read in `Europe/Paris` (`StoreContext.today(correctedWallMs)`), never the device's zone. The budget month turns at Paris midnight on its first day (start day 5: 4 January 23:00 UTC); the check-in's week at Monday's Paris midnight; `month.close` is refused (`conflict`) before the month's last day is over                                                                                                                                                                                                                                                          | `hostile.test.ts` § the clock; `notifications/scheduler.test.ts`                                                                                                                                                |
| The clock set to 2030       | Once the relay's `Date` is known (a `clock_skew` on a push, or the check before each pulled page lands and before the tombstone wipe, on both apps), the store's today is the relay's; on the phone it stays so offline, whatever the clock is set to (G-5). Then `automatic.materialize` logs nothing past the real month, and the future-date guard (`body.date > ctx.today`) refuses `transaction.upsert`, `due.validate` and `transfer.done` dated in 2030. Before any relay date is known the device clock stands (a phone offline from its first launch logs up to 2030; zero clock, so they merge). Nothing closes by itself; nothing is lost                 | `hostile.test.ts` § the clock (a store at 2030, the relay's date known or not); `clock.test.ts` (shared and phone); `sync-runner.test.ts`, `sync.test.ts`, `tabs.test.ts`; the stress verdict's `future`        |

**Missing:** nothing known. R2 fixed in the owner's round 3 (lane move-once), R4 in wave 7b (core C1).

## The corrected clock

`packages/shared/src/local/store.ts` (`correctedAt`, `anchorClock`, `keepClock`, `setClockOffset`). One clock for the commands' today, the records' clocks (HLC), the tombstone wipe and the close; on the phone every screen's today too (`apps/mobile/src/data/today.ts`: `deviceToday`, `correctedNow`) and the automatic entries' next midnight. The phone ties it to Android's since-boot clock (`apps/mobile/modules/pocket-clock`: `elapsedRealtime`, which counts deep sleep and outlives the app, and `BOOT_COUNT`), which no setting moves. The anchor (the relay's time, the since-boot time, the boot) is in the store's meta, of this device alone: never sealed, sent or exported.

| State      | The corrected now                                                       | Event                                                      | Next                                                                                                                            |
| ---------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `unknown`  | the device's clock (Cloud Sync off, or no relay date yet)               | a relay `Date`, or a `clock_skew`                          | `anchored` on the phone, `offset` on the web                                                                                    |
| `anchored` | the anchor plus what the since-boot clock counted since                 | the wall clock set by hand, offline or not; the app killed | `anchored`: nothing moves                                                                                                       |
| `anchored` | —                                                                       | a relay `Date`                                             | `anchored` again (written at most once a minute while right); moved by more than 5 s, the last pull's time is forgotten         |
| `anchored` | —                                                                       | the app goes to the background                             | `anchored`, the anchor and the offset kept as they read now: a restart starts from the latest ones (C-2)                        |
| `anchored` | —                                                                       | the phone restarts                                         | `kept`                                                                                                                          |
| `kept`     | the wall clock plus the kept offset, never before the anchor's time     | a relay `Date`                                             | `anchored` on the new boot                                                                                                      |
| `kept`     | —                                                                       | the app goes to the background                             | `kept`, nothing written: this clock is the wall clock's word, and tied to the boot it would stand once the wall clock was right |
| `offset`   | the wall clock plus the offset (the web: no clock there outlives a tab) | a `clock_skew`, or a relay `Date` more than 5 minutes off  | `offset`, the new one; the last pull's time is forgotten                                                                        |

On a correction, unsent rows stamped ahead are stamped again. The limit (C-2): the offset is kept at the moment Pocket goes to the background, so a clock changed while Pocket is in the background or closed, then a phone restart before Pocket opens again, is not seen. `kept` is then off by that change, until the next relay date. A browser's clock changed by hand while offline is accepted. `packages/shared/src/local/clock.test.ts`, `apps/mobile/src/data/local-store/clock.test.ts`, `data/today.test.ts`.

## The phone's local store (controller)

`apps/mobile/src/data/local-store/controller.ts` (owned by sync). `open`, `startWithKey`, `setAside` and `wipe` run one at a time in the order asked (`serial`).

| State        | Event                           | Guard                                 | Next                                                                                      |
| ------------ | ------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| `opening`    | `open()`                        | store and key read                    | `ready` (the runner starts)                                                               |
| `opening`    | `open()`                        | no key, no data                       | `noKey`                                                                                   |
| `opening`    | `open()`                        | data, its key gone                    | `keyMissing` (the store moved aside `key_missing`)                                        |
| `opening`    | `open()`                        | the database throws                   | `failed`                                                                                  |
| `failed`     | `open()`                        | —                                     | as `opening` (Home's failed state asks again)                                             |
| `noKey`      | `startWithKey(entry)`           | the first run, pairing, the migration | `ready`                                                                                   |
| `keyMissing` | `startWithKey(entry)`           | the restore (pairing, the 12 words)   | `ready`                                                                                   |
| `ready`      | `startWithKey(entry)`           | a key moving the store                | `ready` under the new key (old runner stopped, old store closed)                          |
| `ready`      | `startWithKey(entry)`           | the new key's store fails to open     | `failed` (listeners told; Home's retry opens the saved key's store)                       |
| `ready`      | `setAside(entry)`               | a stopped copy, a new key             | the old store aside `stopped` (never resumed), `ready` empty under the key                |
| `ready`      | `setAside(entry)`               | fails once the old store closed       | `failed` (listeners told)                                                                 |
| `ready`      | `switchKey(entry)`              | a rotation, a handover                | `ready` empty under the new key, the asides resealed                                      |
| `ready`      | `switchKey(entry)`              | fails once the old store closed       | `opening`, then `open()` again (as `wipe`): the saved key's store                         |
| any          | `wipe()`                        | removed                               | `noKey` (key removed, mode `cloud`, first envelopes cleared)                              |
| any          | `wipe()`                        | `removeEverything` throws             | `opening`, then `open()` again: nothing removed                                           |
| `ready`      | `onBackground` / `onForeground` | —                                     | `ready` (the corrected clock kept, the snapshot written; the runner's foreground trigger) |

Asides: `asides()` lists the copies moved aside (`key_missing`, `stopped`); `unsentCount()` is the outbox plus every aside not restored; `discardUnsent` needs the typed confirmation.

What the screens build from the state is keyed on `getStateVersion()`: it moves once per write, and once for a whole pull however many pages it has, at its last page or when a cut sync stops (Y7). A write made during a long pull shows at once, with the pages landed by then: `controller.test.ts` § a long pull.

R6 (a failed `startWithKey` left `ready` on a closed store; `setAside` left `opening` silently) fixed in wave 7b (core C1): `controller.test.ts` § R6.

## The web's tabs (leader and followers)

`apps/web/src/local/tabs.ts` (owned by sync). One Web Lock per Pocket; the tab holding it is the leader.

| Role / phase         | Event                                        | Next                                                                             |
| -------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| — / `opening`        | the lock granted, keys present               | `leader` / `opening` → `ready` (store open, runner started)                      |
| — / `opening`        | the lock granted, no keys                    | `leader` / `locked` (the unlock screen)                                          |
| `leader` / `locked`  | `unlock(keys)`                               | `leader` / `opening` → `ready`; the followers get `unlock`                       |
| `leader` / `opening` | the store fails to open                      | every tab `failed`; the leader lets the lock go, the next waiting tab tries      |
| any / `failed`       | `retry()`                                    | asks for the lock again                                                          |
| — / `opening`        | another tab holds the lock                   | `follower` / `ready` once `state` arrives (the whole set), then `changed` deltas |
| `follower`           | a command                                    | `run` to the leader; the outcome comes back (`outcome`)                          |
| `follower`           | the leader closes (`leaving`, lock passed)   | `leader` / `opening` with the keys the leader handed (non-extractable handles)   |
| `leader`             | `switch` (a key moving the store)            | the store under the new key, `switched` to the asker                             |
| `leader`             | `keep` / `push` / `unsent` (sync-mode flows) | the leader runs them for the asking tab, answers `kept` / `unsentList`           |

## The sync runners (outbox and cursor)

Phone: `apps/mobile/src/data/local-store/sync-runner.ts`. Web: `apps/web/src/local/sync.ts` (both owned by sync; tabled here). A sync pushes the outbox (in batches), then pulls every page after the cursor, then wipes old tombstone data. Triggers coalesce (after a save, network back, foreground, launch, pull to refresh). Nothing in the outbox is ever dropped: a refused push leaves it; the cursor moves only with a page's rows.

| Phone state | Web state   | Entered when                                           | Leaves when                                                     |
| ----------- | ----------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| `idle`      | `idle`      | a sync pushed everything and pulled to the end         | a trigger                                                       |
| `sending`   | `syncing`   | a trigger, online, sync on                             | done (`idle`) or a failure                                      |
| `offline`   | `offline`   | no network                                             | the network back (a trigger)                                    |
| `failed`    | `failed`    | a server error                                         | retry after 5 s, 30 s, then every 2 min; or a trigger           |
| `expired`   | `signedOut` | `unauthorized` (session expired)                       | `sessionRestored` (a new sign-in); local work goes on           |
| `syncOff`   | `off`       | the relay answered `sync_off` (turned off elsewhere)   | `setSyncMode("cloud")`; the unsent changes stay and are counted |
| `local`     | —           | this phone is the data home: nothing goes to the relay | sync turned on (`setSyncMode("cloud")`)                         |

Guards: `clock_skew` corrects the clock ([§ The corrected clock](#the-corrected-clock); rows stamped ahead are restamped) and the push is tried once more. Both apps read "today" for the tombstone wipe on the **corrected** clock, and check the relay's last `Date` before it (`checkClock`). A push is held while the first envelope isn't on the relay (see below).

Both runners read "today" for the wipe on the corrected clock and check the relay's last `Date` before each pulled page lands and before the wipe (the web keeps it with `relay-date.ts`). The phone measures the `Date`'s age on the since-boot clock, so hours of deep sleep don't shift it (`relay-fetch.ts`). R5 (the web wiped on the browser's raw date) fixed in wave 7b (core C1).

## Keys at launch (Android)

`apps/mobile/src/keys/launch.ts` (`launchAction`), run by `launch-hook.ts`; key work (`key-work.ts`) holds it while a rotation or a key moving the store runs.

| Input (in this order)                                         | Action                                             |
| ------------------------------------------------------------- | -------------------------------------------------- |
| not signed in                                                 | `none`                                             |
| key work running                                              | `wait`                                             |
| rotation or migration step still being read                   | `wait`                                             |
| a rotation left halfway that can resume (`canResumeRotation`) | `resumeRotation`                                   |
| migration `begun`                                             | `migrate`                                          |
| `noKey`, migration `due`                                      | `migrate`                                          |
| `noKey`                                                       | `firstRun`                                         |
| `keyMissing`                                                  | `restoreKey`                                       |
| `ready`, first envelope `pending`                             | `firstRun`                                         |
| `ready`, first envelope `refused`                             | `pair`                                             |
| `ready`                                                       | `checkStale`                                       |
| `opening`, `failed`                                           | `wait` (Home shows the failed state and its retry) |

`handoverPath`: a key that came while a store is open under an older epoch of the same Pocket, or under a refused first envelope, `move`s every record under it (`moveToNewKey`); a stopped copy goes aside instead (`handover.ts`); otherwise `start`. Web: `apps/web/src/keys/gate-logic.ts` (`lockedRoute`: `newPocket`, `pair`, `dataHome`; `staleKey`; `resumeAtLaunch`; `stoppedCopy`).

## The first envelope

Phone: `controller.setFirstEnvelope`, `keys/first-run.ts`. Web: `apps/web/src/local/first-envelope.ts`, `keys/envelope.ts`.

| State     | Event                                           | Next                                                              |
| --------- | ----------------------------------------------- | ----------------------------------------------------------------- |
| none      | a new Pocket's first run (synced)               | `held` (phone `pending`, web `NEW`): the sync pulls, never pushes |
| `held`    | the envelope accepted                           | none: the push resumes (`syncNow`)                                |
| `held`    | the upload fails (offline)                      | `held`; tried again at the next open (web) or first-run retry     |
| `held`    | 409 `conflict` (another device's first run won) | `refused`: never tried again                                      |
| `refused` | a key by pairing                                | every record moves under it (`moveToNewKey`), then none           |

Two first runs at once: unit-tested only (local-first's _Left by_), the gate's emulator run (sync Y1).

## Pairing

`packages/shared/src/keys/pairing-flow.ts`; the relay's pairings (created, approved once, read once, expiring).

| Side      | State     | Event                              | Next                                                              |
| --------- | --------- | ---------------------------------- | ----------------------------------------------------------------- |
| new       | —         | `openPairing`                      | `waiting` (code shown with id, public key, secret S)              |
| new       | `waiting` | poll: waiting                      | `waiting`                                                         |
| new       | `waiting` | poll: approved                     | `approved` (the handover opened with S), then the pairing is gone |
| new       | `waiting` | poll: 404 (expired, read, refused) | `gone`: a new code                                                |
| new       | `waiting` | an answer made without S           | throws `tampered`: nothing taken                                  |
| approving | scanned   | not a Pocket code                  | _Ce code n’est pas un code Pocket._                               |
| approving | scanned   | _Ajouter_                          | approved; a second _Ajouter_ is refused (409)                     |
| approving | scanned   | expired before _Ajouter_           | 404: nothing sealed reaches anyone                                |

Hostile cases: expired mid-scan, expired after _Ajouter_ before the read (the stale answer can't open a new code), _Ajouter_ twice: `pairing-flow.test.ts`.

## Sync mode and the data home

Phone: `apps/mobile/src/sync-mode/mode.ts` (`phoneModeScreen`, `modeFollowUp`), flows in `flows.ts`. Web: `apps/web/src/sync-mode/logic.ts` (`webModeScreen`, `browserScreen`).

| Server mode | Home         | This phone                         | Screen      | Follow-up                                   |
| ----------- | ------------ | ---------------------------------- | ----------- | ------------------------------------------- |
| `local`     | this phone   | any                                | `home`      | mode `local`                                |
| any         | not this one | store, stopped mark                | `stopped`   | mark kept, mode `local`, the 'after' screen |
| `cloud`     | —            | store, kept `local`, not uploading | `notHome`   | the 'after' screen, read-only, never merged |
| `cloud`     | —            | uploading                          | `normal`    | the upload screen                           |
| `cloud`     | —            | otherwise                          | `normal`    | mode `cloud` (a refused push sends again)   |
| `local`     | another      | no store                           | `elsewhere` | the 'after' screen                          |
| `local`     | another/none | store, kept `cloud`                | `stopped`   | marked stopped first, then `local`          |
| `local`     | another/none | store, kept `local`                | `notHome`   | the 'after' screen                          |

Switching (`/sync/off`, `/sync/upload`): step 1 lists live, non-stopped Android phones (`stepOnePhones`); one not caught up is listed, not choosable. A stopped copy never resumes, even once sync is on again: it is exported or deleted, then the phone pairs.

Hostile case "sync turned off on another device with unsent changes here": the phone becomes `stopped`, marked, `local`; its outbox stays and is counted (`unsentCount`) for the export and the sign-out; sync back on, still `stopped`, never pushed. Every combination of inputs: `mode.test.ts` § every state of the mode.

## The owner's migration (`migrateFromLegacy`)

`packages/shared/src/migrate/migrate.ts`. Six steps, each saved once done: `flushQueue` → `fetchExport` → `import` → `check` → `makeKey` → `upload` → `done`.

| State (saved) | Event                       | Next                                                            |
| ------------- | --------------------------- | --------------------------------------------------------------- |
| none          | run                         | `flushQueue`                                                    |
| step          | its work done, saved        | the next step                                                   |
| step          | its work throws (offline)   | the same step (the next run retries it)                         |
| `import`      | resumed (the file not kept) | fetches the export again, imports (zero clock: nothing changes) |
| `check`       | a difference                | the import discarded, `flushQueue` saved: `checkFailed`         |
| `upload`      | done                        | `done`; a run after it does nothing                             |

Hostile case "killed after each step": killed in every call and before every save, then run again: done, imported once, the key made and the upload sent after it. `migrate.test.ts` § killed at.

## The app lock

`apps/mobile/src/safety/lock-model.ts` (`createAppLock`, `lockOnAppState`).

| State    | Event                                                | Guard                                                   | Next                                     |
| -------- | ---------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------- |
| launch   | —                                                    | lock on                                                 | `locked`, window secured, prompt owed    |
| launch   | —                                                    | lock off                                                | `open`                                   |
| `locked` | front, prompt owed                                   | not prompting                                           | the prompt                               |
| `locked` | prompt: success or `unavailable`                     | —                                                       | `open`, window cleared                   |
| `locked` | prompt: cancel in front                              | —                                                       | `locked`, nothing owed (_Déverrouiller_) |
| `locked` | prompt cancelled away ≥ 1 s                          | back in front                                           | `locked`, prompt owed again              |
| `open`   | background                                           | lock on, not prompting                                  | `open`, window secured (recents)         |
| `open`   | front                                                | away ≥ 5 min (or a clock that went back), not prompting | `locked`, prompt owed                    |
| `open`   | front                                                | away < 5 min                                            | `open`, window cleared                   |
| any      | `setEnabled`, either way                             | not prompting                                           | the prompt, titled with the change       |
| any      | the change's prompt: success (or `unavailable`, off) | saved                                                   | the lock on or off, `open`               |
| any      | the change's prompt: cancel, or not saved            | away < 5 min                                            | unchanged                                |
| any      | the change's prompt: cancel                          | away ≥ 5 min meanwhile                                  | `locked`, prompt owed                    |

The prompt's own trips away (the phone's PIN screen) change nothing. Every sequence of six moves (away, front, waits, the clock to 2030 and back, success, cancel): locked is always secured, away is always secured, back after 5 minutes is always locked: `lock-model.test.ts` § every sequence. The lock over an open sheet is the gate's (the owner's phone).

The time away is measured on the phone's since-boot clock (`elapsedNow`), which the date settings don't move: a clock set back no longer reads as a short absence (R7, fixed in wave 7e: `lock-model.test.ts`).

## The in-app update

`apps/mobile/src/update/model.ts` (`updateReducer`); the effects in `updater.ts`.

| State                                     | Event               | Next                                           |
| ----------------------------------------- | ------------------- | ---------------------------------------------- |
| `idle`                                    | `restored`          | `available` or `upToDate`                      |
| `idle`, `upToDate`, `available`, `failed` | `check`             | `checking` (remembers where it was)            |
| `checking`                                | `checked`           | `available` (dialog if prompted) or `upToDate` |
| `checking`                                | `checkFailed`       | where it was                                   |
| `available`, `failed` (download, check)   | `install`           | `downloading` 0 %                              |
| `downloading`                             | `progress`          | `downloading`, the percent never goes back     |
| `downloading`                             | `latest`            | `downloading` the newer record, or `upToDate`  |
| `downloading`                             | `downloadFailed`    | `failed` (download)                            |
| `downloading`                             | `downloaded`        | `verifying`                                    |
| `verifying`                               | `verified`          | `ready` (the file)                             |
| `verifying`                               | `mismatch`          | `failed` (check), the file deleted             |
| `ready`                                   | `permissionNeeded`  | `permission`                                   |
| `permission`, `failed` (installer)        | `permissionGranted` | `ready`                                        |
| `ready`                                   | `installerFailed`   | `failed` (installer), the file kept            |
| any                                       | `later`             | the dialog closes                              |

Every sequence of five events: `ready` only after `verified` or back with the file kept; a failed download or check never turns `ready`; the progress never goes back: `model.test.ts` § every sequence. A cut download and a wrong hash: same file.

## The notification scheduler

`apps/mobile/src/notifications/scheduler.ts` (`plan`): pure, from the reminders, the phone's state and the notifications already scheduled, the ones to cancel and to schedule. Ids name the day or month, so the same inputs give no change.

| Notification    | Scheduled                                                                | Cancelled                                      |
| --------------- | ------------------------------------------------------------------------ | ---------------------------------------------- |
| `daily:<day>`   | the next 60 evenings at the set Paris time; today once nothing is logged | a log today; off; past                         |
| `weekly:<day>`  | the next set day and time, its text frozen now                           | its text changes (replaced); off               |
| `close:<month>` | 09:00 Paris on the next month's first day while the month is open        | the month closed; off                          |
| all             | —                                                                        | before setup is done or without the permission |

Hostile cases: another zone (a flight between two runs: no change), the DST weeks, the clock moved forward, the clock set to 2030 and back (the horizon comes back whole), Paris midnight on janvier's first day: `scheduler.test.ts` § hostile clocks.

## The check-in's done state

`packages/shared/src/commands/checkin.ts`. `open` → `checkIn.done` (any day of the week) → `done` (the record under the week's Monday, `doneAt` the first time). Again: the stored record, nothing written. Two devices: one record (natural key). The week turns at Monday's Paris midnight: `hostile.test.ts`.

## Add's draft

`apps/mobile/src/ui/add/draft.ts` (screen state, mobile-today): `newDraft` (the defaults: the last account, today, the counts-for suggestion), then `setType` (`expense`, `income`, `transfer`; fields that don't fit the type cleared), `setRefund`, `setPot`, `selectLine` (a due line fills its planned amount), `setAccount`; edit mode starts from the stored transaction. _Enregistrer_ saves `transaction.upsert` with an id made at the save (`newId()`, the stored one in edit mode); the screen's gate (`onceAtATime` in `AddScreen.tsx`) lets one save run at a time and stays shut once it saved, so a double tap, or a row and the keyboard's action key together, write once. Every change applies to the newest draft, not the last render's (`useLatestState.ts`): a key, _Suivant_, the row that saves or a pick pressed before the one before it has rendered still counts (G-6), and the reject haptic and the maximum's helper follow what the key really did. While a save runs, nothing changes its draft. A sync landing while it is open never replaces what is typed (sync's Y2).

**Missing:** nothing known. R8 (before setup, every save was refused with the generic _La requête est invalide._): with no account to save on, Add closes and Home shows setup (`addNeedsSetup`, `draft.test.ts`).

## The snackbar's place (Android)

`apps/mobile/src/ui/system/snackbar/` (`panel.ts`, `snackbarBottom` and `snackbarLift` in `model.ts`). One place at a time, always `space.2` above what is named; pinned by `model.test.ts`, `panel.test.tsx`, `SnackbarHost.test.tsx` and `AddScreen.sync.test.tsx` § G-7.

| The focused screen has…                  | Keyboard closed                                  | Keyboard open                                        |
| ---------------------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| a fixed bottom panel riding the keyboard | above the panel, at the height it is laid out at | above the panel, on the keyboard                     |
| a fixed bottom panel it covers (sign-in) | above the panel                                  | above the panel or the keyboard, whichever is higher |
| the dock (a tab)                         | above the dock, or the accessory while it shows  | above the dock or the keyboard, whichever is higher  |
| neither                                  | above the bottom inset                           | above the keyboard                                   |

A panel counts from its first layout until its screen loses focus or the panel goes; Add keeps one registration for its two screens, so the snackbar doesn't drop between them. Screen 2's list gives its rows room to scroll clear of the snackbar and keeps it once the snackbar goes (`WhatStep.test.tsx`): a list at its end would otherwise jump under a tap that saves. A modal sheet or dialog is its own window, over the snackbar.

## The month close

`packages/shared/src/commands/close.ts`; Android's gate `apps/mobile/src/ui/close/close-actions.ts`.

| State               | Event           | Guard                                                  | Next                                                 |
| ------------------- | --------------- | ------------------------------------------------------ | ---------------------------------------------------- |
| open (not ended)    | `month.close`   | before the month's last day is over (Paris)            | `conflict` (_closeFirstText_)                        |
| open (ended)        | `month.close`   | the months before closed; Cloud Sync on: caught up     | `closed` (snapshot, carry, the leftover's choice)    |
| `closed`            | `month.close`   | the same leftover                                      | nothing written                                      |
| `closed`            | `month.reopen`  | the months after not closed                            | `reopened` (`reopenedAt`)                            |
| `reopened`          | `month.close`   | —                                                      | `closed` again: only the difference makes a transfer |
| any (Cloud Sync on) | close or reopen | not caught up (offline, expired, turned off elsewhere) | _Disponible en ligne_, nothing written               |

## Pending transfers

`packages/shared/src/commands/transfers.ts`. Created by `transaction.upsert` (a `potRepay`) or the close (a leftover).

| State     | Event                | Next                                                          |
| --------- | -------------------- | ------------------------------------------------------------- |
| `pending` | `transfer.done`      | `done` (the transfer written with the client's id when given) |
| `done`    | `transfer.done`      | the stored pair, nothing written                              |
| `done`    | the transfer deleted | `pending` again (undone)                                      |
| `pending` | `transfer.update`    | `pending` (amount within the pot's rule; `invalid` above)     |
| `done`    | update or delete     | `conflict`                                                    |
| `pending` | `transfer.delete`    | `deleted` (a `potRepay` clears its expense's `paidFromPotId`) |
| `deleted` | `transfer.restore`   | `pending` (re-checked)                                        |
| unknown   | any                  | `not_found`                                                   |

Dismissed (_Ignorer_) is a delete. In a closed month a change is a late change (`closedMonth` note).

## Automatic lines and due items

`packages/shared/src/commands/automatic.ts`, `due.ts`.

| Occurrence state                        | Event                                                                                                                                                                                                           | Next                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| unlogged (automatic line)               | `automatic.materialize` (the phone: launch, after a complete pull, a new day; the web: Home and Activity once the store is ready, the months' pages again when the records or the day change), due date ≤ today | logged (zero clock, natural key)                              |
| logged                                  | edited or deleted by hand                                                                                                                                                                                       | the edit or the delete wins (a real clock beats zero)         |
| deleted                                 | materialize                                                                                                                                                                                                     | never logged again                                            |
| month ever closed                       | materialize                                                                                                                                                                                                     | never filled in                                               |
| _à valider_ (a line not automatic, due) | `due.validate`                                                                                                                                                                                                  | logged (`source: "due"`, the client's id)                     |
| _à valider_                             | `due.skip`                                                                                                                                                                                                      | skipped (override 0 for the month); refused in a closed month |
| any                                     | before setup's start day                                                                                                                                                                                        | 409 `setupNotStarted`                                         |

"Today" is the store's corrected clock ([§ The corrected clock](#the-corrected-clock)). On the phone the new day is seen at any change and by a timer set for the next Paris midnight on that clock, an hour at most at a time (`apps/mobile/src/ui/home/automatic.ts`).

## Setup's resumable steps

`apps/mobile/src/ui/setup/steps.ts` (web `setup-steps.ts`). Six steps, whatever the day. `setup.patch` saves the step reached; `resumeStep` reopens it; `launchRedirect` opens step 1 only while step 1 isn't saved; leaving before step 1 marks it left for later (Home resumes it); step 6 finishes with `month.begin`, which sets `doneAt` (finishing again keeps the first date, a step after it is ignored: `setup.test.ts`).

## The month switcher's away state

`packages/shared/src/ui/month-switcher.ts`. At now (today's budget month) or away (another month). Away shows _Revenir à [mois]_ (`backToNowLabel`); a future month and a closed month changed after closing carry their note. The budget month of "now" turns at Paris midnight on the start day (`hostile.test.ts`); a screen left away over that midnight stays on its month (the label names the new one).

## Offline and online

Every write is a local command, offline as online. What needs the relay says _Disponible en ligne_ and is disabled offline: the close and reopen with Cloud Sync on (caught up first), the sync-mode switches, pairing, the update's check and download (a checked file still installs), the export of the server copy. The range line says _hors ligne_, _hors ligne · n en attente_, _envoi…_, _n non envoyées_ (`rangeSyncText`).

## The export

`packages/shared/src/export/index.ts`. Not a machine; its hostile case: a name, a tag or any text starting with `=`, `+`, `-`, `@`, a tab or a carriage return is a formula to a spreadsheet. Every CSV cell starting so gets a leading `'`; an amount as `csvAmount` writes it (`-12,00`) stays a number; the JSON is untouched (R1, `export/index.test.ts` § formula cells).
