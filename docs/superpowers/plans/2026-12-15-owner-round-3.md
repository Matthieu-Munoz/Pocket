# Owner round 3 (Phase 7, waves 7h and 7i) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: in this repo, the Phase 7 session runs this plan with the `pocket-wave` workflow, one `pocket-lane` agent per lane ([phase-sessions.md](../phase-sessions.md)). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the four things the owner found while testing APK 1461: a one-screen 12-word step, no cropped drawer, one _Dépense_ kind, and an account that can have its own month.

**Architecture:** screens and copy change for the first three. For the fourth, an account carries a dated history of start days; the engine resolves a calendar per line and per row from `ctx.rules` + `ctx.accounts`, while month keys, the close and _Reste à dépenser_ stay shared. Stored line kinds (`bill`, `spending`) don't change.

**Tech Stack:** as Phase 7. No new library, no database migration.

**Spec:** [2026-12-15-owner-round-3-design.md](../specs/2026-12-15-owner-round-3-design.md). Read it in full before any task.

## Global Constraints

- Phase 7's [Global Constraints](2026-12-14-phase-7-release.md#global-constraints) hold, except _No new feature, no flow or layout change_: the owner approved this design on 15 December.
- **With no account setting, every figure is identical to today's.** No golden figure in an existing engine test may be edited.
- Money is integer cents. Both apps read the same `@pocket/shared` functions; no calendar logic in an app.
- Closed months never change: no command here writes a row in, into or out of a closed month.
- `RECORD_VERSION.account` stays 1 (a field added with a default). Both apps ship together.
- Read `apps/web/AGENTS.md` before web code, `apps/mobile/AGENTS.md` before Expo code. `graphify query` before searching code.
- French strings exactly as the spec gives them; every string also goes into `docs/design/09-content.md`, in the lane that uses it.
- CI is local: `scripts/swarm/check.sh` in a lane, `pnpm verify` between waves. Emulator under its lock.

## Review Focus

1. **An entry already logged when the day changes.** A voucher income or a rent already paid must be neither logged twice nor shown _à valider_ again. Test in M3.
2. **The days between the two starts (2 to 4 January).** An expense typed on 3 January on _Courses_, from Add, Home or the notification, counts for January on both apps, while the hero stays on December. Tests in M2, U2.
3. **The month before is already closed.** The change starts next month and the closed month's late change stays 0. Test in M3.
4. **A start day later than the budget's (the 10th).** Décembre can't be closed on 5 January while the account's December runs to 9 January. Test in M4.
5. **A context built with `accounts: []`.** Four places build one today, so their lines would silently follow the budget's month. M1 removes them.

## Waves

Both run after 7g is merged, before the gate, on `phase-7`.

| Wave | Lanes                        | Why together                                        |
| ---- | ---------------------------- | --------------------------------------------------- |
| 7h   | months-core, words, expenses | Independent, a few shared files (below)             |
| 7i   | months-ui, drawers           | Need 7h: the account calendars and the final labels |

**In parallel, from 15 December (the owner: _Let's parallelize work to gain time_).** The lanes start before 7g's reviews end, from the branch `owner-round`: `phase-7` plus the committed work of 7g's five lanes, whose fix rounds are merged into both. A lane starts as soon as what it needs is committed, not when its wave is complete:

| Starts                               | Lanes                                                                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| now                                  | months-engine (M1), words (W1), expenses (E1, E2), drawers-android (D1 and D2 on the phone), drawers-web (D1 and D2 on the web), move-once (Phase 7's R2), web-nits |
| M1 committed, M1b beside them        | months-screens-data (M2, then M4) and months-change (M3), together                                                                                                  |
| M3 committed, expenses merged        | months-ui (U1, U2)                                                                                                                                                  |
| everything merged into `owner-round` | drawers-android's shots taken again on the final labels and the account's new field, `pnpm verify`, then `owner-round` into `phase-7` and the gate                  |

A second emulator runs on its own adb server, with its own lock, so two Android lanes work at once.

**Lane web-nits (web-visual's review, Phase 7).** Each with a test: Home's hero always ends its motion, with no digit rolling and when Home is hidden and shown again (`hero-motion.tsx`); the single-transfer banner takes two lines at most at 390 px, its actions beside its title, and the E2E test checks what its name says; the emoji picker ignores a late `close` event like the other dialogs; the two file headers back at the top of `plan/local-data.tsx` and `close/months-store.tsx`. Then the rest of P21 as [06-motion](../../design/06-motion-haptics.md) has it: rows added or removed by a sync fade, amounts changed by a sync cross-fade on Plan and Activité, an amount changed by the person moves and is highlighted for the length of the motion; nothing moves under reduced motion. **Owns:** `apps/web/src/ui/{home,add/emoji-picker.tsx}`, the shared motion CSS and the web's money text.

**Lane move-once (R2).** `planMoveRequestSchema` now takes the client's `id`. `LocalStore.run` answers a repeated `plan.move` id with its first outcome and writes nothing; the ids of the last moves are kept in the device-only meta, committed with the move's rows, so a web tab that takes over knows them too. Each opened move sheet makes one id and sends it: the web's move dialog, Home and the line's activity on Android. **Owns:** `packages/shared/src/local/{store,types}.ts` for this only, `commands/hostile.test.ts`'s R2 case, the three call sites.

**Shared files.** In 7h, months-core merges **last**: in `packages/shared/src/ui/{plan-bands,close}.ts` and both apps' `ui/plan/**`, which expenses owns, it changes only the arguments the compiler names (and `monthToClose`). In 7i, drawers merges last; a cut inside a months-ui file is fixed after that merge. 09-content.md is shared by every lane: each edits only its own rows.

| Lane            | Owns                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **months-core** | `packages/shared/src/{engine,commands,views,local,domain/accounts.ts,fixtures}/**`, `packages/shared/src/ui/{schedule,month-switcher,accounts}.ts`, `ui/close.ts`'s `monthToClose` only, `docs/spec/02-concepts.md`; in the apps, only the call sites the compiler names |
| **words**       | `packages/shared/src/keys/**`, `apps/{mobile,web}/src/keys/**`, the `phrase` routes of both apps, `apps/web/e2e/keys.spec.ts`, `recovery-phrase.md`, `sign-in.md`, `sync.md`                                                                                             |
| **expenses**    | `packages/shared/src/ui/{plan-bands,home,close,subscriptions}.ts` (strings), `export/index.ts`, `domain/messages.ts`, both apps' `ui/plan/**` and setup's lines step, the kits' kind samples, `plan.md`, the glossary                                                    |
| **months-ui**   | both apps' account forms, Home's line and due rows, line page, Add's month chip, Activity's month note, reminders; `accounts.md`, `home.md`, `add.md`, `activity.md`, `month-close.md`                                                                                   |
| **drawers**     | `apps/mobile/src/ui/system/InfoSheet.tsx` (new), every sheet's container in Task D2's list, `apps/web/src/ui/system/dialog.tsx`, `apps/web/e2e/dialogs.spec.ts` (new), `system-components.md`                                                                            |

---

## Lane months-core (wave 7h)

### Task M1: calendars per account, line and row

**Files:**

- Create: `packages/shared/src/engine/account-months.ts`, `account-months.test.ts`
- Modify: `domain/accounts.ts`, `engine/{schedule,balances,types,index}.ts`, every caller the compiler names

**Interfaces, produced:**

```ts
// domain/accounts.ts, on accountSchema only (not accountFields: create and patch don't take it)
export const accountMonthStartSchema = z.object({
  fromMonth: monthKeySchema,
  startDay: z.int().min(1).max(31).nullable(), // null: Comme le budget
});
// accountSchema: monthStart: z.array(accountMonthStartSchema).default([])

// engine/account-months.ts
export type CalendarContext = Pick<PlanContext, "rules" | "accounts">;
export type RowContext = CalendarContext & Pick<PlanContext, "lines">;
export function accountRules(account: Pick<Account, "monthStart"> | null | undefined, base: MonthStartRule[]): MonthStartRule[];
export function lineRules(line: Pick<Line, "defaultAccountId">, ctx: CalendarContext): MonthStartRule[];
export function rowRules(row: { lineId: Id | null; accountId: Id }, ctx: RowContext): MonthStartRule[];
export function countedMonthOf(row: { countsFor: MonthKey | null; date: IsoDate; lineId: Id | null; accountId: Id }, ctx: RowContext): MonthKey;
/** The month `today` is in for the line. */
export function lineMonthOf(line: Pick<Line, "defaultAccountId">, today: IsoDate, ctx: CalendarContext): MonthKey;

// changed signatures: `rules` becomes the context
plannedIn(line, month, ctx: CalendarContext); dueDate(line, month, ctx: CalendarContext);
countsForMonth(tx, lines, ctx: CalendarContext);
```

`accountRules` returns **the `base` array itself** when `monthStart` is empty (the calendar memo is keyed by array), and otherwise one stable array per (account object, base) pair. For each month in the union of both `fromMonth` sets: the account's latest entry at or before it, or, if that entry is null or missing, `startDayFor(month, base)`.

- [ ] **Step 1: failing tests** in `account-months.test.ts`, base `[{ fromMonth: "2026-12", startDay: 5 }]`:

```ts
const vouchers = { monthStart: [{ fromMonth: "2026-12", startDay: 2 }] };
it("no setting: the budget's own array", () =>
  expect(accountRules({ monthStart: [] }, base)).toBe(base));
it("its own day", () => {
  const r = accountRules(vouchers, base);
  expect(budgetMonthRange("2026-12", r)).toMatchObject({
    start: "2026-12-02",
    end: "2027-01-01",
  });
  expect(budgetMonthOf("2027-01-03", r)).toBe("2027-01");
  expect(accountRules(vouchers, base)).toBe(r);
});
it("back to the budget from mars", () => {
  const r = accountRules(
    {
      monthStart: [
        ...vouchers.monthStart,
        { fromMonth: "2027-03", startDay: null },
      ],
    },
    base,
  );
  expect(budgetMonthRange("2027-02", r)).toMatchObject({
    start: "2027-02-02",
    end: "2027-03-04",
  });
});
it("Courses, 35 € every Wednesday", () => {
  expect(plannedAmount(courses, "2026-12", ctxOwn)).toBe(17500); // 2, 9, 16, 23, 30
  expect(plannedAmount(courses, "2027-01", ctxOwn)).toBe(14000); // 3 Feb goes to février
  expect(plannedAmount(courses, "2026-12", ctxBudget)).toBe(14000);
  expect(plannedAmount(courses, "2027-01", ctxBudget)).toBe(17500);
});
it("a row follows its line, then its account", () => {
  // 2027-01-03: Courses paid by the current account → 2027-01; no line on vouchers → 2027-01;
  // no line on the current account → 2026-12; countsFor "2026-12" on Courses → 2026-12
});
it("income on the 2nd is due on 2 December", () =>
  expect(dueDate(titres, "2026-12", ctxOwn)).toBe("2026-12-02"));
it("a shortened month without the line's day doesn't plan it", () => {
  // account: budget's 5 until décembre, then 2 from janvier; line due on the 3rd
  expect(plannedIn(line3rd, "2026-12", ctx)).toBe(false); // 5 Dec → 1 Jan holds no 3rd
  expect(plannedIn(line3rd, "2027-01", ctx)).toBe(true); // 3 January
});
```

- [ ] **Step 2:** run `pnpm --filter @pocket/shared test account-months`: FAIL, module missing.
- [ ] **Step 3:** implement. The shortened-month rule lives in `plannedIn` and applies only when `lineRules(line, ctx) !== ctx.rules`, the line is dated, and its day's date is after the month's end although the target calendar month has that day. The budget's own transition keeps its clamp.
- [ ] **Step 4:** follow the compiler. Every caller passes its context. The four contexts built with `accounts: []` get the real accounts: `apps/mobile/src/data/accounts-data.ts`, `apps/mobile/src/ui/subscriptions/subscriptions-view.ts`, `apps/web/src/ui/plan/{instalment-meta,plan-view}.ts`, `packages/shared/src/views/plan.ts`. Replace the private copies (`storedMonth`, `monthOfTx`, `countedMonth`, `view.ts`'s and `days.ts`'s `tx.countsFor ?? budgetMonthOf(…)`) with `countedMonthOf`.
- [ ] **Step 5:** `scripts/swarm/check.sh` green with **no golden figure edited**. Commit `feat(shared): a line and a row read their account's month`.

### Task M1b: a payment is planned once, never twice, never lost

M1's review found that a month shortened by a change of day could drop a bill from every month. Decided by the orchestrator on the owner's delegation, from the spec's third failure (_counted twice, or lost, across a change of day_):

- **Left out of the shortened month only when the next month plans the same day.** `dayLeftOut` is true when the month is the account's own (its dates differ from the budget's), the line's day falls after the month's end, and the line also occurs in the next month with its day in the same calendar month. This replaces both the "target calendar month has that day" and the "next start day is lower" conditions: a steady start day of 31 keeps the 30th in mars, and from the 31st to the 5th in février the rent is planned once.
- **A one-off, an every-2, 3 or 6 months and a yearly line** have no occurrence in the next month: they stay in the shortened month, on its last day, as the budget's own clamp does.
- **A monthly line with an end** (an instalment purchase, a loan's payment, a line until a month) keeps its number of payments: its last month moves one month later for each month left out, worked out by the engine from the account's setting, never stored. Example: 4 payments from décembre due on the 3rd, then day 2 from janvier: décembre is left out, and janvier to avril are planned, the same four dates as before. The instalment's amounts, its last payment's remainder, _payé_ and _reste à payer_ read the same months, so paid + to pay is always the total. An end in the shortened month itself moves to the next one.
- **Going back** to _Comme le budget_ gives the line its first months again, since nothing was stored.

**Files:** `engine/{schedule,pots}.ts`, `ui/plan-bands.ts` (`notDueLines`), every caller of `occursIn` and `instalmentMonths` that decides what a month plans or how many payments there are (`engine/month.ts` yearly total, the web's `add-view.ts`), their tests.

- [ ] **Step 1: failing tests:** the review's cases (budget on the 5th, account on the 2nd from 2027-01, day 3): `once` in 2026-12 stays planned there at 120000; `yearly` likewise, then 2027-12; 899,99 € in 4 at 225 € keeps 4 payments and paid + to pay = 89999, before and after each payment is made; a line ending 2026-12 is planned once, in 2027-01; from the 31st to the 5th in février, day 30 and day 29: one rent per calendar month; a steady 31 unchanged. A property test over start days 1 to 31 before and after, due days 1 to 31, every frequency, with and without an end: the dates planned are never fewer than with the old setting alone and no calendar month plans a monthly line twice because of the change. A lengthened month still plans its day once.
- [ ] **Step 2:** implement; with no account setting every figure stays identical. Commit `fix(shared): a change of day never loses or doubles a payment`.

### Task M2: the month's formulas on each line's range

**Files:** Modify `engine/{month,close,checkin,pots,projection,reports,logging}.ts`, `views/checkin.ts`, `ui/schedule.ts` and their tests.

**Interfaces, produced:** `LineProgress` gains `month: MonthKey`; `export function ownRange(line, month, ctx: CalendarContext): BudgetMonthRange` in `account-months.ts`.

- [ ] **Step 1: failing tests**, each on the example world plus a `monthStart` on _Carte titres-restaurant_ from décembre, day 2, and _Courses_ on Wednesdays, _Titres-restaurant_'s `dueDay` set to 2 (the fixture has 5):
  - `lineProgress` for décembre on 2027-01-04: its nearest week is 28 December → 3 January (its month ended on the 1st), not 4 → 10 January.
  - `leftToSpend` for décembre: a _Courses_ row dated 2027-01-03 with `countsFor: null` isn't in `spent`; `daysLeft` still runs to 4 January.
  - `moveMoney` into _Courses_ for janvier starts from 14000.
  - `weekReview` of the week 21 → 27 December, today 2026-12-27: `dueNextWeek` holds _Titres-restaurant_ due 2027-01-02, once.
  - `scheduleSentence` for _Courses_ counts 5 Wednesdays in décembre.
- [ ] **Step 2:** run them: FAIL.
- [ ] **Step 3:** per-line uses of `input.range` (`lineProgress`, `shifted`, `movedInWeek`) read `ownRange`. `checkInInputs` adds the next month as soon as any active account reaches it. `weekReview` drops its month-range filter for lines with their own month. `potTargetPace` keeps the budget's month. Mobile's `overrideStripSentence` (`apps/mobile/src/ui/plan/override-sheet.ts`) works out a weekly line's base on the line's own dates (`lineRules`).
- [ ] **Step 4:** checks green. Commit `feat(shared): progress, moves and the check-in on the line's own month`.

### Task M3: changing an account's month

**Files:** Create `commands/{account-month,account-month.test}.ts`; modify `engine/account-months.ts`, `commands/{types,index,lines,transactions,automatic}.ts`, `apps/web/src/local/tabs.ts`, `apps/mobile/src/ui/plan/local-api.ts`.

**Interfaces, produced:**

```ts
export function changeAccountStart(input: {
  monthStart: AccountMonthStart[];
  base: MonthStartRule[];
  closed: ReadonlySet<MonthKey>;
  today: IsoDate;
  startDay: number | null;
}): AccountMonthStart[];
// command, both apps: run({ type: "account.monthStart", id, body: { startDay: number | null } }) → Account
export function placeAgain(
  state: LocalState,
  before: RowContext,
  after: RowContext,
  ctx: CommandContext,
): RecordWrite[];
```

`changeAccountStart`: let `c` be today's month in the account's current calendar. The new entry starts at `c`, or at `c + 1` when `c − 1` is closed, or when `c` is the first budget month and its start would move later. Entries from that month on are replaced; an entry that repeats the day before it is dropped; null with nothing before gives `[]`.

`placeAgain`: for each stored row whose `countsFor` equals what `countsForMonth` gives under `before`, not `beforePocket`, write what it gives under `after`. Skip a row when either month is closed or before the first budget month. `occurrenceMonth` and ids don't change.

- [ ] **Step 1: failing tests:**
  - the owner's case: today 2026-12-15, first month 2026-12, day 2 → `[{ fromMonth: "2026-12", startDay: 2 }]`;
  - décembre the first month, day 10 → from `2027-01`; novembre closed, day 2 → from `2027-01`; novembre open, day 2 → from `2026-12`, and a novembre row dated 2026-12-03 moves to décembre;
  - novembre closed: `recomputedLateChange(state, "2026-11")` is 0 before and after;
  - an automatic rent logged on 2026-12-03 for novembre (open), then day 2: after `automatic.materialize` there is still one live row, and `dueItems` has no unsettled item for that line in either month;
  - a hand-chosen _Compte pour_ and a before-Pocket row keep their month;
  - back to null on 2027-01-03 with a _Courses_ row dated that day: the row returns to décembre;
  - a loan account: refused with `invalid`; an unknown id: `notFound`; the same day again: no write;
  - `line.patch` that changes `defaultAccountId` from vouchers to current places that line's open rows again;
  - `account.create`, `account.patch`, archive and unarchive keep `monthStart`;
  - two stores: A sets day 2 while B, offline, logs on 2026-12-03; after sync both hold identical rows and figures.
- [ ] **Step 2:** run them: FAIL.
- [ ] **Step 3:** implement, then use the row's calendar where a month is stored: `upsertTransactionIn` (`body.countsFor ?? budgetMonthOf(body.date, rules)`), and `materializeAutomatic`, which walks to the latest month any active account is in today, not only the budget's.
- [ ] **Step 4:** checks green. Commit `feat(shared): an account changes its month, open rows follow`.

### Task M4: Home and the close

**Files:** Modify `views/{services,home,line-header,months,close,activity,plan}.ts`, `commands/close.ts`, `ui/close.ts` (`monthToClose`), `docs/spec/02-concepts.md`.

**Interfaces, produced:**

```ts
/** The month's last day, the budget's or an active account's own, whichever is later. */
export function monthOverAfter(month: MonthKey, ctx: CalendarContext): IsoDate; // engine/account-months.ts
monthToClose(closes, ctx: CalendarContext, today); monthNotOverText(month, ctx: CalendarContext);
```

- [ ] **Step 1: failing tests** (M2's world, `dueDay` 2 included):
  - `monthSummaryOf` on 2027-01-03 for décembre (the current month): _Courses_ has `month: "2027-01"`, planned 14000; `due` holds _Titres-restaurant_ for 2027-01 and any unsettled décembre item; `figures` equal the same world's décembre figures without the January rows;
  - the same call for novembre, a past month, returns novembre's lines only;
  - an account on the 10th: on 2027-01-05 `closePreviewOf` refuses with _Décembre se termine le 9 janvier._ and `monthToClose` is null; on 2027-01-10 both allow it; an archived account doesn't delay it;
  - an account on the 2nd: décembre closes from 2027-01-05, as the budget's.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement. **Step 4:** checks green.
- [ ] **Step 5:** 02-concepts: _Budget month_ gets _An account's own month_ with the spec's rules and example. Commit `feat(shared): Home shows a line's own month, the close waits for every account`.

---

## Lane words (wave 7h)

### Task W1: one screen, no check

**Files:** Modify `packages/shared/src/keys/copy.ts`, `words.ts`; `apps/mobile/src/keys/{phrase-return.ts,index.tsx,screens/PhraseScreen.tsx}`; `apps/web/src/keys/{phrase,index,sync-section}.tsx`. Delete both `VerifyScreen`s, `checkVerifyWords`, `verifyPositions`, `notThatWord` and their copy. Both `phrase/verify` routes become a redirect to `/phrase`.

**Interfaces, produced:** `afterNoted(then: PhraseAfter | null, d: { home(): void; back(count: number): void; save(): void }): void` replaces `afterVerified`; with `"backup"` it goes back **1**, not 2.

**Copy:** `phraseIntro` _Écris-les sur papier, dans l’ordre. Ils rouvrent ton budget si tu perds ton téléphone._ · `noted` _C’est noté_ · `wordsChecked` → `wordsNoted` _Notés_ · `hiddenTitle`, `showWords`, `verify*`, `reviewWords`, `verified` deleted. The other strings don't change.

- [ ] **Step 1: failing tests.** Mobile: `PhraseScreen` shows the 12 words on its first render with the words loaded; _C’est noté_ calls `markNoted` once on a double tap, then goes Home; with `first=1`, _Plus tard_ goes Home without `markNoted`; with `after=backup`, it goes back once and the save starts. If `markNoted` fails, the screen still goes on: Home's reminder stays and asks again. Web, in `keys.spec.ts`: a new Pocket goes from the words to _Premiers pas_ in one click; `/phrase/verify` lands on `/phrase`; Réglages reads _Notés_ and opens the words again; printing the kit still counts.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement; the primary button stays in the footer, the words first on the page, focus on the heading.
- [ ] **Step 4:** checks, then `pnpm --filter @pocket/web e2e keys.spec.ts` green. On the emulator (lock): sign-in to _Premiers pas_ on a fresh account, at 100 % and 200 %: the 12 words all visible or scrollable above the buttons.
- [ ] **Step 5:** `recovery-phrase.md` (layout, states, interactions, accessibility), `sign-in.md`, `sync.md`, 09-content. Commit `feat(keys): the 12 words on one screen, no check`.

---

## Lane expenses (wave 7h)

### Task E1: the labels

**Files:** Modify `packages/shared/src/ui/{plan-bands,home,close,subscriptions}.ts`, `export/index.ts`, `domain/messages.ts`, `apps/web/src/ui/ahead/ahead-view.ts`, both setup steps' _Revenus et charges_, both `plan/copy.ts` and set-aside copy.

| Today                                                              | Becomes                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| _Charges_ (Plan, close, Ahead)                                     | _Dépenses à date fixe_                                                          |
| _Dépenses courantes_ (Home, Plan, close, Ahead, move sheet)        | _Dépenses au fil du mois_                                                       |
| _Charges et épargne_ (the breakdown)                               | _Dépenses à date fixe et épargne_                                               |
| _Revenus et charges_ (setup)                                       | _Revenus et dépenses à date fixe_                                               |
| _Aucune dépense courante prévue._                                  | _Aucune dépense au fil du mois prévue._                                         |
| _Seule une dépense courante peut se prévoir par semaine_           | _Seule une dépense au fil du mois peut se prévoir par semaine_                  |
| _Coche « Abonnement » sur une charge pour la voir ici._            | _Coche « Abonnement » sur une dépense à date fixe pour la voir ici._            |
| _Une charge devient un abonnement avec le réglage « Abonnement »._ | _Une dépense à date fixe devient un abonnement avec le réglage « Abonnement »._ |
| _Pour quelle charge ?_                                             | _Pour quelle dépense ?_                                                         |
| _la charge [nom]_ (set-aside summary)                              | _la dépense [nom]_                                                              |
| Export: _Charge_ / _Dépense courante_                              | _Dépense à date fixe_ / _Dépense au fil du mois_                                |

- [ ] **Step 1:** change the expected strings in the existing tests, run them: FAIL. **Step 2:** change the strings. Spoken forms follow.
- [ ] **Step 3:** `git grep -nE "Charges?\b|[Dd]épenses? courantes?" -- apps packages` returns only code comments, or nothing. Titles that no longer fit at 390 px or 360 dp wrap; none is cut. Glossary and every design doc that shows them. Commit `feat(content): dépenses à date fixe, dépenses au fil du mois`.

### Task E2: the line editor and setup's quick line

**Files:** Modify both apps' `plan/group-style.ts`, `LineFields.tsx` / `line-editor.tsx`, `line-form.ts`, setup's lines step, the kits.

**Interfaces, produced:** in `packages/shared/src/ui/line-kind.ts` (new), used by both apps: `export type ExpenseTiming = "fixed" | "flowing"`, `kindOfTiming(t): "bill" | "spending"`, `startingKind(group: Pick<Group, "name">): { kind: LineKind; subscription: boolean }`, which replaces both `kindForGroup`.

- [ ] **Step 1: failing tests.** `startingKind`: _Revenus_ → income; _Épargne_ → savings; _Abonnements_ → bill with `subscription: true`; _Logement_ → bill; _Courses_ and any other → spending. Editor, both apps: _Genre_ has three radios; choosing _Dépense_ shows _Quand ?_ with the spec's two options and helpers; _À date fixe_ shows _Prélevé le_, _Abonnement_, _Payé avec une poche_ and saves `kind: "bill"`; _Au fil du mois_ offers _Par semaine_ and _Report_ and saves `kind: "spending"`, `dueDay: null`. Switching there and back keeps the amount, the name and the day typed. An existing _Loyer_'s collapsed row reads _Dépense à date fixe_, _Changer_. A round trip of each existing line of the example world through the form changes no field.
- [ ] **Step 2:** run them: FAIL. **Step 3:** implement. _Quand ?_ is the kit's radio group with descriptions, right under _Genre_.
- [ ] **Step 4:** checks; `plan.spec.ts`, `subscriptions.spec.ts`, `home.spec.ts`, `close.spec.ts` green; the new line form shot on both apps at 100 % and 200 %. `plan.md` § Fields by kind and § Line editor, `setup.md`. Commit `feat: one Dépense, à date fixe or au fil du mois`.

---

## Lane months-ui (wave 7i)

### Task U1: the account's setting

**Files:** Modify `apps/mobile/src/ui/accounts/AccountForms.tsx`, `apps/web/src/ui/accounts/dialogs.tsx`; create `packages/shared/src/ui/account-month.ts` with its test.

**Interfaces.** Consumes `changeAccountStart` and `account.monthStart` (M3). Produces `accountMonthSentence(input: Parameters<typeof changeAccountStart>[0]): string`, the first month whose dates change: _Décembre ira du 2 décembre au 1er janvier._; _Comme le budget_ with nothing to change gives _Décembre va du 5 décembre au 4 janvier._

- [ ] **Step 1: failing tests** for the sentence (the owner's case; novembre closed, which names décembre, _du 5 décembre au 1er janvier_; day 31 in février) and for both forms: _Début du mois_ is a select of _Comme le budget_, _Le 1er du mois_, _Le 2_ … _Le 31_, absent on a loan, its sentence live under it; saving calls `account.monthStart` only when the choice changed, after the account's own patch, or after its creation for a new account; a failure of the second write keeps the form open with the choice kept.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** checks; an `accounts.spec.ts` test sets day 2 on the voucher card and reads the sentence. `accounts.md`, 09-content. Commit `feat: an account's own début du mois`.

### Task U2: what the screens say

- [ ] **Step 0:** the month Pocket suggests is always among _Compte pour_'s choices: an account that starts later than the budget can suggest the month before (the 10th, on 7 January: décembre). `offeredMonths` (web) and `countsForChoices` (mobile) include it, a test each.
- [ ] **Step 1: failing tests,** both apps, on 2027-01-03 with vouchers on the 2nd: Home (_Décembre_) shows _Courses_ with January's figures and _janvier_ in its meta, and _Titres-restaurant_ due on 2 January with _Valider_; tapping _Courses_ opens its page on janvier; Add with _Courses_ picked shows the chip _Compte pour janvier_ and, after the save, the snackbar's figure is January's; Activity explains the row with _Compte pour janvier_; _À clôturer_ and its notification come on the day after `monthOverAfter`.
- [ ] **Step 2:** FAIL. **Step 3:** implement from the shared bundles; no date arithmetic in the apps. Screen readers hear the month (_Courses, janvier, …_).
- [ ] **Step 4:** checks; `home`, `add`, `activity`, `close`, `check-in` specs green. An end-to-end run: set day 2 on the phone, sync, the web shows the same figures to the cent. The screens' docs. Commit `feat: lines say when their month isn't the budget's`.

---

## Lane drawers (wave 7i)

### Task D1: see them first

- [ ] On the emulator (lock) at the owner's phone size (Pixel 7 Pro, 412 × 892 dp, three-button navigation and gestures), with a 40-character name on an account, a pot, a group and a line, 14 months and 20 lines: shoot every sheet and dialog of D2's list at 100 % and 200 %, into `/private/tmp/pocket-shots/p7-drawers/before/`. On the web, every `<Dialog>` at 390 and 1 280 px. List each cut in the lane's report: where, what is hidden, why.
- [ ] Check this one first, read from the code: `MonthListSheet`'s `maxHeight` subtracts the handle and one title row, not the _Revenir à ce mois-ci_ button (48) nor the bottom padding (16), so with another month selected the content is about 40 dp taller than the screen.

### Task D2: fix them

**Interfaces, produced:** `InfoSheet({ title, onClose, children, footer? }: { title: string; onClose: () => void; children: (close: (then?: () => void) => void) => ReactNode; footer?: ReactNode })` in `apps/mobile/src/ui/system/InfoSheet.tsx`: title and footer measured as `FormSheet` does, the content in a `ScrollView` capped by `sheetMaxHeight`, the bottom inset included.

**The list, Android:** on `InfoSheet`: `RelaySyncSheet`, `BreakdownSheet`, `MonthListSheet`, the devices' `RowSheet`, `TurnOnSheet`, `NoPhoneSheet`. Checked in place: `FilterSheet`, Add's `AddSheet` and `EmojiSheet`, every `FormSheet`, every Compose `AlertDialog`.

- [ ] **Step 1: failing tests.** `InfoSheet`'s cap: for window 892, top 24, bottom 48, a title of 80 and a footer of 64, title + content + footer + handle never exceed the space under the status bar. `apps/web/e2e/dialogs.spec.ts`: opens each dialog at 390 px with the long names and fails when a text node's box is wider or taller than a clipping ancestor, unless that ancestor scrolls.
- [ ] **Step 2:** FAIL. **Step 3:** move the six sheets, then fix each cut D1 found: text wraps; a list's second line goes under, not away. No `numberOfLines={1}` or `truncate` on a title, a button or a choice in a drawer.
- [ ] **Step 4:** shoot the list again into `…/after/`: none cut. Checks and `dialogs.spec.ts` green. `system-components.md` § Bottom sheets gets the rule. Commit `fix: no drawer cuts its text`.

---

## Gate additions

- [ ] Phase 7's gate runs on the merged round, `pnpm verify --docker` included.
- [ ] Figures before and after on a copy of the synthetic year with no account setting: identical to the cent, every month.
- [ ] On the owner's phone: set the voucher account to the 2nd; décembre shows 5 Wednesdays for the courses. A new line in _Abonnements_ starts on _À date fixe_.
