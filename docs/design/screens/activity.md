# Activity (Activité)

[Motion decisions](../motion/coverage.md#interaction-activity.insert.add-an-operation-from-activite) · [Play the reference](../motion-library.html#interaction-activity.insert.add-an-operation-from-activite) · `pnpm motion:find activity`

**Answers:** what did I actually spend, and when?

The budget month's operations, newest first, grouped by day. It's where the owner checks that the numbers are right, finds an old expense, fixes a mistake, or totals a tag. It also holds the transaction detail and edit.

Routes: Android `/(tabs)/activity`, `/transaction/[id]`; web `/activity`, with the selection in `/activity?tx=<id>` (detail in the right pane from large width, a page below). Filters live in the query string (`?month=2026-12&line=<id>&tag=<id>&q=vétérinaire`) so a filtered view can be reloaded or linked from Home.

## Entry points

- The dock's _Activité_ tab (Android, web compact), sidebar or rail _Activité_ (web).
- Home line row → Activity filtered by that line ([Filtered by a line](#filtered-by-a-line)).
- Home _Hors plan_ row → Activity filtered to _Hors plan_.
- Home breakdown sheet _Déjà dépensé_ → Activity for the month.
- Account detail and pot detail history rows → transaction detail.
- Weekly check-in _Hors plan à ranger_ row → transaction detail.
- Year grid cell (past month) → Activity filtered by line and month.
- Snackbar _Dépense enregistrée_ tapped (outside the action) → the new transaction's detail.

## Android layout

```
┌───────────────────────────────────────────────┐
│  Activité                    ⌕    ⋮           │ title row 56dp, no swipe: search, overflow
│                                               │ (Faire le point); collapses on scroll
│  Décembre                       ( ‹ │ › )     │ month strip, sticky: name (titleMedium,
│  5 déc. → 4 janv.                             │ highlighter swipe on the current month),
├───────────────────────────────────────────────┤ range line, month capsule
│ [Ligne ▾] [Étiquette ▾] [Compte ▾] [Type ▾]   │ filter chips, always visible, one row
│                                               │ scrolling sideways: Ligne, Étiquette,
│                                               │ Compte, Type (Période only while searching)
│  Aujourd’hui                       228,90 €   │ day header, sticky, day total (bills included)
│  (◎) Prêt auto                    216,00 €    │ automatic; highlighted 2s
│      Compte courant, automatique  ↯           │ the first time it's seen
│  (◎) Animaux                       12,90 €    │ transaction row
│      Croquettes                               │ description as second line
│                                               │
│  Hier                               95,40 €   │
│  (◎) Sorties                       38,00 €    │
│      Ciné avec Léa                            │
│  (◎) Carburant                     50,00 €    │
│      Compte courant                           │ no description: account
│  ┊💊┊ Pharmacie                     7,40 €    │ named expense, no line: dashed unplanned
│      Hors plan                                │ avatar holding its emoji; Hors plan under
│                                               │
│  Mardi 8 décembre                   64,00 €   │
│  (◎) Sorties                       42,00 €    │
│      Resto, ⌗ Anniversaire Léa                │ first tag after the description
│  (◎) Courses                       22,00 €    │
│      Carte titres-restaurant                  │
│                                               │
│  Dimanche 6 décembre               122,40 €   │
│  ...                                          │ Courses 42,30, Cadeaux 45,00, two hors plan
│                                               │
│  Samedi 5 décembre                 780,00 €   │ total; the income doesn't fit beside it
│                          2 580,00 € entrés    │ at 360dp (341 of 328dp): second line, 56dp
│  (◎) Salaire                   +2 400,00 €    │ income: plus sign
│      Compte courant                           │
│  (◎) Titres-restaurant           +180,00 €    │
│      Carte titres-restaurant                  │
│  (◎) Loyer                        780,00 €    │
│      Compte courant, automatique  ↯           │
│  (⇄) Virement vers Voyage         200,00 €    │ transfer row, neutral avatar,
│      Compte courant → Livret A                │ amount in onSurfaceVariant
│  ...                                          │ Virement vers Épargne générale 100,00
│                                               │
│                                               │ scroll-edge fade behind the dock and Add
│ ╭──────────────────────────────────╮ ▔▔▔▔▔▔   │ navigation dock: Activité selected;
│ │  ⌂   (▤ Activité)    ✎       ▣   │ │ +  │   │ the Add button, 56dp brand pocket,
│ ╰──────────────────────────────────╯ ╲__╱     │ 8dp after the dock
└───────────────────────────────────────────────┘
```

Row anatomy (see [Transaction row](../components/pocket-components.md#transaction-row)):

- Primary text: the line name; for an expense or refund with no line, its own name if it has one (_Pharmacie_), else _Hors plan_; or _Virement vers Voyage_ / _Ajustement de solde_.
- Secondary text: the description if any, else the account. When there is a description, the account moves to a third line only if the account isn't the line's default (keeps rows short). A named expense with no line reads _Hors plan_, then its description after a comma when there is one (_Hors plan, pharmacie de garde_); its account takes the third line only when it isn't the default account. A named expense that later got a line is that line's row, with its name as the secondary text when there is no description (_Santé_ / _Pharmacie_).
- Avatar: the line's group avatar; with no line, the dashed unplanned circle, holding the expense's emoji when it has one (`more_horiz` otherwise). The emoji isn't shown while the expense has a line.
- Trailing: amount in ink. Expenses unsigned, income and refunds with `+`, transfers unsigned in neutral `onSurfaceVariant` (not spending), adjustments signed.
- Meta after the secondary text: the words are always shown, with the 18dp icon after them (_Compte courant, automatique_ `bolt`): `bolt` (automatic), `savings` (paid from a pot: _Payée avec la poche Voyage_), `event_repeat` (counts for another month: _Compte pour novembre_), `history` (_Avant Pocket_). The one exception is the tag: `sell` comes before the first tag's name (_Resto,_ `sell` _Anniversaire Léa_), because it marks the token.
- Day header: _Aujourd’hui_, _Hier_, then the weekday and date (_Mardi 8 décembre_); trailing: the money that left that day (expenses on any line, bills included, minus refunds; transfers, income and pot-paid expenses excluded). Income that day follows the total on the same line, _2 580,00 € entrés_ (at 360dp _Samedi 5 décembre 780,00 € 2 580,00 € entrés_ fits); only when the label, total and income don't fit one line does the income go to a second line, right-aligned (header 56dp). A day with only transfers shows no total. On the web the two figures are separated by a middle dot, _780,00 € · 2 580,00 € entrés_. See [Day header](../components/pocket-components.md#day-header).
- On Android a meta takes a second line before it is cut (audit V4), and from 130 % text the amount goes under the name, both whole.
- No dividers between rows of a day; days are separated by their header.

## Filtered by a line

When opened from a Home line row, the list is filtered to that line and gets a header:

```
│  ←  Courses                       ⋮      │ top app bar: line name, back arrow
│     Décembre                             │
│                                          │
│  Cette semaine          22,00 € sur 35 € │ Line progress, weekly
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░                   │
│  Ce mois-ci           64,30 € sur 155 €  │
│  ▓▓▓▓▓▓▓░░░░░░░░░░░░░                    │
│  35 € chaque semaine, Carte titres-resto │ Schedule summary, pencil
│  Modifier la ligne        Ajouter        │ text buttons
│                                          │
│  Mardi 8 décembre              22,00 €   │
│  ...                                     │
```

When the line is over its plan (or a weekly line over its week), its bar carries the overspend segment and the header repeats Home's sentence under it: _20 € de plus que prévu_ (_8 € de plus cette semaine_), `bodyMedium` at weight 600 in `pocket.over`, led by the 12dp hatch swatch ([Line row](../components/pocket-components.md#line-row)). No color changes.

The overflow menu has _Modifier la ligne_, _Changer pour ce mois seulement_ and, when over plan, _Prendre sur une autre ligne_. Back returns to Home.

The month is the line’s: opened with none, the header is the month its account is in (on 3 January, janvier for an account on the 2nd), with its week, and on Android the list is that month’s. On the web, where no switcher shows then, the header names that month (_Cette semaine · janvier_), and _Période_ too when a figure opened the page.

Opened from a figure (Home, the check-in, the close; on the web also the year grid and Rapports), the list holds the rows that count for the figure’s month, whatever their dates: an expense of 3 January with _Compte pour décembre_ is in décembre’s list, not in janvier’s, and the rows add up to the figure, refunds taken off. On the web, filtering by a line by hand lists every month until _Période_ is set.

## Search and filters

Search follows [Search and filter](../patterns.md#search-and-filter).

- Android: the `search` icon opens the full-screen search view, a Pocket screen with the [search field](../components/pocket-controls.md#text-field-family) (a pill, `arrow_back` before it) at the top, on the page, with the placeholder _Rechercher une opération_. Web, all widths: a search field is always visible at the top of the list. Results update 250 ms after the last keystroke. Search matches description, an expense's own name, line name, group name, pot name, tag, account name, and amounts (typing `12,40` or `12.40` matches 12,40 €; `12` matches 12,00 € to 12,99 €).
- **While searching or filtering, results cover all months** unless a _Période_ filter is set; the month strip hides and results are grouped under month headers (_Décembre_, _Novembre_: `titleMedium`, `onSurface`, 48dp) then day headers. Matches are highlighted in the text (the one place where several highlights per screen are allowed).
- Filter chips are always visible under the month strip, in one row that scrolls sideways (like Add's options row; only Add's line picker wraps), in this order: _Ligne_ (multi-select, includes _Hors plan_), _Étiquette_, _Compte_, _Type_ (Dépense, Revenu, Remboursement, Virement, Ajustement, Avant Pocket). There is no filter toggle. _Période_ (range picker) is not in the month view, where the header already sets the period; it comes first in the row only while a search or another filter is active, so a search can still be narrowed to a date range ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md), B9). Opened from a month's figure, a line's or _Hors plan_'s (Home, the check-in, the close, Rapports, the year), it names that month (_Période : janvier 2027_) and lists the rows that count for it, whatever their dates (an account's own month, _Compte pour_): the list's total is the figure. Unset chips end with `expand_more`. A set chip is selected (`primaryContainer` with a check), shows its value (_Ligne : Courses_) and ends with `close`, which clears it; tapping the chip body reopens its picker.
- A **filter summary row** sits above the results whenever a filter or search is active: _12 opérations, 486,30 € au total_ (spending total, expenses − refunds; when income or transfers are mixed in, _12 opérations, 486,30 € de dépenses_). With a tag filter it reads as the trip total the spec asks for.
- _Effacer les filtres_ text button at the end of the chip row, once two or more filters are set (with one, its chip's `close` does it).

## Transaction detail

Android: a pushed screen. Web: the right pane (large and up) or a full page (below large).

```
┌──────────────────────────────────────────┐
│  ←                           ✎     ⋮     │ Modifier; more_vert: Supprimer
│                                          │
│  (◎)  Sorties                            │ avatar + line, titleLarge
│                                          │
│        42,00 €                           │ amount.display, ink
│        Dépense, mardi 8 décembre         │
│                                          │
│  ⊟  Compte          Compte courant       │ list rows, read-only
│  ✎  Description     Resto                │
│  ⌗  Étiquettes      Anniversaire Léa     │
│  ⟳  Compte pour     Décembre             │ only if different from the date's month
│  ⊔  Payée avec      Poche Voyage         │ only if pot-paid
│                                          │
│  Ajoutée le 8 déc. à 21:14               │ bodySmall, pencil
└──────────────────────────────────────────┘
```

- The rows are read-only. _Modifier_ (the `edit` icon button, or tapping any row) opens Add in [edit mode](add.md#edit-mode) with that field focused; `more_vert` holds _Supprimer_.
- A named expense with no line has its name as the title beside its avatar (the dashed circle with its emoji, if any), and _Dépense hors plan, mercredi 9 décembre_ under the amount (_Remboursement hors plan, …_ for a refund). A named expense with a line keeps the line as its title and shows a read-only row _Nom_ (_Pharmacie_) under _Description_.
- Automatic entries show _Enregistrée toute seule le 5 déc._ in place of _Ajoutée le…_.
- Pot-paid expenses show the linked pending transfer: _180 € à reprendre de la poche Voyage_ with _C’est fait_.
- Transfers show _De_ and _Vers_; if the transfer settles a savings line: _Épargne : Voyage, décembre_.
- Adjustments show _Ajustement de solde_ with the before and after balances; editing opens the [Correct balance](accounts.md#solde-à-ta-banque) sheet.
- Before-Pocket entries show _Avant Pocket_ in place of an account: for the person they have none. They are stored on the default account, flagged `beforePocket`, which never changes a balance. _Modifier_ opens Add in edit mode with only the amount and the line editable.
- Operations in a closed month show `edit_calendar` _Novembre est clôturé. La différence sera reportée sur décembre._ Edits are allowed ([Month close](../../spec/02-concepts.md#month-close)).

## Web layout

Large and up (1200px): [list-detail](../04-layout.md#list-detail-on-web).

```
┌────────────┬──────────────────────────────────────┬──────────────────────────────────┐
│ Sidebar    │ Activité                             │                      Modifier  ⋮ │
│            │ Décembre  5 déc. → 4 janv. ( ‹ │ › ) │   (◎) Sorties                    │
│            │ [⌕ Rechercher une opération      ]   │                                  │
│            │ [Ligne][Étiquette][Compte][Type]     │                                  │
│            │                                      │   42,00 €                        │
│            │ Aujourd’hui                228,90 €  │   Dépense, mardi 8 décembre      │
│            │ Prêt auto Compte courant   216,00 €  │                                  │
│            │ Animaux   Croquettes        12,90 €  │   Compte       Compte courant    │
│            │                                      │   Description  Resto             │
│            │ Hier                        95,40 €  │   Étiquettes   Anniversaire Léa  │
│            │ Sorties   Ciné avec Léa     38,00 €  │                                  │
│            │ Carburant Compte courant    50,00 €  │   Ajoutée le 8 déc. à 21:14      │
│            │ Pharmacie Hors plan          7,40 €  │                                  │
│            │                                      │                                  │
│            │ Mardi 8 décembre            64,00 €  │                                  │
│            │▌Sorties   Resto             42,00 € ◀│                                  │
│            │ Courses   Carte titres-r…   22,00 €  │                                  │
│            │ ...                                  │                                  │
└────────────┴──────────────────────────────────────┴──────────────────────────────────┘
```

- List pane 480px, rows 48px with the line, description or account, and amount on one line (dense web rows). What doesn't fit beside the name goes under it, whole, on two lines if it must, and the row grows: a meta is never cut while there is room under it (audit V4), and two transfers never both read _Virement vers…_ (Phase 7, G-14).
- The filter chips' row shows that it scrolls (Phase 7, G-2): while chips are past an edge, the row fades into the page there under a `chevron_right` (or `chevron_left`) that scrolls it. The chevrons are out of the tab order and of the accessibility tree: every chip is reached in the row.
- The detail pane shows the same read-only rows as Android. _Modifier_ (text button in the pane's header) opens the Add dialog in edit mode; `more_vert` holds _Supprimer_. Inline editing in the pane is not in v1.
- Selected row: `secondaryContainer` fill; URL becomes `/activity?tx=<id>`.
- Below large (expanded, medium, compact): list full width (compact uses the Android header, the dock and the Add button beside it); selecting opens the detail as a page with `arrow_back`, and _Modifier_ opens the Add dialog in edit mode.
- From extra-large (≥ 1600px) the list can show an extra column for tags.

## Content hierarchy

Day headers carry the structure; within a day, the amounts' right edge is the visual spine. The month total is not repeated at the top (Home has it); the filter summary row appears only when filtering, because that's when a total is the question.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Month switcher](../components/pocket-components.md#month-switcher), [Navigation dock](../components/system-components.md#navigation-dock), [Search](../components/pocket-controls.md#text-field-family), [Chips](../components/pocket-controls.md#chips), [Day header](../components/pocket-components.md#day-header), [Transaction row](../components/pocket-components.md#transaction-row), [Avatars](../components/pocket-components.md#avatars), [Line progress](../components/pocket-components.md#line-progress), [Schedule summary](../components/pocket-components.md#schedule-summary), [Pending transfer row](../components/pocket-components.md#pending-transfer-row), [Lists](../components/system-components.md#lists), [FAB](../components/pocket-controls.md#add-button), [Snackbars](../components/system-components.md#snackbars), [Dialogs](../components/system-components.md#dialogs), [Date and time pickers](../components/system-components.md#date-and-time-pickers), [Pull to refresh](../components/system-components.md#pull-to-refresh), [Empty state](../components/pocket-components.md#empty-state).

## Data

- A transaction belongs to the budget month containing its date, or its _compte pour_ month ([Transaction](../../spec/02-concepts.md#transaction)). The list for _Décembre_ shows the operations that count for décembre, so a salary dated 4 December that counts for décembre appears here with the `event_repeat` meta, not in novembre.
- On an account with its own _Début du mois_, a row counts for its line’s month (its account’s without a line). The meta and the detail say _Compte pour janvier_ whenever that isn’t the budget month of its date, chosen by hand or not. A month still to come for the budget that already lists such rows drops _Mois à venir : seulement le plan._
- Day total = Σ expenses − refunds that day on any line (bills included, since they really left that day), excluding pot-paid expenses, transfers and income. This differs on purpose from _spent_ in [Left to spend](../../spec/02-concepts.md#left-to-spend-this-month-one-pool), which leaves bills to _committed_: a day header answers "what left my accounts that day?".
- Filter summary = same rule over the filtered set; when only income or only transfers are filtered, the sum of those instead, in the same form: _2 opérations, +2 580,00 € au total_ (December's income).
- Pending transfers are not operations until confirmed; they wait as slips on Home and Comptes, and show in the detail of the expense that created them.

## States

| State                    | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**              | Skeleton: two day headers and five rows of static blocks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Empty month**          | [Empty state](../components/pocket-components.md#empty-state): `receipt_long`, _Rien ce mois-ci pour l’instant_, button _Ajouter une dépense_.                                                                                                                                                                                                                                                                                                                                                                                                      |
| **No search results**    | _Aucune opération pour « vétérinaire »_, text button _Effacer la recherche_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **First month**          | Before-Pocket entries listed under _Avant Pocket_, a day-level header (same style, height, heading level and total rule as a day header, [Day header](../components/pocket-components.md#day-header)) at the bottom of the month, with the `history` avatar. An entry typed before a [restart](setup.md#step-6-what-is-still-to-come) stays on its day and keeps its account; its meta adds _avant Pocket_ (`history`). Neither is in its line’s own list, which adds up to the line’s figure, nor in the web’s spending by group (_Déjà dépensé_). |
| **Closed month**         | Normal list; the month strip shows a filled `task_alt` after _Novembre_ and its spoken label says _clôturé_. Rows added after close carry `edit_calendar` _Ajoutée après clôture_.                                                                                                                                                                                                                                                                                                                                                                  |
| **Future month**         | Nothing has happened yet: _Rien ce mois-ci pour l’instant_ without the button, plus a text button _Voir le plan de janvier_ → Plan for that month.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Offline (Android)**    | Queued rows show `sync` meta (_Pas encore envoyée_) until sent; the amount stays ink. The month strip's range line ends with `cloud_off` _· hors ligne_. Fully usable.                                                                                                                                                                                                                                                                                                                                                                              |
| **Sync failed**          | Failed rows show `sync_problem` _Pas envoyée_ with _Réessayer_ in their detail.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Offline (web)**        | As Android: edits and deletes are saved in this browser and sent later ([Offline and sync](../patterns.md#offline-and-sync)).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Deleted, undo window** | Row collapses; snackbar _Dépense supprimée_, _Annuler_ (8 s; a second deletion replaces the snackbar and the first stands, [Undo](../patterns.md#undo)).                                                                                                                                                                                                                                                                                                                                                                                            |

## Interactions

| Target                           | Gesture                                                        | Result                                                                                                                                                                                                                            |
| -------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Row                              | Tap                                                            | Transaction detail.                                                                                                                                                                                                               |
| Row (Android)                    | Swipe end-to-start                                             | Delete with undo ([Editing, deleting and undo](../patterns.md#editing-deleting-and-undo)). `GESTURE_THRESHOLD_ACTIVATE` past the threshold. No swipe the other way.                                                               |
| Row                              | Long-press                                                     | Nothing in v1 (multi-select edit is _Later_).                                                                                                                                                                                     |
| Detail _Supprimer_ (`more_vert`) | Tap                                                            | Deletes immediately and goes back, snackbar with _Annuler_. No confirmation dialog (undo is the safety net). Deleting an automatic entry also asks nothing: it simply turns the line back to _à valider_ for that day.            |
| Filter chip                      | Tap                                                            | Its picker in a [bottom sheet](../components/system-components.md#bottom-sheets) (Android) or [menu](../components/system-components.md#menus-and-selects) (web). On a set chip, the trailing `close` clears that filter instead. |
| Month strip                      | Tap capsule chevrons / the month heading; swipe on the heading | Previous / next month (`SEGMENT_TICK`), month list.                                                                                                                                                                               |
| Add button                       | Tap                                                            | Add (expense), then back here with the snackbar.                                                                                                                                                                                  |
| List                             | Pull down (Android)                                            | Sync.                                                                                                                                                                                                                             |

**Web keyboard:** `Tab` reaches search, chips, then the list; `↑`/`↓` move between rows in the list (roving focus), `Enter` opens the detail in the right pane, `Escape` in the detail returns focus to the row. `Delete` on a focused row deletes it with the undo snackbar. These are standard list behaviors, not app shortcuts.

## Motion

Delete fades the row, then collapses it ([Delete with undo](../06-motion-haptics.md#other-changes)); undo reverses it. Auto-logged rows get the 2s highlight the first time they're seen. Month switch: shared axis X. List-detail on web: the detail pane cross-fades. See [Other changes](../06-motion-haptics.md#other-changes).

## Accessibility

- Headings: _Activité_ (h1), the month as h2 (the month strip's name, or the month headers in search), day headers and _Avant Pocket_ as h3, as in [Day header](../components/pocket-components.md#day-header), so screen-reader users can jump day by day. A day header reads _Aujourd’hui, 228 euros 90 dépensés._; with income _Samedi 5 décembre, 780 euros dépensés, 2580 euros entrés._
- Row label: _Sorties, 38 euros, Ciné avec Léa, compte courant, hier._ Automatic: append _enregistrée toute seule_. Pot-paid: _payée avec la poche Voyage_. A named expense with no line: its name, the amount, then _hors plan_ (_Pharmacie, 7 euros 40, hors plan, hier._); the emoji isn't spoken.
- Swipe to delete has an accessibility action _Supprimer_ on each row, so it never depends on the gesture.
- The filter summary row is a live region (polite) so result counts are announced as filters change.
- Search highlights are also conveyed by text (the match count in the summary row).

## Copy

From [09-content.md](../09-content.md): _Activité_, _Aujourd’hui_, _Hier_, _Opération_, _Dépense_, _Revenu_, _Remboursement_, _Virement_, _Ajustement de solde_, _Hors plan_, _Compte pour novembre_, _Avant Pocket_, _Étiquettes_, _Rien ce mois-ci pour l’instant_, _Ajouter une dépense_, _Aucune opération pour « vétérinaire »_, _Effacer la recherche_, _Dépense supprimée_, _Annuler_, _C’est fait_, _Modifié après clôture : −12 €_, _Payé avec la poche…_, _Nom_, _Dépense hors plan, mercredi 9 décembre_, _Remboursement hors plan_, _Hors plan, pharmacie de garde_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Rechercher une opération_, _Ligne_, _Étiquette_, _Compte_, _Type_, _Ligne : Courses_, _2 580,00 € entrés_, _Effacer les filtres_, _12 opérations, 486,30 € au total_, _12 opérations, 486,30 € de dépenses_, _2 opérations, +2 580,00 € au total_, _Virement vers Voyage_, _Payée avec la poche Voyage_, _Enregistrée toute seule le 5 déc._, _Ajoutée le 8 déc. à 21:14_, _Ajoutée après clôture_, _Novembre est clôturé. La différence sera reportée sur décembre._, _Novembre, clôturé_, _Ce mois-ci_, _Ajouter_, _Changer pour ce mois seulement_ (exists as action), _Voir le plan de janvier_, _Pas encore envoyée_, _Pas envoyée_, _Épargne : Voyage, décembre_.
