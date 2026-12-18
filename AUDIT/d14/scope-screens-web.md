# D14 scope: screens-web

Read-only scoping brief from 18 Dec (fresh agent). Check against the code before relying on a line.

## Brief for the screens-web lane: Rapports, Clôture and Point de la semaine on web, built to their locks

**Branch.** The checkout is on `main` (4f6050c7). `polish-audit` (c8225ba1) is an ancestor of it and does **not** contain D14, which lives only in `main`'s AUDIT/decisions.md. Cut the lane from `main`, or from `polish-audit` plus those commits.

**Sources of truth**

- D14 (AUDIT/decisions.md:97) lifts D2 and D3 for these screens. It approves storing the split leftover and remembering _Laisser hors plan_, allows the surprises line (D14.3), and approves the lock motions (D14.9).
- docs/design/prototypes/README.md: Rapports at L141-178, Clôture/Point at L179-235.
- Prototype logic and copy: `rapports/app.js` and `cloture-point/app.js`.

### Shared groundwork (do this first)

**Column reader.** `Reader` in `apps/web/src/ui/ahead/forecast.tsx:70` is already a role=slider that handles tap, drag and arrow keys. Move it into `ui/objects/column-reader.tsx` and export it from `objects/index.ts`. Add the lock's behaviours:

- tapping the selected column again clears it;
- End, or stepping past the last column, means "all";
- Escape calls `clear`.

À venir (`ahead-content.tsx:472`, `forecast.tsx:240`) and `accounts/account-day-reader.tsx:48` must keep working.

**Question slips.** `SlipStack` (`objects/slip-stack.tsx:108`) only draws one button per slip, from a `SlipView`. Build a new object, `objects/question-slips.tsx`:

- a tall front slip with any answer body (a render prop);
- the slips behind show only their name, reusing `.obj-slip-behind` from objects.css:225;
- no step count;
- an answer runs the drop: the slip falls (260 ms OUT), then the pocket moves up (350 ms) and the next slip rises (28 px);
- undo goes through the snackbar.

**Pocket closing.** Add a closed state to the pocket: the yellow stroke across its top, scaling in on X (`pk::before`, 300 ms with a 250 ms delay). It reuses the + stroke.

**Plan's split bar.** `Split` in `ui/plan/plan-pocket.tsx:38` is not exported. Lift it into `objects/` (or export it). It needs:

- a dashed _Hors plan_ slice;
- a yellow leftover slice;
- an overspent mode (`--in`, income marker) for _Il a manqué_.

The view model is `PlanSlice` in `packages/shared/src/views/plan-board.ts:51`. Add kinds `unplanned` and `leftover`.

**Hiding the dock.** Close and check-in hide the dock on a phone. Generalise `data-plan-detail` into a `data-full-screen` attribute, read in `ui/bars/dock.tsx:137,141` and `ui/system/navigation-shell.tsx:140,148`.

**Plan stays selected on /reports.** In the compact dock, `/reports` must map to `/plan`. Today `activeNavHref` in `ui/system/nav-items.ts:66` returns `/reports`, so no dock tab is selected.

**Count-up figures.** `objects/figure-motion.tsx` exists. Check whether it already does the 450 ms count-up the lock uses, and reuse it if so.

### 1. Rapports (`/reports`)

**What exists:** the route at `app/(app)/reports/page.tsx` and these files in `ui/reports/`:

| File                      | What it holds                                   |
| ------------------------- | ----------------------------------------------- |
| `reports.tsx` (601 lines) | `MonthlyChart`/`Table`, `GroupsReport`          |
| `reports-view.ts` (525)   | `REPORTS_COPY`, `monthlyReport`, `groupsReport` |
| `range-buttons.tsx`       | the 6/12-month buttons                          |
| `report-motion.ts`        | the current report motion                       |
| `reports-content.tsx`     | the page content                                |

Shared: `views/reports.ts` (`monthlyReportOf`, `closedGroups`, `reportsBundle`), engine `reports.ts`, `api/reports.ts`. All of it reads the local store.

**Retire:** `range-buttons.tsx`, the monthly table and chart, `GroupsReport`, the `?range=` parameter, and `report-motion.ts`'s old ids. Keep `?month=YYYY-MM` as the month being read; this is my proposal.

**Reuse:**

- `Pocket`, the brand pocket (rap look);
- the new column reader;
- `SpendingBar`/`BarPanel` (Home's bars that open in place) for the four bars, with `BarHistory` columns for each line's months;
- `PocketClose` for the ×;
- `ObjectSheet` + `Tray` for _Prévoir_, with − and + steps of 5 € or 10 € and the line _Ta marge prévue passe de X à Y_;
- the snackbar for _Annuler_;
- `EmptyState` for the first month;
- `closeHref` for the slip _Novembre est à clôturer_ / _Il comptera ensuite ici_ / _Clôturer_;
- `linesActivityHref` / `unplannedActivityHref` for _Voir les opérations_ and _Voir [mois] dans Activité_.

**New view model:** `packages/shared/src/ui/reports.ts`, pure, so the Android lane can reuse it. Move `REPORTS_COPY` there. `reportsView(state, today, read: number | null)` returns:

- **months:** for each month, saved = savings lines + leftover sent to a pot, the planned saving, the leftover, a status `closed | open | current`, and the month in progress drawn fainter.
- **head:** _Épargné de juillet à novembre_ / _Épargné en octobre_, then _[x] par mois, [p] % de tes revenus_, _ton meilleur mois_, _dont X de restes du mois_ and the spoken value text.
- **bars:** four kinds (bill, spending, unplanned, savings), ordered by their average over all closed months; that order never changes while a month is read. Each bar carries _d'habitude X_ when the month is more than 10 % away from the average, and its lines with each month's real and planned amounts (from `snapshot.lines`, `domain/months.ts:145`).
- **foot:** _X dépensés par mois_, _Y gardés pour [mois]_, _venaient de [mois]_, _60 € de plus que tes revenus_.
- **unplanned:** the share of the planned margin it took; then the habits (the same name in at least 3 months and at least 60 % of them), with _Achats ponctuels_ when there are 3 or more one-offs; in a single month, _Pas prévu en [mois]_, the top 4, then _N autres_, then _Dont X ajoutés après la clôture_.

The unplanned purchases need their transaction names for each closed month, taken from the local state's hors plan rows in each month's range. Use `rounded` for amounts. Every amount is integer cents.

**zod:** none is needed unless a server route is added. The local view is enough; leave `api/reports.ts` untouched or deprecate it.

**_Prévoir_:**

- On a named habit it creates a spending line with `startMonth` = next month, through `ui/plan/plan-writes.ts saveLine`. This needs no model change.
- On _Achats ponctuels_ it creates the **surprises line**, which depends on the D14.3 model. That needs a line flag (for example `catchesUnplanned`), plus engine and forecast changes so hors plan purchases count in it.

**Layout:**

- **Desktop:** pocket and the unplanned section on the left, bars on the right, with _Au fil du mois_ open from the start.
- **Phone:** a back arrow to Plan, the title, no button.

**Motions:** `reports.chart.select-a-month`, `reports.month.change-the-breakdown-month` and `reports.detail.choose-a-group-bar-or-hors-plan`, in `docs/design/motion/interactions/reports.json`.

**Docs:** rewrite `docs/design/screens/reports.md`. In `08-data-viz.md`, update L100 and L119 and remove _Voir en tableau_ for this screen. Add a Rapports section to 09-content, which has none today.

**Tests:**

- Rewrite `reports-view.test.ts` and `reports.test.tsx`.
- Add shared tests: the habits rule, the 10 % rule, averages in whole euros, and the sums to the cent against the prototype (`rapports/checks/behaviour.mjs`).
- **E2E:** rewrite `e2e/reports.spec.ts` (its 4 tests). Update `early-click.spec.ts:159` (`?range=12`), `first-load.spec.ts:16` (the kB budget), `compact-width.spec.ts:127`, the `visual.spec` snapshots, and the URL lists in `audit-clicks` and `audit-tour`.

### 2. Clôture (`/close/[month]`)

**What exists:**

| File                                    | What it holds                                                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `ui/close/close-screen.tsx` (907 lines) | 3 numbered steps, `DueSection`, `LeftoverFigure`, `ClosedSummary`, Menu with Rouvrir, `CloseSyncNote`, `CloseBlocked` |
| `close-table.tsx`                       | the table                                                                                                             |
| `leftover-choice.tsx`                   | Select-based leftover choice                                                                                          |
| `close-view.ts`                         | `stepsOf`, `closeTable`, `leftoverChoiceView`, `keptOrSentText`                                                       |
| `close-copy.ts`                         | screen wording                                                                                                        |
| `months-store.tsx`                      | `useRun`, `useCaughtUp`                                                                                               |

Shared copy is `ui/close.ts` (`CLOSE_COPY`); Android uses it too, so add strings and don't rename them. Commands: `commands/close.ts`. Server: `apps/web/src/server/services/close.ts` (`writeLeftover` L272).

**Keep:**

- `CloseBlocked` / _Clôture d'abord_;
- the sync gate (_Disponible en ligne_) and the backup note;
- `alreadySent` and partial cover (`partialCoverText`);
- the late change;
- `returnAfterClose` for ×.

**Retire:** the step indicator (`stepsOf`), `close-table.tsx` (replaced by _Novembre en détail_), and the Select in `leftover-choice.tsx`.

**Build** (pocket and slips on the left on desktop, the detail on the right):

- **Pocket:** _Il devrait rester_ in pencil while a bill is unresolved (`preview.unresolved`), then _Reste de novembre_ in ink; _Il a manqué_ when the month went over; _sur X de marge prévue_; the split bar.
- **One bill:** _Valider 68 €_, _Autre montant_ (a sheet with `AmountEntry`/`SheetKeypad`), _Pas payée en novembre_.
- **Several bills:** one slip, all ticked (role=checkbox), each amount pressable, one button for all.
- **Leftover:** _Où vont les X ?_ / _Où prendre les X ?_ as a radiogroup of `FilledPocket`s showing each pot's later level, plus _En décembre_ with what it adds per day. − and + move 10 €. Nothing is chosen in advance; _Clôturer_ with no choice shows an error and puts focus on the first pot.
- **Nothing left:** _Il ne reste rien à répartir_ / _Clôturer novembre_.
- **_Novembre en détail_:** expandable `<details>` rows, the plan in pencil only when it differs, no Activité links.
- **Closed month:** the same page; the sent block with _C'est fait_; _Rouvrir novembre_ in the more_horiz menu, with its confirm sheet; a late purchase is one line under the sum.

**Contract change (depends on the data lane):** `leftoverChoiceSchema` in `domain/months.ts:32` gains `toPot: centsSchema` (the rest carries); old rows mean all of it. `closeRequestSchema` (`api/close.ts:47`) and `pendingTransfer` follow. The column is `month_closes.leftover_choice`, which is jsonb (`packages/db/src/schema.ts:435`), so the shape changes in TS. D14 still asks for a migration and a backup at deploy. Engine, commands and server `writeLeftover` handle carry = leftover − toPot.

**View:** replace `leftoverChoiceView` with `closeShareView` (the pot's level after, the per-day effect, the over case).

**Motions:** `close.step.continue-or-return-through-the-review`, `close.close.cloturer-the-budget-month` and `close.radio.choose-what-happens-to-the-leftover` (`interactions/close.json`).

**Tests:**

- Rewrite `close-screen.test.tsx` and `close-view.test.ts`; delete `close-table.test.tsx`.
- **E2E:** `close.spec.ts` (6 tests: the summary, reopen, Électricité at 71,20 €, re-close, the late 12 €), `close-january.spec.ts`, `close-offline.spec.ts`, `home.spec.ts:876-984`, `reach.spec.ts:87`, `dialogs.spec.ts:698`.
- **Conflict to settle:** `close.spec.ts:262` checks that _Modifié après clôture_ opens Activité, but the lock says "No links to Activité". Decide whether the late-change line keeps its link.

### 3. Point de la semaine (`/check-in`)

**What exists:** `ui/checkin/checkin-screen.tsx` (875 lines), with these sections: unplanned rows with 2 chips + _Autre…_ (`LinePickerDialog`), `BalanceSection` (_C'est le bon_ / _Corriger_), next week, and _Terminer_. Also `checkin-view.ts`, shared `ui/checkin.ts` (`CHECKIN_COPY`), `views/checkin.ts`, `api/checkin.ts` (`weekReviewSchema`, `checkInDoneRequestSchema`), and engine `checkin.ts:113`.

**Build:**

- **Slips:** one per unplanned purchase, then the balance. When the last one is answered (including _Plus tard_), POST check-in/done (the `checkIn.done` command) runs automatically. There is no _Terminer_.
- **Purchase slip:** chips for every everyday line, each with _reste X_ or _dépassé_. Choosing one raises the forecast by min(amount, what that line still had planned), shown as a count-up. _Laisser hors plan_ is an answer too.
- **Balance slip:** _Ta banque affiche ce solde ?_, with _Oui_, _Non, corriger_ (a sheet with the existing correction) and _Plus tard_.
- **Pocket:** _Dépensé cette semaine_ with 7 day columns (the column reader), the yellow part being what has no line yet (_X à ranger_); under it _Reste à dépenser_ and the amount per day (`monthReminder`). Reading a day lists its purchases.
- **_Budget de la semaine_:** a `SpendingBar` per `weeklyLines` entry.
- **_La semaine prochaine_:** `Tickets` from `dueNextWeek`, then the current account after them.
- **Header:** × while open; once done, a back arrow and _Fait dimanche à 19:05_.

**Contracts:**

- `weekReviewSchema` gains `purchases: [{id, date, name, amount, lineId | null}]` with `.default([])`, built in engine `weekReview`.
- The view computes each line's remaining amount (`plannedByLine`).
- **_Laisser hors plan_ (data lane):** a new transaction field (for example `keptUnplannedAt: timestamp | null`), a DB column, a migration, a sync command, and an engine filter on `unplanned`.

**Motions:** `check-in.finish.terminer-the-weekly-review` and `check-in.chip.assign-a-line-to-an-unplanned-transaction`.

**Tests:**

- Rewrite `checkin-screen.test.tsx` and `checkin-view.test.ts`, plus shared tests for remember and for done-on-the-last-slip.
- **E2E:** `check-in.spec.ts` (7 tests). The chips, _Autre…_ (offline), _C'est le bon_ and _Terminer_ (RC22) tests all change. Also `reach.spec.ts:18` and `audit-tour`.

### Dependencies and risks

- **Data model first.** These need the data lane: the split leftover, `keptUnplanned`, and the surprises-line flag (with the engine and forecast change to _Reste à dépenser_). Line icons (D14.6) touch the Rapports line rows.
- **Android shares the copy.** It uses `CLOSE_COPY` and `CHECKIN_COPY`, so only add strings. Rapports' Android lane should consume `ui/reports.ts`.
- **Docs to rewrite:** `screens/month-close.md`, `screens/weekly-check-in.md`, `screens/reports.md`, and 09-content L625-680.
- **Motion process.** Record receipts (`pnpm motion:record`) and run the impact, check and test commands for every touched file.
- **Not drawn by the locks:** an earlier month still open, a week across two months (`straddle`), no pots yet, a partial first month. The docs' rules for them still apply.
