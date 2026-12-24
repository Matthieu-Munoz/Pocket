# Activity (Activité)

[Locked prototype and decisions, 17 December 2026](../prototypes/README.md#activité-what-was-locked) · [Motion decisions](../motion/coverage.md#interaction-activity.pocket.filter) · [Play offline](../motion-library.html#interaction-activity.pocket.filter) · `pnpm motion:find activity`

**What did I spend, and when?** Activité shows recorded operations, lets people find one across months and opens it directly for correction. The prototype supplies the composition and behaviour. The local ledger supplies every amount and date.

## Entry points

- The dock and web sidebar open the selected budget month. Keep the deployed month heading, range, chevrons, month picker and return to today. The heading shrinks against the page colour. Search takes the settings slot on a phone. Desktop has a search field in the header.
- Home, Plan, Reports and the year grid can open a counted month and line or _Hors plan_. Preserve existing links for accounts, pots, loan history and changes after close. A transaction link from history, check-in or a notice opens the same operation.
- Android routes are `/(tabs)/activity` and `/transaction/[id]`. Web uses `/activity`, `?month=2026-12`, `#focus=<id>` and `#tx=<id>`: the records stay in the fragment, and the search in the history entry, so neither is in an address asked of the server. Links with `?focus=`, `?q=` or `?tx=` still open. Selection keeps the surrounding context. Existing structured links retain their scope.
- _Faire le point_ stays available through Home’s weekly slip. It leaves Activité.

## Android layout

On phones the month header sits above any duplicate slip, the blue pocket, then the day list. The dock and Add stay available while browsing. Search and an open operation each take the phone screen.

1. _Dépensé au fil du mois_ gives everyday spending in ink, including _Hors plan_. One horizontal bar splits positive spending by line, largest first. The line’s group supplies its colour and icon. The unplanned share has an outline. Small shares can omit the icon but retain their spoken name and amount.
2. _Entrées et sorties_ lists _Revenus_, _Factures et prêts_ and _Virements_ when present. Each opens those rows with the total and operation count. The pocket keeps its height when changing pages. Swipe or choose a dot.
3. Days stay in descending order. Sticky headings read _Aujourd’hui_, _Hier_, then the weekday and date, adding the year when needed. A heading shows one total only if several purchases or refunds contribute. A single expense beside two incomes and a transfer has no day total.

## Filtered by a line

Pressing a coloured part shows that line’s operations. Keep the original bar, dim the other parts and show the total beside the available budget or _20 € de trop_. Use the month’s actual plan, including overrides and rollover. _Hors plan_ has no allowance. A second press or _Tout afficher_ clears the selection. Links that carry line detail keep their weekly progress and line actions accessible.

On a phone under 390 px, the line’s ⋮ beside the search puts the header’s buttons on a second row, so the month stays whole. The line’s ⋮ offers, in this order, _Ajouter une dépense_ (or _Ajouter un revenu_) on the line, _Modifier la ligne_, _Changer pour ce mois seulement_ and, when it is over, _Prendre sur une autre ligne_ (`lineActivityMenu`). It leaves out what the month can’t take: a future month records nothing, a closed month or one the line doesn’t plan has no amount to change. Adding from a past month opens Add on that month’s last day, as the empty month’s _Ajouter une dépense_ does.

Another month keeps the filter while it has operations for it, else it opens on everything. On Android, Back clears the filter before it leaves.

## Search and filters

Before typing on a phone, choose an existing tag, everyday line or account. A query searches the full device history, even offline. Every word must match somewhere on the same operation, ignoring case and accents. Match purchase name, description, line or group, tag, account, pot, counted month, year and amount. For example, _courses novembre_ searches November’s budget, including purchases in early December that count for November. A day matches its operations: _12 décembre_, _8 déc. 2025_, _12/12_, _hier_, _aujourd’hui_. _12_ matches 12,00 € through 12,99 €. _12,5_ and _12.50_ match exactly 12,50 €.

Group results by budget month and day. Count and total all matches, including rows beyond the first page. When some matches are spending, sum just those and indicate the subset. Otherwise show the matching operations’ total. The split bar still represents everyday spending. Yellow marks matched text only. Clearing or returning restores the month view. There are no filter chips, multi-line selector or date-range picker. Results that span two years or more head each year with its total; those headings are not sticky.

A tag’s menu offers _Renommer l’étiquette_ and _Supprimer l’étiquette_ (`TAG_MENU`): hold or right click the tag among the ideas, or press the ⋮ beside a search that names it. Deleting is immediate. Both answer with _Annuler_. The search follows a rename, and its _Annuler_, with the open operation and its typing kept. A delete clears the search and closes the operation beside it, so it asks _Abandonner les modifications ?_ first when that form has changes.

## Transaction detail

The page is the form. Show the purchase title, amount in euros, applicable fields and creation context. Keep the purchase’s own name distinct from its optional description. Preserve account, date, tags, line, reimbursement, explicit counted month, pot and transfer information when editing another field.

- An unplanned expense offers lines once under the amount. Choosing one previews its remainder. The first change reveals _Enregistrer_ and _Annuler_. Show the forecast impact when it changes, using the same calculation as Home. In-plan spending can leave the forecast unchanged. Discarding an unsaved draft produces no write.
- _Enregistrer_ commits locally and returns to the list. Keep the month, query and scroll anchor. Mark the changed row briefly if it still belongs. Offer _Annuler_ for eight seconds with the shared accessibility extensions. A newer change to the record or a dependent repayment prevents stale Undo.
- _Refaire aujourd’hui_ creates a manual everyday expense today. Keep its amount, purchase, note, line, account and pot. Reset tags and month assignment as in the prototype. _Séparer une partie_ moves a positive amount strictly smaller than the purchase to another line. Both pieces commit together. Their sum and total pot coverage must stay unchanged. Do not divide an opening entry or a settled repayment. Undo reverses both pieces.
- One menu serves an operation wherever it is listed (`operationMenu`): _Refaire aujourd’hui_, _Rembourser_, _Changer de ligne_, _Séparer une partie_, _Voir [ligne ou compte]_, _Corriger le solde_ or _Corriger le reste_ for an adjustment, then _Supprimer_. Hold the row on Android (_Plus d’actions_ in TalkBack), right click it on the web. An item the operation can’t take is left out, never disabled, and so is a place that is archived or already on the screen.
- _Rembourser_, for any purchase, opens Add on its refund ([add.md](add.md)); the purchase stays as it is. A purchase whose lines are shown as buttons, with no _Ligne_ row, has _Changer de ligne_: the line sheet, by group, with search.
- While _Nom_ is typed, up to four names already used that hold it show under it; a press takes that spelling, and its emoji when there is none. _Ligne_ ends with _Nouvelle ligne…_: its form opens over the editor and the line comes back chosen. _Compte pour_ offers every month, a closed one marked _clôturé_. An archived account or pot the operation is on stays named and offered.
- _Supprimer_ is available in the operation menu. Swipe left, or press Delete or ⌫ on a focused web row, for the same outcome. Deleting an automatic payment leaves its occurrence to validate. Preserve Undo and focus.
- Keep automatic and due context, both transfer endpoints and linked repayments. Balance adjustments use the account correction workflow. _Avant Pocket_ entries have restricted editing. A closed month explains where the difference will be carried. Failed writes leave the draft available.

## Web layout

At large widths the list and the detail share a page. With no selection, _Où va l’argent_ shows bars by line under _Au fil du mois_ and _À date fixe_, with amounts at the right edge. Each section scales to its own largest line. Selecting an operation marks its row and opens the editor on the right. Below large width use the phone flow and a Back button.

## Content hierarchy

Lead with the purchase name, falling back to an older description, the line or _Hors plan_. A coloured tile identifies the line. An unplanned tile has a dashed edge. Keep line, note, tag, non-default account and relevant metadata in lighter text without repeating the title. Automatic rows say _automatique_. Transfers use a short _Vers Voyage_ title. Transfers and pot-paid amounts use lighter ink. Income and refunds carry a plus sign. Balance corrections keep their sign. Let long names wrap, with the amount below when necessary.

## Components

Use the shared month header, pocket pager, slips, buttons, day headers, transaction rows, menus, native pickers, form controls and Undo notice. See [Transaction row](../components/pocket-components.md#transaction-row) and [Day header](../components/pocket-components.md#day-header).

## Data

- Use the transaction’s counted budget month, including account-specific start dates. The date still determines its day heading. Keep rows from before the start visible with their context. Exclude amounts already represented by opening balances from spending.
- Sum in integer cents. Subtract refunds and the part covered by live pot repayments, including partial repayments. Exclude transfers, income, adjustments and pending operations from spending. A day includes bills and loans. Everyday spending excludes them. Net credits stay signed and never produce negative widths.
- In the example ledger, December’s everyday spending is 294,70 €, bills and loans 996 €, income 2 580 € and transfers 426,40 €. November and the duplicate in the prototype include invented entries. Never seed them into a real budget.

## States

- **Loading** uses static placeholders. **Empty month** has no pocket. Show _Rien ce mois-ci pour l’instant_ and one action, _Ajouter une dépense_ or _Voir le plan de janvier_ for a future month. A future month with recorded operations shows them.
- **No matches** offers _Effacer la recherche_. **Past months** retain the historical pocket colour and access to changes after close.
- **Noté deux fois ?** offers comparison for matching manual expenses on the same date and line for the same amount, recorded on different devices. A record’s clock identifies its last writer, so only consider unedited entries. Do not infer duplicates from matching prices alone. Compare names, devices and times before choosing to keep both or delete one. Pressing an entry opens it. A bill confirmed on two devices while both were offline is offered too, by its line and month, whatever each says was paid: both records stay, and each row gives its day, account and device (_10 nov., Compte courant, sur le téléphone_). Never delete automatically. _Garder les deux_ dismisses the suggestion for this session and offers _Annuler_ to restore the warning without editing either record.
- **Offline** reads and saves use the device store. Keep sync status, retry and pending indicators. A background change never replays local success feedback.

## Interactions

A tap opens the operation. Scrolling cancels a tap. The pocket and row gestures have separate targets. Android pull-to-refresh stays native. Back and Escape return through the active layer and respect unsaved drafts. On web, use Tab to reach search, dots, bar parts and the list, arrow keys on dots and between rows, Enter to open and Delete or ⌫ to remove. From the search field, ↓ goes to the first result. ⌘ click, Ctrl click or a middle click opens an operation in a new tab.

## Motion

The owner separately approved all three changes on 17 December 2026. `activity.pocket.filter` counts and resizes from the current frame over 450 ms, immediately under reduced motion. `activity.detail.inspect-a-transaction` opens the form directly and removes the phone dock. `activity.transaction.edit` returns to the list with a quiet tint and Undo. Keep the tint in place in reduced mode. Reuse pocket paging, search, month changes, native pickers and swipe cancellation. The save tray is still. Remote changes stay quiet.

## Accessibility

Give each operation one spoken label with purchase, signed amount, line, date and relevant context. Provide non-gesture access to paging and deletion. Keep hidden pages out of focus order. Preserve focus and scrolling on return, or choose a surviving neighbour when a row leaves. Announce the final changed total once after typing settles. Colour alone must never convey a match, selection or warning.

## Copy

Use _Dépensé au fil du mois_, _Entrées et sorties_, _Noté deux fois ?_, _Refaire aujourd’hui_, _Séparer une partie_, _Rembourser_, _Changer de ligne_, _Nouvelle ligne…_, _Supprimer_, _Enregistrer_ and _Annuler_. See [Content](../09-content.md).
