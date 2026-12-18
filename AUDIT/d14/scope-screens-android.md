# D14 scope: screens-android

Read-only scoping brief from 18 Dec (fresh agent). Check against the code before relying on a line.

## Brief: screens-android (Rapports, Clôture and Point on Android, plus AS-10b and the line icon picker)

**Repo state.** The main checkout is on `main` (4f6050c7, the D14 commit). It is one commit ahead of `polish-audit` (c8225ba1). Apart from AUDIT/decisions.md, `apps/mobile`, `packages` and `docs/design` are the same on both. Branch the lane from `main` so it includes D14.

### 1. What exists today (Android)

**Clôture** is the step model, older than the lock:

- Route: `apps/mobile/src/app/close/[month].tsx` renders `<CloseScreen month>`. `app/after-close/[month].tsx` is the list of late edits.
- Screen code in `apps/mobile/src/ui/close/`:
  - `CloseScreen.tsx` (969 lines): `CloseFlow`, `StepHeading`, `DueStepContent`, `LeftoverStepContent`, `CloseStepBar`, `ClosedSummary`, `ReopenDialog`.
  - `CloseParts.tsx` (733 lines): `LinesContent`, `Equation`, `LeftoverBlock`, `LeftoverChoice` as radios, `stepEntering`.
  - `close-model.ts` (860 lines): `closeScreenState`, `closeLinesView`, `closedSummaryView`.
  - Also `close-actions.ts`, `close-bundle.ts`, `copy.ts`.
- Shared code it uses:
  - `packages/shared/src/views/close.ts`: `closeBundle`, `closePreviewOf`, `ClosePot`.
  - `packages/shared/src/ui/close.ts`: `CLOSE_COPY`, `closeEquation`, `leftoverExplanation`, `partialCoverText`, `potAfterMoveText`, `skippedRows`.
  - `packages/shared/src/commands/close.ts`: `month.close` and `month.reopen`.
  - `packages/shared/src/api/close.ts`.

**Point de la semaine** is one scrolling page with _Terminer_, also older than the lock:

- Route: `app/check-in.tsx`, which takes `?week=` and calls `useCheckInBack`.
- Screen code in `apps/mobile/src/ui/checkin/`:
  - `CheckInScreen.tsx` (536 lines): `CheckInLoaded`, `CheckInPage`.
  - `CheckInParts.tsx`: `WeekTotal`, `MonthLine`, `LineChip`, `UnplannedItem`, `BalanceSection`, `CheckInSkeleton`.
  - Also `checkin-model.ts`, `useCheckInBanner.ts`, `back.ts`.
- Shared code it uses: `views/checkin.ts` (`checkInBundle`, `checkInReviewOf`, `checkInBannerOf`), `ui/checkin.ts` (`CHECKIN_COPY` and the text helpers), `commands/checkin.ts` (`checkIn.done`), `domain/habits.ts` (`checkInSchema` is `{week, doneAt}`).

**Rapports** has no code on Android.

- Web has it in `apps/web/src/ui/reports/`: `reports-view.ts` (525 lines), `reports.tsx`, `report-motion.ts`, `range-buttons.tsx`. Its view model imports web-only helpers (`@/ui/activity/links`, `@/ui/pocket/chart-marks`).
- Shared code that can be reused: `packages/shared/src/views/reports.ts` (`reportsBundle`, `monthlyReportOf`, `groupsReportOf`, `closedGroups`, which read the local store and are already used by `apps/mobile/src/dev/ViewsBench.tsx`) and `api/reports.ts` (`monthlyTotalSchema`, `groupSpendingSchema`).

**Kit parts available on Android.** `apps/mobile/src/ui/objects/index.ts` exports:

- `SlipStack` (props `slips`, `onAct`, `onChoice`, `asks`, `onMore`), driven by `shared/ui/objects/slips.ts` (`stackSlips`, `SlipView`).
- `Pocket` (with `PocketPage`, `pageAt`, `PocketSkeleton`), `PocketFigure`, `FigureButton`, `Odometer`.
- `SpendingBars`, `SpendingBar`, `SourceBar`, driven by `shared/ui/objects/spending-bars.ts` (`spendingBars`, `BarView`, `BarHistory`, `BarPanel`).
- `FilledPocket` and `LevelCard`, driven by `shared/ui/objects/pots.ts` (`filledPocket`, `pocketLevel`).
- `Ticket` (from `shared/ui/objects/tickets.ts`), `SlantedLevel`, `Dashes`, `FadedHatch`, `PaceRow`, `ChoiceStrip`, `SheetRows`, `SheetKeypad`, `AmountEntry`, `Unfold`.

Useful parts in `ui/system`: `Screen` (`navIcon` close or back), `OverflowMenu`, `ConfirmDialog`, `SegmentedButtons`, `Chip`, `Checkbox`, `RadioGroup`, `IconButton`, `InfoSheet`, `FormSheet`, `snackbar/`. The Plan board's bar is in `ui/plan/PlanBar.tsx`.

**Routing on Plan.** `app/(tabs)/plan.tsx` switches on `?view=`: `subscriptions` shows `SubscriptionsScreen` and `ahead` shows `AheadScreen` (`planViewOf` is in `ui/ahead/PlanViewSegment.tsx`). Plan's overflow menu is in `ui/plan/PlanScreen.tsx`, around lines 174–195.

### 2. What to build

**Contracts in `packages/shared`.** These are shared with the web lane, so agree on them first.

1. **Clôture stores two amounts.** In `domain/months.ts`, widen `leftoverChoiceSchema` with a split variant, for example `{kind:"split", potId, toPot: centsSchema}`; whatever is left goes to the next month. The old `pot` and `carry` variants must still parse.
   - Over-month: the pots go down. A pot that holds less gives what it has, and the rest comes off December. The amounts the pots give are recorded in the same shape.
   - Update `api/close.ts` `closeRequestSchema`, `commands/close.ts` (`closeResponseOf`, `pendingTransfer`, `carried`) and `views/close.ts`.
   - Database: the column `month_closes.leftover_choice` is jsonb, so only the `$type` changes in `packages/db/src/schema.ts`. Follow the CLAUDE.md schema rule anyway: run `pnpm db:generate` and commit the SQL only if it produces one. Also check the export/import (`commands/export.ts`, `import.ts`) and `shared/src/migrate`.
2. **_Laisser hors plan_ is remembered.** Add a nullable `keptOutOfPlanAt: timestamp` (or a boolean) on the transaction schema, the database table and the migration, plus a new command `transaction.keepOutOfPlan` in `commands/checkin.ts` or `transactions.ts`. `checkInReviewOf` then filters those purchases out.
3. **The check-in is done without _Terminer_.** `checkIn.done` fires after the last slip and on _Plus tard_. No schema change.
4. **Rapports view model.** New `packages/shared/src/ui/reports.ts`, used by both apps and built over `reportsBundle`. It returns:
   - up to 12 month columns (planned saving, yellow leftover to a pot, the current month with what is still to come);
   - the pocket sentence (saved per month and its share of income);
   - four bars (_À date fixe_, _Hors plan_, _Au fil du mois_, _Épargné_), sorted once by largest average;
   - whole-euro averages, or one month to the cent;
   - the "spent / kept / came from the previous month" line;
   - _d'habitude X €_ when a month is more than 10 % away from the average;
   - the recurring unplanned purchases (same name in at least 3 months and 60 % of months), the rest as _Achats ponctuels_;
   - _Pas prévu en <mois>_ (four largest, then the others together);
   - the over-month line;
   - the first-month state.
     All money stays in cents.
5. **_Prévoir_.** It reuses the existing line create command with the rounded amount and starts next month. On _Achats ponctuels_ it creates the surprises line (D14.3), and purchases outside the plan count in that line: this is an engine change in budget/reste and belongs to the shared lane. Undo goes through the snackbar.

**Android screens.**

- **Rapports**
  - Route: `?view=reports` in `app/(tabs)/plan.tsx`. That keeps the dock with Plan selected and gives a back arrow to Plan. Add an entry in PlanScreen's overflow menu or header.
  - New folder `apps/mobile/src/ui/reports/`:
    - `ReportsScreen.tsx`;
    - `MonthColumns.tsx` (tap, drag, D-pad or arrows, × to come back, a TalkBack label per column giving the saved amount);
    - the `SpendingBars` reuse with inline line panels, which may need a `BarPanel` mode with small columns;
    - `UnplannedSection.tsx` with `PrevoirSheet` (− and +, the margin said before saving);
    - a close slip that reuses `SlipStack` and opens `/close/[month]`;
    - `reports-model.ts`.
- **Clôture**
  - Rewrite `CloseScreen.tsx` and `CloseParts.tsx` onto a tall front `SlipStack`. `SlipStack.tsx` needs a "tall" front variant: one question and its answers, the others showing only their name, no step count.
  - The pocket figure goes from pencil _Il devrait rester_ to ink _Reste de novembre_.
  - The bar is Plan's `PlanBar` with what really happened, unplanned with a dashed outline (`Dashes`), the leftover in yellow.
  - Bills: one bill gets _Valider 68 €_, _Autre montant_, _Pas payée en novembre_; several bills get one ticked slip.
  - Leftover: a `FilledPocket` picker plus _En décembre_ with what it adds per day, − and + by 1000 cents, nothing chosen in advance.
  - _Novembre en détail_ is one sum whose rows open; it replaces the table.
  - The closed month uses the same page: _C'est fait_, _Rouvrir_ in the menu, a late purchase as one line.
  - × to leave, a back arrow once done, no dock. Retire `CloseStepBar` and `StepHeading`.
- **Point de la semaine**
  - Rewrite `CheckInScreen.tsx` and `CheckInParts.tsx`: one slip per unplanned purchase, then the balance slip (_Oui_, _Non, corriger_, _Plus tard_).
  - The pocket shows _Dépensé cette semaine_ with day columns (reuse the MonthColumns primitive) and the selected day's purchases.
  - _Budget de la semaine_ uses Home's bars; _La semaine prochaine_ uses Home's tickets and the account after them.
  - Remove _Terminer_ and the links to Activité.
- **Docs to update:** `docs/design/screens/reports.md`, `month-close.md`, `weekly-check-in.md`, and `08-data-viz.md` (_Voir en tableau_ for this screen).
- **Motion:** add the new IDs to `docs/design/motion/coverage.md` and retire `reports.segment.switch-between-six-and-twelve-months`. Follow the pocket-motion skills and give every motion a reduced-motion fallback (D14.9).

**Tests**

- Shared: `ui/reports.test.ts` (the 10 % rule, the 3-and-60 % recurrence, stable bar order, cents sums equal to the income); `commands/close.test.ts` (the split, an over-month with a short pot); `commands/checkin.test.ts` (kept-out purchases are not asked again); parse tests for the old leftover choices.
- Mobile:
  - `ReportsScreen.test.tsx` (route, back, reading a month, ×);
  - rewritten `CloseScreen.test.tsx` and `CheckInScreen.test.tsx` (undo on each answer, finishing without _Terminer_);
  - `ui/kit-homes.test.ts` and `unused-modules.test.ts` updated for the new files;
  - `money-in-jsx.test.ts` and `kit-literals.test.ts` stay green: new screens get no raw literals and no `PENDING` entry.

**Risks**

- The shared contracts are on the critical path: Rapports on Android and on web share `ui/reports.ts`, and the leftover split touches the engine, sync and the export.
- The surprises line changes how Reste à dépenser is computed; it needs engine tests.
- `SlipStack` is shared with Home, so a tall variant must not change Home.
- The current Clôture and check-in tests (`CloseScreen.test.tsx` 866 lines, `CheckInScreen.test.tsx` 625 lines) will mostly be rewritten.
- The lock does not draw these cases; the docs' rules for them stand: an earlier month still open, a week across two months, no pots yet, a partial first month.

### 3. AS-10b: 107 raw values in `objects/` (cap in `apps/mobile/src/ui/kit-literals.test.ts:23`)

I counted them with the test's own regexes. They group as follows; the proposed tokens go in `docs/design/tokens.json`, are built into `packages/tokens` (`scripts/build.ts`), and use the same values so nothing changes on screen.

**Spacing** (proposed `space.lock.*`):

| Proposed token                                      | Value | Where                                                                                                                           |
| --------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------- |
| `cardTop`                                           | 13    | paddingTop ×5 in AccountPath, FigureButton, LevelCard, PocketAccountRows                                                        |
| `cardSide`                                          | 14    | paddingHorizontal or paddingRight ×8 in AccountPath ×3, LevelCard, SheetKeypad, SpendingBar ×3, plus LevelCard paddingBottom 14 |
| (existing) `size.spendingBarGap` / `size.objectGap` | 7     | gap ×6 and SlipStack paddingTop. Gap 7 already equals `spendingBarGap`; use it or alias it as `space.lock.gap`                  |
| `rowGap`                                            | 11    | PocketAccountRows and SpendingBar ×2                                                                                            |
| `tight`                                             | 3     | marginTop ×3, gap ×2, paddingTop                                                                                                |
| `inner`                                             | 10    | SheetRows ×3, SlipStack paddingRight, FigureButton marginTop, Ticket top and bottom                                             |
| `pathBottom`                                        | 9     | AccountPath paddingBottom                                                                                                       |
| `rowPadV`                                           | 5     | PocketAccountRows paddingVertical, SlipStack paddingTop                                                                         |
| `sheetCaption`                                      | 18    | SheetRows marginTop                                                                                                             |
| `detailIndent`                                      | 26    | SheetRows paddingLeft; equals `size.lineAxis`                                                                                   |
| `ticketGap`                                         | 13    | Ticket marginBottom                                                                                                             |

**Sizes** (proposed `size.*`):

| Proposed token                    | Value    | Where                                                    |
| --------------------------------- | -------- | -------------------------------------------------------- |
| `objectRow`                       | 44       | ChoiceStrip HEIGHT, PaceRow, Pocket minHeight and height |
| `pocketBelowOverlap`              | −38      | Pocket marginBottom                                      |
| `sheetRow`                        | 50       | SheetRows ×2                                             |
| `sheetMonth`                      | 36       | SheetRows                                                |
| `slipMore`                        | 46       | SlipStack minHeight                                      |
| `sheetKey`                        | 46       | SheetKeypad KEY                                          |
| `slipHidden`                      | 38       | SlipStack HIDDEN                                         |
| `slipChosenFrom`                  | 18       | SlipStack CHOSEN_FROM                                    |
| `objectIcon`                      | 22       | PocketAccountRows, SpendingBar, Ticket                   |
| `ticketStatusIcon`                | 15       | Ticket                                                   |
| `spendingColumn`                  | 54       | SpendingBar COLUMN                                       |
| `spendingPanel`                   | 92       | SpendingBar                                              |
| `spendingRow`                     | 34       | SpendingBar                                              |
| `ticketBody`                      | 104      | Ticket                                                   |
| `ticketTall`                      | 160      | Ticket                                                   |
| `filledPocketW` / `filledPocketH` | 113 / 84 | FilledPocket                                             |
| `filledPocketWide`                | 150      | FilledPocket                                             |
| `potLidLift`                      | −9       | FilledPocket top                                         |
| `pathLine` (stroke)               | 2.5      | AccountPath LINE                                         |
| `ticketHole` (stroke)             | 4        | Ticket strokeWidth                                       |
| `figureCorner`                    | 10       | FigureButton rx; or `corner.figure`                      |
| `sheetKeyCorner`                  | 13       | SheetKeypad CORNER; `corner.key`                         |
| `chipCorners`                     | 3 / 5    | SheetRows radii; `corner.chipTight` / `corner.chipLoose` |

Skeleton widths in Pocket.tsx (120, 220, 88, 120) become `size.skeleton{Short,Long,Tiny}`. KitObjects `height: 200` (gallery only) becomes `size.kitPage`, or goes in ALLOWED.

**Type:**

- fontSize 15 / lineHeight 21 (FigureButton `under`) and 15 / 19 (Ticket): add `typography.object.figureUnder` and `ticketAmount`.
- 13 / 18 (PocketAccountRows note): `object.captionRow`.
- 24 / 26 (SheetRows): `object.sheetFigure`.
- lineHeight 18 ×3 and 21 (SlipStack title): `lineHeight.object.*`.

**Opacity** (proposed `opacity.*`):

- `chevron` 0.75 (PaceRow, PocketAccountRows) and 0.7 (FigureButton). Check whether 0.7 and 0.75 can share one token: the D14.8 rule is "exact values", so they stay separate unless the lock shows otherwise.
- `ticketIcon` 0.8.
- `hatchHighContrast` 0.6.

**Ratios and constants:**

| Proposed token         | Value | Where                |
| ---------------------- | ----- | -------------------- |
| `fontScale.twoARow`    | 1.6   | FilledPocket         |
| `fontScale.captionCap` | 1.4   | SpendingBar          |
| `ratio.digit`          | 0.75  | AmountEntry          |
| `ratio.odometerSide`   | 0.15  | Odometer             |
| `ratio.centsLine`      | 1.2   | FigureButton         |
| `size.amountMin`       | 16    | AmountEntry SMALLEST |
| `size.figureTravel`    | 5     | FigureButton TRAVEL  |
| `size.figureMargin`    | 30    | FigureButton MARGIN  |
| `size.figurePad`       | 17    | FigureButton PAD     |
| `size.fitStep`         | 2     | figure-fit STEP      |
| `size.centsPull`       | 3     | figure-glyphs        |
| `size.outOfSight`      | 500   | Pocket               |

The measuring helper's `left: -9999` and `width: 4000` in FigureButton go in ALLOWED as "an off-screen measure".

**Finish:** delete the `PENDING` entry, so the folder ends at 0.

### 4. Line icon picker (D14.6)

- **Schema:** add `icon: z.string().refine(hasNoNul).min(1).nullable().default(null)` to `lineFields` in `packages/shared/src/domain/lines.ts` (line 45). Null means the group's icon. The same field applies to `lineCreateSchema` and the patch schema. Add a `lines.icon` text column in `packages/db/src/schema.ts` with `db:generate`.
- **Resolver:** add `lineIcon(line, group)` in `shared/ui/group-icons.ts`, using `isGroupIcon` to validate.
- **Android:** reuse `apps/mobile/src/ui/plan/IconGrid.tsx` (today used by GroupEditorSheet, PotsStep, AccountForms). Add an "Icône" row in `LineFields.tsx` and `LineEditorScreen.tsx`, opening a `FormSheet` with `IconGrid` and a _Celle du groupe_ reset. Wire `line-form.ts` and `editor-writes.ts`.
- **Render sites to switch to `lineIcon`:** `ui/plan/PlanBoard.tsx`, `PlanBar.tsx`, `ui/pocket/GroupAvatar.tsx`, `ui/activity/ActivityAvatar.tsx`, `ui/objects/Ticket.tsx`, `SpendingBar.tsx`, `ui/checkin/CheckInParts.tsx`, `ui/ahead/AheadScreen.tsx`.
- **Tests:** `line-form.test.ts`, `LineEditorScreen.test.tsx`, a shared schema parse test (an old line without `icon` still parses).
