# Inventory: Comptes (AC)

Read on 23 December 2026, branch `actions-round` (c8c7cebf). Paths are short:

- web `scr` = `apps/web/src/ui/accounts/comptes-screen.tsx`, `sec` = `comptes-sections.tsx`, `poc` = `comptes-pocket.tsx`, `det` = `comptes-detail.tsx`, `dlg` = `dialogs.tsx`, `sh` = `account-sheet.tsx`, `rdr` = `account-day-reader.tsx`
- Android `List` = `apps/mobile/src/ui/accounts/ComptesList.tsx`, `Poc` = `ComptesPocket.tsx`, `Sav` = `ComptesSavings.tsx`, `Debt` = `ComptesDebts.tsx`, `Det` = `ComptesDetail.tsx`, `Rows` = `DatedRows.tsx`, `Pot` = `PotEditor.tsx`, `Sh` = `BalanceSheet.tsx`, `Form` = `AccountForms.tsx`, `Arch` = `ArchivedScreen.tsx`
- shared `sheets` = `packages/shared/src/ui/comptes/sheets.ts`

One doc line matters everywhere: `docs/design/screens/accounts.md` § Interactions says _Anything · Long press · Nothing_. It was written with the lock of 16 December. The owner's words of 23 December, the Plan lines' hold and right-click menus and [composition](../../../docs/design/12-composition.md) ("something more specific can sit behind a hold … if it is also reachable without the gesture") go the other way. The hold rows below are `build`; that doc line must change with them.

## Comptes: the list

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-01 | Transfer slip | Press _C’est fait_, press its text, bring one forward, _et 2 autres_, retry | poc:104-111, 186-203 | Poc:84-105, 147, 157 | As is, with undo | there | H | – |
| AC-02 | Transfer slip | _Ignorer_ | In its sheet, sh:355 | In its sheet Sh:261; TalkBack action | As is, with undo | there | M | – |
| AC-03 | Transfer slip | Change the amount: 150 € moved, not 180 € | No field: `PendingDetail` sh:377-399 | No field: `PendingDetails` Sh:438 | Correct the amount, then _C’est fait_ | **build**: patterns § Where pending transfers live says it "can be edited (amount)"; `transfer.update` exists and no screen calls it | H | M |
| AC-04 | Transfer slip's sheet | Press the expense's name (_Billets de train_) to see it | Text, sh:384-396 | Text, Sh:449-483 | Opens the operation | **build**: the operation links to the slip, the slip doesn't link back | L | S |
| AC-05 | Transfer slip | Swipe to ignore | No | No | – | rejected: `accounts.swipe.swipe-a-pending-transfer-to-ignore-it` retired, Comptes spec § Motion | – | – |
| AC-06 | Below-zero slip | _Virer_, _Voir_, press the text | poc:104-111 | Poc:84-105 | Sheet filled in, or the account | there | H | – |
| AC-07 | Below-zero slip | Put it off | No | No | – | rejected: "It never says _Plus tard_", Comptes spec § 5 | – | – |
| AC-08 | Main account's name, balance | Press; open in a new tab | Link, rdr:200 | Poc:115 | Its page | there | H | – |
| AC-09 | Chart | Drag, tap to keep a day, hover, arrows, Page, Home, End, Escape, press outside | rdr:116-165, 232-242, 331 | `AccountDayReader.tsx`:71-200 | As is | there | H | – |
| AC-10 | Chart, a day kept | Press the movements read to open them | Text in the same reader, rdr | Text | That day in Activité | no: the readout is one line over two movements; _Passé_ opens each | L | – |
| AC-11 | Other everyday accounts | Press; new tab | poc:157-167 | Poc:117-120 | Its page | there | H | – |
| AC-12 | _1 665,85 € en tout_, totals of _Épargne_ and _Prêts_ | Press to see what is behind | Text, poc:170-179, sec:49-71 | Text, Poc:143, `ComptesSections.tsx`:78 | – | no: the rows it adds are right there, and it isn't drawn as pressable | L | – |
| AC-13 | _Épargne_ heading, savings row, pot | Press; new tab | sec:73-104, 178-203 | `ComptesSections.tsx`:89, Sav:114, 184 | Its page | there | H | – |
| AC-14 | Dashed pocket | Press to create a pot, account made first if none | sec:107-123, dlg:499-560 | Sav:41, Form:517 | As is | there | H | – |
| AC-15 | _sans poche_, _Répartir_ | Put all or a part in a pot | sec:204-222, sh:346 | Sav:250-278 | As is, with undo | there | H | – |
| AC-16 | _Les poches dépassent le solde de 20 €_ | Fix it | Text only, sec:205-212; no way back to _sans poche_ (AC-40) | Text only, Sav:269 | Take the excess out of a pot | no button: rejected (Comptes spec § 7). The way out is AC-40 | M | – |
| AC-17 | Pots | Drag loose money onto a pot | No | No | – | no: _Répartir_ does it in two presses | L | – |
| AC-18 | Account, pot, loan | Hold (Android), right click (web) | Browser's menu, no `onContextMenu` in `ui/accounts` | Nothing, no `onLongPress` on any row | Its own page's menu: _Corriger le solde_, _Virement_, _Payer avec cette poche_, _Modifier_, _Archiver_… | **build**: Plan's lines have both (`plan-screen.tsx`:522, `PlanBoard.tsx`:310). A loan's menu is only inside the open bar | H | M |
| AC-19 | Accounts, pots | Change their order | No. `sortOrder` is only set at creation | No | _Monter_, _Descendre_ in the hold menu | **build**: groups and lines have it (`use-plan-actions.ts`:170, 381; `GroupOrderScreen.tsx`); `account.patch` and `pot.patch` take `sortOrder`. The order also drives Home's rows and every picker | M | M |
| AC-20 | Accounts, pots | Drag to reorder in the list | No | No | – | owner: a drag handle changes the locked list | L | L |
| AC-21 | _Ajouter_ | An account (type first), a pot, a loan | scr:166-174 | List:150-160 | As is | there | H | – |
| AC-22 | _Comptes archivés_ | Press | scr:223 | List:245 | The list | there | M | – |
| AC-23 | The page | Pull to refresh | – | **Missing**: no `Refreshable` in `ComptesList`; Home, Activité, Plan, À venir and Rapports have it | Syncs | **build**: system-components § Pull to refresh names Comptes | M | S |
| AC-24 | The page | Press the active tab to go to the top | `apps/web/src/ui/bars/dock.tsx`:244 | `Screen.tsx`:208-218 | As is | there | L | – |
| AC-25 | The page | Other chart than the main account's | No | No | – | owner: a chart on every account page changes the locked page | M | M |
| AC-26 | Loading, store failed, offline, no account | Next step offered | `accounts-skeleton.tsx`, poc:153 | List:251, Poc:128 | As is | there | M | – |

## Loans and split purchases

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-27 | Bar | Open, close, only one at a time, Back closes it | scr:76, 202 | List:130, `useComptesRequest.ts`:82 | As is | there | H | – |
| AC-28 | Open loan | _Corriger le reste_, _Paiements_, _Les mois à venir_, _Modifier la mensualité_, _Modifier_, _Supprimer_ (archives, with undo) | sec:285-351 | Debt:63-147 | As is | there | H | – |
| AC-29 | _Et si tu payais chaque mois_ | Keep the 266 € just tried | Nothing to press after a try, sec:229-278 | Same, Debt:152-219 | _Modifier la mensualité_ filled with 266 €, or _Garder 266 €_ as on a pot | owner: the spec says the try "changes nothing" (§ 8), and _Garder_ would write the plan. Advised: yes, shown only once a try is chosen, so the resting look stays | H | M |
| AC-30 | _Et si…_ | Try an amount of one's own | Three fixed choices | Same | – | owner: changes the locked panel | L | M |
| AC-31 | Loan with no monthly payment | Add the payment later | Impossible: `editPayment` only with a line (`debt.ts`:29-41), the form asks for _Mensualité_ only when creating (dlg:432), and a new line can't be tied to a loan (`line-form.ts`:114) | Same (Form:410) | _Ajouter la mensualité_ in its menu | **build**: _Mensualité_ is optional when the loan is made, so skipping it is a dead end: no end date, no bar level, no try, and payments never lower what is left | H | M |
| AC-32 | Loan | One early repayment (500 € at once) | Only _Corriger le reste_; transfers refuse a loan (`comptes-transfer.ts`:52) | Same | An expense on the loan's line lowers it | there, through Add on its line (`loanRemaining`, `balances.ts`:115). Nothing says so | M | – |
| AC-33 | End date | Press _mars 2028_ to change it | Text; _Modifier la mensualité_ has _Jusqu’à_ | Same | – | no: one press away in its menu | L | – |
| AC-34 | Split purchase | See its payments | Only _Voir la ligne_, `debt.ts`:31 | Same | _Paiements_, as a loan | **build**: same bar, one action less | L | S |
| AC-35 | Open loan | Reload or share the address | In-place opening keeps `/accounts`; `/accounts/loans/[id]` works | Link lands open | – | native: the spec opens it in place | L | – |

## An account's page

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-36 | Balance | Press it to correct it | Text, det:176-189 | Text, `AccountBalance.tsx`:134 | _Solde à ta banque_ | **build**: the page's one figure, and the same outcome as the button under it. Resting look unchanged | M | S |
| AC-37 | Balance | Copy it | Text can be selected | No | _Copier le solde_ in the menu | **build**, small: used while comparing with the bank. No clipboard use in either app yet | L | S |
| AC-38 | _Corriger le solde_ | Type, sign, _C’est le bon_, undo | det:190-196, sh | Det:337, Sh | As is | there | H | – |
| AC-39 | _Virement_ | Send money from this account | det:197-201 | Det:344 | As is, with undo | there | H | – |
| AC-40 | _Virement_ | Put money into savings, or back to _sans poche_ | **Refused by the picker** when nothing is loose: `transferPlaces` (`sheets`:122) lists a savings account only if `loose > 0` | Same | A savings account can always be chosen as _Vers_ | **build**: the command allows it, only the picker hides it. See bug 1 | H | S |
| AC-41 | _Virement_ | On a savings account whose money is all in pots | No button: `transferStart` returns null (`sheets`:137-150) | Same, Det:150 | Starts from its first pot, or towards it | **build**, with AC-40 | H | S |
| AC-42 | _Virement_ | Bring money **to** this account | Change both pickers by hand; halfway it says _Choisis deux endroits différents_ | Same | Two ways to start: from it, towards it | **build**: see AC-55 | H | S |
| AC-43 | _Virement_ on a meal voucher card | Move money | No button | No button | – | no: `comptes-transfer.ts`:52 refuses it; vouchers can't be moved | – | – |
| AC-44 | Transfer sheet | Say it was made yesterday | Always today (`comptes-transfer.ts`:119) | Same | A date | owner: a row in the locked sheet. Add's _Virement_ has the date, and the operation can be edited after | M | S |
| AC-45 | The account | Add an expense or income on it | Sidebar's Add opens on the default account | **No Add at all**: a pushed page has no dock (`Screen.tsx`:104) | _Ajouter une dépense_, _Ajouter un revenu_ in the menu, this account chosen | **build**: `?from=` is read for a transfer only on web (`add/draft.ts`:167) and Android (`add/draft.ts`:182) | H | M |
| AC-46 | _D’ici au 4 janvier_ rows | Press _Électricité_ to open, validate or change it | Not pressable, det:244-248 | Not pressable, Rows:171-179 | Its line in Plan | owner: rejected on 16 December ("Planned rows aren't pressable", Comptes spec § 11; accounts.md "Its rows aren't buttons"). It is the most natural press on the page; worth asking again | H | S |
| AC-47 | _Passé_ rows | Open the operation; new tab on web | det:96-101 | Rows:199 | As is | there | H | – |
| AC-48 | _Passé_ rows | Swipe to delete, Delete key | No, a plain link | No, `DetailRow` has no swipe | As Activité's rows, with undo | **build**: Activité has `SwipeRow` and the Delete key (`transaction-row.tsx`:93) | M | M |
| AC-49 | _Passé_ rows | Hold or right click: _Refaire aujourd’hui_, _Supprimer_ | No | No | The operation's own menu | **build** once Activité's rows get theirs; one menu for both | M | M |
| AC-50 | _Voir tout_ | All its operations, search in them | det:134 | Rows:201-208, `HistoryScreen.tsx` | As is | there | H | – |
| AC-51 | Menu | _Visible à l’accueil_, _Modifier_, _Archiver_, with undo | det:503-546 | Det:149-184 | As is | there | H | – |
| AC-52 | _Dans ce compte_ | Create a pot from here | Section hidden with no pot (det:203), nothing in the menu | _Créer une poche_ with no pot only (Det:371) | _Créer une poche_ on both, in the menu too | **build**: gap between the two apps | M | S |
| AC-53 | Default account | Make it the default | In _Modifier_ (dlg:477) and Réglages | In _Modifier_ (Form:462) and Réglages | As is | there | M | – |

## A pot's page

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-54 | Amount per month | − +, _Viser_, _Garder_, _Annuler_, undo, Android Back cancels | det:292-440 | Pot:145-310, Det:128 | As is | there | H | – |
| AC-55 | The pot | Put money in | Only _Virement_, which starts **from** the pot to the main account (`sheets`:137-168): both pickers to change | Same, Det:165 | _Mettre de l’argent_ and _Reprendre de l’argent_ in the menu, each filled the right way round | **build**: the first thing people do with a pot | H | S |
| AC-56 | The pot | Take money out, move to another pot | _Virement_, det:487-492 | Det:165 | As is | there, once AC-55 names it | H | – |
| AC-57 | Amount per month | Press _200 €_ and type 215 € | Text, det:376-377; steps of 10 € only | Text, Pot:221 | A keypad, then the same _Garder_ | **build**: only the plan's editor takes an exact amount today | M | M |
| AC-58 | − and + | Hold to go faster | One step per press, det:254-290 | Same, Pot:112-143 | Repeats | **build**, with Plan's stepper: 200 € to 400 € is 20 presses | L | S |
| AC-59 | _dont 180 € à reprendre_ | Press it to do the transfer | Text, det:361 | Text, Pot:194 | _Voir le virement à faire_ in the menu | **build**: the words exist (`ACCOUNTS_COPY.viewPending`), the link too (`transferHref`, `openPendingTransfers`) | M | S |
| AC-60 | Pot's drawing, name, goal | Press to edit | No | No | – | no: _Modifier_ is in the menu, and none is drawn as pressable | L | – |
| AC-61 | _Payer avec cette poche_ | Spend from it; empty says why | det:462-467 | Pot:308-316 | As is | there | H | – |
| AC-62 | No line, several lines | _Mettre de côté_, open a line | det:441-446 | Pot:232-252 | As is | there | M | – |
| AC-63 | Its operations | Open; delete by swipe | Open only | Open only | As AC-48, AC-49 | **build**, the same rows as an account's page (AC-48, AC-49) | M | – |
| AC-64 | The pot | Rename, icon, goal, month | dlg:567 | Form:556 | As is | there | H | – |
| AC-65 | The pot | Move it to another savings account | Not in the form when editing | Same | – | owner: `pot.patch` leaves `accountId` out on purpose (`domain/pots.ts`:49); past transfers would name the wrong account | L | L |
| AC-66 | Unkept amount | Leave the page | Lost with no question on web (`PotBody` state, det:298) | Back cancels it first, a second Back leaves | – | no: one figure, seen as unsaved, quick to redo | L | – |

## Sheets and forms

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-67 | Balance, transfer, _Répartir_ sheets | Escape or × after typing | **Closes and loses it**: sh:272-276 closes, and no `useDialogGuard` | Asks, Sh:164, 183-188 | _Abandonner les modifications ?_ | **build**: patterns § Leaving unsaved changes, and the forms do it (dlg:95) | M | S |
| AC-68 | Same sheets | Enter saves, Escape closes, paste _1 482,35 €_ | sh:290-296, `parseMoney` | Keypad only | As is | there | H | – |
| AC-69 | Same sheets and forms | Type `1200+45,30` | Refused, `money.ts`:102 | No + key | The sum | **build** in the shared parser for every web field; Android's keypad key is Add's question | M | M |
| AC-70 | Keypad's erase | Hold to clear | No, sh:532-575 (web's other keypad does, `sheet-keypad.tsx`:87) | `AccountSheetKeys.tsx`:148 | Clears | **build** | L | S |
| AC-71 | Transfer sheet | Swap _De_ and _Vers_ | No | No | A swap button | owner: adds a control to the locked sheet. AC-55 covers most of the need | M | S |
| AC-72 | Forms | Leave guard, retry, error on the field | dlg:78-108 | Form:79-164 | As is | there | H | – |
| AC-73 | Edit an account | Change its type (made _Compte courant_, was _Livret_) | No _Type_ when editing, dlg:386-388 | No, Form:225 | _Type_ in the form, refused with the reason when it can't | **build**: `account.patch` takes `kind` and has its messages (`accounts.ts`:88-110). Today the only way out is a new account | M | S |
| AC-74 | Save an edit | Undo it | Closes with no snackbar, dlg:325-360 | Same, Form:345-400 | _Compte modifié_ with _Annuler_ | **build**: every other change here has one. Not for _Début du mois_ (AC-75) | M | M |
| AC-75 | _Début du mois_ | Undo it | No | No | – | rejected: accounts.md § Account form, "No _Annuler_ afterwards" | – | – |
| AC-76 | Create an account, pot or loan | See that it worked, go to it | Closes on the list, silent | Same | A snackbar with _Annuler_ | **build**, with AC-74 and AC-78 (undo needs a delete) | M | S |
| AC-77 | _Compte par défaut_, locked on | Understand why | Disabled, no reason, dlg:477-485 | Says why, Form:466 | The same sentence | **build**: `ACCOUNTS_COPY.defaultAccountReason` exists | L | S |
| AC-78 | An account or pot made by mistake | Delete it | Only _Archiver_ | Only _Archiver_ | _Supprimer_: an account with no operation; an empty pot, else _Vide la poche d’abord._ | **build**: decided in patterns § Confirmations and 09-content l.473, 577 and 578, never built; there is no `account.delete` or `pot.delete`. New commands: check that an older install reads the deletion, as `group.delete` | M | M |

## Archived

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AC-79 | Archive an account or pot | Undo | scr:120-151, 284 | Det:282 | As is | there | H | – |
| AC-80 | _Désarchiver_ | Restore | dlg:785-824 | Arch:53-75 | As is | there | H | – |
| AC-81 | _Désarchiver_ | Know it worked, undo it | Silent | Silent | A snackbar with _Annuler_ | **build**: same rule as AC-74 | L | S |
| AC-82 | Archived pot of an archived account | Restore it | No button (dlg:802-814) | Restores both, `archived-model.ts`:60 | Restores both | **build**: gap between the two apps | L | S |
| AC-83 | Archived account | Open it, see its operations | Not pressable; its address says _Ce compte n’existe plus_ | Same | _Ses opérations_, to Activité on it | **build**: the page stays read only (accounts.md § States); the history has no way in from here | M | S |
| AC-84 | Archived account | Edit or correct it | No | No | – | rejected: "read only", accounts.md § States | – | – |

## Ruled out for the whole app

Each is `rejected`, listed once and not counted in the tables:

- Keyboard shortcuts across the web app: Never (03-features). A widget's own keys are fine.
- Later (03-features): editing many at once, merging lines, a home screen widget, hiding amounts, a calendar, a net worth total, a longer projected balance.
- Never (03-features): receipt photo, location, pending or cleared state, other currencies, custom reports, AI, bank sync, sharing the budget, splitting costs with people, a debt payoff planner.
- Swiping the page to change month; a row's swipe other than delete (patterns § Moving).
- Operations dated in the future; actions inside a notification in v1; red, guilt, or explanations that stay on the screen.
- The star on account rows: retired on 16 December, now _Visible à l’accueil_.

## Top gaps

1. **Money into savings and pots** (AC-40, 41, 42, 55). Shared: `transferPlaces` and `transferStart` in `packages/shared/src/ui/comptes/sheets.ts` (always list the savings account as _Vers_; a start "towards"). Web `comptes-detail.tsx`, `account-sheet-model.ts`; Android `ComptesDetail.tsx`, `account-sheet-model.ts`. Command: `transaction.upsert`, no change. Resting look: none (menu items).
2. **Hold and right click on accounts, pots and loans** (AC-18), with _Monter_ and _Descendre_ (AC-19). Web `comptes-sections.tsx`, `comptes-pocket.tsx`, `objects/` account rows, `Menu contextOnly`; Android `ComptesSavings.tsx`, `ComptesPocket.tsx`, `RepaymentBar.tsx`, `OverflowMenu`. Build the items once in shared, for the page's menu and the hold. Commands: `account.patch`, `pot.patch` (`sortOrder`). Resting look: none. Change accounts.md § Interactions.
3. **Add on this account** (AC-45). Web `add/draft.ts` (read `from` for every type), `comptes-detail.tsx`; Android `add/draft.ts`, `ComptesDetail.tsx`, `routes.ts`. Command: `transaction.upsert`. Resting look: none.
4. **A loan's payment added later** (AC-31). Shared `ui/comptes/debt.ts` (a menu item), a prefill like `savingsLinePrefill`; both line editors must accept `loanAccountId`. Command: `line.create`, already takes it. Resting look: none.
5. **A pending transfer's amount** (AC-03). Web `account-sheet.tsx`, Android `BalanceSheet.tsx`, shared `ui/comptes/slips.ts`. Command: `transfer.update`; its undo is a second `transfer.update`. Look: the slip's sheet gains a way to edit.
6. **Undo after an edit or a creation, and a real delete** (AC-74, 76, 78, 81). Web `dialogs.tsx`, `account-save.ts`; Android `AccountForms.tsx`, `ArchivedScreen.tsx`. Commands: `account.patch`, `pot.patch`, new `account.delete` and `pot.delete`. Resting look: none.
7. **Pull to refresh on Comptes** (AC-23). Android `ComptesList.tsx`, `Refreshable`.
8. **Leave guard on the web sheets** (AC-67). Web `account-sheet.tsx` with `useDialogGuard` and `DiscardDialog`.
9. **Past rows act like Activité's** (AC-48, 49). Web `comptes-detail.tsx`; Android `DatedRows.tsx` with `SwipeAction`. Command: `transaction.delete`, `transaction.restore`.
10. **Press the balance** (AC-36) and **type a pot's amount** (AC-57). Web `comptes-detail.tsx`; Android `ComptesDetail.tsx`, `PotEditor.tsx`. Commands: `account.correct`, `line.patch`.
11. **An account's type** (AC-73). Web `dialogs.tsx`, `account-save.ts`; Android `AccountForms.tsx`. Command: `account.patch`. Look: one more field in the edit form.
12. The rest: AC-83, 59, 52, 69, 37, 34, 58, 04, 70, 77, 82.

For the owner, best first: AC-46 (planned rows pressable), AC-29 (keep the payment tried), AC-44 (transfer date), AC-71, AC-25, AC-20, AC-65, AC-30.

## Bugs found on the way

1. **A savings account with nothing loose can't receive a transfer in Comptes.** `sheets`:122. Checked with the shared code on the example data: after _Répartir_ of all 203,32 €, _Livret A, sans poche_ leaves both pickers and its page loses _Virement_; a new savings account at 0 € is never listed either. The same transfer passes `transferPreview` (`ok: true`), so only the picker is wrong. Both apps.
2. **Archiving an account doesn't stop its automatic payments.** `commands/automatic.ts` checks that the account exists, not that it is archived (l. 176 on). Checked on the example data: _Compte courant_ archived on 10 December, `materializeAutomatic` at 20 December still writes three expenses on it (15,99 €, 13,49 €, 95 €). They land on an account no page shows. It also stays `defaultAccountId`; Add falls back to another account, lines without an account of their own don't. The archive dialog says nothing (`ui/comptes/archive.ts`, `detail: null`). Both apps.
3. **_Corriger le solde_ on a loan's adjustment is a dead end on web.** `apps/web/src/ui/activity/editor.tsx`:352 links to `/accounts/<loan id>`, and the page answers _Ce compte n’existe plus_. To see it: _Corriger le reste_ on a loan, open _Ajustement de solde_ in Activité, press _Corriger le solde_. Read in the code, and the shared read confirms the answer; not clicked.
4. **An archived account's address says _Ce compte n’existe plus_.** It exists. `ui/comptes/overview.ts`, `detail()` reads active accounts only. Both apps.
5. Doc and code disagree: patterns § Confirmations says an account is archived with a snackbar and no dialog, and "never confirm then also offer undo". Both apps ask, then offer _Annuler_.

## Not checked

- Nothing was run on a device or in a browser: this is a reading of the code, plus two throwaway scripts on the shared package for bugs 1 to 4 (the answers, not the screens). TalkBack, predictive back and focus after an archive were not tried.
- Whether a draft survives rotation or Android killing the app: forms keep it in component state only, and that is one question for the whole app.
- Activité's own row actions and Add's keypad: other areas. AC-49 and AC-69 depend on them.
- Réglages' _Compte par défaut_ when the default account is archived.
