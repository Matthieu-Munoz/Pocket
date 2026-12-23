# Inventory: today (Home and the shared shell)

Read on branch `actions-round`, 23 December 2026. 80 rows: build 19 · there 36 · native 3 · no 6 · rejected 10 · owner 6.

Web files are under `apps/web/src/ui/`, Android files under `apps/mobile/src/ui/`, shared views (`slips.ts`, `spending-bars.ts`, `figure.ts`, `tickets.ts`, `account-objects.ts`) under `packages/shared/src/ui/objects/`; `home-forecast.ts` is one folder up. A shared view cited in the web column serves both apps.

## Home: slips and *À faire*

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-01 | Front slip, button | Do it | `slip-stack.tsx`, `home-screen.tsx:188-216` | `HomeScreen.tsx:307-348` | Done, or its sheet | **there** | – | – |
| TD-02 | Front slip, text | Press to see more | `home-screen.tsx:391` → `SlipDetail` `slip-stack.tsx:445-478` | `SlipStack.tsx:353,502` → `HomeSheets.tsx:135-149` | Detail with the second choices | **there** | – | – |
| TD-03 | Slip behind, *et 2 autres* | Press | `home-screen.tsx:391-392` | `SlipStack.tsx:364,371`, `HomeScreen.tsx:388` | Comes forward; opens *À faire* | **there** | – | – |
| TD-04 | *Pas ce mois-ci*, *C’est fait*, *Ignorer*, *Valider*, *Rattraper* | Undo | `use-home-writes.ts:70-173` | `HomeScreen.tsx:345-367` through `useHomeWrites` | *Annuler* in the snackbar | **there** | – | – |
| TD-05 | Row in *À faire* | Press the name of a bill or a transfer to skip, edit, ignore or put it off | No `onMore` passed, `home-sheets.tsx:178-180`; `SlipList` already supports it, `slip-stack.tsx:402-410` | Plain `View`, only the button is pressable, `HomeSheets.tsx:276-303` | The slip's detail, as from the stack | **build**: from the fourth thing on, the list is where a person looks, and it has one of the two actions | M | S |
| TD-06 | Transfer slip, amount | Correct *180 €* when another sum was moved | Only *Ignorer*, `slips.ts:420-423` | Same shared view; `updatePending` exists with no screen calling it, `data/store.ts:1215` | Change the amount, then *C’est fait* | **build**: patterns.md:831 says a pending transfer can be edited; `transfer.update` has no caller in the UI (same as lead PA-01) | H | M |
| TD-07 | *Plus tard* | Undo, or see that it worked | `putOff`, no snackbar, `home-screen.tsx:263` | `later`, no snackbar, `HomeScreen.tsx:354-357` | *Annuler* | **build**: a slip put off by mistake is gone until the next launch, for good on *Repartir* | L | S |
| TD-08 | Text of *Le mois est trop juste*, a tip, *Reconnecte-toi* | Press | `more: null`, `slips.ts:244,273,313` | Same | Nothing | **no**: home.md § What waits gives them no detail; the button says it all | – | – |
| TD-09 | Slip | Swipe it away | None | None | It stays | **rejected**: “A slip is never swiped away” (pocket-objects.md § Slip); row swipe is delete only | – | – |
| TD-10 | Unsent changes, web | A slip with *Réessayer*, as on the phone | Slips get `sync: null`, `home-device.ts:77` | `slips.ts:222-235`, `HomeScreen.tsx:313-318` | A way to retry | **build**, with TD-54: one web sheet answers both | M | S |

## Home: the blue pocket

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-11 | Figure, current month | Press | `home-screen.tsx:300-310` | `HomeScreen.tsx:389-392` | *D’où vient ton reste* | **there** | – | – |
| TD-12 | Figure, closed month | Press | `home-screen.tsx:306-308` | `HomeScreen.tsx:390` | Close summary | **there** | – | – |
| TD-13 | Figure, future or past open month | Press | Text, `figure.tsx:221-225` | Text, same view `figure.ts:68,85` | What makes it | **owner**: pocket-objects.md § Figure button says not a button; a chevron would change the locked look | L | M |
| TD-14 | Pace row | Press | `home-screen.tsx:313-320` | `HomeScreen.tsx:393` | *Ton rythme*; text on a future month | **there** | – | – |
| TD-15 | *Modifié après clôture : −12 €* | Press to see what changed | Text, `figure.tsx:228-236` | Text, same view `figure.ts:158-161` | The list of later changes (web `afterCloseHref` `query.ts:199`; Android `/after-close/[month]`) | **build**: Activité and Plan open it on web (`month-header.tsx:55-73`); Home names the amount and leads nowhere. Keep the look | M | S |
| TD-16 | *Partis dans la poche Voyage* | Press the pot | Text, `figure.tsx:228-236` | Text | The pot | **no**: the figure above opens the summary, which has it | – | – |
| TD-17 | Pages of the pocket | Swipe, drag, dots, arrows | `pocket-pager.tsx:173-242` | `Pocket.tsx` paged scroll | Other page | **there** | – | – |
| TD-18 | Account row in the pocket | Press | `home-screen.tsx:285-288,331-335` | `HomeScreen.tsx:394` | The account's sheet | **there** | – | – |
| TD-19 | Blank blue | Press | Nothing | Nothing | Nothing | **rejected**: “Blank blue does nothing” (pocket-objects.md § Pocket with pages) | – | – |

## Home: explanation sheets

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-20 | *D’où vient ton reste*, row | Press to open its parts | `sheet-rows.tsx:112-149` | `SheetRows.tsx:249-283` | Unfolds | **there** | – | – |
| TD-21 | A line inside a row (*Dépassements*, *Écart sur les factures*) | Press the line | Plain `<li>`, `sheet-rows.tsx:132-145`, though `lineId` is there (`home-forecast.ts:148`) | Opens the line, `SheetRows.tsx:275-277`, `HomeScreen.tsx:437` | The line's operations of the month | **build**: Android has it, web doesn't | M | S |
| TD-22 | An expense inside *Hors plan* | Press it to file it | Plain `<li>` | Not pressable: `lineId` is null, `home-forecast.ts:263-267`, `SheetRows.tsx:276` | The expense | **build**: with TD-26. The detail needs the transaction's id | M | S |
| TD-23 | *Marge prévue* and its four parts, carried rows | Press | Text | Text | Plan, or the month it came from | **no**: the row already unfolds; Plan is one tab away | – | – |
| TD-24 | *Ton rythme*, rows | Press | Text, `sheet-rows.tsx:152-205` | Text | Nothing | **no**: they are results, with nothing behind them | – | – |

## Home: spending lines

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-25 | Bar | Press; *Rattraper*, *Ajouter*, *Opérations* | `home-screen.tsx:277-284,417-424` | `HomeScreen.tsx:395-404` | Opens one at a time, then acts | **there**: Android opens `/line/[id]`, which is Activité filtered on the line | – | – |
| TD-26 | *Hors plan*, an expense | Press it to open it or give it a line | Plain `<li>`, `spending-bar.tsx:418-430`; `id` is in the row, `spending-bars.ts:80,314` | Plain `View`, `SpendingBar.tsx:270-285` | The operation's screen, which offers lines | **build**: the list of what has no line is where a person wants to fix it | H | S |
| TD-27 | *Hors plan*, open | *Opérations*, *Ajouter* | No action, `spending-bar.tsx:400-431` | No action, `SpendingBar.tsx:245-288`; `/line/unplanned` exists (`app/line/[id].tsx:15`) | *Opérations*, as on the other bars | **build**: every other bar has it; web `unplannedActivityHref` exists (`links.ts:13`). Adds a button to the opened bar only | M | S |
| TD-28 | Bar of a past open month | *Opérations* | No actions unless current, `spending-bars.ts:159` | Same | See and fix the month's operations before *Clôturer* | **owner**: pocket-objects.md § Spending bar says “The current month only”; the need is real before a close | M | S |
| TD-29 | Bar of a closed month | Any action | None | None | None | **rejected**: home.md § States, “no chart and no action” | – | – |
| TD-30 | Bar of a future month | Change the amount for that month | Text *155 € prévus*, `spending-bars.ts:172-180` | Same | The line in Plan on that month | **owner**: same rule; Plan does it | L | S |
| TD-31 | Month column in the chart | Press to see that month | One image, `spending-bar.tsx:183-187` | One image, `SpendingBar.tsx:508-513` | That month's operations | **owner**: “The history is one image” (pocket-objects.md § Spending bar) | L | M |
| TD-32 | Bar | Hold, right click, drag to reorder | None | None | Nothing | **no**: opening it shows the actions; the order is Plan's | – | – |
| TD-33 | No line yet | Add one | `home-screen.tsx:400-416` | `HomeContent.tsx:158,236-247` | *Ajouter une ligne* | **there** | – | – |
| TD-34 | *Rattraper* sheet | Press a line; retry an error; no line with room | `cover-sheet.tsx:42-97` | `MoveSheet.tsx:112-175` | Takes it, with *Annuler*; a note when none | **there** | – | – |

## Home: À venir, Comptes, pots

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-35 | Ticket | Press; *Valider*, *Modifier*, *Pas ce mois-ci* | `home-screen.tsx:252-259`, `sheet-rows.tsx:239-275` | `HomeScreen.tsx:370-377,407` | Its sheet | **there**: automatic ones have no *Valider* (`tickets.ts:145`) | – | – |
| TD-36 | *Voir les mois à venir*, *Toutes les poches*, a pot | Press | `home-screen.tsx:434,460-461` (links) | `HomeScreen.tsx:409-411` | À venir, Comptes, the pot | **there** | – | – |
| TD-37 | Skipped payment, later on | Bring it back once the snackbar is gone | Remove the month's amount in the line editor | Same, `LineEditorScreen.tsx:560-580` | *Montant de décembre retiré* | **there** | – | – |
| TD-38 | Path, card | Press; *Voir les opérations* | `home-screen.tsx:446-452`, `sheet-rows.tsx:229-233` | `HomeContent.tsx:178-184`, `SheetRows.tsx:358-365` | The account's sheet, then its operations | **there** | – | – |
| TD-39 | A payment in the account's sheet | Press *Électricité* to validate, edit or skip it | Text, `sheet-rows.tsx:216-223` | Text, `SheetRows.tsx:346` | The payment's sheet | **build**: the same payment is pressable as a ticket. The row has an `id` (`account-objects.ts:319-320`) to map to a due item | M | M |
| TD-40 | Account's sheet | *Corriger le solde* when today's figure is wrong | Only *Voir les opérations*, `sheet-rows.tsx:229-233` | Same, `SheetRows.tsx:358-365` | Correct it, or go to the account | **owner**: the locked sheet has one button; Comptes has the action | M | S |
| TD-41 | Path | Drag along it to read a day | One button | One button | Nothing | **rejected**: pocket-objects.md § Account path, the day reader is Comptes' only | – | – |
| TD-42 | Section titles (*Comptes*, *À venir*) | Press | Text | Text, `HomeContent.tsx:217-222` | Nothing | **rejected**: “What can be pressed is exactly what is drawn” (prototypes/README.md) | – | – |

## Home: other months and states

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-43 | Before setup, loading failed | Next step | `home-route.tsx`; failed: `home-skeleton.tsx:41-55`, `home-route.tsx:31-32` | `HomeScreen.tsx:97-120`; failed: `StoreFailed`, `HomeScreen.tsx:97` | *Commencer*; *Réessayer* | **there** | – | – |
| TD-44 | Offline | Keep working | Banner on the other pages, header on Home, `offline-banner.tsx` | Header, `MonthHeading.tsx:268-278` | Saved here, sent later | **there** | – | – |
| TD-45 | Past open month | Close it | `home-screen.tsx:205-207` | `HomeScreen.tsx:332-334` | *Clôturer* | **there** | – | – |
| TD-46 | Address of a month, Back and Forward | Reload, bookmark | `homeHref`, `home-screen.tsx:354`; an open sheet goes with its month, `:156-165` | Not relevant | Same month | **there** | – | – |
| TD-47 | Page | Swipe sideways to change month | None | None | Nothing | **rejected**: patterns.md § Moving, heading only | – | – |
| TD-48 | Page | Pull down | None | `HomeScreen.tsx:416` | Syncs | **there** on Android; rejected on web (patterns.md:412) | – | – |

## Shell: headers and sync

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-49 | Month name | Press; swipe | `month-heading.tsx:144-173` | `MonthHeading.tsx:91-121` | List; next or previous month | **there** | – | – |
| TD-50 | Dates under the month name | Press or swipe them | Outside the button, `month-heading.tsx:190-204` | Inside it, `MonthHeading.tsx:119-160` | Same as the name | **build**: the two read as one block. Outside on purpose for the spoken name (WCAG 2.5.3), so extend the pressable area, not the label | M | S |
| TD-51 | Month keys | Press; open in a new tab | Links, `month-capsule.tsx:91-102` | `Headers.tsx:167-173` | Month before, after; off at the ends | **there** | – | – |
| TD-52 | Month list | Arrows, Home, End, letters, Enter, Escape | `month-list.tsx:86-146` | `MonthListSheet.tsx:122-146` | Picks a month; *Revenir à ce mois-ci* | **there** | – | – |
| TD-53 | *Revenir à décembre* | Press | `back-to-now.tsx:30-75` | `BottomChrome.tsx:128-137` | Current month | **there** | – | – |
| TD-54 | *2 en attente*, *3 non envoyées*, *Synchronisation* | Press to see what waits and retry | Text everywhere: `month-heading.tsx:194-204`, `title-header.tsx:35-37`, `navigation-shell.tsx:281-292,395-401`; no such sheet on web | *Pas encore envoyées* with *Réessayer*, `MonthHeading.tsx:268-278`, `HomeSheets.tsx:159-160` | The same sheet | **build**: patterns.md:462-464 say a tap opens it. A failed sync on web has no retry here. Offline with nothing waiting stays text | H | M |
| TD-55 | Settings icon | Press | `home-screen.tsx:357-362`, sidebar from 600 | `HomeScreen.tsx:494-502` | *Réglages* | **there** | – | – |

## Shell: dock, sidebar, rail

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-56 | Active tab in the dock | Press | `dock.tsx:233-248` | `BottomChrome.tsx:119`, `Screen.tsx:208-220` | Top, then current month | **there** | – | – |
| TD-57 | Active item in the sidebar or the rail | Press | Plain link, no reselect, `navigation-shell.tsx:318-353,414-463` | Not relevant | Same as the dock: top first, then now | **build**: today it goes to the bare address, so Activité and Plan lose month and filters at once. `reselectAction` exists (`bars-logic.ts:58-74`) | M | S |
| TD-58 | Destinations | Middle click, new tab; badge | Links, `navigation-shell.tsx:305-353`, `dock.tsx:251,269` | Badge | New tab; transfers counted | **there** | – | – |
| TD-59 | *Pocket* wordmark | Press to go to Accueil | Text, `navigation-shell.tsx:244-247` | None drawn | Accueil | **build**: every site does it; look unchanged | L | S |
| TD-60 | Hidden sidebar | Still hidden after a reload | `useState(false)`, `navigation-shell.tsx:80` | Not relevant | Remembered in this browser | **build**: the choice is lost at each load | L | S |
| TD-61 | System back | Back from a tab, a sheet, a pushed screen | Browser Back | Tabs and root stack, `(tabs)/_layout.tsx`, `_layout.tsx` | One step back | **native** | – | – |

## Shell: + button and *Tester un achat*

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-62 | + | Press; hold; hover; arrow up; Escape; Back; outside | `add-button-second.tsx:77-236` | `AddButtonSecond.tsx:107-235` | Add; *Revenu*, *Virement*, *Tester un achat* | **there** | – | – |
| TD-63 | + | Right click | Browser's menu, `add-button-second.tsx:203-206` | Not relevant | Open in a new tab | **native**: left on purpose | – | – |
| TD-64 | *Revenu*, *Virement* pills | Middle click | Buttons, `add-button-second.tsx:246-263` | Not relevant | New tab | **no**: + itself is a link; the pills are a shortcut | – | – |
| TD-65 | *Tester un achat* | Type, choose when, *Ajouter au plan*, *C’est déjà acheté* | `purchase-test.tsx:120-160` | `PurchaseSheet.tsx:90-126` | Form filled in; logged with *Annuler* | **there** | – | – |
| TD-66 | *Tester un achat*, amount | Enter | Nothing: no form, `purchase-sheet.tsx:60,120-138` | Own keypad, no Enter | *Ajouter au plan* | **build**: Enter works in *Montant de la facture* (`bill-sheet.tsx:95-101`) | M | S |
| TD-67 | *Tester un achat* | Close with an amount typed | Closes, `sheet.tsx:31-39` | Closes, `dirty={false}`, `PurchaseSheet.tsx:131` | Closes | **rejected**: home.md:177, “Nothing is kept until one of the two is pressed” | – | – |
| TD-68 | Amount in a sheet | Paste `1 234,56 €`, type `.` | `amount.ts:96-126` | Own keypad | Read as French money | **there** | – | – |
| TD-69 | Amount in a sheet, real keyboard | Type `12+3,50` | `+` is refused in silence, `amount.ts:112-123` | No key | 15,50 € | **build** on web, once for every amount field: Add's area owns the field | M | M |
| TD-70 | Pocket's keypad | A + key | None, `sheet-keypad.tsx` | None, `SheetKeypad.tsx` | A sum | rejected: by the owner on 23 December. a new key changes the locked keypad | M | M |

## Shell: snackbars, sheets, leave guard

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-71 | Snackbar | Read, undo, Tab to it | 8 s or 4 s, held on hover and focus, `snackbar-queue.ts:11-28`, `snackbar.tsx:58-85,110-129` | 8 s or 4 s, no limit under TalkBack, `SnackbarHost.tsx:210-229` | One at a time | **there** | – | – |
| TD-72 | Snackbar | Swipe it away | None | None, `SnackbarHost.tsx:28-29` | Goes | **native**: Expo UI has no swipe; it leaves by itself | – | – |
| TD-73 | Sheet | Outside, Escape, *Fermer*, drag, Back | `sheet.tsx:31-57`, `dialog.tsx:157-193` | `InfoSheet.tsx:83-117` | Closes, focus goes back | **there** | – | – |
| TD-74 | Sheet at the bottom of a phone browser | Drag down | None; the month list draws a handle that does nothing, `month-list.tsx:115-120` | Works | Closes | **build** for the month list, which shows a handle; the object sheets draw none | L | M |
| TD-75 | *Montant de la facture* | Press outside after typing | Closes, typed amount lost: no guard in `bill-sheet.tsx:40-170`, `sheet.tsx:31-39` | Asks, `ValidateSheet.tsx:92-95,125` | *Abandonner les modifications ?* | **build**: patterns.md § Leaving unsaved changes; `useDialogGuard` exists (`line-editor.tsx:369`) | M | S |
| TD-76 | Forms opened from *Tester un achat* | Escape, outside | Ask, `line-editor.tsx:331,369`, `instalment-dialog.tsx:126-128` | Plan's own screens | Asks | **there** | – | – |
| TD-77 | Unsaved form | Links, Back, reload, month list, + | `leave-guard.tsx:51-204` | Each form's own | Asks once | **there** | – | – |

## Settled once for the whole app

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| TD-78 | Any page, web | App-wide keyboard shortcuts | None | Not relevant | None | **rejected**: Never, 03-features.md:194 | – | – |
| TD-79 | Any list | Edit many, merge two lines, hide amounts, calendar view, home-screen widget | None | None | None | **rejected** for now: Later, 03-features.md and the brief | – | – |
| TD-80 | Any operation | Receipt photo, location, pending, currency, custom report, AI, bank sync, sharing, splitting costs, future date, action in a notification | None | None | None | **rejected**: Never, or not in v1 (03-features.md, the brief) | – | – |

## Top gaps

Paths: web under `apps/web/src/ui/`, Android under `apps/mobile/src/ui/`, shared under `packages/shared/src/`. "None" under look means the resting screen stays as locked.

| Rank | Row | Web files | Android files | Shared command or view | Resting look |
|---|---|---|---|---|---|
| 1 | TD-26 press an expense in *Hors plan* | `objects/spending-bar.tsx`, `home/home-screen.tsx` | `objects/SpendingBar.tsx`, `home/HomeContent.tsx`, `home/HomeScreen.tsx` | None to write; the row has its `id` | None at rest; the opened rows become pressable |
| 2 | TD-54 and TD-10 *Pas encore envoyées* on web | New sheet, `bars/month-heading.tsx`, `bars/title-header.tsx`, `system/navigation-shell.tsx`, `home/home-device.ts` | None | `syncNow` (web store); the words are in Android's `sync/relay-status.ts` and would move to shared | None for the segment; the slip would be new on web |
| 3 | TD-06 change a transfer's amount | `home/home-sheets.tsx`, `home/use-home-writes.ts`, Comptes' slip | `home/HomeSheets.tsx`, `home/HomeScreen.tsx`, `home/store-writes.ts` | `transfer.update` (exists, `commands/transfers.ts:179`); a choice in `ui/objects/slips.ts` | One more choice in the slip's detail |
| 4 | TD-05 rows of *À faire* open their detail | `home/home-sheets.tsx` | `home/HomeSheets.tsx` | None | None |
| 5 | TD-27 *Opérations* on *Hors plan* | `objects/spending-bar.tsx`, `home/home-screen.tsx` | `objects/SpendingBar.tsx`, `home/HomeScreen.tsx` | An `actions` list on `UnplannedBarView`, `ui/objects/spending-bars.ts` | One button in the opened bar |
| 6 | TD-75 guard on *Montant de la facture* | `home/bill-sheet.tsx`, `objects/sheet.tsx` | None | None | None |
| 7 | TD-21 and TD-22 press what is inside *D’où vient ton reste* | `objects/sheet-rows.tsx`, `home/home-sheets.tsx` | `objects/SheetRows.tsx`, `home/HomeScreen.tsx` (for TD-22) | A transaction id on `RestDetail`, `ui/home-forecast.ts` (for TD-22) | None |
| 8 | TD-57 press the active item in the sidebar or rail | `system/navigation-shell.tsx` | None | None | None |
| 9 | TD-15 *Modifié après clôture* opens the changes | `objects/figure.tsx`, `home/home-screen.tsx` | `objects/FigureButton.tsx`, `home/HomeScreen.tsx` | A flag on the sentence in `ui/objects/figure.ts` | None if it stays plain text; a link style would need the owner |
| 10 | TD-39 press a payment in the account's sheet | `objects/sheet-rows.tsx`, `home/home-sheets.tsx` | `objects/SheetRows.tsx`, `home/HomeSheets.tsx` | The due item's line and month on `AccountSheetRow`, `ui/objects/account-objects.ts` | None |
| 11 | TD-50 dates under the month on web | `bars/month-heading.tsx` | None | None | None |
| 12 | TD-66 Enter in *Tester un achat* | `objects/purchase-sheet.tsx` | None | None | None |
| 13 | TD-69 a sum in an amount field | `add/amount.ts`, `objects/amount-entry.tsx` | None | Better as a shared money helper | None |
| 14 | TD-07, TD-59, TD-60, TD-74 | `home/home-screen.tsx`, `system/navigation-shell.tsx`, `pocket/month-list.tsx` | `home/HomeScreen.tsx` (TD-07) | None | None |

## Bugs found on the way

All read in the code; none was reproduced in a running app.

1. **Undo out of reach in *À faire*.** *C’est fait* on a transfer keeps the list open while other things wait, and the snackbar with *Annuler* is behind it for its 8 s. Web: the snackbar is a plain fixed element (`system/snackbar.tsx:63-83`) and the sheet is a `showModal()` dialog (`system/dialog.tsx:166`), so the page behind is inert. Android: the row acts in place (`home/HomeSheets.tsx:196-223`) in a Compose `ModalBottomSheet` (`system/InfoSheet.tsx:83`), while the snackbar is drawn in the app's root (`system/snackbar/SnackbarHost.tsx:314-327`). To reproduce: four slips or more with a transfer, *et 2 autres*, *C’est fait*, then try *Annuler* without closing the list.
2. **Android, *Modifier* can open the line on the wrong month.** Home passes only the line's id (`home/HomeScreen.tsx:287-288,364,375`), and the editor takes the month Activité and Plan share (`plan/LineEditorScreen.tsx:237-242`). Web passes the payment's month (`home/home-screen.tsx:255,267`). To reproduce: put Plan on January, go to Accueil (December), press a ticket, *Modifier*: a change for one month only would go to January.
3. **Android, a transfer's detail drops where the money goes.** `text ?? slip.detail` (`home/HomeSheets.tsx:177`) shows the reason and the date, not *de la poche Voyage*. Web shows both (`objects/slip-stack.tsx:455-462`). patterns.md § Where pending transfers live says the detail tells where it goes.

## Not checked

- Nothing was run: no browser, emulator, phone, test or build. Every "today" is from reading the code on `d81cee0d` plus the brief's commit.
- What Next does with the scroll when the active sidebar item's address is already open.
- Android after a rotation or after the system kills the app with a sheet open: sheets and the picked month are plain component state (`home/HomeScreen.tsx:265-272`), so I expect a kill to lose them.
- Whether Compose really covers the snackbar on a device (bug 1), and predictive back on the sheets.
- Android `objects/Ticket.tsx`, `Pocket.tsx`, `FilledPocket.tsx`, `PocketAccountRows.tsx` and `FigureButton.tsx`: known from how Home uses them, not read whole.
- What each target screen offers once opened (Add, Activité, Plan, Comptes, À venir, the close): other areas.
- The prototypes README after its Rapports section.

Motion: no Pocket UI changes.
