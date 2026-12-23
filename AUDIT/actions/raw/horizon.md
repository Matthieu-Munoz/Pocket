# Horizon: À venir, Rapports, Clôture, Point de la semaine

Read on `actions-round` (`d81cee0d` plus the brief), 23 December 2026. Everything here comes from reading code and docs; no app was run.

Short names. Web: **AC** `apps/web/src/ui/ahead/ahead-content.tsx`, **RB** `ui/reports/reports-bars.tsx`, **RU** `ui/reports/reports-unplanned.tsx`, **CS** `ui/close/close-screen.tsx`, **CP** `ui/close/close-parts.tsx`, **WK** `ui/checkin/checkin-screen.tsx`. Android (`apps/mobile/src/ui`): **AS** `ahead/AheadScreen.tsx`, **RS** `reports/ReportsScreen.tsx`, **RBm** `reports/ReportsBars.tsx`, **RUm** `reports/ReportsUnplanned.tsx`, **MCS** `close/CloseScreen.tsx`, **MCP** `close/CloseParts.tsx`, **MCK** `checkin/CheckInScreen.tsx`, **MCKP** `checkin/CheckInParts.tsx`.

## À venir

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HZ-01 | Pocket's columns | Press, drag, arrows, same month again, × | `month-reader.tsx:63-128`, `forecast.tsx:114-147` | `Forecast.tsx:133-221,357-363` | Reads a month, comes back | `there` | H | - |
| HZ-02 | Tickets | Press one | Opens its month AC:195-222 | Same AS:239-259 | The month opens | `there` (lock) | H | - |
| HZ-03 | *Mois après mois* row | Press a month | Opens in place AC:261-342 | Same AS:297-349 | Opens in place | `there` | H | - |
| HZ-04 | *Ouvrir le plan de mars* | Press; web: new tab | Real link AC:335-341 | AS:340-348 | Plan on that month | `there` | H | - |
| HZ-05 | Short-month slip | *Préparer*, *Voir* | AC:164-181 | AS:192-210 | Sheet, or the month | `there` | H | - |
| HZ-06 | *Ligne par ligne* groups | Press *Revenus*, *À date fixe*, *Épargne* | AC:381-400 | AS:524-548 | Unfolds | `there` | M | - |
| HZ-07 | *Prévoir un projet*, *Préparer* | *Annuler* after saving | `forecast.tsx:44-54` | `Forecast.tsx:99-111` | Takes it back | `there` | H | - |
| HZ-08 | Page | Pull down | Browser's reload | `Refreshable` AS:176 | Syncs | `native` on web, `there` on Android | L | - |
| HZ-09 | Opened month's rows (*Revenus*, *À date fixe*, *Au fil du mois*, *Épargne*) | Press a figure to see what it is made of | Plain text AC:301-309 | Plain AS:310-328 | The lines behind it, in that month | `build`: a figure with no way in; only the whole plan opens | H | M |
| HZ-10 | Opened month's bill (the ticket just pressed) | Press *Taxe foncière* to change its amount or date | Plain text AC:315-319 | Plain AS:334-338 | The line's editor | `build`: ticket → month → dead end | H | S |
| HZ-11 | *… est payée par sa poche*, the pots' and debt's end-of-month balance | Press the pot or the loan | Plain text AC:315-319 | Plain AS:334-338 | The pot, the loan | `build` with HZ-10 | M | S |
| HZ-12 | *Ligne par ligne*: a line's name | Press to open the line | Plain span AC:402-404 | Plain AS:549-557 | The line's editor, on the month read | `build`: the one table of all lines, none opens | H | S |
| HZ-13 | *Ligne par ligne*: an amount | Press to see the cell's operations | None AC:491-517 | None AS:609-637 | - | `rejected`: À venir lock, "a cell no longer opens its operations" | - | - |
| HZ-14 | *Ligne par ligne*: an amount | Press to change that line for that month only | None | None | *Montant de mars* (the line's override sheet) | `owner`: brings back a pressable cell that the lock dropped | M | M |
| HZ-15 | Project sheet, web | Enter saves | Not a form AC:615-736 | Name field has no action on *Done* AS:812-817 | Enter saves | `build` (web) | M | S |
| HZ-16 | Project sheet, web | Escape or press outside with a name and price typed | Closes at once, typing lost (`ui/objects/sheet.tsx`) | Asks, `dirty` AS:694 | *Abandonner les modifications ?* | `build` (web); patterns § Leaving unsaved changes. The same sheet serves *Autre montant* and *Corriger le solde* | H | S |
| HZ-17 | Project's month | Reach a month a year away | Chevrons, one month a press AC:635-646 | Same AS:763-774 | Press the month to choose from the list | `build` | M | S |
| HZ-18 | Project | Say "150 € par mois" and get the date | Not possible AC:615-736 | Not possible | Type either one | `owner`: a second field in a locked sheet | M | M |
| HZ-19 | Project | Use a pot that exists, or money already aside | Always a new pot from 0 (`commands/future.ts:151-163`) | Same | Choose the pot | `owner`: new choice in a locked sheet, and the command changes | M | M |
| HZ-20 | Project, no savings account | *Ajouter un compte épargne*, then come back | Plain link, typing lost AC:715-719 | Closes the sheet, typing lost AS:829-837 | Returns to the project as typed | `build` | M | M |
| HZ-21 | After *Prévoir un projet* | See where it landed | Snackbar only | Snackbar only | The project's month opens | `build` | L | S |
| HZ-22 | Month read | Reload, Back, share the address | Not in the address (Rapports keeps `?month=`) | State kept while the tab lives | `?read=2027-03` | `build` (web) | L | S |
| HZ-23 | Slip naming the first short month | See the other short months | Hatch only | Hatch only | - | `no`: the hatched columns already say it and open | L | - |
| HZ-24 | No plan yet | Next step | *Ouvrir le plan* | Same | - | `there` | M | - |
| HZ-25 | Project's account no longer there | Choose another | Stuck on the old one | Same | A picker | `keel` | L | - |

## Rapports

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HZ-26 | Columns | Press, drag, arrows, × , Escape | `reports-pocket.tsx:46-54`, `reports-content.tsx:73-79` | RS:151-160 | Reads a month | `there` | H | - |
| HZ-27 | Month read | Reload, Back | `?month=` kept | Kept while the tab lives | - | `there` | M | - |
| HZ-28 | Four bars | Press | Opens in place RB:165-265 | RS:166-194 | Opens in place | `there` | H | - |
| HZ-29 | Slip *Novembre est à clôturer* | Press *Clôturer* | Link | RS:156-159 | The close | `there` | H | - |
| HZ-30 | First month | Next step | *Voir le mois en cours* or *Clôturer* | *Voir le mois en cours* RS:114-127 | - | `there` | M | - |
| HZ-31 | *Prévoir 440 € par mois* | Add, then *Annuler* | `prevoir.tsx:97-104` | RUm:197-235 | - | `there` | H | - |
| HZ-32 | Header Back, Android Back | Go back | Browser | Plan's lines RS:63-82 | - | `there` | M | - |
| HZ-33 | *Voir les opérations*, all months read | See the bar's operations | Opens only the last closed month RB:212-219,235-237 | Opens the current month, ignores the bar RS:141-144 | The bar's lines, over the months shown | build: Keel opens the bar's lines but, with all months read, not bounded to the months shown | L | S |
| HZ-34 | *Voir octobre dans Activité*, a bar open | See only that bar's operations | Scoped RB:259-265 | Whole month, not the bar RS:141-144,184-191 | Scoped to the bar | `keel` | H | - |
| HZ-35 | A line in an opened bar | Press *Courses* | Plain row RB:165-210 | Plain `View` RBm:149-200 | That line's operations, on the month read | `build`: the name and amount lead nowhere | H | S |
| HZ-36 | *Restes du mois* row under *Épargné* | Press | Plain RB:165-210 | Plain RBm:149-200 | The closed month's page (month read) | `build` with HZ-35 | L | S |
| HZ-37 | A purchase in *Ce qui n'était pas prévu* | Press *Pharmacie, 34 €* | Plain RU:84-99 | Plain RUm:76-90 | The operation | `build`: this is where a wrong or unfiled purchase is noticed | H | S |
| HZ-38 | A purchase in *Pas prévu en octobre* | Press | Plain RU:42-49 | Plain RUm:122-129 | The operation | `build` with HZ-37 | H | S |
| HZ-39 | *2 autres* | Press to see them | Plain RU:42-49 | Plain RUm:122-129 | The month's *Hors plan* in Activité | `build`: the amounts are hidden and can't be reached here | H | S |
| HZ-40 | *Dont 12 € ajoutés après la clôture.* | Press | Plain RU:51-55 | Plain RUm:130-140 | Activité on *Ajoutée après clôture* | `build`: month-close.md already gives this filter | M | S |
| HZ-41 | A closed month read | See its close | No way | No way | *Octobre* closed page, `/close/2026-10` | `owner`: needs a new link in a locked pocket | M | S |
| HZ-42 | *Prévoir* amount | Type 437 € | − and + only `prevoir.tsx:125-151` | Same RUm:264-291 | Press the figure to type | `build`: − and + stay; the resting look doesn't change | M | S |
| HZ-43 | *Prévoir* | Change the name or the group, or raise a line that exists | Not possible | Not possible (first spending group, `reports-model.ts:60-76`) | Choose before saving | `owner`: new rows in a locked sheet | M | M |
| HZ-44 | *440 € par mois dans ton plan dès janvier.* | Press to open the new line | Plain RU:111-114 | Plain RUm:91-94 | The line's editor | `build` | M | S |
| HZ-45 | *Prévoir*, web | *Plus tard* | Missing | RUm:259 | Closes | `keel` | L | - |
| HZ-46 | A planned habit after *Annuler* or a sync | Plan it again | Follows the store | Kept in the screen's state RS:110,211-217 | Follows the store | `keel` | M | - |
| HZ-47 | More than twelve months | Read an older month | Up to 12 columns | Same | - | `owner`: already an open question of the lock | M | M |
| HZ-48 | Group totals, exact table | Look for them | Gone | Gone | - | `rejected`: Rapports lock dropped them | - | - |
| HZ-49 | *Où sont passés tes 2 580 €*, the income | Press to see the income | Plain | Plain RS:162-165 | - | `no`: a title; Activité's *Revenus* does it | L | - |

## Clôture

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HZ-50 | One bill to confirm | *Valider 68 €*, *Autre montant*, *Pas payée en novembre*, *Annuler* | CS:297-307, `bills-slip.tsx:211-254` | MCS:340-369 | - | `there` | H | - |
| HZ-51 | Several bills | Tick, untick, press an amount | `bills-slip.tsx:133-172` | MCP:347-392 | - | `there` | H | - |
| HZ-52 | Several bills | *Annuler* after *Valider les 5* | No snackbar at all CS:311-336 | There MCS:429-435 | One undo for all | `build` (web): the lock lets every answer be undone; not on keel either | H | S |
| HZ-53 | A bill to confirm | Say it was paid on the 12th, or from another account | Always due date and default account CS:257-271 | Same MCS:340-349,396 | *Date et compte*, as Home's *Valider* | `build`: both apps' Home sheet has it (`home/bill-sheet.tsx:137-151`, `pocket/ValidateSheet.tsx:167-214`) | H | M |
| HZ-54 | A bill to confirm | It is already in Activité under *Hors plan*: link it | Not possible, a second payment is created | Same | Choose the operation | `owner`: a new choice in a locked slip, and Home's *Valider* doesn't offer it either; today: leave, file the purchase in its line, come back | M | M |
| HZ-55 | Several bills | See when each one was due | Not shown | Not shown | - | `owner`: adds text to a locked slip | L | S |
| HZ-56 | Leftover | Choose a pot, *En décembre*, − and + | `leftover-choice.tsx:107-196` | MCP:434-531 | - | `there` | H | - |
| HZ-57 | Leftover's amount | Press it to type 85 € | Plain `<b>` `leftover-choice.tsx:186-191` | Plain text MCP:523-531 | Opens the amount sheet, limited to what the pot can take | `build`: − and + move by 10 €, so 85 € can't be chosen | H | S |
| HZ-58 | Leftover | Split between two pots | One pot, the rest to next month | Same | - | `no`: the lock and `month.close` take one pot; a transfer does the rest | L | - |
| HZ-59 | Leftover, no pot yet | Create one | Only *En décembre* `leftover-choice.tsx:107-172` | Same MCP:434-494 | *Créer une poche*, then back to the close | `build`: month-close.md's "No pots" rule, which the lock didn't draw | M | M |
| HZ-60 | *Clôturer novembre* with nothing chosen | Press | Says so, focus on the first pot CS:338-343 | MCS:511-516 | - | `there` | M | - |
| HZ-61 | After closing | *Annuler*, *Réessayer* | CS:369-376 | `close-actions.ts:85-110` | - | `there` | H | - |
| HZ-62 | × half way | Come back later | Answers kept CS:130-136 | MCS:115-118 | - | `there` | H | - |
| HZ-63 | *Novembre en détail* groups | Press | `<details>` CP:264-299 | MCP:611-678 | Unfolds | `there` | M | - |
| HZ-64 | A line of the detail | Press *Courses* to see its operations | Plain CP:273-298 | Plain MCP:611-678 | - | `rejected`: Clôture lock, "No links to Activité" from the month's lines | - | - |
| HZ-65 | A purchase under *Hors plan* in the detail | Press to file it or fix it before closing | Plain CP:273-298 | Plain MCP:611-678 | The operation itself, Back to the close | `owner`: opens an operation, not Activité, but it is close to the ruling above | H | S |
| HZ-66 | *Pharmacie, 12 €, ajoutée le 8 décembre : comptée en décembre.* | Press | Plain CP:314-318 | Plain MCP:679-690 | The operation | `build`: one named purchase, not a line of the month | M | S |
| HZ-67 | Pocket's bar and *Il devrait rester* | Press a part | An image CP:133-216 | MCP:114-245 | - | `no`: the detail sits just under it | L | - |
| HZ-68 | An earlier month still open | Next step | *Clôture d'abord octobre*, button CS:120-127 | MCS:191-212 | - | `there` | H | - |
| HZ-69 | October closed, November waiting too | Go on | Nothing offers it CS:691-716 | Nothing MCS:938-994 | *Clôturer novembre* | `owner`: a new button on the locked closed month | M | S |
| HZ-70 | Month not over | Next step or a way out | Text only, no action CS:96-118 | Text only MCS:185-190, Back works | *Voir le mois en cours* | `build`: Rapports' first month has the same button | L | S |
| HZ-71 | *C'est fait* on the transfer | Press, *Annuler* | CS:588-615 | MCS:591-609 | - | `there` | H | - |
| HZ-72 | The transfer to make | Ignore it | Not here | Not here | - | `no`: Comptes › *Virements à faire* does it | L | - |
| HZ-73 | Closed month's pot | Press the pot | Plain CS:691-716 | Plain MCS:938-994 | The pot's page | `build` | M | S |
| HZ-74 | ⋮ › *Rouvrir novembre* | Reopen | Dialog CS:617-630 | MCS:920 | - | `there` | M | - |
| HZ-75 | *Rouvre d'abord décembre* | Go there | Link CS:617-630 | Message only `close-actions.ts:133-137` | Snackbar action *Voir décembre* | `build` (Android) | M | S |
| HZ-76 | Closed month | See it in Rapports | No way | No way | *Voir dans les rapports* in ⋮ | `build`: a menu item, no resting look; reports.md:14 asks for it on Home (web) and no code has the words | L | S |
| HZ-77 | A month with a late destination, a skip taken back twice, reopening before a sync | - | - | - | - | `keel` | M | - |

## Point de la semaine

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HZ-78 | A purchase's slip | Press a line, *Laisser hors plan*, *Annuler* | WK:223-253 | MCK:200-221 | - | `there` | H | - |
| HZ-79 | Balance slip | *Oui*, *Non, corriger*, *Plus tard* | WK:264-279 | MCK:228-243,321-335 | - | `there` | H | - |
| HZ-80 | Day columns | Press, drag, arrows, × | WK:692-751 | MCK:386-396 | A day's purchases | `there` | H | - |
| HZ-81 | *Budget de la semaine* bars | Press | Opens in place WK:759-768 | MCK:400-411 | - | `there` | M | - |
| HZ-82 | Leave half way | Come back | The rest waits | Same | - | `there` | H | - |
| HZ-83 | A day's purchase | Press to open, edit, delete | Plain WK:834-865 | Plain MCKP:375-423 | The operation, Back to the same day | `build`: the only list of the week's purchases, and none opens | H | S |
| HZ-84 | *Tes achats* (computer) | Press | Plain WK:774-778 | - | Same as HZ-83 | `build` (web) | H | S |
| HZ-85 | A purchase already filed or kept out | Put it in another line | Not from here | Not from here | Through the operation | `build`, closed by HZ-83 | M | S |
| HZ-86 | The slip's purchase | Press the name or amount to fix a typo, or delete a double | Plain WK:392-433 | Plain MCK:297-311 | The operation, Back to the slip | `build`: the question is about this purchase and it can't be opened | H | S |
| HZ-87 | The slip's lines | None fits: create one | Existing lines only WK:406-425 | Same MCKP:261-318 | *Nouvelle ligne* | `owner`: a new tile in a locked slip | H | M |
| HZ-88 | *Budget de la semaine*, bar open | See the line's purchases | One sentence WK:767 | One sentence, `onAction` empty MCK:408, `actions: []` `point-page.ts:174-204` | *Opérations*, as Home's bars | `build`: the opened panel is a dead end | H | S |
| HZ-89 | Next week's ticket | Press *Loyer* | Always `/ahead` WK:793-797 | The line's editor MCK:418-424 | The same thing on both: the line | `build` (web) | M | S |
| HZ-90 | Week total, *reste à dépenser*, *par jour* | Press | Plain WK:628-641 | Plain MCKP:95-121 | - | `no`: the columns read the total; the rest is Home's | L | - |
| HZ-91 | *Oui* on the balance | *Annuler* | There WK:264-268 | None MCK:241 | - | `no`: *Oui* writes no operation; the week is only marked done | L | - |
| HZ-92 | *Décembre est terminé* | *Clôturer décembre* | There WK:345-354 | Computed (`checkin-model.ts:288-298,327`), never drawn | The same line and button | `build` (Android) | M | S |
| HZ-93 | Week across two months, first week, late change | Read the note | Not drawn | Computed `checkin-model.ts:316-320`, not drawn | - | `owner`: words the lock didn't draw | L | S |
| HZ-94 | An earlier week | Do last week's on Wednesday | `/check-in?week=` by address only | Same, no way in | - | `rejected`: patterns § Weekly check-in, the one entry is Home's slip and "nothing nags if it's skipped" | - | - |
| HZ-95 | Other accounts' balance | Check the savings account too | Default account only | Same | - | `no`: Comptes corrects each account | L | - |
| HZ-96 | Day read, web | Escape anywhere | Only with the columns focused WK:692-697 | Back leaves the page | Same as À venir and Rapports | `build` (web) | L | S |
| HZ-97 | *Non, corriger* | Type an overdraft | No minus; a balance below 0 opens the sheet at 0 WK:499-513 | ± there `close/AmountSheet.tsx:57-64` | Accepted, with ± | `keel` | H | - |
| HZ-98 | Weekly reminder | Press the notification | - | Opens this page, Back goes Home (`notifications/links.ts:80`, `checkin/back.ts`) | - | `there` | M | - |

## Rejected, listed once

| What | Source |
| --- | --- |
| Shortcuts on web for the whole app | 03-features:194 |
| Editing many at once; merging two lines; Home widget; hiding amounts; calendar view | Later, 03-features |
| Swiping the content to change month | patterns § Moving: only the month heading |
| Splitting one purchase across lines | 03-features:54 |
| Receipt photo, location, pending/cleared, other currencies, custom reports, AI, bank sync, sharing a budget, splitting costs | Never, 03-features |
| Operations dated in the future; actions inside notifications | v1 rulings in the brief |
| Month switcher in Clôture | patterns § Month navigation |
| Reopening a month that isn't the last one closed | patterns § Reopening |
| *Terminer* in Point; *Autre…* among its lines; a step count in Clôture | Point and Clôture locks |

## 1. Top gaps

`build` rows by value. None of them changes a resting look unless said. "No command" means it only opens something that exists.

| Rank | Rows | Fix | Web files | Android files | Command |
| --- | --- | --- | --- | --- | --- |
| 1 | HZ-83, 84, 85, 86 | A purchase in Point opens its operation | `checkin/checkin-screen.tsx` (rows, slip title) → `/activity?…&tx=<id>` | `checkin/CheckInParts.tsx`, `CheckInScreen.tsx` → `openTransaction` (`activity/routes.ts`) | None |
| 2 | HZ-37, 38, 39 | A purchase in Rapports opens its operation; *2 autres* opens the month's *Hors plan* | `reports/reports-unplanned.tsx`, `reports-view.ts`; `unplannedActivityHref` exists | `reports/ReportsUnplanned.tsx`, `reports-model.ts`; `/line/unplanned?month=` exists | None |
| 3 | HZ-35, 36 | A line in an opened bar opens its operations | `reports/reports-bars.tsx`; `lineActivityHref` exists | `reports/ReportsBars.tsx`, `ReportsScreen.tsx`; `/line/[id]?month=` exists | None. With all months read it needs keel's many-month addresses: build after the merge |
| 4 | HZ-57 | Type the leftover's share | `close/leftover-choice.tsx`, reusing the *Autre montant* sheet | `close/CloseParts.tsx`, `AmountSheet.tsx` | `month.close` already takes any amount (`commands/close.ts:219-226`). Needs a `closeShareSet` beside `closeShareStep` in `packages/shared/src/views/close-share.ts` |
| 5 | HZ-12, 10, 11 | A line's name, a bill or a pot in À venir opens it | `ahead/ahead-content.tsx` → `/plan?month=&line=` | `ahead/AheadScreen.tsx` → `/plan/line/[id]`, `openPot` | None |
| 6 | HZ-52 | One *Annuler* after *Valider les 5* | `close/close-screen.tsx:311-336` and `close-view.ts:437-451` (`allOrNothing` collects the undos but returns nothing: it must return them) | - | The undos each bill already has |
| 7 | HZ-53 | Date and account when confirming a bill | `close/close-screen.tsx`, `bills-slip.tsx`, reusing `home/bill-sheet.tsx` | `close/CloseScreen.tsx`, `AmountSheet.tsx`, reusing `pocket/ValidateSheet.tsx` | The command Home's *Valider* uses. The *Autre montant* sheet gains a row; the slip doesn't change |
| 8 | HZ-88 | *Opérations* in Point's opened bar | `checkin/checkin-screen.tsx:767`; `lineActivityHref` | `checkin/point-page.ts` (`actions`), `CheckInScreen.tsx:408` | None. The opened panel gains one button |
| 9 | HZ-16 | Ask before losing what was typed | `ui/objects/sheet.tsx` and its callers | There already | None |
| 10 | HZ-09 | An opened month's figure shows its lines | `ahead/ahead-content.tsx` | `ahead/AheadScreen.tsx` | None. Unfold in place, or `/plan?month=&kind=` |
| 11 | HZ-89, 92 | The apps agree: web tickets open the line; Android offers *Clôturer décembre* | `checkin/checkin-screen.tsx:796` | `checkin/CheckInScreen.tsx`. This one adds a line to the Android page, as on web | None |
| 12 | HZ-42, 44 | Type *Prévoir*'s amount; open the line it made | `reports/prevoir.tsx`, `reports-unplanned.tsx` | `reports/ReportsUnplanned.tsx` | `prevoirCommands`; needs a "set" beside `prevoirStep` |
| 13 | HZ-40, 66, 73 | Late purchases and the pot open | `reports-unplanned.tsx`, `close/close-parts.tsx`, `close-screen.tsx` | `ReportsUnplanned.tsx`, `CloseParts.tsx`, `CloseScreen.tsx`; `/after-close/[month]` exists | None |
| 14 | HZ-59, 20 | Create the missing pot or savings account and come back | `close/leftover-choice.tsx`, `ahead/ahead-content.tsx` | `close/CloseParts.tsx`, `ahead/AheadScreen.tsx` | The pot and account commands. HZ-59 adds a button to the slip only when there is no pot |
| 15 | HZ-15, 17, 75 | Enter saves a project; choose its month from a list; go to the month to reopen first | `ahead/ahead-content.tsx` | `ahead/AheadScreen.tsx`, `close/close-actions.ts` | None |
| 16 | HZ-21, 22, 70, 76, 96 | Small ones | `ahead/*`, `close/close-screen.tsx`, `checkin/checkin-screen.tsx` | `ahead/AheadScreen.tsx`, `close/CloseScreen.tsx` | None |

keel-round also edits `reports-bars.tsx`, `reports-unplanned.tsx`, `prevoir.tsx`, `close-screen.tsx`, `checkin-screen.tsx`, `ReportsScreen.tsx`, `ReportsUnplanned.tsx`, `CloseParts.tsx` and `CloseScreen.tsx`. Merge it before building ranks 1 to 4, 6 to 8 and 12 to 14.

## 2. Bugs found on the way

1. **Android, Point: undoing the week's last answer doesn't bring its question back.** `MCK:167-189` writes `checkIn.done` with the last answer; a done week has no slips (`packages/shared/src/views/point.ts:70-73`), and nothing removes the `checkIn` record. To reproduce: *Non, corriger*, type another balance, then *Annuler*. The correction goes, the page still says *Fait…*, and the balance is never asked again that week. The same happens with a purchase when it is the last slip. Web waits for the undo to expire before writing (WK:143-194). Read in code, not run.
2. **Android, Rapports: *Voir octobre dans Activité* under a bar opens the whole month**, not the bar's lines (RS:141-144). Fixed on keel-round (HZ-34).
3. **Web, Point: *Non, corriger* can't hold an overdraft** (WK:499-513). With a balance of −50 €, the sheet opens on 0 with *Corriger le solde* ready: pressing it writes a 50 € correction. There is no way to type −30 €. Fixed on keel-round (HZ-97).

## 3. Not checked

- Nothing was run: no browser, no phone, no tests. Gestures, focus, TalkBack and the keyboard's Next/Done are read from code only.
- keel-round was read as a diff of these four areas, not as a whole. The `keel` rows rest on that diff.
- Amount fields that take a sum (`12+3,50`): one shared field for the whole app (`apps/web/src/ui/add/amount.ts` takes digits and one comma), left to the Add area.
- Offline and error states: seen in code for Clôture (offline text, *Réessayer*), not followed through for the other three.
- Large text, landscape and tablet layouts.
- Whether opening an operation from a web page and closing it returns to the same day or bar: Point and Rapports keep the day and the open bar in page state, so ranks 1 to 3 must check Back.
