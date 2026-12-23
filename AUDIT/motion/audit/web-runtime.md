# Web runtime: what the frames show

Measured with the motion probe (`apps/web/e2e/motion`, branch `motion/web-probe`) on a production build with the example world, at 390×844 and 1280×800, normal and reduced motion. No app source was changed.

## How to read this

- **SNAP**: an element appeared, vanished, moved or resized by more than 6 px in one frame, while no opacity or geometry animation ran on it or on any parent. The probe checks `document.getAnimations()` on every frame, and also listens to `transitionrun`, `transitionend` and `animationstart`, so a transition that ran between two slow frames is not mistaken for a snap.
- **Times** are milliseconds after the input, on the frame that shows the change.
- **Load**: the numbers come from the last pass, with 2 workers (normal modes: 8 min, load average 45 to 130 on 12 cores; reduced: 8.5 min, 45 to 70). An earlier pass with 12 workers ran at a load of 80 to 170 on 12 cores. Of the 3,046 geometry signatures it flagged in normal motion, 2,912 came back in the calmer pass. The leading ones were also looked at as frame pictures (marked _seen_). What depended on a slow frame was dropped (for example Home's first line opening).
- `WF`, `WA` and `WB` are the ids of `web-foundations.md`, `web-screens-a.md` and `web-screens-b.md`. **New** means none of them has it.
- Paths are under `apps/web/src/`. For Android, the state is the one the static audits give. This pass ran only the web.

## P1

### WR1 · P1 · Sheets and confirms that close · snap

- **Where:** `ui/accounts/account-sheet.tsx:109` (`if (!sheet) return null`), `ui/add/add-screen.tsx:1161` (`sheet !== null ? createPortal(… <ObjectSheet open`), `ui/ahead/ahead-content.tsx:106` (Projet), `ui/subscriptions/subscriptions-screen.tsx:399` (Nouveau, Autre prix), `sync-mode/turn-off.tsx:77`, `ui/close/close-screen.tsx:753` (Rouvrir: the screen that holds the dialog is replaced).
- **Trigger:** Escape, save or confirm.
- **Measured:** the `<dialog>` is at opacity 1.00 on its last frame and gone on the next, with its scrim, at 9 to 37 ms: Répartir (15 ms), Reprendre 180 € (14), Virement (16), Corriger save (30), Add's Note, Étiquettes and Compte (11 to 13), Projet (15), Autre prix (13), Nouvel abonnement save (31), sync off (12), Rouvrir (32). Same at 1280. _Seen._ Home's sheets, which stay mounted, fade over 150 ms.
- **Should:** `useSheet` (`ui/home/home-sheets.tsx`) for all of them: content kept until the 150 ms `exit` has run.
- **ID:** `controls.sheet.dismiss-a-sheet-via-back-scrim-or-drag`. **Same as** WF3, WA2, WB2. **Android:** native sheet.

### WR2 · P1 · Form dialogs that collapse as they leave · misuse (stale exit frame)

- **Where:** `ui/plan/plan-dialogs.tsx:44,55,87`, `ui/accounts/dialogs.tsx:188,525`, `ui/accounts/comptes-screen.tsx:285`, `app/setup/steps/{accounts,pots,lines}-step.tsx`, `ui/close/bills-slip.tsx:196`.
- **Trigger:** cancel, save or Escape.
- **Measured:** the exit fade runs (opacity 150 ms), but on its first frame the box loses its content: new group 812 → 72 px, account form 699 → 40, loan form 743 → 40, pot form 812 → 72, account _Modifier_ 463 → 40, _Changer pour un mois_ 401 → 187, line delete 200 → 124, the three setup forms 467 to 812 → 40 or 72, check-in _Non, corriger_ 474 → 72. The new group's title also turns into _Modifier le groupe_. _Seen:_ a white strip fades in the middle of the screen.
- **Should:** keep the last shown target until the dialog has left (same helper as WR1).
- **ID:** `controls.dialog.close-an-edited-form`. **Same as** WF4, WA14, WB3. **Android:** not checked.

### WR3 · P1 · The phone's dock when Add opens or closes · snap · **new**

- **Where:** `ui/bars/dock.tsx:189-207` (`showsAdd(pathname) ? <div …><AddButton/></div> : null`), `ui/bars/bars-logic.ts:77` (`pathname !== "/add"`), the nav being `flex-1`.
- **Trigger:** tap Add (or an offer of its menu) at 390, then close or save.
- **Measured:** when the URL turns to `/add` the Add button is removed, the dock goes from 294 to 358 px (+64), the four icons jump 10 to 60 px, and the yellow pill and its label vanish, all in one frame at 48 ms. Add's own fade only starts at 65 ms, so the broken dock shows before the dialog covers it. The reverse (−64 px) plays on close, in the frame Add leaves (81 ms on save). _Seen._ A _Comptes_ tooltip also shows on the moved icon under the pointer.
- **Should:** leave the page's dock as it is while Add is an intercepted dialog over it: the dialog covers it. Hide Add, and drop the selected tab, only when `/add` is the page itself (`useSelectedLayoutSegments`, as `ScreenArrival` does).
- **ID:** `add.open`, `navigation.dock.switch-between-accueil-activite-plan-and-comptes`. **Android:** Add is its own native screen.

### WR4 · P1 · Account balance while its digits roll · misuse · **new**

- **Where:** `ui/objects/figure-motion.tsx` `RollingDigits` (`<span className="relative block">`) used straight inside `.balance` (`display: block`) by `ui/accounts/account-balance.tsx:44-76`. `ui/objects/figure.tsx:78` puts each part in a flex item, so Home's figure is fine.
- **Trigger:** _Corriger le solde_, save.
- **Measured:** for the whole roll the figure is on two lines, _1 482_ above _,35 €_. Everything under it moves +68 px at 30 ms (39 px of it is the second line at 1280, 47 at 390), then back up in one frame when the roll ends (443 ms). _Seen_ at both sizes, with 1 482,35 → 1 400,00.
- **Should:** `inline-block` parts, or the flex wrapper of `figure.tsx`. The _vérifié aujourd'hui_ line opens its height (`standard-spatial-default`).
- **ID:** `accounts.amount.corriger-le-solde-or-corriger-le-reste-a-payer`. **Android:** not checked.

### WR5 · P1 · Screens that arrive twice, the first time as a skeleton · misuse · partly **new**

- **Where:** `ui/system/screen-arrival.tsx:44-58` with `screen-arrival-logic.ts` `replayArrival`: `rows.filter(isSkeleton)` only remembers skeleton rows, it still gives them `.pocket-arrive`. Then `arrivalStale` plays the arrival again for the content.
- **Trigger:** a tab, _Rapports_, _Abonnements_, and every account or pot opened in Comptes.
- **Measured:** `.pocket-arrive` starts at 48 then 85 ms (to Plan), 61 then 90 (Rapports; 110 then 385 at 1280), 439 then 695 (Abonnements), 59 then 326 (Compte courant). At 1280 opening an account replaces the header, the list and the pane with a skeleton that rises, then the whole page rises again 267 ms later, although the list has not changed. The page being left is cut in one frame each time.
- **Should:** the law says "Never animate a skeleton": show it still and play one arrival, on the content. From `large`, choosing an account is not a navigation: keep the list and cross-fade the pane (`effects-default`).
- **ID:** `navigation.detail.switch-detail-with-arrow-keys-or-open-a-row`, `controls.skeleton.wait-for-a-list`. **Same as** WA4 for Comptes, WF31. **Android:** native stack.

### WR6 · P1 · Month change on Accueil and Activité · snap, inconsistent

- **Where:** `ui/home/home-screen.tsx:417` (`<SpendingBars key={month}`), `app/(app)/activity/activity-screen.tsx:502-505` (`key={scope}`, `starting:opacity-0`). Plan: `app/(app)/plan/plan-screen.tsx:396-416`.
- **Trigger:** the arrows, the month list, back to now, browser back.
- **Measured:** Accueil, one frame at 30 ms (46 at 1280): pocket −92 px and from blue to dark, bars, tickets and accounts replaced, page 822 px shorter; nothing animates but the back-to-now pill. Activité, one frame at 63 ms: pocket +32 px and recoloured, old rows cut, new ones fade in over 165 ms. Plan slides its list ±30 px in 221 ms, but its header and, at 1280, the whole right pane swap in one frame. _Seen._
- **Should:** one shared-axis helper for the three: `offset-shared-axis`, `spatial-default` + `effects-default`, in the direction of time; reduced: cross-fade.
- **ID:** `navigation.month.press-previous-or-next-month`, `navigation.months.choose-a-closed-current-or-future-month`, `navigation.now.return-to-the-current-month`. **Same as** WA3. **Android:** Plan slides, Accueil fades, Activité cuts.

### WR7 · P1 · A slip put away, and its undo, on Accueil and Comptes · snap, inconsistent

- **Where:** `ui/objects/slip-stack.tsx:179-208` (`putAway`: `setDone(slip)` once the fall ends, no measure of the pocket). Point's version glides it: `ui/close/slip-pocket.tsx:142-180`.
- **Trigger:** _Valider_, _C'est fait_, then _Annuler_.
- **Measured:** the slip falls well (193 ms). On the next frame the pocket and all below it jump: −30 px on Accueil (390 ms for _Valider_, 245 for _C'est fait_), −62 px on Comptes (244 ms), and the slip behind, until then a tall empty card, vanishes. _Annuler_: +30 or +62 px in one frame with the slip back at full opacity (28 ms). Comptes' balance swaps at once (1 482 → 1 662). _Seen._
- **Should:** what `SlipPocket` does: carry the pocket's old top and glide the difference (`spatial-default`, `standard-spatial-slow` curve); the undo's slip stays still as approved, but the pocket glides down.
- **ID:** `home.slips.put-away`, `home.paymentflow.valider-an-upcoming-payment`, `accounts.sheet.review-a-pending-transfer`. **Close to** WA30, WF21, WA11. **Android:** not checked.

### WR8 · P1 · Activité, delete and undo · snap

- **Where:** `app/(app)/activity/activity-screen.tsx:264-303` and `:520-532`.
- **Trigger:** Delete on a row, _Supprimer_ in an operation, _Annuler_.
- **Measured:** the row's exit starts (`grid-template-rows` and `opacity`, 150 ms) at 3 ms and the row is out of the page at 35 ms (23 at 1280): one or two frames of 150 ms. The 27 elements under it jump −55 px. _Annuler_: the row is there at full opacity and all jumps +55 px, at 31 ms. This settles WA7's open question: the write is local, so the exit never plays. _Seen._
- **Should:** hold the row until its exit has ended; the undo opens the height and fades it in.
- **ID:** `activity.remove.delete-from-details`, `activity.transaction.undo`. **Same as** WA7. **Android:** right (`SwipeRow.tsx`).

### WR9 · P1 · Add, on save and _Abandonner_ · snap

- **Where:** `ui/add/modal-slot.tsx:12` (`usePathname() === "/add" ? children : null`), with `ui/add/add-screen.tsx`'s save and discard, which navigate first.
- **Trigger:** choose a line (saves), or _Abandonner_ in the discard question.
- **Measured:** save: the dialog at opacity 1.00, gone at 81 ms (390) and 63 ms (1280), scrim included; the screen behind has already changed at 32 to 41 ms. _Abandonner_: Add at opacity 1.00 and its question are both gone on the next frame, at 17 ms (390) and 22 ms (1280). _Seen_ at both sizes. Escape on an untouched Add fades out in 150 ms, as it should.
- **Should:** close the dialog, wait for its `exit`, then navigate, for every way out.
- **ID:** `add.open`, `add.save.explicit`. **Android:** native modal.

### WR10 · P1 · Clôture, _Clôturer_ · snap

- **Where:** `ui/close/close-screen.tsx:810-849` (`CloseRoute`: `closeHold` lets go, `ClosedSummary` mounts its own pocket).
- **Measured:** the slip falls in 296 ms; at 316 ms the pocket goes from y 675 to y 76 (713 → 134 at 1280), and the title, the pot and the detail are replaced in the same frame. Only then does the stroke draw, on a pocket that has already jumped. _Seen._
- **Should:** one pocket kept across the change, gliding up as in Point (WR7).
- **ID:** `close.close.cloturer-the-budget-month`. **Same as** WB5. **Android:** `PocketSlips.tsx` lifts it.

### WR11 · P1 · Point de la semaine, the right column at 1280 · misuse

- **Where:** `ui/close/slip-pocket.tsx:163-171` animates every `[data-follows-pocket]` (`ui/close/close-parts.tsx:44`), also when that column is beside the pocket and has not moved.
- **Trigger:** file a purchase, _Laisser hors plan_, _Oui_.
- **Measured:** _Oui_: _Budget de la semaine_ and 29 other elements jump +268 px down in one frame at 324 ms, then glide back up over 325 ms to where they were. Filing Pharmacie does the same with 74 px. _Seen._
- **Should:** animate it only when its own top changed (measure it as the pocket is measured), so never from `expanded`.
- **ID:** `check-in.chip.assign-a-line-to-an-unplanned-transaction`. **Same as** WB1. **Android:** not concerned.

### WR12 · P1 · Setup, step to step · snap

- **Where:** `app/setup/setup-step.tsx:66-101`, `app/setup/steps/step-frame.tsx:71`.
- **Trigger:** _Continuer_, back.
- **Measured:** title, help, form, progress and footer are replaced in one frame, both ways and at both sizes, with no animation at all on the page (forward 50 to 66 ms after the tap, back 15 ms).
- **Should:** `.pocket-step` with its direction (shared axis X), the progress kept mounted; reduced: fade.
- **ID:** `setup.step.continue-to-the-next-setup-step`, `setup.step.return-to-a-previous-step`. **Same as** WB4. **Android:** plain fade.

### WR13 · P1 · Activité, search and filters · snap

- **Where:** `app/(app)/activity/activity-screen.tsx:382-505`.
- **Measured at 390:** opening search: header, pocket, dock fade and list out, search bar and ideas in, one frame at 11 ms. First letters: ideas out, list and pocket back at 271 ms. No result: pocket, day and row cut, message in, at 260 ms. Close: all back in one frame. A part of the pocket (Sorties): 10 rows and headers cut in one frame, the kept rows fade in from 0 over 165 ms, so rows that stay blink. Same for _Tout afficher_.
- **Should:** cross-fade the header and the search bar (`effects-default`); keep the list mounted, gone rows fade on `exit`.
- **ID:** `activity.search.open-search-and-enter-a-query`, `activity.filter.clear-filters-or-a-search`, `activity.pocket.filter`. **Same as** WA8. **Android:** not checked.

### WR14 · P1 · Opening a bar under an open one, Rapports and Abonnements · inconsistent

- **Where:** `ui/reports/reports-content.tsx:111-119`, `ui/subscriptions/subscriptions-screen.tsx:171`. Same code in `ui/ahead/ahead-content.tsx:265`, not driven in that order.
- **Trigger:** press a bar while one above it is open.
- **Measured:** the pressed bar slides away from under the pointer: _Au fil du mois_ 352 px in 12 frames, Netflix 119 px. On Accueil the pressed bar stays where it is (the panel closes at once and the page scrolls by the same 264 px in the same frame).
- **Should:** Home's way (`SpendingBars`), shared.
- **ID:** `ahead.detail.open-a-coming-month`, `reports.detail.choose-a-group-bar-or-hors-plan`. **Same as** WB6. **Android:** not checked.

### WR15 · P1 · Sheets on a phone open as a centred dialog · misuse

- **Where:** `ui/objects/objects.css:785-802` loses to `app/globals.css:1085` (`.pocket-dialog[open]`, unlayered).
- **Measured at 390:** _D'où vient ton reste_ and _rythme_ run `opacity` 165 ms and `scale` 325 ms, and no `translate`. They sit at the bottom edge and grow from their middle.
- **Should:** up from the bottom on `standard-spatial-slow`, down on `exit`; centred scale from `medium`.
- **ID:** `home.sheet.open-reste-a-depenser`. **Same as** WF1, WA1. **Android:** native sheet.

### WR16 · P1 · Add, Dépense / Revenu / Virement at 1280 · snap

- **Where:** `ui/add/add-screen.tsx:830,1330`.
- **Measured:** at 5 ms the search field, the suggestions and the _Compte_ row vanish, _De_ and _Vers_ appear, and _Date_ and _Note_ jump −138 px, in one frame. Only the segment's tint fades (107 ms). _Seen._ At 390 only the title changes: fine.
- **Should:** cross-fade the block under the switch, height on `standard-spatial-default`.
- **ID:** `add.segment.choose-depense-revenu-or-virement`. **Same as** WA10. **Android:** not checked.

## P2

### WR17 · P2 · Plan's discard question is cut mid-fade · misuse · **new**

- `ui/plan/line-editor.tsx:888-900`: `onDiscard` closes the editor that holds the `DiscardDialog`. The exit starts at 15 ms; the editor is replaced and the dialog leaves with it at about 95 ms, scrim still more than half there. _Seen_ at 1280. In Activité the same question fades to the end.
- Should: leave the editor once the dialog's `exit` has run. ID `controls.dialog.cancel-or-confirm-a-destructive-change`. Android: not checked.

### WR18 · P2 · The emoji picker squeezes as it leaves · misuse · **new**

- `app/globals.css:763-764`: `flex-direction: column` is set only on `.pocket-picker[open]`. When it closes, `display` stays `flex` for the 150 ms exit but the direction falls back to `row`, so the column inside shrinks to its own width: the title 306 → 181 px and the emoji grid a third narrower, in one frame at 9 ms (12 at 1280), then the fade. _Seen._
- Should: `flex-direction: column` on the base rule (`:730`), which also covers the month list (`ui/pocket/month-list.tsx:111`) and the compact account sheet (`ui/accounts/account-sheet.tsx:277`), whose closing was not measured on this point. ID `controls.sheet.dismiss-a-sheet-via-back-scrim-or-drag`. Android: not concerned.

### WR19 · P2 · Activité's total counts through the wrong months · misuse · **new**

- `ui/activity/activity-pocket.tsx:259-264`: `scope` includes the month, so `TotalFigure animate` counts on a month change: under the title _Novembre_ the figure starts at December's 294,70 € and passes through 360,82 € and 422,06 € on its way to November's total (450 ms). _Seen._ Accueil and Plan do not count.
- Should: `activity.pocket.filter` asks for the count on a filter; `activity.pocket.month` says "Still amounts". Leave the month out of `scope`, and move the content (WR6). Android: not checked.

### WR20 · P2 · Plan's groups, move up or down · snap

- `ui/plan/plan-detail.tsx:119-129`: two rows swap places in one frame (±112 px, 21 elements) at 32 ms, while the menu is still fading. _Seen._
- Should: `plan.reorder.move-a-group-up-or-down`, FLIP on `spatial-default`; reduced: at once with a fade. Same as WA6. Android: `LinearTransition` in `PlanBoard.tsx`.

### WR21 · P2 · À venir, a section of the line-by-line list · snap

- `ui/ahead/ahead-content.tsx:362-396`: _Revenus_ adds 96 px and _À date fixe_ 384 px of rows in one frame, the arrow is swapped for another icon. _Seen._ Nothing plays in reduced motion either.
- Should: `.obj-panel` or `LineBars`' height, chevron turning. ID `ahead.lines.expand`. Same as WB8.

### WR22 · P2 · À venir, _Ce qui change_ and _Voir_ · snap

- `ui/ahead/ahead-content.tsx:127-132` (`scrollIntoView({ block: "center" })`): the page jumps 580 px (400 at 1280) in one frame, while the month's panel opens over 193 ms.
- Should: `behavior: "smooth"` unless motion is reduced. ID `ahead.ticket.open`. Same as WB9.

### WR23 · P2 · Plan's line editor, fields that follow a choice · snap

- `ui/plan/line-editor.tsx:573-639, 683-702, 766-854`. Amount emptied: the month columns and _Prévoir_ vanish, the fields jump −155 px and the tray grows 55 px in one frame. _Quand_ → _une fois par an_: _Premier mois_ pops in and what follows jumps +50 px.
- Should: a shared disclosure around each conditional row. ID `plan.calendar.set-frequency-due-day-first-or-last-month`, `plan.select.change-genre-group-or-default-account`. Same as WA18.

### WR24 · P2 · Abonnements: try, stop, resume, add · snap

- `ui/subscriptions/subscriptions-screen.tsx:171-392`. _Tester sans_: dock and level gone in one frame at 17 ms, the tray there at full opacity at 317 ms, so for 300 ms the phone shows neither. _Arrêter_: tray gone, dock and its fade back in one frame at 25 ms. _Nouveau_: the new row is there at once and the others jump +56 px.
- Should: tray up and down as the other trays, dock on `effects-default`, own-row helper. ID `ahead.subscription.trial`, `ahead.subscription.save`. Same as WB10, WB11, WB12.

### WR25 · P2 · Comptes, trying an amount · snap

- `ui/accounts/comptes-detail.tsx:405-440` (pot: note and buttons in, _Payer avec cette poche_ out, history ±22 px at 12 ms), the loan's note (+18 px), `ui/accounts/dialogs.tsx:597-611` (a target shows _Mois_: +116 px).
- Should: the same disclosure as WR23. ID `accounts.pot.change-the-monthly-amount`. Same as WA22, WA28.

### WR26 · P2 · Lines that open on `<details>` · snap

- `ui/objects/sheet-rows.tsx:116` (the sheet grows 134 px in one frame, upward on a phone), `ui/close/close-parts.tsx:264` (190 px in one frame). The chevron does turn (221 ms, 165 in Clôture).
- Should: height on `standard-spatial-default`, content on `effects-default`. ID `home.sheet.open-reste-a-depenser`, `close.expand.afficher-toutes-les-lignes`. Same as WF7, WB7.

### WR27 · P2 · Clôture's choices · snap

- `ui/close/leftover-choice.tsx:174` (choice row and message swap at once), closing with no choice (error line, +60 px), _C'est fait_ on the transfer (row gone, detail −60 px at 29 ms).
- Should: cross-fade in place, height on `standard-spatial-default`. ID `close.radio.choose-what-happens-to-the-leftover`. Same as WB18.

### WR28 · P2 · Point, _Annuler_ · snap

- `ui/close/slip-pocket.tsx`: the two slips swap and the pocket jumps +74 px in one frame at 46 ms, while the forecast counts down nicely.
- Should: the pocket glides down as it glides up. ID `check-in.chip.assign-a-line-to-an-unplanned-transaction`. Android: not checked.

### WR29 · P2 · Field errors · snap

- `ui/system/field-frame.tsx:232`: the error icon comes in at once and the input narrows by 36 px, in the same frame. Activité's error line adds 21 px to the tray (390).
- Should: icon and text fade in on `effects-default`, room kept or opened. ID `controls.validate.submit-missing-or-invalid-values`. Same as WF5, WA19.

### WR30 · P2 · Unlock · snap, partly **new**

- `keys/gate.tsx:419-433`: on a locked browser Plan's skeleton shows first (398 to 446 ms after the load) for 33 to 51 ms (300 ms on the loaded machine), then the lock covers it in one frame. `keys/unlock.tsx:87-95`: code ↔ 12 words swaps the whole page in one frame, no arrival.
- Should: no skeleton until the lock's answer is known; the panels cross-fade (`effects-default`). ID `devices.code.scan-a-pairing-code`, `recovery.field.choose-jai-mes-12-mots-and-enter-words`. Same as WB14, WB27 for the panels.

### WR31 · P2 · Connexion · snap

- `app/connexion/sign-in-form.tsx:67`: the note comes in at once; the card grows 84 px and its button moves 42 px down. Connexion ↔ Confidentialité swap in one frame with no arrival.
- Should: height and fade for the note. ID `sign-in.retry.retry-a-cancelled-or-unavailable-sign-in`. Same as WB24.

### WR32 · P2 · Setup and Réglages, small growths · snap

- An account saved in setup: the row pops in, +72 px. _Début du mois_ and the sync-off question resize their dialog by 40 px in one frame.
- Should: own-row helper, height on `standard-spatial-default`. ID `setup.insert.add-an-account-card-cash-balance-or-loan`. Same as WB13, WB15, WB16.

### WR33 · P2 · Operation and line pages at 390 · inconsistent

- Opening an operation cuts the list and its header in one frame and fades the page in; Plan slides its page 30 px in 221 ms; Comptes plays the arrival twice (WR5). Three behaviours for one gesture. Files as WA5. ID `activity.detail.inspect-a-transaction`, `plan.detail.select-a-line-or-single-line-group`.
- On **back**, Plan plays a −30 px entrance (221 ms), which the law forbids. Same as WA15.

### WR34 · P2 · Add's two steps at 390 · snap

- `ui/add/add-screen.tsx:1352-1373`: the new step slides in, but the old step, its keypad and the title are gone at once (28 ms), leaving 60 % of the screen blank for the first frames.
- Should: the old step leaves on `exit`. ID `add.step.continue`. Same as WA12.

### WR35 · P2 · Dock, tab change · snap

- `ui/bars/dock.tsx:221-260`: the yellow pill travels (221 ms), the icons jump to their new places and the label appears in one frame. ID `navigation.dock.switch-between-accueil-activite-plan-and-comptes`. Same as WF6.

## Reduced motion

### WR36 · P2 · Movement that stays · reduced

- `ui/add/amount-motion.module.css:4-13`: a typed digit still moves (`translate`, 107 ms in, 150 ms out).
- `app/(app)/activity/activity-screen.tsx:526`: a deleted row still closes its height (`grid-template-rows`, 150 ms; WA7).
- Should: opacity only. ID `add.keypad.enter-digits-comma-or-double-zero`, `activity.remove.delete-from-details`.

### WR37 · P2 · Fades that are lost · reduced

- No fade at all, in reduced motion, on: the panels of lines, loans, subscriptions, report bars and months (`.obj-panel`, WA34; the catalogue may approve this one, to settle), the days of the readers, the menu beside Add, the account balance after a correction or its undo, the back-to-now pill (WF8, WA27), Plan's list on a month change or back.
- Should: `effects-default` in, `exit` out.

## P3

### WR38 · P3 · Values that are no token · misuse

- Plan's panes: 221 and 150 ms on a raw `cubic-bezier(.2,0,0,1)` (`plan-screen.tsx:414`; WA15, WA32).
- Activité's parts and Abonnements' columns: `width` or `height` 450 ms on the _effects_ curve: `motion-safe:ease-out` never applies (`activity-pocket.tsx:230`; WF15). Same budget in Plan runs on the raw curve, in Rapports on `standard-spatial-default`: three curves for one kind of bar.
- Back-to-now: `opacity` on `spatial-fast` (WF8). Button light: `box-shadow` 165 ms `linear` on every press (WF32). `.obj-pot-later`: 250 ms on a fallback curve. Plan's saved outline: 900 ms `ease-in`.

### WR39 · P3 · _envoi…_ and _Synchronisation…_ · snap

- `ui/bars/title-header.tsx:36` and the sidebar: the words come and go at once (+52 px on the range line), after most saves. Should: fade. Same as WA33.

## Dropped as false alarms

- Accueil, _line: open Courses_: one 73 ms frame in the loaded pass; smooth in the calm one.
- Figures that change text on every frame: they count, on purpose.
- Readers (À venir, Rapports, Abonnements, account curve): the value follows the finger at once. Right.
- Accueil, opening a line under an open one: −264 px of panel with −264 px of scroll in the same frame; the bar does not move.
- Tooltips and transitions reversed midway (shorter than their token).

## Checked and right

- Accueil's sheets (D'où vient ton reste, rythme, bills, account, Rattraper) leave in 150 ms.
- Lines on Accueil open, close, and take a quick second tap without a jump; loans the same.
- Menus, the month list, the pocket's pages, Émoji and the line picker as they open.
- Plan's _Plus d'options_, discard questions as they open, delete-account, sign-out and change-words dialogs.
- Back to a tab plays no arrival; a sync plays none either, and Accueil's figure cross-fades.
- Point: the slip falls, the pocket glides up, the forecast counts.
- Skeletons themselves are static; the press on buttons follows `press-animate`.
- Reduced arrivals: one 150 ms fade.

## Not checked

- The hold menu on Add by touch: with a mouse a hold is a click. Its menu on hover and by arrow keys was driven.
- Swipes (rows, months), drag to close a sheet, pull to refresh, a real predictive back.
- Purchase test, instalments, possible duplicate, a too tight plan, archives restored, export, offline banner, passkeys, Google sign-in.
- 600 to 840 px, dark theme, 200 % text, Firefox and Safari.
- Setup: skip, last step. Unlock with the right 12 words.
- Of the last full pass, not driven: Clôture's steps at 1280 (a time-out; driven and filmed in the earlier pass) and part of Add's options at 390 (fixed since, then run in normal motion).

## Run it again

From `apps/web` (or `pnpm --filter @pocket/web e2e …` from the root):

```
pnpm e2e --config e2e/motion/playwright.config.ts -g "plan .*390 · normal"
PROBE_ONLY="delete|undo" pnpm e2e --config e2e/motion/playwright.config.ts -g "activity"
E2E_WORKERS=2 pnpm e2e --config e2e/motion/playwright.config.ts            # all four modes
PROBE_SHOTS=1 PROBE_ONLY="previous month" pnpm e2e --config e2e/motion/playwright.config.ts -g "home .*390 · normal"
```

- Test names are `<screen> n/m · 390|1280 · normal|reduced`. Screens: tabs, home, add, activity, plan, accounts, ahead, reports, subscriptions, settings, close, setup, sign-in, words, unlock, check-in.
- The report is `node_modules/.cache/motion-probe/report.md` (and `.json`); it prints the machine's load. The pictures are in `shots/` beside it.
- Time: one screen in one mode is 40 to 50 s with 2 workers (Add, 390, normal: 45 interactions, 38 s of tests). A full mode pair is about 8 min with 2 workers. All four modes took 6.7 min with 12 workers on the loaded machine, so the one-minute goal holds per screen, not for the whole matrix. The default is 10 workers: set `E2E_WORKERS=2` when other work is running.
