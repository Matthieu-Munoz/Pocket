# Web screens A: Accueil, Activité, Ajouter, Comptes, Plan

Read-only audit. Paths are under `apps/web/src/` unless they start with `apps/`. "Proved in Chromium" means the main checkout's built CSS (22 Dec; one later commit, d81cee0d, touched these files but none of the sheet, dialog or picker lines) loaded in headless Chromium with `getAnimations()` read. Everything else is read from the code, not watched on a running app.

"Android: not checked" means I did not read that owner for this finding.

## P1

### WA1 · P1 · Every ObjectSheet (Accueil, Activité, Ajouter, Comptes, Plan) · dead

- `ui/objects/objects.css:785-802`, `ui/objects/sheet.tsx` (`className="pocket-dialog obj-sheet …"`). Trigger: open any sheet below 600px.
- Now: the slide never plays. `.obj-sheet[open]` is in `@layer components`; `.pocket-dialog[open]` (`app/globals.css:1085`) is unlayered and wins, with no `translate` in its list. Proved in Chromium at 390px: open runs `opacity:165ms, scale:325ms` from .96, no `translate`; `.pocket-picker` in the same test runs `translate:296ms` from `0 100%`.
- Also wrong in the dead rule: `standard-spatial-default` where the law says `standard.spatial.slow`, `60%` where the picker uses `100%`, and no slide down on exit (close runs opacity only).
- Should: reuse the `.pocket-picker` compact rule for `.obj-sheet` (up on `standard-spatial-slow`, down on `exit`), unlayered next to it; centred scale from medium stays.
- Catalogue: `home.sheet.*`, `add.expand.open-plus-doptions`, `plan.shortfall.choose`. Android: native sheet.

### WA2 · P1 · Ajouter's option sheets, Comptes' sheets and _À faire_ · dead

- `ui/add/add-screen.tsx:1161-1165` (`sheet !== null ? createPortal(… <ObjectSheet open`), `:1400-1402` (`picker ? <LinePickerDialog open`), `ui/accounts/account-sheet.tsx:109-113` (`if (!sheet) return null`), `ui/accounts/comptes-pocket.tsx:186` (`showAll ? <ObjectSheet`). Trigger: close.
- Now: the owner unmounts the `<dialog>` when `close` fires. In Chromium that event came 1 to 2 ms after `close()`, so the 150 ms exit is cut and the sheet vanishes. Comptes' correct, transfer, allocate and pending sheets slide up and then blink out.
- Should: keep the content mounted while it leaves, as Home does with `useSheet`; clear it after the exit.
- Catalogue: `accounts.sheet.review-a-pending-transfer`, `add.select.*`. Android: native sheet.

### WA3 · P1 · Month change on Accueil and Activité · snap, inconsistent

- `ui/home/home-screen.tsx:417-419` (`<SpendingBars key={month}`), `app/(app)/activity/activity-screen.tsx:502-505` (`key={scope}` + `starting:opacity-0`). Plan does move: `app/(app)/plan/plan-screen.tsx:396-416`. Trigger: arrows, swipe, month list, back to now.
- Now: Accueil swaps pocket, bars, tickets and accounts in one frame. Activité's list fades in from 0 with nothing leaving; its pocket jumps. Plan slides ±30px. In all three the month name itself snaps. `ScreenArrival` is keyed on layout segments, so it rightly stays out.
- Should: one shared-axis helper for the three (30px in the direction of time, `spatial-default` + `effects-default`; reduced: cross-fade).
- Catalogue: `navigation.month.press-previous-or-next-month`, `navigation.months.choose-…`, `navigation.now.return-to-the-current-month`. `activity.pocket.month` asks for still amounts, so move the content and do not count. Android: Plan slides both ways, Accueil only fades in (`MonthFade.tsx`), Activité has a bare `key={month}` (`ActivityScreen.tsx:162`).

### WA4 · P1 · Comptes, choosing an account, pocket or going from one to the next, wide · misuse

- `ui/system/screen-arrival.tsx` (`page = useSelectedLayoutSegments().join("/")`), routes `accounts/[id]`, `accounts/pots/[id]`, `accounts/loans/[id]`; `ui/accounts/comptes-screen.tsx:183-256`.
- Now: each selection changes the segments, so `ArrivalTracker.next` returns true and the header and the whole list + pane grid rise and fade again. The pane has no cross-fade of its own. Activité and Plan select by query and do not replay arrival.
- Should: treat `/accounts/*` as one screen for arrival from 1200px; cross-fade only the pane (`effects-default`).
- Catalogue: `navigation.detail.switch-detail-with-arrow-keys-or-open-a-row`, `accounts.detail.open-an-account-savings-pocket-or-loan`. Android: native stack.

### WA5 · P1 · Compact detail in Activité and Comptes · snap, inconsistent

- `app/(app)/activity/activity-screen.tsx:380`, `:437`, `:573` (`max-large:hidden`), `ui/activity/editor.tsx:364`; `ui/accounts/comptes-screen.tsx:229-255`.
- Now: Activité hides the list at once and the editor only fades in; going back shows the list at once. Comptes gets the vertical page arrival. Plan slides 30px (`plan-screen.tsx:396-416`). Three behaviours for one gesture.
- Should: Plan's 30px slide + fade on open for all three; back restores the list with no entrance (see WA15).
- Catalogue: `activity.detail.inspect-a-transaction`, `accounts.detail.…`, `plan.detail.select-…`. Android: native stack.

### WA6 · P1 · Own row added, removed or restored, every list · snap

- `ui/system/row-fades.tsx` (own changes return null in `getSnapshotBeforeUpdate`). Lists with nothing else: tickets `ui/objects/ticket.tsx:164-184` (_Pas ce mois-ci_, _Valider_), _À faire_ `ui/objects/slip-stack.tsx:376-439`, Plan lines `ui/plan/plan-bars.tsx:146`, month amounts `ui/plan/overrides-section.tsx:272-297`, archived lines `ui/plan/archived-lines.tsx:43-79`, groups `ui/plan/plan-detail.tsx:120-129`, Comptes archives `ui/accounts/dialogs.tsx:843`.
- Now: the row the person just removed or added disappears or appears in one frame and its neighbours jump, while a change from another device fades nicely. The rule is upside down.
- Should: one own-row helper: insert opens the height then fades the content in; remove fades then collapses, 150 ms in all; the undo reverses it. Reduced: fade only. Slips restored by undo stay still (`home.slips.put-away`).
- Catalogue: `home.remove.choose-pas-ce-mois-ci`, `home.paymentflow.valider-an-upcoming-payment`, `plan.insert.*`, `plan.remove.remove-an-override`, `accounts.insert.restore-from-comptes-archives`. Android: `PlanBoard.tsx:359` moves clusters with `LinearTransition`; no layout or exit animation found in `home/`.

### WA7 · P1 · Activité, delete and undo · snap, reduced

- `app/(app)/activity/activity-screen.tsx:264-303`, `:520-532`.
- Now: the collapse class is set, then `await api.transactionsDelete` runs and the store update drops the row from `day.transactions`. Nothing holds the row for the 150 ms, so the exit lasts only as long as the write (length not measured). Also: the inner `min-h-0` has no `overflow-hidden`, so the text spills over the next row as it closes; the height is not under `motion-safe:`; the last row of a day takes its heading away at once (`:511-517`); _Annuler_ remounts the row with no opening, only the tint.
- Should: hold the row until its exit ends, `overflow-clip`, height only under `motion-safe:`, day section leaves with its last row; undo reopens. Use the WA6 helper.
- Catalogue: `activity.remove.delete-from-details`, `activity.activityflow.choose-supprimer-and-undo`, `activity.transaction.undo`. Android: right, `SwipeRow.tsx:106-112` fades then collapses.

### WA8 · P1 · Activité, filter and search · snap

- `app/(app)/activity/activity-screen.tsx:382`, `:421-430`, `:442-500`, `:502-505`.
- Now: the whole list is remounted per scope: it vanishes, then fades from 0, again for each settled query. Opening search on a phone swaps the month header for the search bar in one frame; ideas, pocket, empty state and list replace each other at once.
- Should: keep the list mounted; leaving rows fade (`exit`), kept rows move (`spatial-default`), new ones fade in; reduced: cross-fade. Header to search bar: cross-fade `effects-default`.
- Catalogue: `activity.search.open-search-and-enter-a-query`, `activity.filter.clear-filters-or-a-search`, `activity.empty.return-from-no-results`. Android: not checked.

### WA9 · P1 · Disclosures · snap, inconsistent

- No opening at all: `ui/objects/sheet-rows.tsx:116-147`, `ui/home/bill-sheet.tsx:130-157`, `ui/activity/editor.tsx:555-580` and `:581-667`, `ui/add/add-screen.tsx:1096-1114` (`!moreOptions && "hidden"`).
- Now: five ways to open the same thing. Sheets turn the chevron and snap the content; Activité's _Plus d'options_ snaps and its chevron never turns; Ajouter swaps `expand_less`/`expand_more`; Plan's `EditorMore` and groups open properly, on different tokens (WA17).
- Should: one `Disclosure` on `.obj-panel` (height `standard-spatial-default`, content fade, chevron 180° `spatial-fast`; reduced: fade).
- Catalogue: `add.expand.open-plus-doptions`, `plan.expand.reveal-plus-doptions-or-montants-differents`; sheet rows and Activité: missing. Android: sheet rows use `Unfold` (`SheetRows.tsx:268`); Plan's _Plus d'options_ snaps with swapped icons (`plan/LineFields.tsx:535-541`).

### WA10 · P1 · Ajouter, Dépense / Revenu / Virement · snap

- `ui/add/add-screen.tsx:830-832`, `:888-889`, `:1330-1344`.
- Now: the segment fades but the transfer fields, the suggestion list, the options and the submit row appear and vanish at once, moving everything under them.
- Should: cross-fade the block under the switch (`effects-default` in, `exit` out) and let the height follow on `standard-spatial-default`.
- Catalogue: `add.segment.choose-depense-revenu-or-virement`. Android: not checked.

### WA11 · P1 · Comptes, changes from another device · snap

- `app/(app)/accounts/accounts-store.tsx:39-47`.
- Now: Comptes is the only screen of the five without `SettlingAmounts` and `RowFades` (Plan: `plan-route.tsx`; Accueil and Activité too). A sync or an automatic entry swaps balances, pots, history rows and totals in one frame, except the hero balance in the detail (`account-balance.tsx`) and the pot tiles' amounts (`filled-pocket.tsx:111`).
- Should: wrap it as Plan does, scope = selection, and use `CrossFade` for the list's amounts.
- Catalogue: missing for Comptes. Android: not checked.

## P2

### WA12 · P2 · Ajouter, amount ↔ _C'était quoi ?_ · snap, misuse

- `ui/add/add-screen.tsx:1348-1353`, `:1372-1373`, `:1440-1449`.
- Now: `.pocket-step` only enters; the old step vanishes. The keypad sits outside the step and pops in and out. The class also plays on first mount, so opening Ajouter slides 30px inside a dialog that is scaling: a doubled entrance.
- Should: play it only when the step changes; fade the old step out (`exit`); let the keypad leave with its step.
- Catalogue: `add.step.continue`, `add.next.suivant-on-compact-or-android`. Android: right (`AddScreen.tsx:1178-1181`, both ways, not on first draw).

### WA13 · P2 · Ajouter, suggestions while typing · snap

- `ui/add/what-list.tsx:146-170`, `ui/add/line-picker.tsx:70-104`.
- Now: rows are added, dropped and reordered at once; the selected row's fill has no transition; the picker's groups and "no result" line swap at once.
- Should: rows fade in and out; `transition-colors` `effects-default` on the fill.
- Catalogue: `add.search.type-a-name-or-line`. Android: not checked.

### WA14 · P2 · Form dialogs on Plan and Comptes empty themselves while leaving · misuse (stale exit frame)

- `ui/plan/group-editor.tsx:65-74`, `ui/plan/overrides-section.tsx:480-530`, `ui/accounts/dialogs.tsx:188-197` and `:524-552`, `ui/plan/plan-dialogs.tsx:54-62` and `:86-122`, `ui/accounts/comptes-screen.tsx:284-309`.
- Now: the form or question is dropped (`open ? … : null`, `archiveAsk ? … : ""`) in the same render that closes the dialog. The dialog stays 150 ms, so it fades as a small box, sometimes with an empty title.
- Should: keep the last content until the exit ends. Best fixed once in `Dialog`, or with Home's `useSheet`.
- Catalogue: `accounts.dialog.archive-an-account-or-pocket`, `plan.save.save-a-line-or-group`. Android: not checked.

### WA15 · P2 · Plan, browser back and closing a line · misuse

- `app/(app)/plan/plan-screen.tsx:365-423`.
- Now: the effect runs on every key change and never asks `cameBack()`, so Back slides the list or the old month in. Reduced motion returns before animating (`:395`), so there is no fade either. The easing is the raw `cubic-bezier(.2,0,0,1)` and the wide pane enters on `--duration-exit`, from opacity 0, on each arrow key.
- Should: skip on traversal; tokens `spatial-default` + `effects-default`; a fade in reduced motion; wide pane cross-fade on `effects-default`.
- Catalogue: `navigation.history.back`, `navigation.detail.return`, `plan.detail.select-…`. Android: `PlanScreen.tsx:205-245` uses springs and fades when reduced.

### WA16 · P2 · Plan, the pocket's split bar · inconsistent

- `ui/plan/plan-pocket.tsx:100`, `:167-179`; `ui/plan/plan.css:153-155`.
- Now: the slices resize over 450 ms but the _tes revenus_ marker (`style={{ left }}`) jumps to its new place at once, so the mark and the bar disagree. When the marker appears the margin goes from `mt-4` to `mt-9.5` in one frame.
- Should: `inset-inline-start` on the same duration under `[data-plan-animate]`; fade the marker in and out.
- Catalogue: `plan.margin.preview`, `plan.save.save-a-line-or-group`. Android: same jump (`PlanSplit.tsx:147-152`).

### WA17 · P2 · Plan, groups and _Plus d'options_ · inconsistent, reduced

- `ui/plan/plan-bars.tsx:63-70`, `:163-171`; `ui/plan/editor.module.css:177-192`; `ui/plan/editor-parts.tsx:165-171`.
- Now: groups open on `standard-spatial-default` with the chevron on the same; `EditorMore` opens its height on expressive `spatial-fast`, which overshoots. The groups' opacity is under `motion-safe:` too, so reduced motion loses the fade.
- Should: height `standard-spatial-default`, chevron `spatial-fast`, both places; opacity outside `motion-safe:`.
- Catalogue: `plan.expand.*`. Android: groups move with `spatialDefault` (`PlanBoard.tsx:68`); the closing rows have no exit (`:377-404`).

### WA18 · P2 · Plan's line editor, fields that follow a choice · snap

- `ui/plan/line-editor.tsx:573-639`, `:683-702`, `:766-778`, `:803-854`; `ui/plan/instalment-dialog.tsx:186-218`; `ui/plan/set-aside-dialog.tsx:242-293`.
- Now: _Quand_, _Genre_ and the payment mode add and remove rows in one frame; the form jumps under the finger.
- Should: the disclosure from WA9 around each conditional row.
- Catalogue: `plan.select.change-genre-group-or-default-account`, `plan.calendar.set-frequency-…`. Android: not checked.

### WA19 · P2 · Error and helper lines, all forms · snap

- `ui/system/form-feedback.tsx:20`, `ui/add/add-screen.tsx:969-972`, `ui/activity/editor.tsx:417-430`, `ui/objects/slip-stack.tsx:270` and `:414`, `ui/accounts/comptes-detail.tsx:418-422`, `ui/accounts/account-sheet.tsx:339-345`.
- Now: the message appears at once and pushes the fields down. Ajouter's amount error already fades (`useValueFade`).
- Should: open the height and fade, `standard-spatial-default` + `effects-default`; leave on `exit`. Fix in the shared parts.
- Catalogue: `add.validate.*`, `add.retry.recover-from-a-failed-save`. Android: not checked.

### WA20 · P2 · Level bars reaching or leaving zero, and going over · snap

- `ui/objects/spending-bar.tsx:82-87`, `ui/objects/level-card.tsx:49-51`, `ui/home/cover-sheet.tsx:54-55`.
- Now: `level > 0 ? <span class="obj-level">` mounts and unmounts the fill, so the first spend and its undo pop; `.obj-hatch` appears at once.
- Should: keep the span mounted at width 0; slide the hatch in from the plan mark on `standard-spatial-default`.
- Catalogue: `home.bar.record-spending-against-a-line`, `home.over.spend-beyond-a-lines-plan`. Android: `SlantedLevel.tsx:86-90` springs the fill; hatch not checked.

### WA21 · P2 · Level bars on a sync · misuse

- `ui/objects/objects.css:779-782`.
- Now: `.obj-level` always animates its width, so a change from another device moves the bars. Plan gates this with `data-plan-animate` (`plan.css:149-155`); Accueil and Comptes do not.
- Should: gate on `ownChangeNow()` the way Plan does; a foreign change fades.
- Catalogue: `home.bar.record-spending-against-a-line`. Android: not checked.

### WA22 · P2 · Comptes, trying another monthly amount · snap

- `ui/accounts/comptes-detail.tsx:375-378`, `:388-439`.
- Now: the projection's level moves (250 ms) but the amount swaps at once and the effect line with _Garder_ / _Annuler_ pops in on the first press, pushing the history down.
- Should: `useValueFade` on the amount; open the actions with the WA9 panel.
- Catalogue: `accounts.pot.change-the-monthly-amount`. Android: the level moves (`FilledPocket.tsx:285`); the rest not checked.

### WA23 · P2 · Activité, detail pane · inconsistent

- `ui/activity/transaction-detail.tsx:62` (`pocket-arrive`), `ui/activity/editor.tsx:364`, `app/(app)/activity/activity-screen.tsx:577-591`.
- Now: a read-only entry rises like a page, on Back as well; an editable one fades. Closing brings `Breakdown` back at once, and going from row to row drops to empty before the fade.
- Should: one pane cross-fade, `effects-default`, for the three contents.
- Catalogue: `navigation.detail.switch-…`. Android: native stack.

### WA24 · P2 · Activité, swipe a row · misuse, inconsistent, reduced

- `ui/activity/transaction-row.tsx:106-115`, `:185-193`.
- Now: past −96px the colour changes at once and the bin does not grow; on release the red layer unmounts while the row is still sliding back over nothing; the return uses `effects-slow`, an opacity token, for a movement; `motion-safe:` covers `background-color`, so reduced motion loses the tint's fade on return from a detail.
- Should: icon 1 → 1.2 on `spatial-fast`, colour on `effects-fast`; the layer stays until the row is home; `transform` on `spatial-fast`; background outside `motion-safe:`.
- Catalogue: `activity.swipe.touch`, `activity.highlight.return-from-transaction-detail`. Android: right (`SwipeRow.tsx:167-174`, `:244`).

### WA25 · P2 · Activité, possible duplicate · snap

- `ui/activity/activity-pocket.tsx:371-387`.
- Now: the comparison slip enters and leaves the pocket's mouth at once and the page jumps by its height. Accueil's slips go down behind the pocket.
- Should: `home.slips.put-away`. The catalogue asks for no money animation, tint or haptic, which this respects.
- Catalogue: `activity.duplicate.keep`. Android: not checked.

### WA26 · P2 · Plan, _Le plan est trop juste_ · snap

- `ui/plan/plan-pocket.tsx:222-255`.
- Now: the slip appears and leaves at once as the margin crosses zero, also while a draft is typed from 1200px (`preview ? null : board.short`), so the page jumps up at the first key.
- Should: same leave as Accueil's slips; keep the slip's room while a preview shows.
- Catalogue: missing. Android: not checked.

### WA27 · P2 · Back to now, from 600px · inconsistent, misuse, reduced

- `ui/bars/back-to-now.tsx:67`; `app/globals.css:1316-1330`.
- Now: the button appears and vanishes at once; the phone's pill rises. The pill puts `opacity` on `spatial-fast`, a curve that overshoots, and has no fade in reduced motion.
- Should: fade the button (`effects-default`, `exit`); pill opacity on `effects-default`, kept in reduced motion.
- Catalogue: `navigation.now.return-to-the-current-month`. Android: right (`BackToNowAccessory.tsx:49-60`).

### WA28 · P2 · Comptes, trying a loan payment · snap

- `ui/accounts/comptes-sections.tsx:263-275`, `:422-423`.
- Now: the note under the result appears at once and moves the actions. Closing the bar remounts the panel (`key={… "open" : "closed"}`), so a trial resets to the base result while the panel is still closing.
- Should: open the note with the panel pattern; reset the trial after the close.
- Catalogue: `accounts.loan.open-in-place`. Android: remounts the same way (`ComptesDebts.tsx:50`).

## P3

### WA29 · P3 · Accueil, _Tout afficher_ on the tickets · snap

- `ui/objects/ticket.tsx:168`, `:201`. The hidden days appear at once. Should: open the height, fade the days in. Catalogue: missing. Android: not checked.

### WA30 · P3 · The last slip leaves · snap

- `ui/objects/slip-stack.tsx:218` (`if (!front) return null`). The slip goes down, then the page jumps up by its height. The catalogue says the page moves up. Should: close the height on `standard-spatial-default`. Catalogue: `home.slips.put-away`. Android: right (`SlipStack.tsx:394`).

### WA31 · P3 · Plan, _Tout voir_ / _Voir moins_ and the month columns · snap

- `ui/plan/plan-months.tsx:87-97`, `:138-147`. The list of changes jumps; the columns' heights snap after a save while the bars above take 450 ms. Should: WA9 panel; `block-size` under `data-plan-animate`. Catalogue: `plan.save.save-a-line-or-group`. Android: not checked.

### WA32 · P3 · Raw or missing curves · misuse

- `ui/plan/plan.css:155` (`cubic-bezier(0.2, 0, 0, 1)`), `:158` (`ease-in`), `plan-screen.tsx:414`, `ui/activity/activity-pocket.tsx:229-230` (`ease-out`), `activity-screen.tsx:504` and `editor.tsx:364` (no easing, so Tailwind's default). The 450 ms is approved (`plan.save`, `activity.pocket.filter`); the curves are not tokens. Should: a token beside `--budget-plan`, and `ease-effects-default`. Android: not checked.

### WA33 · P3 · Range line's sync state · snap

- `ui/bars/title-header.tsx:36`, `ui/bars/month-heading.tsx:194-202`. _· hors ligne_ and _· envoi…_ swap at once. Should: cross-fade that segment, `effects-default`. Catalogue: missing for this line. Android: not checked.

### WA34 · P3 · Reduced motion loses the panel's fade · reduced

- `ui/objects/objects.css:753-772`. The whole `.obj-panel` transition is under `no-preference`, so the words appear at once. Should: opacity outside it. Catalogue: `home.lines.open`. Android: `Unfold.tsx` also goes at once when reduced.

### WA35 · P3 · Ajouter's small swaps · snap

- Tags `ui/add/tags-field.tsx:121-141`; the pot select `ui/add/pot-option.tsx:67` and its icon `:40-55`; the ✓ that fills on save `ui/add/keypad.tsx:121`, where `.icon` (`app/globals.css:184`) has no `font-variation-settings` transition. Should: chips fade, fill on `effects-default`. Catalogue: `add.chip.…`, `add.select.choose-paye-avec-la-poche`. Android: not checked.

### WA36 · P3 · Activité, _Enregistrer_ gives no sign it is saving · inconsistent

- `ui/activity/editor.tsx:703-709` uses `disabled` only; the menu also disappears while busy (`:337`). Plan and Comptes use `loading`. Should: `loading={busy}`, menu disabled in place. Catalogue: `activity.transaction.edit`. Android: not checked.

## The same trigger across the five screens

| Trigger                    | Accueil             | Activité                | Ajouter         | Comptes      | Plan        |
| -------------------------- | ------------------- | ----------------------- | --------------- | ------------ | ----------- |
| Change month               | snap                | list fades in           | –               | –            | slides 30px |
| Open a detail, phone       | –                   | fade in                 | –               | page arrival | slides 30px |
| Change detail, wide        | –                   | fade from 0, or arrival | –               | page arrival | fade from 0 |
| Close a sheet              | fade                | fade                    | none            | none         | fade        |
| Open "more"                | snap, chevron turns | snap, chevron still     | snap, icon swap | –            | opens       |
| Remove own row             | snap                | cut collapse            | –               | snap         | snap        |
| Change from another device | fades               | fades                   | –               | snap         | fades       |

## Checked and right

- Accueil's hero roll and fade, and the digit handoff.
- `CrossFade` on Accueil's amounts; `RowFades` for foreign rows on Accueil, Activité and Plan.
- Arrival is skipped on back, sync, query changes and Ajouter over a page.
- `home.lines.open`: panel, reveal above the dock and reversal.
- Accueil's sheets keep their content while they leave (`useSheet`).
- Pocket pages: dots and smooth scroll, still when reduced.
- Ajouter's digits in and out, with a reduced form; the amount's error line.
- Plan's own save: figure, bars and outline together over 450 ms, as approved.
- Comptes' balance after _Corriger_: rolls on an own change, fades on a foreign one, held under the sheet.
- Comptes' day reader moves its marker with no easing: it follows the finger.
- Plan's and Activité's save tray appear still: `plan.tray.reveal` and `activity.transaction.preview` ask for it. Plan's history columns are still by decision too.
- `ResultStrip` fades a new value; segmented buttons, chips, menus and field focus.
- Skeletons do not move.

## Not checked

- Nothing was run on the app or a device. Only the sheet CSS was tested in a browser.
- How long a deleted Activité row really survives (WA7).
- Whether Ajouter's own dialog plays its exit: `OnlyOnAdd` (`ui/add/modal-slot.tsx:12`) returns null as soon as the path leaves `/add`.
- Accueil's bars and pots growing from zero on arrival: the motion law describes it, `home.arrival` has no detail, and I found no code for it on web.
- Archived accounts' and pots' dialogs past their open and close, the emoji picker past its exit, setup's use of these forms.
- Haptics on Android, and Android wherever a finding says so.
- `pnpm motion:check` and `pnpm motion:test` were not run (no source changed).
