# Ledger: Add, Activité, the operation, a line's history

Read on `c8c7cebf` (code of `d81cee0d`), 23 December. Source read only: no app was run, no test was run.
"Keel" was checked with `git diff HEAD...keel-round`.

Short paths used below:

- web: `add/` = `apps/web/src/ui/add/`, `act/` = `apps/web/src/ui/activity/`, `screen` = `apps/web/src/app/(app)/activity/activity-screen.tsx`
- Android: `m-add/` = `apps/mobile/src/ui/add/`, `m-act/` = `apps/mobile/src/ui/activity/`
- shared: `cmd/` = `packages/shared/src/commands/`

Counts, 92 rows: 34 build, 31 there, 16 rejected, 6 no, 3 keel, 2 owner, 0 native.

## 1. Add: the amount

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LG-01 | Amount | Type, then *Suivant* or Enter | `add/add-screen.tsx:749` | `m-add/AddScreen.tsx:576` | Moves on or saves | there | H | - |
| LG-02 | Amount | Type or paste a sum, `12+3,50` | Refused with no word, `add/amount.ts:96-125`, `add-screen.tsx:485` | Pasted sum refused with a haptic, `m-add/AddScreen.tsx:1080` | 15,50 € | build: typed or pasted on web, pasted on Android. Two receipts for one purchase is common | M | M |
| LG-03 | Keypad | A `+` key | None, `add/keypad.tsx` | None, `m-add/Keypad.tsx` | Adds amounts | rejected: by the owner on 23 December. a new key changes the locked keypad | M | M |
| LG-04 | Amount | Correct a digit in the middle | Caret jumps after grouping, `add/amount.ts` | Keypad has no caret | Caret stays in place | keel (`editedAmount`); Android `no`: a calculator display has no caret | M | - |
| LG-05 | Amount | Paste `€12`, `12 5`, several lines | `12 5` becomes 125, `add/amount.ts:97` | `parseMoney`, `m-add/AmountEntry.tsx:215` | Read right or refused | keel (`moneyDigits`, `preventJoinedAmounts`) | M | - |
| LG-06 | Amount | Paste something that is not an amount | Nothing happens, nothing is said, `add/add-screen.tsx:485-490` | Reject haptic only, `m-add/AddScreen.tsx:1081` | A short helper line, as for the maximum | build: Android only, Keel did web | L | S |
| LG-07 | Amount | Clear all at once | Hold ⌫, `add/keypad.tsx:101`; select all in the field | Hold ⌫, `m-add/Keypad.tsx:146` | Clears | there | M | - |
| LG-08 | Amount | Long press to paste | System menu | `m-add/AmountEntry.tsx:213` | Pastes | there | M | - |
| LG-09 | Amount | Copy it | System selection | Hold only pastes, `m-add/AmountEntry.tsx:213` | Copy | no: nothing to copy while typing it | L | - |
| LG-10 | Amount | Type with a hardware keyboard | Real field | No key handler anywhere in `m-add/` (the only one on Android is `accounts/AccountDayReader.tsx:138`) | Digits, comma, ⌫, Enter work | build: tablets, ChromeOS, a paired keyboard | L | M |
| LG-11 | Type switch | Change type before naming | `add/add-screen.tsx` step amount | `m-add/AddScreen.tsx` step 1 | Switches | there | H | - |
| LG-12 | Type switch | Change type on *C'était quoi ?* | Phone: go back; computer: same page | Go back | Switch there | no: Back keeps the amount (add.md:95), one tap | L | - |

## 2. Add: *C'était quoi ?* and the line

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LG-13 | Search | Type, arrows, Enter | `add/what-list.tsx:98-110` | Touch list, `m-add/WhatStep.tsx` | Picks and saves | there | H | - |
| LG-14 | Remembered name | Put it on another line this time (Carrefour, but clothes) | *Ligne…* only on *Créer*, `add/what-list.tsx:117,233`; *Créer* is hidden once the name is known, `add/what-rows.ts:363` | Same, `m-add/WhatStep.tsx:143`, `m-add/what-rows.ts:419-423` | *Ligne…* on that row, by hold or right click | build: today the only way is to save on the wrong line, then edit | H | M |
| LG-15 | Named row | Hold it | Emoji button, `add/what-list.tsx:243` | Emoji sheet, `m-add/WhatStep.tsx:203` | Emoji | there; LG-14 turns the hold into a small menu, *Ligne…* and *Émoji* | M | - |
| LG-16 | Bare line row | Hold it | None | None | Nothing | rejected: add.md:92 | L | - |
| LG-17 | Line sheet | Search for a line that does not exist | *Aucune ligne pour « … »*, no action, `add/line-picker.tsx:100-104` | Same, `m-add/sheets.tsx:596-606` | *Créer la ligne « … »*, then back to the operation | build: the amount is already typed; leaving for Plan loses it | H | M |
| LG-18 | Line sheet | Arrows and Enter | Not handled, `add/line-picker.tsx:61-66` | Touch | As in the list before it | build: patterns § Pickers asks for it | M | S |
| LG-19 | Line sheet | See which line is chosen now | No mark, `add/line-picker.tsx` | Marked, `m-add/sheets.tsx` (`selectedId`) | Current one checked and in view | build: patterns:599 | L | S |
| LG-20 | Unnamed | Save without a name | `add/what-list.tsx:118` | `m-add/what-rows.ts` | *Sans nom, hors plan* | there | H | - |
| LG-21 | Remembered name | Forget a wrong name | No way (memory is read from past operations) | Same | It goes away | no: fixing the operation's name fixes the memory | L | - |

## 3. Add: the options and leaving

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LG-22 | Account, date, note, refund, pot | Set them | `add/add-screen.tsx:993-1234` | `m-add/sheets.tsx`, `m-add/AddScreen.tsx:791` | Set | there | H | - |
| LG-23 | Tags | Type the start of an old tag | Suggestions stay the 5 recent ones, `add/tags-field.tsx:51-53` | 6 recent, unfiltered, `m-add/sheets.tsx:705-712` | Suggestions follow the typing, over all tags | build: else *vacances* and *Vacances 26* both appear | M | S |
| LG-24 | Tags | Backspace in an empty field | Nothing, `add/tags-field.tsx:107` | Chips are pressed | Removes the last tag | build (web) | L | S |
| LG-25 | Date | A future day | Not selectable | Same | - | rejected: patterns:1179 | M | - |
| LG-26 | Date | A day in a closed month | No note on Add | Same | Says where the difference goes | keel (`addClosedNote`, both apps) | M | - |
| LG-27 | *Compte pour* | The month before, from Add | Own, next, suggested, `add/draft.ts:528` | `m-add/draft.ts:438` | - | rejected on Add: patterns:227. See LG-58 for the editor | M | - |
| LG-28 | Transfer | Swap *De* and *Vers* | Two selects, `add/add-screen.tsx:830-886` | Two rows, `m-add/AddScreen.tsx:958-1002` | One press swaps them | owner: needs a visible button between two locked fields | M | S |
| LG-29 | Saved online | Undo | `add/add-screen.tsx:567` | `m-add/AddScreen.tsx:678` | *Annuler* | there | H | - |
| LG-30 | Saved offline | Undo | Notice without *Annuler*, `add/add-screen.tsx:562-563` | First notice without *Annuler*, `m-add/AddScreen.tsx:671` | The same notice with *Annuler* | build: the save is local, so the undo works offline | M | S |
| LG-31 | Later offline saves | See a message | Notice each time | Silent, `m-add/AddScreen.tsx:673` | - | rejected: patterns:233 | L | - |
| LG-32 | After saving | Add another at once | Press Add again | Same | - | rejected: patterns § After saving (no loop) | L | - |
| LG-33 | Leaving | Leave with an amount | Asks, `add/add-screen.tsx:331-340` | Asks, `m-add/draft.ts:711` | Asks once | there | H | - |
| LG-34 | Leaving | Leave with only a note or tags typed | Asks, `add/add-screen.tsx:338` | Lost without a question, `m-add/draft.ts:716-718` | Asks | build (Android): screen 1's Close and Back drop the text. add.md:95 only speaks of the amount; web already asks | L | S |
| LG-35 | Entry | From Home's line, a pot, an account, holding Add | `home/home-screen.tsx:279`, `accounts/comptes-detail.tsx:463`, `home/app-navigation.tsx:13` | `m-act/routes.ts:12`, `m-add/AddScreen.tsx:193-202` | Prefilled | there | H | - |
| LG-36 | Entry | Launcher shortcut, evening reminder | No web manifest | `apps/mobile/plugins/quick-add-shortcut.js:24`, `notifications/links.ts` | Opens Add | there on Android | M | - |
| LG-37 | Launcher | Shortcuts for *Revenu* and *Virement* | - | One shortcut only, `quick-add-shortcut.js:24-41` | The same choices as holding Add | build: the deep link must also take a type (`m-add/deep-link.ts`) | L | S |
| LG-38 | Share | Share `12,50 €` from a message to Pocket | - | No SEND filter, `apps/mobile/app.json` | Add opens on the amount | no: rare, and Add already pastes | L | M |

## 4. Activité

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LG-39 | Pocket bar, flows | Press a part, press it again, close | `act/activity-pocket.tsx` | `m-act/ActivityPocketView.tsx:150,306,354` | Filters, then clears | there | H | - |
| LG-40 | Pocket filter | Back to clear it | The filter is in the history, `screen:193-205` | Back leaves the tab; only search has a Back handler, `m-act/back.ts:14` | Back clears the filter first | build (Android), in the month and in search (there Back closes the whole search, `m-act/SearchView.tsx:93`) | M | S |
| LG-41 | Line filter | Change month and keep it | Dropped, `screen:413-417` | Dropped, `key={month}` at `m-act/ActivityScreen.tsx:162`, state at 223 | Courses in December, then Courses in November | build: comparing one line across months is the reason to filter. Clear it if the line has no row there | M | S |
| LG-42 | Filtered by a line | *Ajouter* on that line | None in the filtered state, `act/activity-pocket.tsx` | None; the menu has edit, override, move, `m-act/line-menu.ts:26-39` | Add opens on the line | build: add.md:26 lists this entry point; neither app has it | H | S |
| LG-43 | Filtered by a line | Edit the line, change this month, take from another | No menu at all, `act/activity-pocket.tsx` | `m-act/LineActivityScreen.tsx:217-232` | Same menu on web | build (web): activity.md § Filtered by a line. A menu button shows only in the filtered state | M | M |
| LG-44 | Day | Press the day's heading | Not pressable, `act/day-header.tsx` | Same | Add on that day | no: nothing says it can be pressed; LG-45 covers the need | L | - |
| LG-45 | Empty past month | *Ajouter une dépense* | Opens on today, `screen:493` | Opens on today, `m-act/EmptyMonth.tsx:31`, `m-act/routes.ts:7` | Dated in the month shown (its last day) | build: today the expense lands in another month and the page stays empty | M | S |
| LG-46 | Future month | See the plan | `screen:488` | `m-act/EmptyMonth.tsx:25-29` | *Voir le plan de janvier* | there | M | - |
| LG-47 | Month | Heading, month list, back to now | `screen` header, `bars/month-header.tsx` | `m-act/ActivityScreen.tsx:109,133` | Works | there | H | - |
| LG-48 | Month | Swipe the list sideways | None | None | - | rejected: patterns § Moving, heading only | M | - |
| LG-49 | Search | Name, line, tag, account, pot, amount, month, *hors plan* | `packages/shared/src/views/search.ts:223-260` | Same function, `m-act/SearchView.tsx:124` | Finds | there | H | - |
| LG-50 | Search | A day: `12 décembre`, `12/12`, `hier` | `12` is read as an amount, `search.ts:219-259` | Same | That day's operations | build: 03-features:53 promises search by date | M | M |
| LG-51 | Search | ↓ from the field into the results | Only Escape is handled, `screen:344-349` | Touch | First row takes the focus | build (web); this is list movement, not an app shortcut | L | S |
| LG-52 | Search | Long results | 50 at a time, `screen:558` | 50 at a time, `m-act/SearchView.tsx:292` | Loads on | there | M | - |
| LG-53 | Search | Filter chips, date range | None | None | - | rejected: replaced by the lock (activity.md) | M | - |
| LG-54 | List | Pull to refresh | Browser | `m-act/ActivityScreen.tsx:313` | Syncs | there | L | - |
| LG-55 | *Noté deux fois ?* | Remove the second, keep both | `act/activity-pocket.tsx:52-121` | `m-act/DuplicateSheet.tsx:64-79` | Works, with undo | there | M | - |
| LG-56 | *Noté deux fois ?* | Press one entry to look at it, or remove the first | Plain rows, `act/activity-pocket.tsx:52-121` | Plain rows, `m-act/DuplicateSheet.tsx:44-63` | Opens that operation, where *Supprimer* is | build: often the first is the one with the wrong line | M | S |

## 5. The operation: editor and menu

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LG-57 | Menu | *Rembourser* a past purchase | Not in the menu, `act/editor.tsx:285-319` | Same, `m-act/TransactionEditor.tsx:249-275` | Add opens as a refund with the amount, name, line and account filled in, amount editable | build: today you retype everything; the type switch in the editor would turn the purchase itself into a refund | H | M |
| LG-58 | *Compte pour* | Count it for the month before, or any month | Date's, next, suggested, stored, `add/draft.ts:528-548` | Date's, next, suggested, `m-add/draft.ts:438-442` | The month list, closed months marked | build: patterns:227 says "any other month is set from the edit screen", and no screen does it | H | M |
| LG-59 | Fields | Amount, name, line, date, account, tags, type, pot, description, emoji | `act/editor.tsx:398-667` | `m-act/TransactionEditor.tsx:331-528` | Edits, one *Annuler* | there | H | - |
| LG-60 | Line | Choose a line that does not exist yet | Native select, `act/editor.tsx:487-507` | `LinePickerSheet` without create, `m-act/TransactionEditor.tsx:682` | *Nouvelle ligne…* | build, with LG-17 | M | M |
| LG-61 | Name | Suggestions of known names | Plain field, `act/editor.tsx:475-485` | Plain field, `m-act/TransactionEditor.tsx:383` | Known names as you type | build: a second spelling splits the memory | L | M |
| LG-62 | Menu | *Refaire aujourd'hui* | Everyday expenses, `act/editor.tsx:286-302` | `m-act/TransactionEditor.tsx:250-259` | Repeats, with undo | there | H | - |
| LG-63 | Menu | *Refaire* an income, a transfer, a bill | Not offered; refused at `cmd/activity-edits.ts:285-290` | Same | - | rejected: patterns:275, everyday expenses only | M | - |
| LG-64 | Menu | *Séparer une partie*, also to *Hors plan* | `act/editor.tsx:303,744` | `m-act/TransactionEditor.tsx:755`, `m-act/ActivityChoices.tsx:108` | Splits, with undo | there | M | - |
| LG-65 | Menu | *Supprimer* | `act/editor.tsx:315` | `m-act/TransactionEditor.tsx:271` | Deletes, with undo | there | H | - |
| LG-66 | Operation | Go to its line, account, pot or tag | No link, `act/editor.tsx`, `act/transaction-detail.tsx` | No link, `m-act/TransactionEditor.tsx`, `m-act/ReadRow.tsx` | *Voir Courses*, *Voir Livret A* in the menu | build: the fields are pickers, so the menu is the place; it changes nothing at rest | M | S |
| LG-67 | Pot repayment | *C'est fait* from the operation | Only a link to Comptes, `act/editor.tsx:671-678` | Button with undo, `m-act/TransactionScreen.tsx:218-277` | Same on web | build (web): parity | M | S |
| LG-68 | Pot choice | See what each pot holds | In the label, `act/editor.tsx:638-644` | Name only, `m-act/TransactionEditor.tsx:469-476` | Available amount | build (Android): patterns:594 | L | S |
| LG-69 | Tag | Rename or delete a tag | Nowhere | Nowhere (`m-act/TransactionEditor.tsx:660` lists them all) | Hold or right click a tag: *Renommer*, *Supprimer* | build: patterns:511 already has *Étiquette supprimée*. No command exists; `cmd/late-changes.ts:146` reads a missing tag safely | M | M |
| LG-70 | Transfer, adjustment | Change its type | Blocked | Blocked, `cmd/activity-edits.ts:99-106` | - | rejected: patterns:279 | M | - |
| LG-71 | Adjustment | Fix the balance from it | *Corriger le solde*, `act/editor.tsx:343-359` | Only *Supprimer*, `m-act/TransactionScreen.tsx:108-129` | A way to the account's correction | build (Android): parity | L | S |
| LG-72 | *Avant Pocket* | Change amount or line | `act/editor.tsx:189` | `m-act/TransactionEditor.tsx:245` | Those two only | there (patterns:279) | L | - |
| LG-73 | Automatic entry | Edit, delete | Same editor | Same | Works | there | M | - |
| LG-74 | Editor | Next or previous operation | ↑ ↓ in the list from 1200 px, `screen:321-325` | None | - | no: Back returns to the same place in the list | L | - |
| LG-75 | Operation | Copy the amount or the name | Fields can be selected | Fields can be selected | Copies | there | L | - |

## 6. The operation's row, everywhere

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LG-76 | Row | Press, Enter | `screen:311,544` | `m-act/list-items.tsx:70` | Opens | there | H | - |
| LG-77 | Row | Swipe to delete | Under 1200 px, `act/transaction-row.tsx:129-183` | `m-act/SwipeRow.tsx:126` | Deletes, with undo | there | H | - |
| LG-78 | Row | Swipe the other way | Nothing | Nothing | - | rejected: patterns § Deleting, one direction | M | - |
| LG-79 | Row | Right click, or hold | No `onContextMenu`, `act/transaction-row.tsx:117-128` | No `onLongPress`, `m-act/TransactionRow.tsx:162-174` | The operation's menu: *Refaire*, *Rembourser*, *Changer de ligne*, *Séparer*, *Supprimer* | build: Plan's rows already open a menu this way (`plan-screen.tsx:522`, `PlanBoard.tsx:310`), so people will try it here. Same list as the editor's menu | H | M |
| LG-80 | Row, focused | The Mac's delete key | Only `Delete`; a Mac sends `Backspace`, `screen:316` | TalkBack action, `m-act/TransactionRow.tsx:141` | Deletes, with undo | build (web): on a Mac laptop it takes fn+delete, which nobody guesses | M | S |
| LG-81 | Row | ↑ ↓ Home End | `screen:321`, `plan/list-nav.ts:6` | - | Moves | there | M | - |
| LG-82 | Row | Open in a new tab, copy its link | A `div`, `act/transaction-row.tsx:117` | - | Cmd-click opens a tab | build (web): the address already exists (`?tx=`). Cmd-click and middle click are enough; the row stays an option | L | S |
| LG-83 | Row | Select several | None | None | - | rejected: 03-features:53, Later | M | - |
| LG-84 | Weekly check-in, a day's purchases | Press a purchase | Plain text, `ui/checkin/checkin-screen.tsx:834-862` | Plain text, `ui/checkin/CheckInScreen.tsx:394` | Opens the operation; Back returns to the check-in | build: this is where a wrong one is noticed | M | S |
| LG-85 | Comptes, *Historique* | Press a row | `accounts/comptes-detail.tsx:95-101` | `accounts/DatedRows.tsx:199` | Opens | there | M | - |
| LG-86 | Comptes, *Historique* | Swipe to delete | None | None | - | rejected: patterns:300, those rows open the operation | L | - |
| LG-87 | Comptes, *Historique* | Right click, or hold | None | None | The same menu as LG-79 | build, once LG-79 exists | L | S |
| LG-88 | *Modifié après clôture*, account history, search | Press, swipe, search inside | `act/query.ts:200`, same rows | `m-act/AfterCloseScreen.tsx`, `m-act/HistoryScreen.tsx`, both through `SearchView` | Same row | there | M | - |

## 7. Rulings, listed once

| ID | What a person might want | Verdict | Source |
| --- | --- | --- | --- |
| LG-89 | Web keyboard shortcuts across the app | rejected | 03-features:194, Never |
| LG-90 | Merge two lines | rejected | 03-features:131, Later |
| LG-91 | Home-screen widget to add an expense | rejected | 03-features:193, Later |
| LG-92 | Receipt photo, location, pending or cleared, splitting costs | rejected | 03-features § Transactions, § Sharing, Never |

## Top gaps, ranked

| Rank | ID | Files on web | Files on Android | Shared command | Resting look |
| --- | --- | --- | --- | --- | --- |
| 1 | LG-57 *Rembourser* | `act/editor.tsx`, `add/draft.ts` (AddParams), `(app)/add/add-query.tsx` | `m-act/TransactionEditor.tsx`, `m-act/routes.ts`, `m-add/AddScreen.tsx`, `m-add/draft.ts` | `transaction.upsert`, exists. Pass the original's id in the address, not its amounts | Same |
| 2 | LG-58 *Compte pour*, any month | `add/draft.ts` (choices for an edit only), `act/editor.tsx` | `m-add/draft.ts`, `m-act/TransactionEditor.tsx` | `transaction.activity` (edit), exists: `countsFor` is free, `cmd/transactions.ts:755` | Same |
| 3 | LG-79 row menu | `act/transaction-row.tsx`, `screen`, the menu list taken out of `act/editor.tsx` | `m-act/TransactionRow.tsx`, `m-act/SwipeRow.tsx`, `m-act/list-items.tsx`, the menu list out of `TransactionEditor.tsx` | `transaction.activity`, exists | Same. Needs a motion ID |
| 4 | LG-17, LG-60 create a missing line | `add/line-picker.tsx`, `add/add-screen.tsx`, `act/editor.tsx` | `m-add/sheets.tsx`, `m-add/AddScreen.tsx`, `m-act/TransactionEditor.tsx` | `line.create`, exists. The new line's group and amount must be asked | Same (empty state only) |
| 5 | LG-14 known name, other line | `add/what-list.tsx`, `add/add-screen.tsx` | `m-add/WhatStep.tsx`, `m-add/AddScreen.tsx` | `transaction.upsert`, exists | Same if behind hold and right click |
| 6 | LG-42, LG-43 a line's page: *Ajouter*, line menu on web | `act/activity-pocket.tsx`, `screen` | `m-act/line-menu.ts`, `m-act/line-actions.ts`, `m-act/LineActivityScreen.tsx` | `lineOverride.put`, `plan.move`, exist | Filtered state on web gains a menu button |
| 7 | LG-84 check-in purchases open | `ui/checkin/checkin-screen.tsx` | `ui/checkin/CheckInScreen.tsx`, its parts | None | Same |
| 8 | LG-45 add in the month shown | `screen`, `add/draft.ts`, `add-query.tsx` | `m-act/EmptyMonth.tsx`, `m-act/routes.ts`, `m-add/AddScreen.tsx` | None; new `date` parameter | Same |
| 9 | LG-41, LG-40 line filter kept, Back clears it | `screen` | `m-act/ActivityScreen.tsx`, `m-act/SearchView.tsx`, `m-act/back.ts` | None | Same |
| 10 | LG-80 Mac delete key | `screen:316` | - | None | Same |
| 11 | LG-69 rename, delete a tag | `add/tags-field.tsx`, `act/editor.tsx` | `m-add/sheets.tsx`, `m-act/TransactionEditor.tsx` | **New**: `tag.put`, `tag.delete`, with undo. Check that an old install accepts a deleted tag record before building | Same if behind hold and right click |
| 12 | LG-67 *C'est fait* on web | `act/editor.tsx` | - | The command Comptes uses, exists | A second button in the note |
| 13 | LG-50 search a day | - | - | `packages/shared/src/views/search.ts`; keel edits the same function | Same |
| 14 | LG-30 undo on the offline notice | `add/add-screen.tsx:563` | `m-add/AddScreen.tsx:672` | Exists | Same |
| 15 | LG-66 go to line, account, pot | `act/editor.tsx` | `m-act/TransactionEditor.tsx`, `m-act/routes.ts` | None | Same |
| 16 | LG-02 sums | `add/amount.ts` (after keel) | `m-add/AmountEntry.tsx` | None; one shared parser | Same |

Then: LG-56, LG-23, LG-18, LG-34, LG-51, LG-19, LG-68, LG-71, LG-82, LG-87, LG-24, LG-06, LG-37, LG-61, LG-10.

keel edits `add/amount.ts`, `add/add-screen.tsx`, `add/draft.ts`, `act/editor.tsx`, `act/activity-pocket.tsx`, `m-add/AddScreen.tsx`, `m-add/draft.ts` and `search.ts`. Build ranks 1, 2, 4, 5, 6, 8, 13, 14 and 16 on top of it.

## Bugs found on the way

All found by reading; none was reproduced on a device or in a browser.

1. **Android: a refund can stay on a bill line.** `m-add/draft.ts:217-224` keeps the line when *Remboursement* is switched on; web refits it (`add/draft.ts:234-244`), as patterns § Switching type asks (spending lines only). `upsertTransactionIn` has no check for it (`cmd/transactions.ts:708-786`). To reproduce: open an operation on a bill line, *Plus d'options*, *Type*, *Remboursement*, save.
2. **Android: *Compte pour* is blank when the stored month is not offered.** `m-add/draft.ts:438-442` leaves out the stored month, so `ChoiceRow` finds no label (`m-act/TransactionEditor.tsx:452-461`, `729`). Web adds it (`add/draft.ts:535,547`). To reproduce: open on Android an operation that counts for a month other than its date's, the next or the suggested one (for example after an account's month start changed). LG-58 fixes it.
3. **Android: *Compte*, *De* or *Vers* is blank when the account or pot is archived.** `accountOptions` and `transferEnds` drop archived ones (`m-add/lines.ts:120-168`) and the editor has no fallback (`m-act/TransactionEditor.tsx:414-442`). Add has one (`m-add/AddScreen.tsx:781-784`), and web keeps the operation's own (`act/editor.tsx:214-227`). To reproduce: archive an account, open one of its operations.
4. **Docs and app disagree.** add.md:26 lists *Ajouter* on a line's page (LG-42), patterns:227 sends "any other month" to the edit screen (LG-58), patterns:511 describes deleting a tag (LG-69). None is built.

## Not checked

- Nothing was run: no browser, emulator or device. Touch feel, focus order, TalkBack and the bugs above come from the source.
- A draft kept after Android stops the app or the phone rotates: no code saves it (`m-add/AddScreen.tsx`), but the real behaviour was not tried.
- Whether an old install accepts a deleted tag record (LG-69).
- What the engine does with a refund on a bill line beyond `packages/shared/src/engine/close.ts:305-312` (bug 1): the effect on Home's forecast was not worked out.
- Rapports and Clôture lists were only checked for their links into Activité, which exist (`reports-bars.tsx:262`, `close-view.ts:307,357`); their own rows belong to other areas.
