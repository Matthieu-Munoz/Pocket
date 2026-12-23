# Live web: what the running app does (`WB`)

Used on 23 December 2026 at `c8c7cebf`: a production build on a local server, the example world (clock pinned to Thursday 10 December 2026), a fresh account per script. 1440 x 900 with mouse and keyboard, 390 x 844 with emulated touch. The "Web" column is what I saw, not what the code says. A `file:line` is given only where I opened the source to explain a surprise. Android is `-` everywhere (not my part). "Nothing" means: no address change, no dialog, no menu, no text change.

The round session then set the verdicts against the inventories, the locks and Keel. `same: ID` is a row already in the matrix; its lane builds it, with what was seen here. The tester's own verdict follows. The counts and *Top gaps* below are the tester's.

## 1. Pressing figures, names, dates, icons, bars

No element shows a pointer cursor without being a control: the scan of the 15 pages found none. The gaps are all the other way round: things that look like the pressable ones next to them, and do nothing.

| ID | Element | What a person tries | Web today (observed) | Android | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| WB-01 | Point de la semaine on a computer, _Tes achats_ rows (_Resto_, _Ciné avec Léa_, _Croquettes_…) | Press to open or fix the purchase | Nothing | - | Opens the operation, back to the Point after | build: the weekly review is where a wrong line is noticed | H | M |
| WB-02 | Point, _La semaine prochaine_ tickets (_Netflix_, _Prêt étudiant_) | Press, as on Accueil | Leaves for `/ahead`, on no particular bill | - | Accueil's bill sheet (_Modifier_, _Pas ce mois-ci_) | same: HZ-89. Tester: build: same ticket, two results | M | M |
| WB-03 | Clôture of a closed month, _Novembre en détail_ rows (_Courses 141,30 €_…) | Press to see the purchases | Nothing (only the group headings fold) | - | Activité on that line and that month | rejected: Clôture lock, "No links to Activité" from the month's lines, later than `month-close.md:335`. Tester: build: `month-close.md:335-336` already asks for it on line rows and _Hors plan_ | H | S |
| WB-04 | Clôture, the pot (_Voyage, sur 3 000 €_) and _Mis dans ta poche Voyage_ | Press to open the pot | Nothing | - | Opens the pot | same: HZ-73. Tester: build | M | S |
| WB-05 | Rapports, a line inside an open bar (_Courses 151 € sur 153 €_) | Press to see that line | Nothing. Only _Voir les opérations_, for the whole group | - | Activité on that line | same: HZ-35. Tester: build: the group's link already carries the line ids | H | S |
| WB-06 | À venir, _Ligne par ligne_, names of everyday lines (_Courses_, _Sorties_…) | Press, as _Revenus_ and _À date fixe_ just above, which open | Nothing | - | Opens the line in Plan | build | M | S |
| WB-07 | Compte detail, _D’ici au 4 janvier_ rows (_Électricité −68 €_, _Netflix_…) | Press to validate, change or skip | Nothing, while _Passé_ just below is made of links | - | The bill sheet Accueil opens; _À reprendre…_ opens the transfer | same: AC-46, refused on 16 December, asked again. Tester: build | H | M |
| WB-08 | Compte detail, the balance _1 482,35 €_ | Press to correct it | Nothing (_Corriger le solde_ is right under it) | - | Opens _Corriger le solde_ | same: AC-36. Tester: build, same look | M | S |
| WB-09 | Poche detail, the _200 €_ of _Chaque mois_ | Press to type 235 | Nothing: only − and + by 10 €, or _Viser_ | - | An amount to type | build: 200 to 350 is 15 presses | M | S |
| WB-10 | Groupes panel, a group's name (_Sorties_) | Press to rename | Nothing, only ⋮ → _Modifier le groupe_ | - | Opens _Modifier le groupe_ | same: PL-59. Tester: build | M | S |
| WB-11 | Plan, _Marge prévue_ figure | Press for the sum, as _Reste à dépenser_ | Nothing (the bar's parts scroll to their section) | - | - | no: the sections under it are the sum | L | - |
| WB-12 | Section totals and headings, day totals (_228,90 €_), date range under the month | Press | Nothing | - | - | no: labels, their rows are right under them | L | - |
| WB-13 | Réglages, _Chrome 1_, _Début du mois_ labels | Press the row | Nothing; the control in the row works | - | - | no: the control is beside it | L | - |
| WB-14 | Accueil: figure, _par jour_, bars, _Hors plan_, tickets, account tiles, pots | Press | All open something | - | - | there | - | - |
| WB-15 | Activité: bar parts, _Où va l’argent_, rows; Plan: rows, month columns, _Ce qui change_; Abonnements rows; prêts; charts on Rapports, À venir, Abonnements, Comptes, Point (press, arrows) | Press | All react | - | - | there | - | - |
| WB-16 | Chart columns, hover with the mouse | See the month's figure | Comptes' line follows the mouse; Rapports, À venir, Abonnements and Point need a press | - | - | no: a press reads the month, hover would be a second behaviour | L | - |

## 2. Right click, hold, double click, swipe, drag

| ID | Element | What a person tries | Web today (observed) | Android | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| WB-17 | Activité row | Right click | Browser's own menu | - | Row menu: _Refaire aujourd’hui_, _Séparer une partie_, _Supprimer_ | same: LG-79. Tester: build: Plan's rows have one, Activité's don't | H | S |
| WB-18 | Plan row | Right click | _Monter_, _Descendre_, _Archiver la ligne_, _Supprimer la ligne_. _Descendre_ and _Supprimer_ tried: both work, delete has _Annuler_ | - | - | there | - | - |
| WB-19 | Accueil bars and tickets, Abonnements, poches, prêts, comptes, À venir | Right click | Browser's own menu | - | At least the object's own ⋮ menu on poches and comptes | same: AC-18. Tester: build for comptes and poches (they have a ⋮), no for the rest | L | M |
| WB-20 | Accueil ticket or slip | Double click | The sheet opens and the second click closes it: nothing seems to happen | - | The sheet stays | build: ignore a press on the backdrop while the sheet opens | L | S |
| WB-21 | À venir, _Ce qui change_ ticket | Double click | First click opens March, the page moves, the second click lands on another ticket and opens July | - | March stays | build, with WB-20 | L | S |
| WB-22 | Any row or card | Drag with the mouse | Nothing | - | - | no: _Monter_ and _Descendre_ do it | L | - |
| WB-23 | Activité row, phone | Swipe left | Deletes, with _Annuler_, focus on the next row | - | - | there | - | - |
| WB-24 | Plan, Abonnements rows, phone | Swipe | Nothing | - | - | rejected: row swipe is delete only, on operations (brief, patterns § Moving) | - | - |
| WB-25 | Month heading, phone | Swipe left or right | Works only when the finger starts on the word itself (131 px wide). Starting on the free space beside it, inside the heading's block (220 px), does nothing | - | The whole heading block | build: a leftward swipe naturally starts at the right | L | S |
| WB-26 | Pockets with two pages (Accueil, Activité), phone | Swipe | Changes page | - | - | there | - | - |
| WB-27 | Bottom sheet, phone | Drag down to close | Nothing (emulated finger, from the sheet's top); pressing outside and × close it | - | Closes past a threshold | same: TD-74. Tester: build: it looks like a phone sheet | M | M |
| WB-28 | Page, phone | Pull down to refresh | Nothing in the app | - | - | native: the browser's gesture, not testable here | - | - |
| WB-29 | Tab already open, phone | Press it again | Goes to the top (856 → 0) | - | - | there | - | - |

Hold on the phone gave the same result as a press everywhere I could try it, but touch is emulated, so I draw no conclusion.

## 3. Links, reload, Back and Forward

| ID | Element | What a person tries | Web today (observed) | Android | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| WB-30 | Any open sheet or dialog (Accueil sheets, month list, _Virement_, _Nouvel abonnement_, _Une poche_…) | Browser Back to close it | Leaves the page: back to the previous screen, sheet gone | - | Closes the sheet, stays on the page | build: on a phone browser Back is how sheets are closed | H | M |
| WB-31 | The same dialogs with something typed | Back | All 13 tried lose the text without asking (3 of them, _Virement_, _Nouvel abonnement_ and _Une poche_, also after moving inside the app; the others after a full page load) | - | _Abandonner les modifications ?_ | build: `patterns.md` § Leaving unsaved changes, "Browser back is treated like in-app navigation" | H | M |
| WB-32 | _Virement_, _Corriger le solde_, _Répartir_, _Projet_, _Montant de la facture_ with something typed | Escape | Closes and loses the text. _Modifier le compte_, _Un compte_, _Une poche_, _Un prêt_, _Nouvel abonnement_, _Autre prix_ and the group dialogs ask | - | All ask | same: AC-67, HZ-16. Tester: build: same rule names the move-money sheet and Escape | M | S |
| WB-33 | _Nouvel abonnement_ with something typed | Reload | No browser prompt, text lost (Add, Activité and Plan editors prompt) | - | The browser's prompt | build, with WB-31 | M | S |
| WB-34 | Activité and Plan rows, Plan month columns, _Lignes archivées_ | Cmd click or middle click | Cmd click opens it in the same tab; middle click does nothing | - | New tab | same: LG-82, PL-23. Tester: build: the addresses exist (`?tx=`, `?line=`, `?month=`); a desktop habit, though | L | M |
| WB-35 | Navigation, month arrows, poches, comptes, _Passé_ rows, _Voir tout_, _Paiements_, _Voir les opérations_ | Cmd click, middle click | New tab | - | - | there | - | - |
| WB-36 | Activité editor, focus and search; Plan editor | Reload, Back, Forward | Kept in the address, restored, nothing stuck. (Rapports' month is in the address too; reload not tried) | - | - | there | - | - |
| WB-37 | Accueil bar, Abonnements row, prêt opened in the list, À venir month, Rapports bar | Reload, or go away and Back | Closed again | - | Still open after Back | no: one press reopens it | L | - |
| WB-38 | Add, Activité editor with something typed | Back, another row | Asks, _Continuer l’édition_ keeps the text | - | - | there | - | - |

## 4. Amounts, keys, focus

`type` = key by key, `paste` = from the clipboard. Two families of fields behave differently: **A** = Add, Activité editor, _Nouvel abonnement_; **B** = Plan editor, _Virement_, _Corriger le solde_.

| Text | A, typed | A, pasted | B, typed or pasted |
|---|---|---|---|
| `12,40` · `1 234,56` (normal or narrow space) · `12.4` · ` 12 € ` | right | right | right |
| `12+3,50` | **123,50**, silently | refused, field left empty, no message | kept as text. _Virement_ and _Solde_: _Indique un montant_. Plan: _Enregistrer_ greyed, no message |
| `15-2,5` | **152,50**, silently | refused, no message | as above |
| `€12` | 12 | **refused, no message** | **refused** (_Indique un montant_) |
| `1.234,56` | **1,23**, silently | 1 234,56 | refused |
| `-12` | 12 | refused, no message | −12: refused in _Virement_, accepted in _Solde_ |
| `12,405` | 12,40 | refused, no message | _Deux chiffres après la virgule au maximum_ |

| ID | Element | What a person tries | Web today (observed) | Android | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| WB-39 | Amount fields, family A | Type a sum, `12+3,50` | The `+` is dropped and the amount becomes 123,50 € | - | 15,50 € | same: LG-02. Tester: build: a person sums two receipts, and today the result is wrong by a factor of ten | H | M |
| WB-40 | Amount fields, family B | Type a sum | Refused | - | 15,50 € | same: PL-41. Tester: build, same parser | M | S |
| WB-41 | All amount fields | Paste `€12` | Refused | - | 12 € | keel: the shared parser reads `€12`. Tester: build: `patterns.md` § Parsing French numbers says the sign is ignored on either side. `typeAmount` (`apps/web/src/ui/add/amount.ts:96`) strips only a final `€` | M | S |
| WB-42 | Family A | Paste something refused | Nothing appears and nothing is said | - | The field's message | keel: a refused paste shows an error. Tester: build | M | S |
| WB-43 | Family A | Type `1.234,56` | 1,23 € | - | 1 234,56 € | build: Keel fixes the paste, not the typing (`typeAmount` key by key still ends at `1,23` on `39a5f570`). Tester: build: the rule above says a silent misreading is the worst case | M | S |
| WB-44 | Plan editor with an amount it can't read | Press Enter | Nothing, _Enregistrer_ greyed, no reason | - | The message _Virement_ shows | build | L | S |
| WB-45 | Add on a computer | Escape | Nothing, empty or not. On the phone width Escape closes it | - | Closes, or asks when an amount is typed | build: it has a × | M | S |
| WB-46 | _Modifier le groupe_, _Une poche_ | Open and type the name | Focus is on the dialog, not on _Nom_: the typing goes nowhere | - | Focus in _Nom_, as in _Un prêt_ and _Modifier le compte_ | build | M | S |
| WB-47 | _Pas ce mois-ci_, _Arrêter Netflix_, _Annuler_ in a snackbar, _OK_ in Add's date | Focus after | Lost (on the page's body) | - | Next item, or what opened it | build | M | S |
| WB-48 | Plan editor, _Abandonner les modifications ?_ | Escape, then Enter | The focus is on _Abandonner_: Enter throws the changes away. In Activité it is on _Continuer l’édition_ | - | _Continuer l’édition_ | build: `patterns.md` names it the default button. Cause not traced (`leave-guard.tsx:172` asks for the right one) | M | S |
| WB-49 | Plan editor, nothing changed | Escape to close | Stays open; Activité's closes | - | One behaviour | owner: `patterns.md` § Keyboard says Escape doesn't clear the selection, `activity.md:69` says it returns through the layers. The two screens differ | L | S |
| WB-50 | Accueil bar open | Escape | Stays open | - | - | no: it isn't a layer, the same press closes it | L | - |
| WB-51 | Activité list | ↑ ↓, Home, End, Enter, Escape, Delete | All work; Delete offers _Annuler_ and focuses the next row | - | - | there | - | - |
| WB-52 | Editors, _Virement_, _Corriger le solde_ | Enter saves | Works, focus back on the button or the row | - | - | there | - | - |
| WB-53 | Month list | ↓, a letter, Enter | Works | - | - | there | - | - |
| WB-54 | Anywhere | Cmd + Z after a delete | Nothing | - | - | rejected: no app-wide shortcuts (03-features); _Annuler_ is there | - | - |
| WB-55 | A figure | Triple click and copy | `1 482,35 €`, `−68 €` | - | - | there | - | - |
| WB-56 | Search | `42`, `42 €`, `22.00`, `lea`, `compte courant`, `hors plan`, a tag | Found | - | - | there | - | - |
| WB-57 | Search | A day: `mardi`, `8 décembre`, `08/12` | _Aucune opération pour « 8 décembre »_, with _Effacer la recherche_ | - | That day's operations | same: LG-50. Tester: build: "what was that on the 8th" is a normal question | M | M |

## 5. Everyday tasks

| ID | Task | What a person tries | Web today (observed) | Android | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| WB-58 | Date of a new purchase, phone | Press _Aujourd’hui_, then _Hier_ | Opens a sheet holding one closed list; open it, choose _Hier_, press _OK_: 4 presses | - | _Hier_ directly in the sheet: 2 presses | build: the most common correction in Add | H | S |
| WB-59 | Add, after typing a new name (_Boulangerie_) | Press _Courses_ in the list | The lines are gone; only _Créer « Boulangerie » · Hors plan_, with a small _Ligne…_ beside it | - | Lines still there under _Créer_ | owner: `patterns.md` § What was it and add.md define this screen; _Ligne…_ works and saves at once | H | M |
| WB-60 | Refund for a purchase | Open the purchase, look for _Rembourser_ | ⋮ has _Refaire aujourd’hui_, _Séparer une partie_, _Supprimer_. _Plus d’options → Type → Remboursement_ is there but turns the purchase itself into a refund | - | _Noter un remboursement_ in ⋮: opens Add with name, line, account and amount filled in | same: LG-57. Tester: build | H | M |
| WB-61 | Virement from a pot's ⋮ | Type 50 to put money in | Starts _De Poche Voyage / Vers Compte courant_: 50 € leave the pot | - | Towards the pot, or a way to swap the two | owner: starting from the pot is written on purpose (`transferStart`); with WB-62. Tester: build: on a pot's page people mostly add. `transferStart` (`packages/shared/src/ui/comptes/sheets.ts:137`) does it on purpose, so check with the owner | H | S |
| WB-62 | _Virement_ dialog | Swap _De_ and _Vers_ | Two lists to change one by one | - | One press on a swap icon | same: AC-71. Tester: build, or folded into WB-61 | M | S |
| WB-63 | Repeat a purchase | ⋮ → _Refaire aujourd’hui_ | Done, _Annuler_ offered | - | - | there | - | - |
| WB-64 | Wrong line | Press it, change _Ligne_, _Enregistrer_ | Done, _Annuler_ offered | - | - | there | - | - |
| WB-65 | Bill to validate at another amount | _Valider_ → type → Enter | The amount is selected; the plan keeps 68 € | - | - | there | - | - |
| WB-66 | Automatic bill, another amount this month (_Netflix_) | Ticket → _Modifier_ | Goes to the Plan editor, where _Décembre seulement_ must be chosen (_Dès décembre_ is the default) | - | Seen from a ticket dated the 15th, this month first | build: the easy mistake changes every month | M | S |
| WB-67 | Stop a subscription | Row → _Tester sans_ → _Arrêter Netflix_ | Done, _Annuler_ and _Reprendre_ offered | - | - | there | - | - |
| WB-68 | One shop this year | Search the name | Total and count over all months, split by month; no year | - | A year's total | build small: a total per year heading once there are two years | L | S |

## Walkthroughs

1. **Note a purchase from yesterday** (phone). + → `12,40` → arrow → _Aujourd’hui_ → open the list → _Hier_ → _OK_ → _Courses_. 12 presses, 4 of them for the date. *First tried and failed:* pressing _Hier_ in the sheet (it is inside a closed list), then typing _Boulangerie_ and looking for _Courses_ (gone, WB-59). With the name: _Ligne…_ → _Courses_, saved at once. Next time `boul` offers _Boulangerie · Courses_.
2. **Fix the wrong line.** Row → _Ligne_ → _Cadeaux_ → _Enregistrer_. 4 steps, no detour. The remaining money updates before saving.
3. **Refund for a purchase.** *First tried:* the purchase's ⋮ (nothing), then _Plus d’options → Type_, which would have changed the purchase itself. What works: + → amount → _Remboursement_ → line. The name has to be typed again and nothing ties it to the purchase.
4. **Repeat a purchase.** Row → ⋮ → _Refaire aujourd’hui_. 3 steps.
5. **Pay a bill at another amount.** _Valider_ → `72,10` → Enter. 3 steps. *First tried:* pressing the slip's name, which offers _Modifier_ (that is the plan, for every month) and _Pas ce mois-ci_, but not _Valider_; the button is only on the slip.
6. **Move 50 € to a pot.** From the account: _Virement_ → `50` → Enter: 3 steps, already set towards _Voyage_. *From the pot itself (where I went first):* ⋮ → _Virement_ → `50` → _Noter le virement_ took 50 € **out** (1 800 → 1 750 €). _Annuler_ is offered.
7. **What was spent at one shop this year.** Activité → search → the total is at the top. 2 steps. No year, only _Tous les mois_.
8. **Rename a group.** Plan → _+ Ligne_ → _Groupes_ → ⋮ → _Modifier le groupe_ → click in _Nom_ → type → Enter. 7 steps. *First tried:* the coloured rows in Plan (they are lines), then the group's name in the panel (nothing), then typing straight away (focus isn't in the field).
9. **Stop a subscription.** Row → _Tester sans_ → _Arrêter Netflix_. 3 steps. *Hesitation:* no word says "stop" before _Tester sans_ is pressed.
10. **Correct a balance.** Account → _Corriger le solde_ → `1400` → Enter. 4 steps, the difference is shown first. *First tried:* pressing the balance (WB-08).

## Top gaps

"Files" are where I would start, from the screens I used; only those quoted with a line were opened.

1. **WB-39 to WB-43, amounts.** Typing `12+3,50` gives 123,50 €. `apps/web/src/ui/add/amount.ts:96` and the shared money parser. No command. No resting look changes.
2. **WB-30 to WB-33, Back and Escape on dialogs.** `apps/web/src/ui/system/dialog.tsx`, `apps/web/src/ui/pocket/leave-guard.tsx`, `apps/web/src/ui/accounts/account-sheet.tsx`. No command, no look.
3. **WB-60, refund from a purchase.** Activité's editor menu, Add's starting values. Existing add command with type refund. One more menu item.
4. **WB-58, _Hier_ in one press.** Add's date sheet (`apps/web/src/ui/add/`). Changes the sheet, not the screen.
5. **WB-61 and WB-62, transfer from a pot.** `packages/shared/src/ui/comptes/sheets.ts:137`, so both apps.
6. **WB-07, planned rows of an account.** `apps/web/src/ui/accounts/comptes-detail.tsx:56-110`. Existing bill commands. Same look.
7. **WB-01 and WB-02, the Point's purchases and tickets.** `apps/web/src/ui/checkin/checkin-screen.tsx:708-776`. Same look.
8. **WB-03 to WB-05, Clôture and Rapports lines to Activité.** `apps/web/src/ui/close/`, `apps/web/src/ui/reports/`. Plain links. The project notes say Rapports is at its JS budget.
9. **WB-17, right click on an operation.** The menu exists in the editor, the pattern exists in Plan.
10. **WB-46 to WB-48, focus.** Group and pot dialogs, after _Pas ce mois-ci_, Plan's leave question.

Counts: 38 build, 18 there, 7 no, 2 rejected, 2 owner, 1 native (68 rows; WB-19 counted as build).

## Bugs

1. **A sum is read as another amount.** Add → type `12+3,50` → the field holds 123,50 € and announces _Montant : 123 euros 50_, ready to save (I didn't save it). `1.234,56` typed gives 1,23 €. (WB-39, WB-43)
2. **`€12` refused everywhere on paste**, against `patterns.md` § Parsing French numbers. (WB-41)
3. **Typed text lost without asking.** Comptes → _Virement_ → `50` → Escape or Back. (WB-31, WB-32)
4. **Plan's leave question focuses _Abandonner_.** Plan → _Loyer_ → 790 → Escape. (WB-48)
5. **A purchase with a description and no name loses it outside Activité.** _Pharmacie_ and _Croquettes_ (their text is in `description`, `name` is empty) show as such in Accueil, Activité and the Point, but as _Dépense hors plan_ and _Animaux_ in Comptes' _Passé_, and as _Sans nom_ in Rapports (December, _Hors plan_). Renaming _Pharmacie_ in the editor fixes that row. Comptes uses `rowName` (`packages/shared/src/ui/comptes/account.ts:151`), which reads only `name`; I didn't trace Rapports' _Sans nom_. This may only touch operations made before names existed.
6. **Double click opens and closes a sheet**, or opens another ticket in À venir. (WB-20, WB-21)
7. **_Supprimer la ligne_ is red in Plan's menu**; Activité's _Supprimer_ isn't. The brief says no red.

Not a bug, checked: deleting a line from Plan's menu opens the next line's editor. `patterns.md` § List-detail asks for it.

## Not covered

- **Real touch.** Hold, pull to refresh and part of the swipes to the right timed out or can't be trusted in an emulated browser. Safari and Firefox weren't tried.
- **Drag to scroll and keyboard on the month arrows, Tab order page by page**: only the paths above.
- **Clôturer a month, Premiers pas, pairing, recovery words, sign-in, account deletion, exports' content**: opened at most, never carried through.
- **Offline, error and slow-network states; two tabs at once.**
- **Dark theme, 360 px, tablet widths.**
- **Closed and future months**: looked at on Accueil and Activité, not pressed through.
- **One shop over a full year**: the example world has operations for December and late November only.
- WB-37's open bars were checked on five screens, not on every fold.
