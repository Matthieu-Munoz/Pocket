# Plan, line editor, groups, instalments, provision, archived lines, Abonnements

Read on `actions-round` (c8c7cebf, code as `d81cee0d`), 23 December. Everything comes from reading the code; no app, test or build was run. `keel-round` was compared with `git diff main...keel-round`.

Short paths. Web: `W/` = `apps/web/src/ui/plan/`, `WP` = `apps/web/src/app/(app)/plan/plan-screen.tsx`, `WS/` = `apps/web/src/ui/subscriptions/`. Android: `M/` = `apps/mobile/src/ui/plan/`, `MS` = `apps/mobile/src/ui/subscriptions/SubscriptionsScreen.tsx`. `S/` = `packages/shared/src/`. "—" = looked for, not there.

## Plan: pocket, *Il manque*, header, months

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| PL-01 | Pocket slices | Press a slice to reach its section | W/plan-pocket.tsx:153-164 | M/PlanBoard.tsx:616-622 | Jumps to the section | `there` | | |
| PL-02 | Margin slice and figure | Press to see what is behind | — | — | Nothing: the sections below are the detail | `no`: the whole screen explains this figure | | |
| PL-03 | *Il manque* | Press, choose a line to lower | W/plan-pocket.tsx:222-255,282-313 | M/PlanBoard.tsx:161-187,736-774 | Cover sheet | `there` | | |
| PL-04 | *Il manque*, no line big enough | Press the slip's button | *Voir*, jumps to income (W/plan-pocket.tsx:241-253) | *Choisir* opens a sheet with text and no action (M/PlanBoard.tsx:180-185,736-751) | Android says *Voir* and jumps to income, as on web | `build`: a button that leads nowhere | M | S |
| PL-05 | Header month | Choose or step a month, *Revenir à…* | month in the address (WP) | M/PlanScreen.tsx:109 | Works | `there` | | |
| PL-06 | Active tab | Press it to go to the top | apps/web/src/ui/bars/dock.tsx:236-248 | apps/mobile/src/ui/system/Screen.tsx:208 | Scrolls up | `there` | | |
| PL-07 | List | Pull to refresh | browser reload | M/PlanScreen.tsx:429 | Refreshes | `there` (web `native`) | | |
| PL-08 | Place in the list | Open a line, come back | kept (WP:430-441) | goes back to the top on a month change only (M/PlanScreen.tsx:296-299) | Same place on return | `keel`: `plan-scroll.ts` restores the position on Android | M | S |
| PL-09 | *Mois après mois* | Press a column, press the title | W/plan-months.tsx:69-100 | M/PlanBoard.tsx:444-482 | Opens the month, opens À venir | `there` | | |
| PL-10 | *Ce qui change* | See every change | *Tout voir* (W/plan-months.tsx:138-147) | cut at 8, nothing says so (M/PlanBoard.tsx:495) | *Tout voir* on Android too | `build`: rows are hidden with no way to them | M | S |
| PL-11 | *Ce qui change* row | Press to see the change | opens the line on the month shown | same | Opens the line on the month of the change | `build` | L | S |
| PL-12 | *Ligne* menu | Add income, bill, spending, savings, instalment, provision; open groups | WP:448-478 | M/PlanScreen.tsx:176-186 | All six and *Groupes* | `there` | | |
| PL-13 | *Ligne* menu, no group at all | Add the first line | opens the group dialog, then stops there (WP:442-447) | opens a form with an empty group picker and no way to fill it (M/LineFields.tsx:231-240) | Create the group, then go on to the line | `build` with PL-31 | M | S |
| PL-14 | Empty section | Press it to add | W/plan-bars.tsx:125-134 | M/PlanBoard.tsx:717-729 | New line of that kind | `there` | | |
| PL-15 | Lines not started yet | Find a line that starts later | WP:594-615 | computed, never drawn (M/plan-data.ts:220,369; M/copy.ts:240) | The same row on Android | `build`: only reachable by moving to its month | M | S |
| PL-16 | Lines already ended | Find, extend or delete one | — (only by going back to a month it ran in) | — (same) | Listed in *Lignes archivées*, under *Terminées*, press opens the editor | `build` | M | M |
| PL-17 | Past month not closed | Close it from Plan | — | — | *Clôturer* slip as on Home (patterns § Kinds of month) | `owner`: adds an object to a locked screen | M | S |
| PL-18 | Closed month | Edit a line | *Le mois est clos* note, changes go to later months (W/plan-detail.tsx:198-203) | M/LineEditorScreen.tsx:617-619 | Works | `there` | | |
| PL-19 | Closed month's own amount | Remove or undo a month's change | can still delete it (W/overrides-section.tsx:247-265) | same (M/LineEditorScreen.tsx:558-593) | Refused once the month is closed | `keel`: `requireOpen` and `expected` on both apps | M | S |
| PL-20 | Setup not finished | Resume | WP:564-568 | M/PlanScreen.tsx:490-498 | Works | `there` | | |
| PL-21 | Search or filter lines | Type a name | — | — | A search field | `owner`: the locked header has one action | L | M |
| PL-22 | Addresses | Reload, bookmark, Back | `/plan?line=…&month=…` | system back | Works | `there` | | |
| PL-23 | *Abonnements*, *Lignes archivées*, line rows | Cmd or middle click for a new tab | buttons, not links (W/plan-months.tsx:154-167; W/plan-bars.tsx:74-85) | n/a | Real `<a href>` | `build` | L | S |

## Line bars and group bars

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| PL-24 | Line | Press; arrows, Enter, Space, menu key; right click or hold | WP:254-292,520-530,580-593 | M/PlanBoard.tsx:76-84,310-333,399 | Editor, menu | `there` | | |
| PL-25 | Line menu | *Voir les opérations* | — (W/use-plan-actions.ts:374-404) | — (M/plan-actions.ts:110-141) | Opens Activité on the line and month | `build`: Home's bar has it (*Opérations*) and the target exists | H | S |
| PL-26 | Line menu | *Ajouter une dépense* | — | — | Add opens with the line set | `build`: Home's bar has it | M | S |
| PL-27 | Line menu | *Prendre sur une autre ligne* | only on Home (PA-04) | only in Activité's line page (activity/line-menu.ts:33-41) | In Plan's menu and editor for a spending line | `build`: patterns.md:717 says "in the line detail of any spending line, always" | H | M |
| PL-28 | Line menu | *Pas ce mois-ci* | set the amount to 0 for the month | same | One press, with *Annuler* | `build`: Home and patterns § undo already have it | M | S |
| PL-29 | Line menu | *Dupliquer* | — | — | New-line form filled from the line | `build` | M | S |
| PL-30 | Line order | Move a line in its group | *Monter* / *Descendre* (W/use-plan-actions.ts:378-391), see B3 | — for lines, only for groups | The same two items on Android | `build`: the order can't be changed on the phone | H | M |
| PL-31 | Group picker (line editor, instalment, provision) | Create a missing group | — (W/line-editor.tsx:488-512; W/instalment-dialog.tsx:329-341; W/set-aside-dialog.tsx:393-404) | — (M/LineFields.tsx:231-240; M/InstalmentScreen.tsx:267-281; M/SetAsideScreen.tsx:260-269) | Last option *Nouveau groupe*: the group editor opens, then the new group is chosen and the draft is kept | `build`: decided in patterns § Pickers, never built | H | M |
| PL-32 | Line | Drag to reorder | — | — | — | `no`: *Monter* / *Descendre* does it; drag fights the scroll and the hold menu | | |
| PL-33 | Line | Swipe to delete | — | — | — | `rejected`: patterns.md:290-300, swipe is for Activité and search rows | | |
| PL-34 | Focused line | Delete key | nothing (WP:278-292) | n/a | Same path as *Supprimer la ligne* | `build`: Activité has it (patterns.md:291) | L | S |
| PL-35 | Folded group | Press to unfold | W/plan-bars.tsx:153-162 | M/PlanBoard.tsx:300-325 | Unfolds | `there` | | |
| PL-36 | Folded group | Right click or hold for the group's menu | browser menu (W/plan-bars.tsx:153-162) | group menu (M/PlanBoard.tsx:310-333) | The group menu on web too | `build` | M | S |
| PL-37 | Group menu | *Ajouter une ligne* in this group | — | — | New line with this group | `build` | M | S |
| PL-38 | Archive or delete a line | Undo | W/use-plan-actions.ts:273-325 | M/PlanScreen.tsx:342-399 | Snackbar; dialog when there is history | `there` | | |

## Line editor

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| PL-39 | Amount, − and +, *Prévoir X €*, *Dès / seulement*, icon, day, kind, frequency, rollover, automatic, subscription | Change each | W/line-editor.tsx, W/editor-parts.tsx:87-112,236-254 | M/LineFields.tsx, M/LineEditorScreen.tsx:789-804 | Works | `there` | | |
| PL-40 | − and + | Hold to go faster | one step a press (W/editor-parts.tsx:87-112) | same (M/PlanEditorParts.tsx, Entry) | Repeats while held | `build` | M | S |
| PL-41 | Any amount field | Type `12+3,50` | refused (S/format/money.ts:102) | refused (same) | The sum, worked out on leaving the field | `build`, app-wide: `keel-round` rewrites `parseMoney`, so after its merge | M | M |
| PL-42 | Amount | Paste `1.234,56` or `€ 12` | refused (S/format/money.ts:102) | refused | Read as an amount | `keel`: `moneyDigits` reads both | M | S |
| PL-43 | Name | Rename the line | under *Plus d’options* (W/line-editor.tsx:783) | same (M/LineFields.tsx:440) | *Renommer* in the menu, opens the field with the focus | `build` | M | S |
| PL-44 | *Vers la poche* | Create a missing pot | with no pot only, a link that leaves for Comptes (W/line-editor.tsx:682-702) | field off, nothing else (M/LineFields.tsx:353-370) | *Nouvelle poche* in the picker, then back with it chosen | `build`: a dead end on Android | H | M |
| PL-45 | *Payé avec une poche* | Turn it on with no pot | off | off, no reason (M/LineFields.tsx:391-398) | Same as PL-44 | `build` with PL-44 | M | S |
| PL-46 | Account picker | Create an account | — (W/line-editor.tsx:786-801) | — (M/LineFields.tsx:486-498) | *Nouveau compte* | `build` | L | M |
| PL-47 | *Jusqu’à*, *À partir de* | Choose a loan's end in five years | stops 36 months ahead (W/line-editor.tsx:388-412) | same (M/LineFields.tsx:139-160) | At least 10 years ahead | `build`: a real end date can't be entered | H | S |
| PL-48 | Real-spending columns | Press a month | an image (W/line-preview.tsx:203-239) | not pressable (M/PlanEditorParts.tsx) | Opens the line's operations for that month | `build` with PL-25 | H | S |
| PL-49 | Save | Undo a wrong save | — (WP:312-332) | — except after a tested purchase (M/LineEditorScreen.tsx:440-463) | Snackbar with *Annuler* when several months change | `build`: *Dès* rewrites several months' amounts (S/commands/lines.ts:173-232) and can't be put back by hand. patterns.md:117 and :313 must change first | H | M |
| PL-50 | Leaving with changes | Back, ✕, Escape, another line | asks (WP:194-202; W/line-editor.tsx:331-369) | asks (M/LineEditorScreen.tsx:334-339) | Asks once | `there` | | |
| PL-51 | Keyboard | Enter saves, Escape closes; Android Done | form submit, Escape | Done closes the keyboard (system/TextField.tsx:99,184) | Works | `there` | | |
| PL-52 | Months with their own amount | Remove one, undo | W/overrides-section.tsx:247-265 | M/LineEditorScreen.tsx:558-593 | Works | `there` | | |
| PL-53 | Months with their own amount | Press the row to change it | only a bin (W/overrides-section.tsx:272-297) | only a bin (M/LineEditorScreen.tsx:726-749) | Opens the month sheet on that month | `build` | M | S |
| PL-54 | *Changer pour un mois* | Another month, extra on a weekly line | W/overrides-section.tsx | M/OverrideSheet.tsx | Works | `there` | | |
| PL-55 | *Mettre de côté chaque mois* | Turn a bill into a provision | W/plan-detail.tsx:211-220 | M/LineEditorScreen.tsx:709-723 | Works | `there` | | |
| PL-56 | Savings, loan or pot-paid line | Open its pot or loan | — | — | A press on the pot or loan opens it in Comptes | `build` | L | S |
| PL-57 | Menu | Move to another group | the *Groupe* field | the *Groupe* field | Works | `there` | | |

## Groups and archived lines

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| PL-58 | Group | Create, rename, icon, colour, reorder, delete with undo | W/use-plan-actions.ts:100-190 | M/GroupEditorSheet.tsx, M/GroupOrderScreen.tsx:200-326 | Works | `there` | | |
| PL-59 | *Groupes* row | Press it to edit | only its ⋮ (W/plan-detail.tsx:119-130) | opens the menu | Press opens the group editor | `build` | M | S |
| PL-60 | Archive a group | Undo | no message (W/use-plan-actions.ts:124-130) | no message (M/GroupActions.tsx:25-31; M/LineEditorScreen.tsx:546-556) | *Groupe archivé* with *Annuler* when there was no dialog | `build` | H | S |
| PL-61 | Archived group | Find it, restore it | — : only through one of its archived lines | — | A *Groupes archivés* part in the archived list | `build`: an empty archived group is lost for good | H | M |
| PL-62 | Delete a group that has lines | Understand why not | item off with *Déplace ou supprime ses lignes d’abord.* | item absent (M/GroupActions.tsx:85-93) | Same as web (patterns.md:509) | `build` | L | S |
| PL-63 | Archived line | Restore | W/archived-lines.tsx:66-78 | M/ArchivedLinesScreen.tsx:93-108 | Works, but see B2 | `there` | | |
| PL-64 | Archived line | See its operations, delete it, get a message after restoring | row can't be pressed (W/archived-lines.tsx:50-80) | same (M/ArchivedLinesScreen.tsx:47-84) | Menu: *Voir les opérations*, *Supprimer*; snackbar *Ligne désarchivée* with *Annuler* | `build` | H | S |

## Instalment purchase and provision

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| PL-65 | *Achat en plusieurs fois* | Total, number, first month, day, group, account, each payment | W/instalment-dialog.tsx:266-350 | M/InstalmentScreen.tsx:200-320 | Works, leave guard included | `there` | | |
| PL-66 | *Chaque paiement* | See the right month for each payment | always one month apart (W/instalment-dialog.tsx:197) | same (M/InstalmentScreen.tsx:308) | The account's real payment months | `keel`: `instalmentDraftCalendar` | M | S |
| PL-67 | One payment of a made instalment | Change its amount | *Changer pour un mois* (W/plan-detail.tsx:221-234) | same, under *Plus d’options* (M/LineEditorScreen.tsx:725) | Works; kept on the right payment after a day change | `there`; `keel` makes it hold (`instalmentIndex`) | | |
| PL-68 | Payment bar | Press a payment | an image (W/instalment-progress.tsx:26-70) | one spoken figure (M/InstalmentProgress.tsx:27) | Opens that month's payment | `build` | L | S |
| PL-69 | Made instalment | Change the number of payments, pay the rest at once | no field, no action | same | *Payer le reste* | `owner`: total, count, end and each payment must stay in step, and what *Reste à payer* means changes | M | L |
| PL-70 | *Provision pour une facture* | Bill, month, day, group, pot, frequency, amount, catch-up | W/set-aside-dialog.tsx:335-436 | M/SetAsideScreen.tsx:207-350 | Works, can create the pot in an existing savings account | `there` | | |
| PL-71 | Provision with no savings account | Go on | link to Comptes, leaves the form (W/set-aside-dialog.tsx:415-419) | empty picker, no link (M/SetAsideScreen.tsx:270-279) | At least web's link on Android; better, create it in place | `build` | M | S |
| PL-72 | Instalment or provision just made | Undo | — | only after *Tester un achat* (M/InstalmentScreen.tsx:135-146) | *Annuler*: removes all it made and brings back the replaced bill | `build` with PL-49: a provision makes two lines and maybe a pot | M | M |

## Abonnements

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| PL-73 | Pocket and months | Tap, drag, arrows | WS/subscriptions-screen.tsx | MS | Reads a month | `there` | | |
| PL-74 | Row | Unfold, *Tester sans* (several), *Autre prix*, *Arrêter*, *Modifier*, reminder | WS/subscriptions-screen.tsx:162-300 | MS:129-225 | Works, with undo | `there` | | |
| PL-75 | Row | Right click or hold | browser menu (:162-200) | nothing (MS:129-141) | The unfolded row's actions as a menu | `build` | M | S |
| PL-76 | *Payé depuis…* | Press to see the payments | text (:210-218) | text (MS:148-156) | Opens Activité on that line | `build` | H | S |
| PL-77 | A price that went up | *Mettre à jour* | :346-376 | MS:262-293 | Works | `there` | | |
| PL-78 | A price that went up | Say it was only once | — | — | *Juste cette fois* | `build`: until then the slip stays. S/views/renewals.ts:175-186 already drops it when the month has that amount of its own, so no new data | H | S |
| PL-79 | Stopped subscription | *Reprendre* | :302-325 | MS:303-325 | Works | `there` | | |
| PL-80 | Stopped subscription | See payments, delete | — | — | Press opens the same detail | `build` | M | S |
| PL-81 | Earlier unpaid payment | See and count it | not shown | not shown | Shown, read-only | `keel`: `earlier` rows and the due total in `renewals.ts`; one dated before the current budget month is left out on purpose | M | M |
| PL-82 | Android Back with a month chosen during a trial | Back one step | n/a | ends the trial first (MS:89-93) | Clears the month, then the trial | `keel` | L | S |
| PL-83 | *Nouveau*, *Autre prix* sheets | Enter to save | nothing: no `<form>` and no key handler (WS/subscription-form.tsx:103-200) | keyboard Done only closes | Enter saves | `build`: every other form does it | M | S |
| PL-84 | *Nouveau* | Choose an account, 3 or 6 months | — | — | More rows in the sheet | `owner`: locked sheet; *Modifier* does it afterwards | L | S |
| PL-85 | Home's renewal slip | Land on that subscription | opens the list (home-screen.tsx:208-210) | same (HomeScreen.tsx:335-340) | Opens with that row unfolded | `build` | M | S |
| PL-86 | List | Pull to refresh | browser reload | — (MS:248) | As on Plan | `build` | L | S |
| PL-87 | Last payment row | Stop at once, change price | only *Le garder*, *Modifier* | same | — | `rejected`: subscriptions.md, a scheduled stop only offers to keep it | | |
| PL-88 | Reminder | A phone notification | Home slip | Home slip | — | `rejected`: subscriptions.md, the reminder is a Home slip | | |

## Rulings (listed once)

| ID | Candidate | Verdict and source |
|---|---|---|
| PL-89 | App-wide web shortcuts; bank sync, sharing, other currencies, custom reports, AI, receipt photo, location, pending/cleared, splitting costs | `rejected`: Never (03-features, brief) |
| PL-90 | Edit many lines at once, merge two lines, calendar view, hide amounts, home-screen widget | `rejected`: Later (03-features, brief) |
| PL-91 | Swipe the content to change month | `rejected`: patterns.md:629, month heading only |

## 1. Top gaps

No resting look changes unless said. "Menu" files: web `W/use-plan-actions.ts` and `WP`; Android `M/plan-actions.ts` and `M/PlanScreen.tsx`, `M/LineEditorScreen.tsx`.

| Rank | IDs | Web files | Android files | Command | Resting look |
|---|---|---|---|---|---|
| 1 | PL-31, 13 *Nouveau groupe* in the picker | W/line-editor.tsx, instalment-dialog.tsx, set-aside-dialog.tsx, group dialog, WP | M/LineFields.tsx, InstalmentScreen.tsx, SetAsideScreen.tsx, GroupEditorSheet.tsx | `group.create` | none (one more option) |
| 2 | PL-25, 48, 76 *Voir les opérations* | menu, W/line-preview.tsx, WS/subscriptions-screen.tsx; `lineActivityHref` (ui/activity/links.ts) | menu, M/PlanEditorParts.tsx, MS; route `/line/[id]?month=` | none | none |
| 3 | PL-27 *Prendre sur une autre ligne* | menu, Home's move sheet reused | menu, `MoveSheet` | `plan.move` (gives `previous` for undo) | none |
| 4 | PL-49, 72 undo after saving | WP, W/line-editor.tsx, set-aside-dialog.tsx | M/LineEditorScreen.tsx, PlanFormScreen.tsx | needed: one that returns and restores the previous line and month amounts | none; patterns.md:117, :313 to change |
| 5 | PL-44, 45, 71 create a pot in place | W/line-editor.tsx, set-aside-dialog.tsx | M/LineFields.tsx, SetAsideScreen.tsx, accounts/PotEditor.tsx | `pot.create` | none |
| 6 | PL-61, 60 archived groups | W/archived-lines.tsx, use-plan-actions.ts | M/ArchivedLinesScreen.tsx, GroupActions.tsx, LineEditorScreen.tsx | `group.unarchive` (see B2) | archived list gains a part |
| 7 | PL-47 end month beyond three years | W/line-editor.tsx:399 | M/LineFields.tsx:149 | none | none |
| 8 | PL-78 *Juste cette fois* | WS/subscriptions-screen.tsx | MS | `lineOverride.put` | the slip gains a second button |
| 9 | PL-30 reorder lines on Android | (B3 first) | menu | `line.patch` `sortOrder` | none |
| 10 | PL-64, 16 archived and ended lines | W/archived-lines.tsx | M/ArchivedLinesScreen.tsx | `line.delete`, `line.archive` | none on Plan |

Then, M value: PL-26, 28, 29, 36, 37, 43 (menu items, best done together with rank 2 and 3), PL-04, 10, 15 (Android behind web), PL-40, 41, 53, 59, 75, 80, 83, 85. Then L: PL-11, 23, 34, 46, 56, 62, 68, 86.

`keel-round` rewrites `M/LineEditorScreen.tsx`, `M/PlanScreen.tsx`, `W/overrides-section.tsx`, both subscriptions screens, `S/commands/lines.ts`, `overrides.ts` and `S/format/money.ts`. Build ranks 2, 4, 8 and PL-41 after it is merged.

## 2. Bugs found on the way

None is fixed by `keel-round`, as far as its diff shows.

| ID | Bug | Where | How to see it |
|---|---|---|---|
| B1 | Android's account field shows the first account when the line follows the default account, and offers no way back to the default | M/LineFields.tsx:486-498,584-596; web is right (W/line-editor.tsx:786-801) | Default account is the second one; open a line with no account of its own |
| B2 | Restoring one archived line of an archived group brings back every line archived with the group | W/use-plan-actions.ts:406-416; M/ArchivedLinesScreen.tsx:93-108; S/commands/groups.ts:94-108 | Archive a group of three lines, restore one |
| B3 | Web *Monter* / *Descendre* on a line: offered at the ends where it does nothing, and changes place with live lines of the group that this month doesn't show, so nothing seems to happen | W/use-plan-actions.ts:238-261,378-391 | Group with a yearly line, not due this month, between two monthly ones; *Descendre* on the first |
| B4 | Web *Nouveau* and *Autre prix*: ✕ and a press outside drop what was typed without asking; only Escape asks | WS/subscription-form.tsx:88-109; system/form-feedback.tsx:60-78 (listens to `cancel` only) | Type an amount, press ✕ |
| B5 | Web *Nouveau*: a name of 4 letters or more that begins an existing bill's name can't be created. Android offers *Créer un autre abonnement* and matches differently | WS/known-bill.ts:11-16; MS:404 | Bill *Netflix famille*, try to add *Netflix* |
| B6 | Android shows the reminder choice on a yearly subscription's last payment; web hides it, as subscriptions.md says | MS:162; web :224 | Stop a yearly one after its next payment, unfold it |
| B7 | Android: hold on an already archived line (seen in the month it was archived) still offers *Archiver la ligne* | M/PlanBoard.tsx:310-312; web skips it (WP:523) | Archive a line, stay on the month, hold it |

Leads from `peer-audit.md`: PA-02 no longer applies, the *Ligne* menu now asks for a kind and picks a group of that kind; `groupInView` (M/new-line-group.ts:41) has no caller left. PA-04 confirmed (PL-27).

## 3. Not checked

- Nothing was run: no browser, phone, test or build. Every "today" is what the code says.
- Android state after rotation or after the system kills the app, predictive back, TalkBack order.
- Focus after a delete on web, seen only in code (`afterRemoval`, W/use-plan-actions.ts:268).
- Whether moving *Jusqu’à* on an instalment leaves its count and *Reste à payer* out of step (`checkLineRules` in S/domain/lines.ts:118-155 doesn't compare them).
- Whether the web editor stays on an archived line after *Archiver le groupe* on a one-line group (`archiveGroup` doesn't navigate, W/use-plan-actions.ts:124-130).
- `keel-round`: only its diff for this area was read, and it was cut for the longest files.
