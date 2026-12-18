# X0 lane reports (x-data, x-design)

Raw implement/review/fix reports from wave X0 (workflow wf_31e6826e-529), kept for the X1 lanes: the exported view-model shapes and contract notes are here. Check against the code.

## Report worktree-wf_31e6826e-529-2 af56c9db

I finished all four parts of the x-design lane (X0, D14). Each part was test first and has its own commit on worktree-wf_31e6826e-529-2.

Setup note: the plan and scope briefs are only on `main` (2188f9f2), not on `polish-round`, which is where my HEAD is (f287a04c). I read them with `git show main:...` and did not merge them in.

1. **Android lock tokens** (64a5b9bf; AS-10b, D14.8). I counted the 107 raw values in `apps/mobile/src/ui/objects` with the ratchet test's own regexes. Each one now has a token with its exact value under a new `lock` group in `docs/design/tokens.json`. The group has seven parts: `space`, `size`, `corner`, `fontSize`, `lineHeight`, `opacity` and `ratio`.
   - `packages/tokens/scripts/build.ts` emits it as `lock` in `theme.ts` (Android only, no CSS). `pnpm tokens` regenerated it.
   - A theme test pins every value.
   - 04-layout has a new 'Lock values' section that maps each literal to its token; 03-typography has 'Lock text values'.
   - Two corrections to the brief:
     - `size.objectGap` is 9, not 7, so the 7 dp gap gets its own token, `lock.space.gap`.
     - The brief's `pathLine` name is already taken (112 dp), so the 2.5 stroke is `lock.size.pathStroke`.
   - The stray `left: -9999` / `width: 4000` in FigureButton are an off-screen measure. They should go in ALLOWED, which is x-android-misc's edit, along with applying the tokens.

2. **Motion catalogue** (b326e0bf; I edited canonical inputs only).
   - These entries are now explicitly approved, with outcome, context, reduced, access, interrupt and owners:
     - `reports.chart.open-the-report`, `reports.chart.select-a-month` (specimen readMonth), `reports.month.change-the-breakdown-month` (bar) and `reports.detail.choose-a-group-bar-or-hors-plan` (lineOpen). All four are Android `custom`, implementation Android `missing`.
     - `close.step.continue-or-return-through-the-review` (slip) and `close.radio.choose-what-happens-to-the-leftover` (laterLevel, owners moved to the leftover choice).
     - `close.close.cloturer-the-budget-month` and `check-in.finish.terminer-the-weekly-review` (new specimen `pocketClose`).
     - `check-in.chip.assign-a-line-to-an-unplanned-transaction` (planSave, the 450 ms count-up).
   - Things not built to the lock yet are marked `missing`, with a gap.
   - New specimen `pocketClose`, with an offline renderer, CSS and an entry in the runtime list. The old `close` specimen is retired.
   - New entry `home.lines.reveal-above-the-dock`, cross-linked from `home.lines.open`.
   - Rapports' area now has an Android owner: `ui/plan/PlanScreen.tsx`, until `ui/reports` exists.
   - New reference note `references/reports-close-redesign.md`, decision D56 in 01-direction, and the stale lines in `prototypes/README.md` fixed (Plan, the two answered Rapports questions, the Rapports and Clôture/Point motions).
   - Catalogue test added; the lock-tokens receipt is recorded.

3. **Copy objects** (23ee2781). New files in `packages/shared/src/ui`:
   - `REPORTS_COPY` (`reports-copy.ts`), `CLOTURE_COPY` (`close-copy.ts`) and `POINT_COPY` (`checkin-copy.ts`), with every string taken from the prototypes. Sentences are built with `plural()`, `dayOrdinal()` and `withDe()`, with the right no-break spaces before `:` and `?`.
   - `ADD_NONAME_COPY` (`add-copy.ts`) for Sans nom's emoji.
   - All exported from `ui/index.ts` and pinned in `lock-copy.test.ts`.
   - 09-content gets a Rapports section, the locked Clôture and Point words, the new Add rows and the copy-object bullets.
   - add.md now has a 'Sans nom, hors plan and its emoji' section: the avatar is the button, it means a mark for this one expense, and it creates no name memory.

4. **Specs** (3f18744e, formatting in af56c9db).
   - `screens/reports.md` is rewritten to the lock: both apps, opened from Plan on Android, the reader, the four bars, _Ce qui n'était pas prévu_, _Prévoir_, and the data formulas.
   - `month-close.md` and `weekly-check-in.md` each get an 'As locked (D14)' section that replaces the steps, the table and _Terminer_. The rules for cases the lock didn't draw stay.
   - `plan.md` gets 'The surprises line'; `home.md` gets the reveal above the dock.
   - `08-data-viz` retires the old Rapports charts and _Voir en tableau_ for this screen.
   - The screen inventory now shows Rapports on Android.

**Not done:**

- `graphify update` was not run: it has to run from the main checkout, which I must not write to.
- `AUDIT/decisions.md` (D13's note) is outside my ownership and was not touched. D14 already supersedes it.

Questions: ["Sans nom's emoji copy is not in any lock prototype: I took 'Émoji de cette dépense', 'Il s’affiche dans Activité. Il n’est pas retenu.', 'Hors plan · avec 🍕' and 'Choisir l’émoji' from scope-small-web.md, whose author marked them 'owner to confirm'. Please confirm or reword.", "The surprises line is named 'Imprévus', from the prototype's snackbar ('Imprévus, 440 € par mois dès janvier'). Is that the line's name in Plan?", "The locks don't draw more than twelve months in Rapports, a partial first month, or loading and very large text. reports.md lists them as open questions rather than deciding them.", "Prototype amounts that disagree: Clôture's prototype computes a planned margin of 587,35 € and 'Il a manqué 153,20 €' for the over case; the README and the Rapports prototype use 582,35 € and 150 €. The specs use placeholders or the README's figures. Which should the builds match?"]

## Report worktree-wf_31e6826e-529-1 ff4e25e8

The X0 x-data lane is done, apart from two items held back on purpose: the lines CSV icon column and the legacy:import note (see questions). The lane is in 7 commits on worktree-wf_31e6826e-529-1, cut from f287a04c (polish-round). `check.sh shared web mobile db` passes: 9501 tests passed, 2 skipped. All amounts are integer cents and nothing here holds French copy.

One change from the plan: the new fields are optional instead of `.nullable().default(null)`. These are `leftoverSplit` on the close, and `icon` and `catchesUnplanned` on lines. With a default, the type requires the field, which broke closes and lines the legacy web server builds by hand. That would have meant editing apps/web, which this lane doesn't own. Optional is how `renewalReminder` was already done. A missing field means the same as the default: no split (derive it with `leftoverSplitOf`), no own icon (use the group's), no flag.

**1. Clôture keeps two amounts** (commits 2167856f, ff4e25e8)

- A pot choice can now carry `amount?`, the pot's share: positive to the pot, negative taken from it. The close stores `leftoverSplit {pot, nextMonth}`, where pot + nextMonth is the leftover still to choose for.
- The close command now writes the pot's share and carries the rest into the next month. It refuses (400) a share of 0, of the wrong sign, larger than the leftover, or larger than what the pot has.
- `leftoverSplitOf(close, pendingTransfers, carried)` (engine/close.ts) gives the split for any close: the stored one, else from the close's transfer and carry, else from its choice.
- Updated to read the split: Rapports' saved-to-pot figure, the closed-month figure text, the CSV's Choix column ("Poche X 80,00 ; gardé 46,40") and the closed close bundle (new `split?` field).
- The db type test now lists the fields that have no database column.

**2. _Laisser hors plan_ is remembered** (22fc9841)

- New record kind `unplannedKept` {transactionId}, with id `idFor("unplannedKept",[txId])`, so two devices write the same record. Version 1, added at the end of `RECORD_KINDS`; the crypto vectors were regenerated, so the sealed snapshot rebuilds itself.
- New commands `checkIn.keepUnplanned` (404 if the purchase is gone, 400 if it isn't an expense with no line, nothing written if already kept) and `checkIn.unkeepUnplanned` (its undo, a tombstone).
- The week's review no longer lists kept purchases; the legacy server sends none, so nothing changes there. They are still counted in what the week spent. The JSON export carries them (`unplannedKept` defaults to an empty list).

**3. Per-line icon and the surprises flag** (126e2276)

- `lineIcon(line, group)` (ui/group-icons.ts) gives the line's icon, else its group's.
- The line commands refuse an icon outside the curated list.
- The flag `catchesUnplanned` is only allowed on a monthly spending line with no rollover (400 otherwise). Only one live line may have it: a second one on create, patch or unarchive is a 409.

**4. Surprises line in the engine** (a0535eaf)

- For the flagged line, `monthParts` keeps only what the month's hors-plan spending hasn't used yet. Hors-plan purchases keep no line.
- So the forecast, per day and this week start lower. Left to spend, spent and the close's leftover don't move.
- The flagged line's part carries the hors-plan total it holds (`unplanned`), so a screen can show the line's real figure without counting hors plan twice.
- `assignDelta(input, today, txId, lineId)` is what giving a purchase a line adds to _Reste à dépenser_ (the count-up). With a surprises line it is 0.

**5. Rapports** (414a5723)

- `reportMonths(ctx, from, to, today)` reads each month by the lock's four bars and by line, with its purchases outside the plan.
- `unplannedHabits` finds what comes back: the same name in at least 3 closed months and 60 % of them. The rest is _Achats ponctuels_ if there are at least 3. Suggested amounts round up to 10 € for _Achats ponctuels_ and 5 € for a habit, as the prototype does; on its data this gives 440 €, 25 €, 15 € and 15 €.
- `rapportsView`, `rapportsBarLines` and `rapportsBundle` give the page's numbers; the shapes are listed below.
- _Prévoir_: `prevoirDraft`, `prevoirStep` and `prevoirCommands`. The last returns the write and its undo: a new line from next month (flagged only for _Achats ponctuels_) and its delete, or, when a surprises line already exists, a change of its amount from next month and the change back.

**6. Clôture and Point models** (350c3ca6)

- `closeShareView`, `closeShareChoose` and `closeShareStep` give the locked sharing: steps of 10 €, a month that went over drawing on the pots, the per-day figure for the next month, and the `choice` to send with the close.
- `pointBundle` gives the slips (purchases, then the balance), each purchase's lines with what each has left and its delta, and the days.
- `weekDays` splits the week's spending by day.
- Plan board's carry hint is now spoken from cents (D9).

**Shapes the screen lanes use** (all exported from @pocket/shared):

- **Rapports**
  - `ReportMonth`: {month, status closed|current|toClose, income, fixed, everyday, unplanned, savings, sentToPot, saved, spent, kept, planned{income, fixed, everyday, savings, margin}, lines: ReportLine[], purchases: ReportPurchase[], lateUnplanned}
  - `RapportsView`: {firstMonth, toClose, reading, closedCount, span, pocket (all | closed | open), columns {saved, sent, ghost}, bars {bar, amount, usual, far}, foot {spent, perMonth, soFar, kept (kept | fromBefore | over)}, unplanned {marginShare, habits}, monthUnplanned {top, others, late}}
  - `UnplannedHabit`: {kind oneOff|recurring, name, months, count, total, perMonth, step, suggested, purchases}
  - `RapportsBundle`: {months, nextMonth {month, margin}, surprisesLine}
- **Clôture**
  - `CloseShareInput`: {leftover, pots, nextMonthDays}
  - `CloseShareState`: {to, put}
  - `CloseShareView`: {kind left|short|none, amount, pots [{id, selected, after, max}], nextMonth {selected, perDay, rest}, step {put, canLess, canMore}, choice, needsChoice}
- **Point**
  - `PointBundle`: {review, done, slips, days: WeekDay[], forecast, perDay}
  - `PointSlip`: purchase {transaction, chips: PointChip[]} or balance {accountId, balance}
  - `PointChip`: {lineId, left, delta}

Contract requests: ["packages/shared/src/api/errors.ts CONFLICT_MESSAGES.surprisesLineExists = \"Tes achats hors plan ont déjà leur ligne\": wording I made up for the 409 on a second surprises line. x-design should confirm it or replace it from 09-content.", "packages/shared/src/ui/objects/figure.ts outcomeOf, shared leftover: I made up two under-lines, \"Partis dans la poche X : 80 €\" / \"Couverts par la poche X : 50 €\" and \"Reporté sur janvier : +46,40 €\". x-design should confirm them or name the copy keys.", "x-design copy needed by the screen lanes (my shapes return numbers and keys only): the 4 bar names; the Rapports pocket and foot sentences (kept / came from / more than your income); Ce qui n'était pas prévu and the margin share; Achats ponctuels (the name passed to prevoirCommands); Prévoir les imprévus / Prévoir X / Ajouter au plan / the margin goes from X to Y; Pas prévu en X / N autres / Dont X ajoutés après la clôture; Où vont / Où prendre les X ?, En décembre, the per-day figure, de plus / de moins, Choisis d'abord une poche ou décembre; Laisser hors plan and the chips' reste / dépassé.", "lignes.csv icon column: not added. apps/web/src/server/services/export.test.ts pins the column list from 09-content § Export files, so it needs the 09-content change (x-design) and the web test change (a web lane) together. Then add \"Icône\" via groupIconLabel(lineIcon(line, group)) in packages/shared/src/export/index.ts."]

Questions: ["Which group should Prévoir put the new line in? The lock doesn't say; prevoirCommands takes a groupId from the screen.", "Should the line commands also refuse a second surprises line created by sync? Right now two devices could each flag a line while offline; the engine then uses the first planned one only.", "Changing an existing surprises line's amount from next month, then undoing it, can leave a harmless override for the current month at its old amount. Is that acceptable?", "legacy:import loses the new fields (split, own icon, the flag, kept purchases). It is accepted but not written down yet. Should x-design or the ship notes record it, together with 'ship web and APK together'?"]

## Report worktree-wf_31e6826e-529-5 4d05bc17

Fixed finding 1. The reviewer is right. With a live Imprévus line, a purchase outside the plan is already counted in that line. Moving it to another line frees 20 € of Imprévus' room and uses 20 € of the chosen line's. In the reviewer's example the figure doesn't move with Courses at 78 €, and it drops by 20 € with Courses dépassé. min(amount, what the line has left) only holds with no surprises line.

Test first: I added the test "D14.3: the check-in's count follows the engine, not min(amount, line left)" in scripts/motion/catalog.test.mjs. It reproduces the case. It fails if the outcome of check-in.chip still says "counts up". It also requires the catalogue context, docs/design/screens/weekly-check-in.md and docs/design/motion/references/reports-close-redesign.md to say four things: the figure comes from the engine, it follows x-data's catchesUnplanned rules, the min rule applies only with no surprises line, and the count can go down. I ran it and saw it fail on "counts up" before the fix. It passes now.

Fix, edited in the canonical inputs, then pnpm motion:build:

- docs/design/motion/interactions/check-in.json. The outcome is now "…Reste à dépenser counts to its new value". The context now says:
  - Reste à dépenser is the engine's figure after the assignment (x-data's catchesUnplanned rules), never a change worked out on screen.
  - With no surprises line, it rises by min(amount, what the line has left), and by nothing when the line is dépassé.
  - With a live Imprévus line, the figure may not move or may go down; the reviewer's example is given with both results.
  - The figure and the amount per day count from their painted values to the new ones, up or down, over 450 ms. Nothing counts when they don't change.
- docs/design/screens/weekly-check-in.md (§ A purchase, and the Motion line), docs/design/motion/references/reports-close-redesign.md: the same rule.
- docs/design/prototypes/README.md (the check-in's "A purchase" row): I added one note saying the locked "raises by what that line still had" holds with no surprises line, with a link to the spec. I didn't change what the lock itself says.

I didn't change the prototype (cloture-point/app.js:130). It is the locked prototype and has no surprises line, so its local sum is still right there. The spec now tells screen lanes to use the engine's figure rather than copy that sum.

No code, copy or tokens changed in this round, so there are no 09-content.md or token changes and no screenshots.

Questions: ["The owner's D14.9 approval of check-in.chip says the figure counts up. With a live Imprévus line it can now count down or not move at all, so the owner may want to confirm that a downward count uses the same 450 ms count."]

## Report worktree-wf_31e6826e-529-7 ec68fba1

I fixed the one must-fix finding, at packages/shared/src/engine/month.ts:252. Refunds with no line could make the month's net hors plan negative, and that raised the surprises line's remaining above its plan. The line's remaining is now `Math.max(0, total - counted - Math.max(0, unplanned))`, so only hors plan already spent comes off the line. A refund with no line now raises Reste à dépenser exactly as it does without the flag, and Home's breakdownView gets planned - counted - remaining = 0, so it no longer shows a false Dépassement row.

New test in /Volumes/SSD/Matthieu Perso/Pocket/.claude/worktrees/wf_31e6826e-529-7/packages/shared/src/engine/month.test.ts, "refunds beyond the hors plan expenses don't add to the line's remaining". It uses a 100 € surprises line and a refund 50 € larger than December's hors plan expenses. It checks that the forecast with the flag equals the forecast without it, that the part's remaining is 10000, and that planned - counted - remaining is 0. Before the fix it failed with the reviewer's numbers (45035 instead of 50035); after the fix all 118 tests in the file pass.

The part's `unplanned` field still holds the signed net (here -5000). The fix only stops it from raising remaining, and in the shared package `unplanned` is read only by the engine itself. `monthParts` is now imported into month.test.ts.

check.sh shared web mobile passes: motion, lint, typecheck and tests. I ran the motion check through check.sh only; there are no UI changes.
