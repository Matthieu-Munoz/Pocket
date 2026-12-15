# Owner round 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: in this repo, the round's own session runs this plan with the `pocket-wave` workflow, one `pocket-lane` agent per lane ([phase-sessions.md](../phase-sessions.md)). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** whatever the day someone arrives, _Reste à dépenser_ is right that evening; a scroll never changes data; a pairing code read by any scanner opens Pocket; the app lock asks before it changes.

**Architecture:** the first month's start (moment, opening, per-line choices) is one synced record of a new kind. `rulesOf` attaches it to the budget's first month rule, which every month formula already reads, so no context can compute without it. One command writes the whole start; the step's preview runs that command in memory, so its figure is Home's by construction.

**Tech Stack:** as Phase 7. No new library, no database migration.

**Spec:** [2026-12-15-owner-round-4-design.md](../specs/2026-12-15-owner-round-4-design.md). Read it in full before any task.

## What this round takes from earlier ones, and hands on

- Round 3: an account may have its own month. Every rule below that says "the month" reads the line's own (`lineRules`, `ownRange`).
- Local-first: records merge last-write-wins by clock, an unknown kind or a newer version is quarantined, never dropped, and read again after an update (`local/records.ts`, `local/store.ts`).
- Phase 7: S9, no `pocket://` link writes without a tap; `plan.move`'s idempotent ids; the stress script.
- **Hands on:** the release order (phone first, then browsers are paired again), the owner's Lens test, and the owner's own restart, theirs to accept in the app.

## Global Constraints

- The roadmap's [Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) hold. Money is integer cents.
- **A month with no start record gives exactly today's figures. No golden figure in an existing test changes.** New result fields are optional and absent without a start.
- One implementation in `packages/shared`; no calendar or opening logic in an app.
- Closed months never change.
- French strings come from [09-content.md](../../design/09-content.md), already written there for this round (_Starting from today's balances_, _Keys_, _Sécurité_). A missing string goes there first.
- Read `apps/web/AGENTS.md` before web code, `apps/mobile/AGENTS.md` before Expo code.
- **Before a grep, a search or a source-file read for a codebase question, run `graphify query "<question>"`.**
- CI is local: `scripts/swarm/check.sh` in a lane, `pnpm verify` in a clean worktree between waves.
- The emulator is used under `mkdir /private/tmp/pocket-emulator.lock`, removed after. Wait at most 10 minutes for it, then report the pass as not done.
- Nothing is pushed, merged into `main`, deployed or published. Production data is never touched.
- **Ownership.** `packages/shared/src/{domain,api,ui}` belong to the lane a task names, for this round.

## Review Focus

1. **A restart after the salary of the next month was already logged.** The balance holds it and January counts it: it must not count twice. E2.
2. **A row dated before the start, typed late, then its date corrected.** It goes from counting nowhere to counting normally, and back; balances follow. E2.
3. **An automatic line due today, ticked.** Logged right after setup: _Reste à dépenser_ doesn't move, the line reads as settled. E1, E2.
4. **Two devices restart offline with different balances.** After sync: one start, one set of corrections, equal figures. E2.
5. **A code opened while Pocket is locked, or twice.** Locked: the fingerprint first, the dialog after. Twice: one dialog. P2.

## Waves

| Wave | Lanes                                             | Why together                                                                      |
| ---- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| 4a   | scroll, pairing, lock, first-month, lists, ledger | Independent. **scroll** merges first, as one merge commit, so it could ship alone |
| 4b   | android-month, web-month                          | Need first-month's functions and the lists lane's rows                            |

Branches: the integration branch is `owner4-round`. The swarm scripts refuse a digit in a round's name, so the lanes run as round `owner-four`, from `owner-four-round`, a ref kept equal to `owner4-round` after each merge.

| Lane              | Owns                                                                                                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **scroll**        | `apps/mobile/src/ui/activity/SwipeRow.tsx` and its users' props, `ui/system/PressBase*`, the long presses, `scripts/gestures/**` (new), `06-motion-haptics.md`                                                                                |
| **pairing**       | `packages/shared/src/{crypto/pairing,keys/pairing-flow,keys/copy}.ts`, both apps' `keys/**`, `+native-intent.tsx`, `app.json`'s intent filter, the web's new public page and `.well-known`, `proxy.ts` / `next-path.ts`, `pairing.md`         |
| **lock**          | `apps/mobile/src/safety/{lock-*,LockParts,copy}`, `app-lock.md`                                                                                                                                                                               |
| **first-month**   | `packages/shared/src/{engine,commands,local,domain,api,export}/**` except the files above, `views/**` except the line lists, `ui/{home,close,plan-bands,schedule}.ts`, `ui/first-month.ts` (new), `apps/mobile/src/data/**`, `02-concepts.md` |
| **lists**         | the line lists and their links: `views/{activity,line-header}.ts`, both apps' `ui/activity/**` except `SwipeRow.tsx`, the close's and Home's links to a line; `scripts/stress/**`; `views/testing.ts`; `activity.md`                          |
| **ledger**        | Reads everything; fixes only in files no other lane owns, and files the rest                                                                                                                                                                  |
| **android-month** | `apps/mobile/src/ui/{setup,home,plan,close,ahead,checkin,settings,add}/**`, its routes; `setup.md`, `home.md`, `plan.md` (with web-month: each edits its own layout section, android-month the shared ones)                                   |
| **web-month**     | the same on the web, `apps/web/e2e/**`                                                                                                                                                                                                        |

## Decisions (orchestrator)

**Checked in the code before planning:**

- `accountBalance` ignores rows dated before the account's `startingDate`, and rows with `beforePocket`. Setup's accounts start on the day they were typed, so the late row of §1.1 already moves no balance after a setup, but would after a restart.
- A record of an unknown kind is quarantined as `version`: an older app keeps it sealed, computes the old figures, and can't overwrite it. A new **version** of an existing kind would hide the settings or the rules from it, and a new field would be stripped at its next write. Hence a new kind.
- Every formula reaches the plan through `planFor` or `plannedIn`: Home, Plan, the close, the check-in, the reminders, coming months, automatic entries, reports. `scheduledIn` is the usual schedule (subscription totals, instalment months) and stays untouched.
- `ctx.rules` is in every context, by reference, from `rulesOf` and `ledgerRules`. A separate field would be lost wherever a context is built by hand (about forty places).
- Rows reach a month through `input.transactions`, built in three places: `views/month-input.ts`, `commands/late-changes.ts`, `apps/mobile/src/data/month-input.ts`.

**Decided:**

- **Ignored** means: a dated line's occurrence due before the start day, in any month, or one listed in the start's `passed` for the first month. An account's own month that ended before the start day plans nothing either.
- **Rows that stop counting** are dropped from the month's input, not from the store: dated before the start day, or created before the start moment, when they count for the first month or earlier. An automatic entry carries its due date as `createdAt`, so it is judged by its date and `passed`.
- **Which earlier rows count is stored, not worked out again** (`later`, `held` in `FirstMonthStart`), since a row's month and date can change after the start, by hand or with its account's month:
  - `later`: the rows typed before the start that the opening doesn't hold, so the only ones of them that still count, in whichever month they are now. They are the rows that already counted for a later month (they left the opening) and those deleted at the start (the balances didn't have them: restored, they count; not a before-Pocket one, nor one dated before its account's first day, which never moved a balance).
  - `held`: the automatic entries already logged that the opening holds. `createdAt` is an entry's due date, so nothing else tells one logged before the start on its very day from one logged after it.
- **A payment the opening holds settles its line in the month it counts for now.** Moved to janvier, it counts in no figure there, and janvier neither plans, asks for nor logs that payment; moved back, janvier plans it again; deleted, it is to come again but never logs itself. Each reader gets this from the rows (`withPaid`, as `paid` beside `start` on the first rule), so two devices agree once their rows do. The same rule settles a due item validated with a date before the start.
- **`passed` holds the lines left unticked, for the first month's payment only.** If the line's account later takes an earlier month start, it follows that payment, not the next month's. An automatic entry is dropped only when it was logged for that very payment (its line, month and due day): a later one moved into the first month counts there.
- **A line paid by a row before the start isn't in `passed`**: the row settles it, and only the month the row is in. Moved to janvier, or off its line, décembre's payment is to come again, as with no restart. Deleted, it is to come again too, by hand only, the same as a payment deleted after a move.
- **The undo gives the late rows back:** typed since the restart and dated before it, they move their balances again, with the transfer of one paid from a pot. Rows before-Pocket for another reason keep their flag.
- **Known limit:** what the opening holds was settled at the start. A row from before it whose amount is changed, that is deleted, or whose date moves across its account's first day, changes the balance but not the first month's left to spend.
- **The step lists the first month's lines only:** an account already in its next month plans its lines there, and they aren't in the figure.
- **A row typed after the start, dated before it,** is stored with `beforePocket: true`: balances, pots and loans already skip it, and an older app reads it. It makes no pending repay. Changing its date past the start clears the flag. It can be edited like any row; only paid-early rows keep the old limit (amount and line).
- **Restart corrections** are one adjustment per opening account under a deterministic id, written as deleted when there is nothing to correct, so two restarts merge into one.
- **Rows already counted for a later month** at a restart leave the opening, shown as _Déjà compté en janvier_.
- An ignored instalment or loan payment counts as made.
- `setupStep` keeps the stored value `already`: a new one would be unreadable to an older app. The route stays `/setup/already`.
- The code's address is `/appareil#v1:<id>:<key>:<secret>` on the server that made it. `/ajouter` is the quick-add shortcut.
- Reading the account (`GET me`) to name the device happens before the tap, as in the in-app scan. The key is sealed and sent only after it.
- _Plus tard_ is kept on the device, like the other closed banners.
- A correction of a balance later in the first month doesn't change the opening, as in any month.
- **Known limit:** a pot payment still to be repaid at a restart isn't in the opening (pots never count).

**(call) items of the spec, for the owner:** a row dated before the start changes nothing and Add says so; an amount changed by hand is never shared out; income received early for the next month is asked in the month's last five days; the restart stays in Réglages until the month ends.

---

## Lane scroll (wave 4a)

### Task G1: our own swipe

**Files:** Create `apps/mobile/src/ui/activity/swipe-gesture.ts`, `swipe-gesture.test.ts`; modify `SwipeRow.tsx`.

**Interfaces, produced (pure, worklets):**

```ts
export const SWIPE_SLOP = 16; // dp sideways before a row moves
/** "row": the row takes the touch; "scroll": the list keeps it for good; null: not decided yet. */
export function claimOf(dx: number, dy: number): "row" | "scroll" | null;
/** The row's offset for a finger at dx: 0 or to the left, never past the width. */
export function offsetOf(dx: number, width: number): number;
/** Whether a release acts: the finger is past 40 % of the width. Takes no velocity. */
export function actsAt(dx: number, width: number): boolean;
```

`claimOf`: `row` when `dx <= -16` and `|dx| >= 2 × |dy|`; `scroll` when `|dy| >= 8` first, or the slop is passed at a steeper angle, or the finger goes right. `SwipeAction` uses `Gesture.Pan().manualActivation(true)` with these, in place of `ReanimatedSwipeable`; panel, haptics, exit, reduced motion, `enabled` and TalkBack's action stay as they are.

- [ ] **Step 1: failing tests:** `claimOf(-300, -600)`, `(-350, -350)` (45°), 30° and 60° → `"scroll"`; `(-20, 2)` → `"row"`; `(-5, 3)` → null; `(20, 0)` → `"scroll"`. `actsAt(-161, 400)` true, `actsAt(-159, 400)` false. A component test: past 40 % then back to 30 % and released acts 0 times; past 40 % acts once; a fast release at 20 % acts 0 times; a cancelled gesture (another finger, the list taking over) puts the row back.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement. **Step 4:** checks green. Commit `fix(mobile): a scroll never moves or deletes a row`.

### Task G2: nothing presses, buzzes or opens because a scroll began on it

**Files:** `ui/system/PressBase*` and its tests; every `onLongPress` in `apps/mobile/src` (list them with graphify); `06-motion-haptics.md`.

- [ ] **Step 1: failing tests:** inside a scrolling parent, the press look and the haptic start 100 ms after touch-down, or at release for a quicker tap; a finger that moves more than 8 dp or a list that starts scrolling cancels both, with no haptic and no action; a long press never fires after that move; a touch that stops a moving list opens nothing. Outside a scrolling parent (the keypad, the dock, a footer button) the press stays immediate.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement once in `PressBase` (a context set by `Screen`'s and the sheets' scroll containers), not per screen. **Step 4:** checks green. Commit.

### Task G3: the gesture script

**Files:** Create `scripts/gestures/run.ts`, `README.md`.

On the emulator (lock), on a release build: for each of Accueil, Plan, Activité, Comptes, setup's step 5 and one long sheet, `adb shell input` gestures: vertical, 30°, 45°, 60°, a 120 ms flick (`800 1600 450 1250 120`), a held drag first sideways (`800,1500` → `500,900`), rest then scroll, a tap on a moving list. After each: the store's record count and last clock are unchanged, and the same screen is open. It prints one line per gesture and exits non-zero on a change.

- [ ] Run it on the commit before G1: it FAILS on the 120 ms flick. Run it on G2's: passes. Commit `test(mobile): gestures that must change nothing`.

---

## Lane pairing (wave 4a)

### Task P1: the code as an address

**Files:** `crypto/pairing.ts`, `keys/pairing-flow.ts`, both apps' callers of `openPairing`, vectors' tests.

**Interfaces, produced:**

```ts
export const PAIRING_PATH = "/appareil";
export function pairingUrl(origin: string, qr: PairingQr): string; // <origin>/appareil#v1:<id>:<key>:<secret>
export function parsePairingQr(text: string): PairingQr; // https URL, pocket://appareil#v1:…, pocket:pair:v1:…
openPairing(p, api, origin: string, keyPair?)
```

- [ ] **Step 1: failing tests:** a round trip through `pairingUrl`; the old text still parses, with today's vectors unchanged; a wrong path, a missing part, `v2`, an extra part, the parts in the query instead of after `#`: `format`. `http:` is accepted only for localhost and private addresses (dev). The web passes `window.location.origin`, the phone its API's origin.
- [ ] **Step 2–4:** FAIL, implement, green. Commit.

### Task P2: Pocket opens the code

**Files:** `+native-intent.tsx`, `native-intent.test.ts`, create `keys/pending-code.ts` and `keys/PendingPairing.tsx` (mounted in the root layout, under the lock), `ScanScreen.tsx`, `dialogs.tsx`, `app.json`.

**Interfaces, produced:** `pendingCode.put(text: string): void`, `pendingCode.take(): string | null` (memory only, one at a time, the latest wins, forgotten after 5 minutes); `approvalState(input): { kind: "ask"; label: string | null } | { kind: "note"; text: string }`, one sentence of 09-content per case.

`redirectSystemPath` puts a pairing link in `pendingCode` and returns `/`. `PendingPairing` shows the existing dialog with _N’accepte que si cet appareil est devant toi._, also used by the in-app scan. `app.json`: an `intentFilters` entry, `autoVerify: true`, `VIEW`, `https`, host `pocket-app.fr`, path `/appareil`, `BROWSABLE` and `DEFAULT`.

- [ ] **Step 1: failing tests:** the three link forms return `/` and the returned path holds no part of the code; every other link still goes Home; nothing is sent before _Ajouter_ (the approve call count is 0 with the dialog open, after _Annuler_, after back); with the lock on, the dialog shows only once open; two deliveries of one link show one dialog; each state's own sentence (signed out, setup not done, no key, offline, own code, and after the tap a 404 or 410 as expired); no console output holds the key or secret.
- [ ] **Step 2–4:** FAIL, implement, green. Commit.
- [ ] **Step 5 (lock):** `am start -d` with the new and the old form, warm and cold, on a local server and a local test Pocket: the browser is paired after the tap. `pm set-app-links` stands in for verification there.

### Task P3: the public page

**Files:** Create `apps/web/src/app/appareil/page.tsx` and its client part, `apps/web/public/.well-known/assetlinks.json`; modify `next-path.ts`, `proxy.ts` if needed; `apps/web/e2e/keys.spec.ts`; `pairing.md`.

`assetlinks.json`: `delegate_permission/common.handle_all_urls`, package `fr.matthieumnz.pocket`, the SHA-256 pinned as `CERT_SHA256` in `deploy/publish-apk.sh` (a test reads both and compares).

- [ ] **Step 1: failing tests:** signed out, `/appareil#v1:…` answers 200 with the title and _Ouvrir dans Pocket_, whose link is `pocket://appareil#v1:…`; after load the address bar has no `#`; no request carries a part of the code; `robots` is `noindex`; no code: _Ce code est incomplet. Scanne-le à nouveau._; `/.well-known/assetlinks.json` is `application/json` with no redirect; the CSP reports nothing; the paired browser flow still passes with the new code.
- [ ] **Step 2–4:** FAIL, implement, green (`pnpm --filter @pocket/web e2e keys.spec.ts`). Commit.

---

## Lane lock (wave 4a)

### Task L1: the switch asks first

**Files:** `safety/{lock-model,lock-device,LockParts,copy}.ts(x)`, their tests, `app-lock.md`.

**Interfaces:** `AppLockDeps.authenticate(title: string)`; `setEnabled(on: boolean): Promise<boolean>` (whether it changed). Titles: _Verrouiller Pocket_, _Ne plus verrouiller Pocket_, _Déverrouiller Pocket_.

- [ ] **Step 1: failing tests:** on and off each prompt once with their own title and save only on `success`; `cancel`, a rejection and a failed save leave the switch and the stored value as they were, with no message; `unavailable`: off works, on doesn't; a second tap while the prompt is open does nothing; the prompt's own trip to the background and back locks nothing, shows no lock screen and owes no prompt; the next 5 minutes away lock as usual.
- [ ] **Step 2–4:** FAIL, implement, green. Commit `fix(mobile): the app lock asks for the fingerprint before it changes`.
- [ ] **Step 5 (lock):** on the emulator with a PIN and a fingerprint (`adb emu finger touch 1`): on, cancel, off.

---

## Lane first-month (wave 4a)

### Task E1: the start in the engine

**Files:** Create `engine/first-month.ts`, `first-month.test.ts`; modify `engine/{calendar,schedule,month,close,projection,pots,checkin,reports,types}.ts`, `domain/{settings,months}.ts`, `api/months.ts`, the three places that build an input.

**Interfaces, produced:**

```ts
// domain/months.ts; on MonthStartRule as `start?: FirstMonthStart` (not on the stored rule row)
export const firstMonthStartSchema = z.object({
  at: timestampSchema, // the moment
  day: isoDateSchema, // its Paris day
  opening: centsSchema, // signed
  passed: z.array(idSchema), // dated lines of the first month already in the balance
  later: z.array(idSchema), // earlier rows the opening doesn't hold: they count
  held: z.array(idSchema), // automatic entries it holds: they don't
});
// and beside `start`, derived at each read, never stored nor exported:
// `paid?: { lineId: Id; month: MonthKey }[]`

// engine/first-month.ts
export function firstMonthOf(
  rules: MonthStartRule[],
): { month: MonthKey; start: FirstMonthStart } | null;
export function ignoredIn(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean; // read by plannedIn
/** The rules with `paid`: the payments the opening holds, by the month they count for now. */
export function withPaid(
  rows: readonly PaidRow[],
  ctx: RowContext,
): MonthStartRule[];
export function paidMonths(line: Line, rules: MonthStartRule[]): MonthKey[];
/** The line's own month from the start day on; the whole month without a start. */
export function countedRange(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): BudgetMonthRange;
/** The rows the months read; the same array without a start. One stable array per (rows, start). */
export function countedRows(
  rows: Transaction[],
  ctx: RowContext,
): Transaction[];
// optional, absent without a start: LeftToSpend.opening, MonthSnapshot.opening, PlanSummary.opening
```

`plannedAmount` of a spending line with no override, in the month that holds the start day: `Math.round((amount × days left) ÷ days of the month ÷ 100) × 100` cents; weekly lines: `weeklyBase` over `countedRange`. `planSummary(planned, opening?)` adds it to the margin. The check-in's balance reads every row, not the counted ones (`MonthInput.history`, set only with a start). Instalment and loan progress take an ignored month as made.

- [ ] **Step 1: failing tests**, rules `[{ fromMonth: "2026-12", startDay: 5, start }]`, start 15 December, opening 120000, Salaire 2 400 € the 5th, Loyer 780 € the 5th, Téléphone 16 € the 20th, Épargne 100 € the 28th, Courses 300 € a month:
  - `leftToSpend` = 108400 with `opening` 120000, `expectedIncome` 0, `committed` 11600; Salaire and Loyer in neither `planFor`, `dueItems`, `automaticToLog`, the close's lines, the reminders nor coming months; all back in janvier, whose figures equal a world without a start;
  - Courses plans 20300; with an override of 25000 it plans 25000; 35 € every Wednesday plans 10500 (16, 23, 30);
  - starts on 5 December (Courses 30000), 4 January (Courses 1000, nothing to come, left 120000);
  - an opening of −5000 gives a left of −16600;
  - Téléphone in `passed`: not planned; its day changed to the 22nd: still not; Loyer's day changed to the 25th: planned; a line added on 18 December due the 10th: ignored, due the 20th: planned;
  - an expense on Loyer dated 17 December: counted at its amount;
  - rows dated 14 December, or created before `at`: in no figure of décembre, nor in this week's; one created before `at` with `countsFor: "2027-01"` counts in janvier;
  - a budget on the 5th with vouchers on the 2nd, start 3 January: the vouchers' own janvier is the shared one;
  - a 4-payment instalment whose first payment is ignored: 1 made, paid + to pay = the total;
  - the close of décembre: `opening` in the snapshot, leftover = opening − what was paid and spent; a late row dated 10 December gives a late change of 0;
  - a property test: over random rows after the start on the opening accounts, with no pot and no savings account, `leftToSpend` = Σ balances + income to come − bills to come;
  - with no `start`, every result deep-equals today's, key for key.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement. **Step 4:** checks green, **no existing golden figure edited**. Commit `feat(shared): the first month starts from today's balances`.

### Task E2: storing it, starting and restarting

**Files:** Create `commands/first-month.ts`, its test; modify `local/{types,records}.ts`, `views/support.ts` (`rulesOf`), `commands/{late-changes,types,run,transactions,export,import}.ts`, `apps/web/src/local/tabs.ts`, `apps/mobile/src/ui/plan/local-api.ts`.

**Interfaces, produced:**

```ts
// record kind "firstMonth", id idFor("firstMonth", []), version 1:
// rowFields + firstMonthStartSchema + { month, made: { transactionIds: Id[], overrides: { lineId, previous: Cents | null }[] } }
run({ type: "month.begin", body: {
  balances: { accountId: Id; balance: Cents }[]; // every live current, cash and mealVoucher account
  kept: Id[];                                    // the lines ticked
  amounts: { lineId: Id; amount: Cents }[];      // this month only
  early: { lineId: Id; amount: Cents }[];        // income already received for the next month
} }) → { start: FirstMonthStart }
run({ type: "month.undoRestart" }) → {}
/** Pure: the step's data and, for a draft, the figure Home will show. */
export function beginPreview(state: LocalState, today: IsoDate, now: IsoDateTime): BeginStep;
export function beginResult(state: LocalState, body: MonthBegin, ctx: CommandContext): { left: Cents };
type BeginStep = {
  accounts: { id: Id; name: string; balance: Cents }[];
  lines: { lineId: Id; name: string; kind: LineKind; dueDate: IsoDate; amount: Cents; ticked: boolean; dueToday: boolean }[];
  early: { lineId: Id; name: string; dueDate: IsoDate; amount: Cents }[];
  nextMonth: MonthKey;
  alreadyCounted: Cents; // signed, restart only
};
export function canRestart(state: LocalState, today: IsoDate): boolean;
```

`month.begin` before setup is done: sets the balances (`startingBalance`, `startingDate` = today) and `setupDoneAt`. After it: a restart, allowed only when `canRestart` (setup done, today in the budget's first month, no live `firstMonth` record, the month never closed), else `conflict`. `beginResult` runs the command in memory and reads `leftToSpend`. `exportDataFrom` carries the start on `rules[0]`; the import writes the record back; a `.pocket` backup carries it as any record. `beforePocket.set` keeps working for an old tab, with no caller left in the apps.

- [ ] **Step 1: failing tests:**
  - the example end to end from setup: 108400, and `beginResult` equals `monthSummaryOf(…).figures.leftToSpend` after the write, here and in every case below; on the 5th, the 15th, 4 January, and 31 December to 4 January;
  - 3 January, 3 600 € with the 5 January salary received: ticked, left 120000 and janvier's salary settled at 240000; unticked, left 360000; no balance moves; on 30 December `early` is empty;
  - an amount changed to 20 € for Téléphone: an override for décembre only;
  - Téléphone automatic, due today, ticked, then `automatic.materialize`: the left is unchanged and the item is settled; unticked: nothing is ever logged;
  - a restart on 15 December over an old setup (before-Pocket rows, a 40 € expense, a rent logged): every row kept, balances equal to those typed, left 108400; a line already settled isn't listed, nor planned while its row stays;
  - Review Focus 1, 2 and 4; a late row paid from a pot makes no pending transfer; a late transfer or loan payment moves nothing;
  - the undo gives back the exact figures, balances and overrides from before;
  - refused: a second restart, janvier, a closed décembre, a missing or a loan account;
  - export then import, and a backup then a restore: identical figures;
  - a store that doesn't know the kind (the record parsed as an unknown kind) keeps it in quarantine, writes settings and a rule, and a current store then reads the same start.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement. **Step 4:** checks green. Commit `feat(shared): month.begin, its undo, and the start in exports`.

### Task E3: what both apps show

**Files:** Create `ui/first-month.ts`, its test; modify `ui/{home,close,plan-bands,schedule}.ts`, `views/{home,plan,close,ahead,reports,settings}.ts`, `02-concepts.md` (_First month after setup_ rewritten, _Left to spend_, _Transaction_, with the worked example).

**Interfaces, produced:** `FIRST_MONTH_COPY`; `openingLabel(day)` _Sur tes comptes au 15 décembre_; `sinceLabel(day)` _depuis le 15 décembre_; `beforeStartNote(date, rules): string | null`; `ignoredLines(lines, month, ctx): { lineId: Id; amount: Cents }[]` (plan-bands); `restartOffer(state, today, dismissed: boolean): { home: boolean; settings: { until: IsoDate } | null }`; the breakdown's row `key: "opening"`, first, in place of _Revenus attendus_ when that is 0, before it otherwise; `scheduleSentence` counts the weeks left in the first month.

- [ ] **Step 1: failing tests** on each, with the exact strings of 09-content: the breakdown reads 1 200 €, − 116 €, 1 084 €; the close's equation starts with the opening and adds up; Plan's margin is opening + income − expenses and `ignoredLines` gives Salaire and Loyer at their usual amounts; no start: every array equals today's; `restartOffer` is null once janvier begins.
- [ ] **Step 2–4:** FAIL, implement, green. Commit.

---

## Lane lists (wave 4a)

### Task T1: a line's list holds what its total counts

**Files:** as owned above.

- [ ] **Step 1: failing tests**, both apps: a 12 € expense dated 3 January with _Compte pour décembre_ on Courses is in the list opened from Courses on Home, on Plan and in the close of décembre, and not in janvier's; the list's rows add up to the line's figure, refunds included; on an account with its own month too. The row keeps _Compte pour décembre_.
- [ ] **Step 2–4:** FAIL; the links and lists ask for the counted month, as _Hors plan_ does (`countedMonthOf`, one shared filter); green. Commit.

### Task T2: the stress script and the test helper

- [ ] `NEVER_TAP` holds _C'est fait_ with both apostrophes, tested in `core.test.ts`. `logAutomaticForTest` uses `materializeAutomatic`, its TODO gone; any golden that moves is a finding to report, not to edit. Commit.

---

## Lane ledger (wave 4a)

### Task D1: every row and every follow-up, against the code

**Files:** Create `docs/superpowers/plans/2026-12-15-owner-round-4-ledger.md`; modify the roadmap's _Backlog_.

- [ ] List every row of [Phase 7's findings ledger](2026-12-14-phase-7-release.md#findings-ledger), each _After v1_, _Left_ and _Follow-ups_ in the outcomes of local-first, Phase 7 and rounds 3, and the backlog. For each: read the code it names (not the status) and write one line: `done` with the file and test that prove it, `defect` with the input that shows it, `feature` (the backlog's), or `owner` (a phone, the VPS).
- [ ] Fix, test first, each `defect` that is small and in a file no other lane owns. File the others with their lane.
- [ ] The backlog loses what exists (group reordering on Android). TODO and FIXME comments in `apps`, `packages`, `scripts` and `deploy`: each fixed, or listed with its reason. Commit.

---

## Lanes android-month and web-month (wave 4b)

The same three tasks, each lane on its app. No figure, date or sentence is worked out in an app: everything comes from E2 and E3.

### Task S1: setup

- [ ] **Step 1: failing tests:** step 6 is the spec's §1.3 screen: balances total and per account, each edited in place; lines with checkbox and `✎`; due today unticked with its sentence; _Déjà reçu pour janvier ?_ only in the last five days; nothing to come: the balances and _Commencer_; the pinned figure follows every tick and equals Home's next screen. Always six steps, the first day of the month included. Steps 2 and 5 have their new help, step 5's margin is _pour un mois complet_. The old step, its preview and its `already.ts` are deleted.
- [ ] **Step 2–4:** FAIL, implement, green. `setup.md`.

### Task S2: the first month's screens

- [ ] **Step 1: failing tests:** Home's hero and breakdown; Plan's opening row and the ignored lines in pencil with _avant Pocket_, in no total; _depuis le 15 décembre_ on the close, Rapports, the check-in, coming months and the year grid; Add and the edit form show the sentence for a date before the start, on the date chip's change too; a row from before the start reads _Avant Pocket_ in Activité and isn't in its line's list; reminders name no ignored line.
- [ ] **Step 2–4:** FAIL, implement, green. `home.md`, `plan.md`, `month-close.md`, `add.md`.

### Task S3: the restart

- [ ] **Step 1: failing tests:** the offer under the banners' own order (after the words and the session); _Repartir_ opens the step with _Repartir d’aujourd’hui_; confirming shows the snackbar, whose _Annuler_ gives the old figure back; _Plus tard_ closes it on this device and Réglages keeps the row until the last day; a restart synced from elsewhere removes both, and closes an open step with the new figure.
- [ ] **Step 2–4:** FAIL, implement, green. `settings.md`.
- [ ] **Step 5:** screenshots. Web: 390 and 1 280 px, light and dark, new `e2e/first-month.spec.ts`. Android (lock): 100 % and 200 %, light and dark.

---

## Gate

Passed on 15 December, on `7a9e9a0d`.

- [x] **`pnpm verify --docker`** in a clean worktree, forced builds: all checks passed, 390 browser tests, 1 skipped. The run before it on the same commit failed once: a test server never answered, so its 9 tests didn't run; nothing else failed. Earlier runs found the page weights (below), and an arrival test that counted a slow page twice (the title over its skeleton, then with its content: by design), corrected.
- [x] **Gestures**, a debuggable release of `5a53ab7c`: 40 of 40 changed nothing. Setup's step was skipped (the phone's setup was finished). A real sideways swipe still deletes, with its _Annuler_, and a tap still opens.
- [x] **Pairing link**, emulator, `pocket://` form: cold and warm, the dialog over Home, the browser paired; a second delivery shows one dialog; a used code says so. Locked: the lock screen's sentence, no dialog before the PIN. The `https://pocket-app.fr/appareil` filter is declared; Android's verification of it needs the release's certificate, so it is the owner's phone that proves it.
- [x] **§7's cases** on both apps: unit tests on Android's screens, `first-month.spec.ts` on the web, to the cent.
- [x] **The restart**, emulator: 1 348,30 €, then 970,30 €, then _Annuler_: 1 348,30 €.
- [x] **Screenshots:** `/private/tmp/pocket-shots/owner-four-{android,web,gate}/`.
- [x] **The decision of wave 4b**, put to the owner at the gate: an entry dated before the start that pays a bill still to come raises left to spend. Shipped as built on their "Fully merge and deploy everything"; they gave no separate answer on it.
- [ ] **On the owner's phone, after the release:** the code read with Lens; the fingerprint asked by the switch; scrolling on their data; their own restart, if they want it. The phone updates before it pairs a browser: the old app can't read the new code.

Changed after the emulator pass, covered by tests and not seen again on a device: _Déverrouiller_ centered on the lock screen, _avant Pocket_ lines without _à valider_.

**Follow-ups:** `early-click.spec.ts` on `/unlock` lost its connection once under a heavier load than the gate's. A code arriving while Pocket is locked but still running wasn't played on the emulator.

## Shipped

`57274aa1`, on 15 December 2026, on the owner's word ("Fully merge and deploy everything"). `main` fast-forwarded and pushed; the database backed up, then the web deployed; the APK published (`versionCode` 1960, Pocket's release key), its download equal to the build's SHA-256. No new migration. `/api/health` reports the commit, `/appareil` and `/.well-known/assetlinks.json` answer, the latter with the release certificate. Left: the Gate's checks on the owner's phone.

## Outcome

### Outcome of wave 4a (15 December)

Six lanes (`wf_0238f6d1-a9e`), one review and up to two fix rounds each, then two more rounds on first-month. Merged in the order scroll, ledger, pairing, lock, lists, first-month. Scroll and ledger met in 11 mobile files' imports: `RingPressable` is built on scroll's `Pressable`, so every ringed control also waits for a scroll.

**Built:**

- **scroll (§2):** `ui/system/Pressable` and `ScrollPress`: in a scroll container a press starts after 100 ms and lets go past 8 dp; a swipe action needs a sideways drag. Every pressable and scroll container of the app uses them, and a test refuses a new one that doesn't. `scripts/gestures/run.ts` plays gestures that must change nothing.
- **pairing (§3):** the code is `<origin>/appareil#v1:…`; the old forms still parse. It waits for the splash and the lock; the lock screen says why. A launch link older than 15 minutes is Android's replay and asks nothing.
- **lock (§4):** the switch asks first, in both directions, and moves only on a success.
- **lists (§5):** a line's list holds the rows its total counts.
- **ledger (§5.4):** [every open row checked against the code](2026-12-15-owner-round-4-ledger.md).
- **first-month (§1):** the start record, the counting, the restart and its undo, the sentences. The screens are wave 4b.

**Decided:**

- The start stores `passed` (lines left unticked only), `later` and `held`; what a held row settles is worked out from the rows (`paid`), never stored, so two devices agree once their rows do. Reviews found five ways a moved, deleted or restored row counted twice or nowhere; a seeded test now checks that the months add up to the opening accounts.
- A held payment deleted after the start is to come again, and never logs itself.

**For wave 4b:** `ignoredLines` reads `ctx.transactions` (pass the whole month input), can name a line in a later month (its payment moved there), and leaves out a line with a counted row.

**Known limits:** editing the amount of a row the opening holds, or deleting it, moves the balance and not the opening. Two devices offline: one pays a line by hand while the other restarts without seeing it, then left to spend is higher than the accounts by that payment. An instalment due before the start day whose held payment is then moved to the next month counts as paid in both: its progress reads one payment too far (200 € of 300 € instead of 100 €); balances and months stay right.

**Follow-ups:** the switch's haptic plays before the system prompt answers (`ui/system/Switch.tsx`). `keys.spec.ts`'s axe check once measured a button mid-fade (1 run in 4; `expectAccessible` waits for animations already started). `late-changes.test.ts`'s set-up timed out once under a full run and passes alone.

**Cost:** weighted 11.78M for the wave's 24 agents, without first-month's later rounds.

### Outcome of wave 4b (15 December)

Two lanes (`wf_89b561e4-7b6`), merged android-month then web-month without a conflict, then one commit for the last findings (`8ac9bfb1`).

**Built:** setup's last step _Ce qui reste à venir ce mois-ci_, the first month's Home, Plan, close, Rapports, check-in, coming months and year grid, the sentence in Add and the edit form, the restart from Home and Réglages with its _Annuler_, on both apps. §7's examples are tests on both, to the cent.

**Decided:**

- A row dated before the start that pays a bill still to come settles it: the balance doesn't move, and left to spend rises by the bill's amount (Téléphone, 16 €: 1 084 € becomes 1 100 €). §1.1's **(call)** says such a row never changes left to spend; following it here would keep expecting a bill already paid. The sentence then says so: _… tes comptes ne changent pas, et Téléphone n’est plus à payer en décembre._ **For the owner to confirm at the gate.**
- An ignored line with a payment that counts stays in its group at 0 €, on both apps (shared `ignoredLines`, `paid`).

**Follow-ups:** in Add opened without a line, the tap that chooses the line also saves: the general sentence shows, not the bill's. An ignored line archived later leaves the first month. Activité's day headers and search totals add up the rows listed, those from before the start included.

**Cost:** weighted 8.43M, 10 agents, without the last commit's.

**The web's weight (found at the gate):** the round added 7 to 10 kB of JavaScript to every page, gzipped. One part was a leak, fixed: every page's path rules read `PAIRING_PATH` from the pairing's crypto (now `crypto/pairing-path.ts`). The rest, 6 to 10 kB, is the first month's engine and the restart, in the local store every page opens; `first-load.spec.ts`'s budgets follow. Follow-up: a build taken from turbo's shared cache once measured 100 kB more than a clean one of the same commit; judge a weight on a clean build.
