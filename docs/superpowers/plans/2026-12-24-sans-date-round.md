# Sans date fixe round

Named round `sans-date`, on `claude/sans-date-round-7d781c`, cut from `actions-round` at `30daaa6d`. Keel, motion and actions have shipped; this one shipped after them on 24 December. Follows [phase-sessions.md](../phase-sessions.md).

**The owner's words (24 December 2026):** "I feel like there's still one type of spending not categorised: let's say I know next month I'll need to go to the coiffeur, that's a one time spent somewhere in the month. Not a budget to spend throughout the month and no fixed date. I'm pretty sure the app doesn't allow that. And if it does, it's not obvious nor intuitive so we must fix that accordingly. Think of everything and fill in all the gaps."

**Done means:** both apps let someone plan "Coiffeur, 25 €, en janvier, sans date fixe" from Plan and from Add, and see it in À venir. Paying 22 € puts 3 € back in _Reste à dépenser_. One not done can be moved to next month.

## Decisions

1. **Three answers to _Quand ?_**: _À date fixe_, _Sans date fixe_, _Au fil du mois_. The full name is _Dépense sans date fixe_. Never _ponctuel_: Rapports uses _Achats ponctuels_ for unplanned purchases.
2. **Data.** One optional flag, `undated`, on a `spending` line (`isUndated`). Not a new `kind`, nor a bill without a day: installed apps would refuse either. The rule (not weekly, no carry, not the surprises line) is in the commands, not in `lineSchema`, so a record is never quarantined. A patch that makes the line something else turns it off. An older app drops the flag when it edits the line, which is then an ordinary envelope. The legacy server table doesn't carry it, like the other local-first fields; the export, backup and import do.
3. **Settled by the first purchase.** Net spending above 0 makes it (`done`), read before what a pot paid, so a purchase paid from a pot counts. Nothing stays reserved then. `lineRoom` is the one reader of what is left: forecast, moves, accounts, Point, close, previews. A made one can't give money to another line. Costing more than planned reads as any line that is over, with _Rattraper_.
4. **_D'où vient ton reste_** has a new row, _Moins cher que prévu_, for a made purchase that cost less. It would have been counted under _Hors plan_.
5. **A short first month** doesn't reduce it: one purchase isn't spread over days.
6. **_Déplacer en janvier_** is one command, `line.postpone`. A one-time line changes month and keeps the amount it had there. A recurring one skips the month and leaves a one-time copy in the next one. One already planned next month (every month) offers _Pas ce mois-ci_ instead. _Annuler_ is `planRestoreOf`, as for any plan save.
7. **Clôture.** One not made counts 0 in the close and is written as skipped, like a due bill left unresolved, so reopening undoes it. Moving it from Clôture is a plan change with its own _Annuler_, and reopening doesn't take it back.
8. **_À faire_** asks in the last five days of the line's own month (`UNDATED_ASK_DAYS`): _Noter_, then _Déplacer en janvier_ or _Pas ce mois-ci_, _Plus tard_.
9. **Plan** keeps these lines in its everyday section: no new section on a locked screen. The row's short word is _sans date fixe_, then _fait_.
10. **À venir** lists them by the rule bills follow (once, yearly, last one), after the month's dated tickets, with the month in place of the day.
11. **Add** puts up to two not made yet right after due bills, amount filled in; a made one goes last. Add takes no day to come: among its dates, _Pas encore acheté, à prévoir…_ opens the new line with what was typed, in the month after.
12. **Saved _Une seule fois_ lines** aren't converted. One choice in their editor switches them.
13. **_Projet_ stays a bill with a day.** A pot can only pay a bill, so removing its made-up day means a bill without a date: due items, tickets, account paths and renewals on both apps would all need the case. Reported, not built.
14. **Motion.** No new interaction. Rows, menus, slips, snackbars and reveals reuse their approved IDs. The base for `motion:impact` is `actions-round`.
15. **Clôture asks with three answers**, like its other slips: _Noter l'achat_, _Déplacer en …_, _Pas ce mois-ci_. No _Plus tard_: closing with the question left open does what _Pas ce mois-ci_ does. Until answered, the purchase counts at its plan in _Il devrait rester_.
16. **From Add to the new line**, web keeps Add underneath, so cancelling returns to what was typed. Android replaces Add with the line editor, and cancelling returned Home. The owner chose the web's way on 24 December: on `actions/owner-four`, for release 2, Android opens the form over Add too.

## Copy

All in `UNDATED_COPY` ([undated.ts](../../../packages/shared/src/ui/undated.ts)) and [09-content](../../design/09-content.md): _Sans date fixe_, _Coiffeur, cadeau : un seul achat, le jour que tu veux._, _sans date fixe_, _fait_, _Pas encore fait_, _Pas fait_, _C'est fait_, _Noter l'achat_, _Noter_, _Déplacer en janvier_, _Déplacé en janvier_, _Pas ce mois-ci_, _Pas encore acheté, à prévoir…_.

## Lanes

The shared part comes first (engine, commands, copy, views). Then both apps wire the same list:

1. **Editor.** _Sans date fixe_ among the types (`LINE_TYPES`, `EXPENSE_TIMINGS`, `formWithType`, `lineTypeOf`); `undated` in the form, its body and its change check; no _Chaque semaine_ and no _Reporter le reste_ for it. Setup's quick line too.
2. **Ways in.** Plan's + menu or its Android equivalent; _Tester un achat_ › _Ajouter au plan_ creates this type; Add's _Pas encore acheté, à prévoir…_ (`planAheadStart`).
3. **Menus.** The line's menu in Plan: _Déplacer en …_ beside _Pas ce mois-ci_. Home's bar: `postpone` and `skip` actions. Home's slip: `note` action, `move` and `skip` choices. Each with its snackbar and _Annuler_.
4. **Add.** Opened on such a line, the amount planned is filled in; choosing it in the rows does the same.
5. **À venir.** A ticket with no `date`: _en janvier_, spoken too.
6. **Clôture.** `undone` asked about before closing, with the same choices.
7. **Rapports** (_Prévoir_), kit pages and any other place that names a line's kind.

## Motion report

Against `actions-round` `9d166588`, since shipped.

- **Coverage:** 27 component files changed, 15 on Android and 12 on web, each with a receipt in `surfaces.json`.
- **Decisions:** all `reuse`. No new ID, shape or duration. What appears, leaves or changes uses the approved rows, menus, slips, tickets, fields, sheets and snackbars.
- **Implementation:** the only layout change is Clôture's slip on Android, whose two answers stack when they ask about one of these purchases; on web they stack when a label doesn't fit.
- **Verification:** `motion:check` and `motion:test` pass. End states seen in browser captures (390 and 1280 px, light and dark) and on an Android emulator (debug build; font at 1.0 and 2.0; dark; animations at 0).
- **Catalogue:** unchanged.
- **Gaps:** nobody watched the movement itself: no verdict on smoothness, timing or haptics. No phone, no TalkBack, no Safari.

## Outcome

Built on both apps, 24 December 2026, on `claude/sans-date-round-7d781c`. Shipped the same day ([Shipped](#shipped)).

**The story, checked.** In the browser (`e2e/undated.spec.ts`, 6 tests) and by hand on an Android emulator:

- A 25 € purchase is planned for January from Plan and from Add, and À venir shows it _en janvier_, _sans date fixe_, with no day.
- Paying 22 € raises _Reste à dépenser_ by exactly 3 € (482,85 to 485,85 on Android).
- _Déplacer en janvier_ gives December its money back, and _Annuler_ takes it again. The same from Clôture.

**Found by looking, and fixed:** Android's Clôture counted 25 € too much until the purchase was answered; _Déplacer en …_ overflowed or crowded its button on both apps; Android's snackbar didn't say _c'est fait_; a made purchase wasn't last in Add.

**When it ships.** One new optional field on a line, inside the encrypted records: no migration. An older app keeps working, and drops the flag if it edits such a line, which then reads as _au fil du mois_. Update the phone and reload every open tab.

### Gate

**Green in one full run,** 24 December, on `804b5ddb`, the commit that shipped: `pnpm verify --docker` in a clean worktree, 1114 s, every step. 710 browser tests passed, 56 skipped (55 only take screenshots, 1 needs `next dev`). Browser workers held at 4, the machine being shared.

Found by the runs before it, and fixed:

- **`/reports` 149 bytes over its 394 kB.** Naming a line's type loaded all of the editor's form logic. It is now in `line-kind-form.ts`, and the page is 0.78 kB lighter.
- **`plan-motion.wiring.test.ts`:** the editor's fade starts about 50 ms after the click, and the test looked at 40. Reproduced by slowing the CPU 4 times.
- **`slip-glide.wiring.test.ts`:** the slip's 350 ms rise could end between two calls to the browser. Reproduced with a 400 ms pause. Both now record movements as they start: 8 of 8 at a load of 79, and red when the movement is removed.
- **`activity.spec.ts:934`:** read the header while the arrival's bills were still being sent.
- **`PurchaseSheet.test.tsx`:** a fixed 40 ms wait, fixed in the actions round.

Failed once, cause not found: `plan.spec.ts:800` (its detail was lost). `offline-online.test.ts` timed out once on its database setup, at a high load. Both have passed in every run since.

**Not checked:** a real phone, TalkBack, Safari, real sync between two devices with these lines, and on a device: closing the month for real, a recurring one, the form in dark.

### Left

- **_Projet_** still asks for a day it doesn't need (decision 13). The owner keeps it as it is (24 December).
- Leaving the new line opened from Add loses what was typed on Android, and not on web (decision 16). Fixed in [release 2](2026-12-24-release-2.md).
- At 200 % text, Android's Clôture slip cuts the bottom of a _g_ in its title. The title is every slip's, not only this round's. Fixed in release 2.
- `TransactionEditor.tsx` has a type error once Expo has generated its route types (`addPath`, from `b98fc582`); a clean checkout doesn't show it.

## Shipped

**24 December 2026, on the owner's word: `main` and production `804b5ddb`, APK 3562.** With it, the Google sign-in fix (`51af5c50`). Web live at 13:59, APK at 13:59. Backup before the deploy: `/opt/pocket-backups/pocket-20261224-125855.sql.gz`.

**Checked in production:** health, version and build hash; every table's row count the same before and after (129 records, 2 devices); no error in the web log; the published APK's checksum, version and signature; on the signed-out sign-in page, a real click on _Continuer avec Google_ opens Google's window in Chromium and WebKit.

**Not checked:** a sign-in carried to its end, anything signed in, the update from inside the app, the release APK started on a device.

**Going back:** no migration, so the web goes back with `pocket-web:previous`. The older app reads the same records, and drops `undated` from a line it edits. Android refuses a lower version code: revert on `main`, deploy, then publish.
