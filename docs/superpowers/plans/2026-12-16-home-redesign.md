# Home redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: in this repo, the phase's own session runs this plan with the `pocket-wave` workflow, one `pocket-lane` agent per lane ([phase-sessions.md](../phase-sessions.md)). Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** approved by the owner on 16 December 2026: the plan, every recommendation, the twelve differences and the seven motions. Pushing, merging, deploying and publishing still need the owner's word, one by one.

**Goal:** Home as locked on 16 December, live on web and in the published APK, built from parts the next screens reuse.

**Architecture:** every figure, order, sentence and spoken name comes from `packages/shared`, as view objects. Each platform draws them with one set of parts in `ui/objects`. Home only places those parts. The month's figure has one source, read by every screen that shows _Reste à dépenser_.

**Tech Stack:** as today. No new library, no database migration, no new record kind.

**Spec:** [2026-12-16-home-redesign-design.md](../specs/2026-12-16-home-redesign-design.md). Every lane reads it, [12-composition.md](../../design/12-composition.md), [pocket-objects.md](../../design/components/pocket-objects.md) and [home.md](../../design/screens/home.md) in full, and opens the [prototype](../../design/prototypes/README.md).

## What this phase takes from earlier ones, and hands on

- **Home forecast and account pages** (`807578b0`, in production): `homeForecast`, `remainingPlan`, `accountsLeft`. The forecast exists; this phase makes it the only figure and splits the pace from it.
- **Owner round 4:** the first month's opening, restart, accounts with their own month. Every date here reads the line's or the account's own month.
- **Production motion** (`codex/production-motion`): approved entries, `pnpm motion:*`, the review protocol.
- **Backlog:** "Home's banner above the hero" is solved by the slips.
- **Hands on:** to Comptes, the parts once merged; it merges this branch into its own, commits nothing here, and rewrites `accounts.md`. To the others, the parts, the composition rules and a direction for each next screen. Clôture's redesign must say why _Il restait_ can be higher than the last _Reste à dépenser_.

## Global Constraints

- The roadmap's [Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) hold. Money is integer cents; the pace rounds down.
- **Order of authority:** the docs, then the prototype. A part that can't match either is reported, not adjusted silently.
- French strings come from [09-content.md](../../design/09-content.md#home) through `@pocket/shared`. A missing string goes there first.
- No motion is built while its entry is _proposed_. The owner's approval changes the status in one commit before wave a.
- Read `apps/web/AGENTS.md` before web code and `apps/mobile/AGENTS.md` before Expo code.
- **Before a grep, a search or a source-file read for a codebase question, run `graphify query "<question>"`.**
- CI is local, and light while building (owner, 16 December: don't over-test, focus on the full implementation). In a lane: tests for the logic and the states its tasks name, then `scripts/swarm/check.sh` once, on the packages it touched. Between waves: typecheck and the touched packages' tests. The full `pnpm verify --docker` runs once, at the gate.
- The emulator is used under `mkdir /private/tmp/pocket-emulator.lock`, removed after.
- Nothing is pushed, merged into `main`, deployed or published without the owner's word. Production data is never touched.

## Review Focus

1. **The figure and its explanation disagree by a cent.** _D’où vient ton reste_ must add up for any month: overrides, rollover, refunds, a first month with an opening, an account with its own month. Lane figure, property test.
2. **The pace on an edge day:** the month's last day, a Sunday, a week that the month's end cuts, a figure of 0,10 €. Lane figure.
3. **The same name with two amounts.** Home, check-in, setup, restart and the year view on the same data. Lanes figure and consumers.
4. **A slip that goes away before its save succeeds,** or two fast taps on _Valider_ that log twice. Lanes web-home and android-home.
5. **The hold on + steals a tap, a scroll or a screen reader's double tap.** Lanes web-parts and android-parts.
6. **A pocket that resizes** when the page turns, when text is at 200 %, or when an account syncs in. Lanes web-parts and android-parts.

## Waves

| Wave | Lanes                                         | Why together                                                                                                                                        |
| ---- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ha   | **figure**, **objects**, **tokens**           | Independent: the month's figure; the new view objects, in new files, which take the figure as an argument; tokens, font, icons and the quiet header |
| Hb   | **web-parts**, **android-parts**              | Need Ha's tokens and view types. One platform each                                                                                                  |
| Hc   | **web-home**, **android-home**, **consumers** | Need the parts. consumers changes the other screens that show the figure                                                                            |
| Gate | this session                                  | One commit, both platforms, with the motion branch                                                                                                  |

Branches: the integration branch is `claude/home-redesign-3ef9ec`. The swarm's round name is `home-redesign`, so lanes start from `home-redesign-round`, a ref kept equal to the integration branch after each merge. Before wave Ha, the last commits of `codex/production-motion` are merged in and `pnpm verify` runs once as the baseline.

| Lane              | Owns                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **figure**        | In `packages/shared/src`: `api/{months,checkin}.ts`, `engine/{month,account-left,projection,checkin}.ts`, `ui/{home,home-forecast,home-pages,checkin,first-month}.ts`, `commands/{move,first-month}.ts`, `views/{home,services}.ts`, `migrate/migrate.ts`, `keys/copy.ts`, the barrels `{engine,ui,views}/index.ts`, their tests. `apps/web/src/server/services/{months,checkin}*.ts`. The old amounts in `apps/web/e2e/{home,check-in,first-month,close,plan}.spec.ts` |
| **objects**       | New files only: `packages/shared/src/engine/{line-history,account-path,purchase}.ts`, `packages/shared/src/ui/objects/**`, `packages/shared/src/views/home-objects.ts`, their tests                                                                                                                                                                                                                                                                                     |
| **tokens**        | `docs/design/tokens.json`, `packages/tokens/**`, the brand font build, both icon subsets, `apps/web/src/ui/bars/**`, the sticky rules in `globals.css`, `apps/mobile/src/ui/bars/**`, `ui/system/{Screen.tsx,top-app-bar.ts}`, the font's registration in `apps/mobile/app.json` and `ui/fonts.ts`                                                                                                                                                                      |
| **web-parts**     | `apps/web/src/ui/objects/**`, `ui/system/{add-button,navigation-shell}*`, `ui/bars/dock.tsx`, `app/kit/**`, the parts' styles; task P0's moves                                                                                                                                                                                                                                                                                                                          |
| **android-parts** | `apps/mobile/src/ui/objects/**`, `ui/system/{AddButton*,add-button*}`, `ui/bars/BottomChrome.tsx`, `app/kit.tsx`; task P0's moves                                                                                                                                                                                                                                                                                                                                       |
| **web-home**      | `apps/web/src/ui/home/**`, the prefill in `ui/plan/**`, Home's e2e specs and fixtures                                                                                                                                                                                                                                                                                                                                                                                   |
| **android-home**  | `apps/mobile/src/ui/home/**`, the prefill in `ui/plan/**`, the old banner's sources `keys/{index.tsx,phrase-banner.ts}`, `ui/account/useSessionBanner.ts`, `ui/checkin/useCheckInBanner.ts`                                                                                                                                                                                                                                                                             |
| **consumers**     | Both apps' `ui/{checkin,setup,first-month,ahead}/**` (except `useCheckInBanner.ts`), `app/setup/**`, `ui/pocket/**`, `scripts/stress/**`, the other e2e specs                                                                                                                                                                                                                                                                                                           |

The motion catalogue belongs to this session. Each lane reports its evidence; the session records it and regenerates the outputs once per wave.

## Wave status

For anyone building on this branch, Comptes first (`claude/comptes-redesign-f83f1e`, continued in Codex). A wave counts as merged only when this table says so and gives its commit on `claude/home-redesign-3ef9ec`. Until then, leave its lanes' files alone.

| Wave | State                 | Commit     | What others can use                                                                                                                                   |
| ---- | --------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ha   | Merged on 16 December | `4eef8a1a` | Every view in `packages/shared/src/ui/objects` (with `figureView`), `accountPath` and `pathScale`, `homeObjects`, the object tokens, the quiet header |
| Hb   | Merged on 16 December | `fb8de3a5` | The parts on both platforms, in each app's `ui/objects`, with their kit page; the second action on +                                                  |
| Hc   | Merged on 16 December | `a5156512` | Home itself on both platforms; the sheets in `ui/objects`; setup, check-in, À venir and the stress script on the one figure                           |

The interfaces under _Decisions_ (the path's types, _Room for Comptes_) are what the lanes are building. If a merged wave differs from them, it is written here.

**Changed since the plan:** the production motion work was merged into `main` on its own, so Home no longer ships it. `figureView` was added at the merge: the plan had no shared view for the pocket's first page.

After Hc the session finished the reviews' points and removed the old Home: `heroView`, `breakdownRows`, `homeForecast`, `bannerFor`, the account pages' views and their copy are gone from `@pocket/shared`. Use `homeObjects` and `figureView`.

## Outcome

**Built.** Home on web and Android with its slips, its two-page pocket, lines that open in place, tickets, account paths, level cards, pots and _Tester un achat_. The parts are in each app's `ui/objects`, their figures, words and spoken names in `packages/shared/src/ui/objects`, and their rules in [pocket-objects.md](../../design/components/pocket-objects.md) and [12-composition.md](../../design/12-composition.md). The quiet header and the one _Reste à dépenser_ are on every screen that had them.

**Changed on the way.**

- A closed month's bars read the figures frozen at the close, as the pocket above them does. A later change is said once, by _Modifié après clôture_.
- Setup's last step lists what a pot pays (_Payé avec la poche Épargne générale_, _+16 €_) and what the spending lines still plan, so its rows add up to its figure. With only that left to come, the step shows no help sentence.
- Android: the second action answers a hold and TalkBack's action only. React Native's hover and key events are off.

**Page weight:** the first-load limits of six pages in `first-load.spec.ts` went up by 2 to 5 kB, set once from the final weights.

The yellow lid of a pot that reached its goal is an option, off by default. Home doesn't turn it on without the owner's word.

## Decisions

**Checked in the code before planning:**

- `homeForecast` already computes the forecast from the same read as Home. The pace (`engine/month.ts`), the check-in, setup's preview and the year grid still read `leftToSpend`.
- `moveSources` gives savings only when no line is the target. Its reason ("moving between spending lines can't change the pool") is true of the pool and false of the forecast.
- `comingMonths` gives the next two margins _Tester un achat_ needs. `instalmentSchedule` gives the payments.
- The year grid already reads a line's past months. Only a narrow function is missing for the six bars.
- The grey header is a rule in `globals.css`, asserted by `globals.test.ts`, and Android's `barColors` in `top-app-bar.ts`, read by `Screen.tsx`.
- `perDay` and `leftThisWeek` live in `api/months.ts` and `api/checkin.ts`. The old server route and the migration check use them too.
- Other screens import parts from `ui/home`: the close, the check-in, a line's activity, Add, the year view. They are moved out before Home is rebuilt.
- What the owner puts off is kept in the browser's storage on the web (`home-banner.tsx`). On Android, only the restart offer is kept on the device (`restart-offer.ts`); the other banners forget at the next launch. Tips use those two places.

**Decided by the owner with the spec:** the six open points and the twelve differences listed there.

**Decided for the lanes:**

- `leftToSpend` keeps its name and meaning in the engine: it is the available amount. A new `forecast` field carries _Reste à dépenser_. Renaming the old field would touch every stored fixture for no visible gain. Its comment says it is never shown under that name.
- A closed month keeps its snapshot. No past figure changes.
- View objects hold text already formatted, spoken names and an action as data. A component never formats money or decides an order.
- `ui/objects` parts take no Home type. The kit page shows each one in every state in its doc.
- The path is drawn by each platform from the same list of points, through one shared scale function (points and a size in, x and y out):

  ```ts
  type PathItem = { id: string; label: string; amount: Cents };
  type PathPoint = { day: IsoDate; balance: Cents; real: boolean; items: PathItem[]; undated: Cents };
  function accountPath(input, accountId): { points: PathPoint[]; undated: Cents; belowZero: IsoDate | null };
  ```

  One point per day, for any account. Today has its real point, then a second one with `real: false` when something lands today, or when today is the month's last day. Each planned point's balance is the one before it, plus its items and its share of the undated money. The last point equals `accountsLeft` to the cent.
- **Room for Comptes** (its redesign builds on these parts, in its own session). The path accepts days before today and an optional `onReadDay(day)`; without it the path stays one button. A pot accepts an optional `laterLevel`. The other parts stay open in the same way:
  - Spending bar: `level` from 0 to 1 or none, an optional text at the end, the opened panel as content. Overspent is a separate state, not a level.
  - Pocket: a page holds any content. With one page there are no dots, and their place takes an optional line of text. An account row's planned amount is optional.
  - Slip stack: it takes any list of `SlipView` and never reads `key`. `SlipKey` has one more member, `low`, that `slipsView` never returns.

  Home uses none of these options, so its look and behaviour don't change. The lanes build and test the types, the drawing scale and the default. Comptes builds the past's data, the day reader and the later level.
- The old Home parts are deleted in wave Hc, not kept beside the new ones.

---

## Lane figure (wave Ha)

### Task F1: one figure, one pace

**Interfaces, produced:**

```ts
// api/months.ts, the figures of a month (engine/month.ts fills them)
forecast: Cents; // new: leftToSpend − Σ max(0, planned − net spent) over spending lines
perDay: Cents; // same name and type; now floor(max(0, forecast) ÷ days left)
leftThisWeek: Cents; // same; now floor(max(0, forecast) × days left in the week ÷ days left)
// ui/home-forecast.ts
paceView(figures): { day: string; week: string | null; rows: PaceRow[] } | null;
// null at zero, below, and on the month's last day; week null on a Sunday or when the month ends by then
```

- [ ] **Failing tests:** the example gives 507,85, 19,53 and 78,13. A planned purchase leaves the three unchanged; an unplanned one of 10 € takes 10 € off. Last day, Sunday, a week cut by the month's end, 0, negative, 0,10 €. Property: `perDay × days left ≤ forecast`.
- [ ] Implement, then make `homeForecast`, the check-in, setup's preview, restart and the year grid's current month read `forecast`. The migration check compares the available amount and no longer the pace, which an older server works out another way; its sentence shows `forecast`. Update the tests and the e2e specs that pinned the old amounts, so that `pnpm verify` passes at the end of the wave, one by one, each with its sum in the test's name or comment.

### Task F2: _D’où vient ton reste_

- [ ] **Failing tests:** the rows of home.md's table for the example; each extra row alone; a first month; and a property test over the generated budgets: the rows add up to `forecast` exactly, and no row of 0 € is listed.
- [ ] Implement as `breakdownView`, with each row's details. The margin is `planSummary`'s, opening included: test that Plan and the sheet show the same amount, after an override, a new line and a move too. Also test an income with no line and a bill its pot can't cover.

### Task F3: cover a short month

- [ ] **Failing tests:** with no target, `moveSources` lists spending lines with room, largest first, then unsettled savings; `plan.move` accepts it, raises `forecast` by the amount and is undone exactly; a bill is refused; a closed month is refused; a move between two lines with room leaves `forecast` unchanged.
- [ ] Implement, with `moveSheetView`'s new titles and no "ne change pas" sentence.

## Lane objects (wave Ha)

The month's figure comes in as an argument, `forecast: Cents`, so this lane doesn't wait for F1. It exports from `ui/objects/index.ts` only; the session adds that line to the barrels at the merge.

### Task O1: what waits

```ts
type SlipKey =
  | "words"
  | "unsent"
  | "session"
  | "restart"
  | "tip"
  | "short"
  | "due"
  | "close"
  | "checkin"
  | "transfer"
  | "low"; // Comptes only
type SlipView = {
  id: string;
  key: SlipKey;
  title: string;
  detail: string;
  button: string;
  spoken: string;
  more: SlipMore | null;
};
function slipsView(input: SlipInput): {
  front: SlipView | null;
  behind: SlipView[];
  rest: number;
  all: SlipView[];
};
```

- [ ] **Failing tests:** home.md's order with everything waiting at once; the oldest bill first; one tip at a time, after a short month and bills, before the rest; none for a future or closed month; only the close slip for a past open one; `rest` from the fourth; _Plus tard_ hides only those that allow it.

### Task O2: lines and their months

```ts
function lineHistory(
  input,
  lineId,
  today,
): { month: MonthKey; spent: Cents; partial: boolean }[]; // oldest first, at most 6, unknown months absent
function spendingBars(input): { bars: BarView[]; unplanned: UnplannedView };
```

- [ ] **Failing tests:** levels for a monthly line, a weekly line (the smaller of the week's and the month's room), over for the month, over for the week only, plan 0, a refund past zero, a future month, a closed one. _D’habitude_ absent at two complete months, present at three, the partial month excluded.

### Task O3: tickets, path, cards, pots

- [ ] **Failing tests:** no item is both a slip and a ticket; items to the month's end in order, income with its sign, _Plus rien à venir_. The path, for any account, starts by default on today's balance and ends on `accountsLeft` to the cent, each point adding up from the one before (property tests, the month's last day included). What is due today or overdue is on today's second point, a pending transfer is tomorrow. It names the first day below zero. Cards: order, limits, an account with its own month. Pots: no goal, goal reached, empty, the link past six.

### Task O4: test a purchase

```ts
function testPurchase(input, { amount, when: "now" | "three" | "next" }): { verdict: string; ok: boolean; months: { label: string; left: Cents }[] };
```

- [ ] **Failing tests:** every sentence of home.md's table, with its price; a short December and a purchase in January is judged on January; exactly zero left is yes; the three payments equal `instalmentSchedule`'s; two months fail and the first is named; an amount of 0 gives no verdict.

## Lane tokens (wave Ha)

### Task T1: tokens, font, icons

- [ ] Add the object colours, sizes and type of 02, 03 and 04 to `tokens.json`; run `pnpm tokens`. The contrast test covers each text pair, in light, dark and high contrast. Build the `PocketHero-Pencil` instance with `pnpm brand`. Add `shopping_bag` to both icon subsets.

### Task T2: the quiet header, everywhere

- [ ] **Failing tests:** under scroll, every header keeps its page's colour, with the 18 fade, at 58; `globals.test.ts` asserts the new rule and no grey. The month keys don't change colour. With the range hidden, the sync icon stays, with its spoken name.
- [ ] Implement once per platform (the sticky rule; `Screen.tsx`). Check every screen with a header in light and dark, at the top and scrolled.

## Lanes web-parts and android-parts (wave Hb)

One task per part, in this order, the same list on both platforms. Each task: a failing test for its states, roles and spoken names, the part, its kit page entry, then shots in light, dark, high contrast and text at 200 %.

- [ ] **P0** Move what other screens use out of `ui/home` into `ui/pocket`, with no change to it: the upcoming row, the validate sheet, the line bar and row, the over tag and sentence, the move sheet. Every import follows; the tests move with them.
- [ ] **P1** Pocket with pages, figure button, pace row, account rows. Test: both pages one height; a vertical scroll that starts on the pocket scrolls the page; the hidden page is out of the reading order; blank blue has no handler.
- [ ] **P2** Slip stack. Test: put away only after the save resolves; a failed save leaves the slip with its error; a second tap while saving does nothing; focus goes to the next slip.
- [ ] **P3** Spending bars, with the open state and the six months. Test: one open at a time; the bar doesn't move when it opens; the level is in the spoken name.
- [ ] **P4** Tickets, account path, level cards, filled pockets.
- [ ] **P5** Second action on +. Test: a tap adds; a hold of 380 ms opens; a scroll or a second finger cancels; slide and lift chooses; hover, leave, arrow up, Escape; TalkBack's action; it exists everywhere + does.
- [ ] **P6** Sheet rows, and the account, payment, pace and purchase sheets' bodies.

Native behaviour is kept where it exists: `<dialog>` and popover on web, `InfoSheet` and `FormSheet` on Android.

## Lanes web-home and android-home (wave Hc)

- [ ] **H1** Compose Home from the parts for the current month, at 320 to 1440 on web and on the phone. Compare side by side with the prototype in light and dark; list every difference.
- [ ] **H2** Every row of home.md's _States_, each with a test: nothing waiting, several, short, zero, first use, before setup, no line, last day, future, past open, past closed, loading, failed, offline, large text.
- [ ] **H3** Every row of home.md's _Interactions_. _Tester un achat_: _Ajouter au plan_ opens the line form filled in; _C’est déjà acheté_ logs and can be undone.
- [ ] **H4** Delete the old hero, pager, banner and side pane code of this platform, with its tests. The session deletes their shared code and strings after both lanes are merged, and checks that no unused export is left.
- [ ] **H5** e2e (web): home, home-pages, bars, first-load; a full day: confirm a bill, catch up a line, test a purchase, offline then back.

## Lane consumers (wave Hc)

- [ ] **C1** Check-in, setup's last step, restart and the year view show the figure from lane figure. Test: on one budget, Home, the check-in and the year view give the same amount; setup's preview equals Home's after the save.
- [ ] **C2** Setup's last step lists _Dépenses au fil du mois, encore prévues_ when there are spending lines, so its rows add up.
- [ ] **C3** The stress script compares the new figure on both apps. Update every e2e spec that names the old amounts.

## Gate

On the exact commit to ship, in a clean worktree:

- [x] `pnpm verify --docker`, in parts, on `36b86221` (16 December 2026). Quick checks, typecheck, web build, motion (`motion:check`, `motion:test`), the Android bundle and the Docker images passed in one run. Its unit tests hit three timeouts, on a Mac busy with another session's build; alone, afterwards, every package passed. The browser tests then gave 410 passed, 1 skipped, 1 failed: `/unlock` in `early-click.spec.ts`, its connection cut. That file then passed three times out of three. No single run was green from end to end.
- [x] Web states shot on a phone and on a desktop, Android's on an emulator, light and dark, beside the prototype; axe on the web's. The web's shots predate its last fixes.
- [ ] Chromium only. WebKit, Firefox and Safari were not checked: Playwright's two other browsers aren't installed here.
- [x] Emulator, release build: text at 130 % and 200 %, reduced motion, offline, the hold on +. TalkBack's order was read from the accessibility tree, not by ear. The TalkBack fix to the pocket's pages came after that build: tests only.
- [ ] The owner's phone: haptics, the hold, the swipe, predictive back, TalkBack.
- [ ] A year of data: not measured. With the example data, Android opens in 0.3 to 0.7 s on the emulator.

## Ship

Each step waits for the owner's word: push; merge into `main`; back up production; deploy; publish the APK; check production. The web and the APK go out together. Going back means deploying the previous commit: there is no migration to undo.

## Shipped

`98b19e3b`, on the owner's word, 16 December 2026: pushed to `main`, production backed up (`pocket-20261216-191448.sql.gz`), web deployed, APK published (`versionCode` 2098). `/api/health` reports the commit, and the APK downloaded from production matches its record. Home was not opened in production with a real account.

### Second version: the build against the prototype

The owner found the shipped Home too far from the prototype, and it was: the parts had been compared by eye. Every text's size, weight, position and colour was then measured in both, on the web, in sixteen states, phone and desktop, light and dark. Fixed on web and Android: the big figure's width and tracking, Pocket's keypad in the sheets that ask for an amount, centred buttons and their size, the plain option strip, weights in sheets and opened bars, the slip behind, the pots' surface line, ticket names cut too early, today's spike on the account path, next month's sentence under the header, Android's sheet headers. What still differs: the approved list in the spec, the deployed header and dock, and the person's own names, icons and order.

`8e0745a1`, on the owner's word, 16 December 2026: pushed to `main`, production backed up (`pocket-20261216-215058.sql.gz`), web deployed, APK published (`versionCode` 2100), both read back from production. `pnpm verify --docker` stopped on one timing test (`LineEditorScreen`, 40 ms, untouched here, three passes out of three alone); its slow parts then passed one after the other: 411 browser tests, unit tests, motion, Android bundle, Docker images. The release build ran on an emulator with the example month. Not checked: a physical phone, Safari and Firefox, production's Home with a real account.

## Motion report

| Interaction                                          | Decision                                                                                           | Web                  | Android              |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------- | -------------------- |
| `home.pocket.turn-the-page`                          | New, approved 16 December; retires `home.accounts.swipe`, `select`, `keyboard`, `reorder`, `recap` | partial              | partial              |
| `navigation.header.keep-the-page-colour`             | Change, approved 16 December; retires `navigation.header.scroll-under-a-top-bar-and-back`          | partial              | partial              |
| `navigation.add.second-action`                       | New, approved 16 December                                                                          | partial              | partial              |
| `home.slips.put-away`, `home.slips.bring-forward`    | New, approved 16 December; retires `home.banner.*`                                                 | partial              | partial              |
| `home.objects.press`                                 | New, approved 16 December                                                                          | partial              | partial              |
| `home.lines.open`                                    | New, approved 16 December                                                                          | partial              | partial              |
| `home.balance.*`, `home.bar.*`, `navigation.month.*` | Reused as approved                                                                                 | partial, as recorded | partial, as recorded |

_Partial_: built and covered by tests, with device evidence still missing, as the catalogue records it.

**Checks:** `pnpm motion:build`, `motion:check` and `motion:test` pass; `motion:impact --base main` lists the touched files, each with its receipt in `coverage/surfaces.json`.

**Device evidence:** a release build on an emulator, offline, with example data: the slip coming forward, the hold on + with its slide and lift, the figure moving after an expense, _Annuler_, Back, reduced motion, large text. No physical phone yet, so haptics, the feel of the hold and predictive back are unproven.

**Known gaps:** once, the new figure showed for one frame before rolling. A spent-out line's stripes keep their old height when the text size changes while the app is open.

## Follow-ups, not in this phase

- TalkBack: after Back from _Ton rythme_, focus restarted at the month (seen once); the focus on the last lines sits under the dock.
- `/phrase`: its arrival can play again for two seconds after the page loads, so the contrast check of `keys.spec.ts` can sample a fade on a busy machine.
- Clôture's redesign: explain the difference between the last _Reste à dépenser_ and _Il restait_.
- Plan, Activité and À venir with these parts, starting from the directions in [12-composition.md](../../design/12-composition.md).
