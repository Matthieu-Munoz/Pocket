# Activity (Activité)

**Answers:** what did I actually spend, and when?

The budget month's operations, newest first, grouped by day. It's where the owner checks that the numbers are right, finds an old expense, fixes a mistake, or totals a tag. It also holds the transaction detail and edit.

Routes: Android `/(tabs)/activity`, `/transaction/[id]`; web `/activity`, `/activity/[id]` (detail in the right pane). Filters live in the query string (`?month=2026-12&line=<id>&tag=<id>&q=vétérinaire`) so a filtered view can be reloaded or linked from Home.

## Entry points

- Navigation bar *Activité* (Android), sidebar *Activité* (web).
- Home line row → Activity filtered by that line ([Filtered by a line](#filtered-by-a-line)).
- Home *Hors plan* row → Activity filtered to *Hors plan*.
- Home breakdown sheet *Déjà dépensé* → Activity for the month.
- Account detail and pot detail history rows → transaction detail.
- Weekly check-in *Hors plan à ranger* row → transaction detail.
- Year grid cell (past month) → Activity filtered by line and month.
- Snackbar *Dépense enregistrée* tapped (outside the action) → the new transaction's detail.

## Android layout

```
┌──────────────────────────────────────────┐
│  Activité                    ⌕    ⋮     │ top app bar: search, overflow (Faire le point)
│  ‹   Décembre  ▾   ›                     │ month switcher under the title
├──────────────────────────────────────────┤
│  [Ligne ▾] [Étiquette ▾] [Compte ▾] [Période ▾]  filter chips, scroll →
│                                          │
│  Aujourd'hui                  12,90 €    │ day header, sticky, day total
│  (◎) Animaux                  12,90 €    │ transaction row
│      Croquettes                          │ description as second line
│                                          │
│  Mercredi 9 décembre          95,40 €    │
│  (◎) Sorties                  38,00 €    │
│      Ciné avec Léa                       │
│  (◎) Carburant                50,00 €    │
│      Compte courant                      │ no description: account
│  ┊…┊ Hors plan                 7,40 €    │ dashed unplanned avatar
│      Pharmacie                           │
│                                          │
│  Mardi 8 décembre            280,00 €    │
│  (◎) Prêt auto               216,00 €    │
│      Compte courant  ↯                   │ automatic; highlighted 2s
│  (◎) Sorties                  42,00 €    │ the first time it's seen
│      Resto, ⌗ Anniversaire Léa           │ first tag after the description
│  (◎) Courses                  22,00 €    │
│      Carte titres-restaurant             │
│                                          │
│  Samedi 5 décembre           780,00 €    │
│  (◎) Salaire              +2 400,00 €    │ income: plus sign
│      Compte courant                      │
│  (◎) Loyer                   780,00 €    │
│      Compte courant  ↯                   │
│  (⇄) Virement vers Voyage    200,00 €    │ transfer row, neutral avatar,
│      Compte courant → Livret A           │ amount in onSurfaceVariant
│                                          │
│                        ┌──────────────┐  │
│                        │ +  Dépense   │  │ extended FAB
│                        └──────────────┘  │
├──────────────────────────────────────────┤
│  ⌂ Accueil  ▤ Activité  ✎ Plan  ▣ Comptes│
└──────────────────────────────────────────┘
```

Row anatomy (see [Transaction row](../components/pocket-components.md#transaction-row)):

- Primary text: the line name, or *Hors plan*, or *Virement vers Voyage* / *Ajustement de solde*.
- Secondary text: the description if any, else the account. When there is a description, the account moves to a third line only if the account isn't the line's default (keeps rows short).
- Trailing: amount in ink. Expenses unsigned, income and refunds with `+`, transfers unsigned in neutral `onSurfaceVariant` (not spending), adjustments signed.
- Meta icons after the secondary text, 18dp: `bolt` (automatic), `savings` (paid from a pot: *Payée avec la poche Voyage*), `event_repeat` (counts for another month: *Compte pour novembre*), `history` (*Avant Pocket*), `sell` with the first tag.
- Day header: *Aujourd'hui*, *Hier*, then *Mercredi 9 décembre*; trailing: the money that left that day (expenses on any line, bills included, minus refunds; transfers, income and pot-paid expenses excluded). A day with only income or transfers shows no total. See [Day header](../components/pocket-components.md#day-header).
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
│  Aujourd'hui                             │
│  ...                                     │
```

The overflow menu has *Modifier la ligne*, *Changer pour ce mois seulement* and, when over plan, *Prendre sur une autre ligne*. Back returns to Home.

## Search and filters

Search follows [Search and filter](../patterns.md#search-and-filter).

- The `search` icon expands the top app bar into a [search bar](../components/system-components.md#search) with the placeholder *Rechercher une opération*. It matches description, line name, tag, account name, and amounts (typing `12,40` or `12.40` matches 12,40 €; `12` matches 12,00 € to 12,99 €).
- **While searching or filtering, results cover all months** unless a *Période* filter is set; the month switcher hides and results are grouped under month headers (*Décembre*, *Novembre*) then day headers. Matches are highlighted in the text (the one place where several highlights per screen are allowed).
- Filter chips: *Ligne* (multi-select, includes *Hors plan*), *Étiquette*, *Compte*, *Période* (range picker), and in the chip overflow *Type* (Dépense, Revenu, Remboursement, Virement, Ajustement). Active chips are filled with a leading check and the value (*Ligne : Courses*).
- A **filter summary row** sits above the results whenever a filter or search is active: *12 opérations, 486,30 €* (spending total, expenses − refunds). With a tag filter it reads as the trip total the spec asks for.
- *Effacer les filtres* text button at the end of the chip row.

## Transaction detail

Android: a pushed screen. Web: the right pane (expanded) or a full page (medium and compact).

```
┌──────────────────────────────────────────┐
│  ←                           ✎     ⊗    │ edit, delete
│                                          │
│  (◎)  Sorties                            │ avatar + line, titleLarge
│                                          │
│        38,00 €                           │ amount.display, ink
│        Dépense, mercredi 9 décembre      │
│                                          │
│  ⊟  Compte          Compte courant       │ list rows, read-only
│  ✎  Description     Ciné avec Léa        │
│  ⌗  Étiquettes      Anniversaire Léa     │
│  ⟳  Compte pour     Décembre             │ only if different from the date's month
│  ⊔  Payée avec      Poche Voyage         │ only if pot-paid
│                                          │
│  Ajoutée le 9 déc. à 20:31               │ bodySmall, pencil
└──────────────────────────────────────────┘
```

- *Modifier* (edit icon, or tapping any field) opens Add in [edit mode](add.md#edit-mode) with that field focused.
- Automatic entries show *Enregistrée toute seule le 5 déc.* in place of *Ajoutée le…*.
- Pot-paid expenses show the linked pending transfer: *180 € à reprendre de la poche Voyage* with *C'est fait*.
- Transfers show *De* and *Vers*; if the transfer settles a savings line: *Épargne : Voyage, décembre*.
- Adjustments show *Ajustement de solde* with the before and after balances; editing opens the [Correct balance](accounts.md#correct-balance) sheet.
- Before-Pocket entries show *Avant Pocket* and only their amount is editable (they have no account).
- Operations in a closed month show `edit_calendar` *Novembre est clôturé. Une modification sera reportée sur décembre.* Edits are allowed ([Month close](../../spec/02-concepts.md#month-close)).

## Web layout

Expanded: [list-detail](../04-layout.md#list-detail-on-web).

```
┌────────────┬──────────────────────────────────────┬──────────────────────────────────┐
│ Sidebar    │ Activité              ‹ Décembre ›   │                                  │
│            │ [⌕ Rechercher une opération      ]   │   (◎) Sorties                    │
│            │ [Ligne][Étiquette][Compte][Période]    │                                  │
│            │                                      │   38,00 €                        │
│            │ Aujourd'hui                 12,90 €  │   Dépense, mercredi 9 décembre   │
│            │ Animaux   Croquettes        12,90 €  │                                  │
│            │                                      │   Compte       Compte courant  ▾ │
│            │                                      │   Description  Ciné avec Léa     │
│            │ Mercredi 9 décembre         95,40 €  │   Étiquettes   [Anniversaire Léa]│
│            │▌Sorties   Ciné avec Léa     38,00 € ◀│   Date         09/12/2026        │
│            │ Carburant Compte courant    50,00 €  │                                  │
│            │ Hors plan Pharmacie          7,40 €  │                                  │
│            │ ...                                  │   Supprimer       [Enregistrer]  │
└────────────┴──────────────────────────────────────┴──────────────────────────────────┘
```

- List pane 480px, rows 48px with the line, description or account, and amount on one line (dense web rows).
- Detail pane is directly editable (inline fields, *Enregistrer* appears when something changed). No separate edit mode on web expanded.
- Selected row: `secondaryContainer` fill; URL becomes `/activity/<id>`.
- Medium and compact: list full width; selecting opens the detail as a page with a back button, and *Modifier* opens the Add dialog in edit mode.
- At large widths (≥ 1200px) the list can show an extra column for tags.

## Content hierarchy

Day headers carry the structure; within a day, the amounts' right edge is the visual spine. The month total is not repeated at the top (Home has it); the filter summary row appears only when filtering, because that's when a total is the question.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Month switcher](../components/pocket-components.md#month-switcher), [Search](../components/system-components.md#search), [Chips](../components/system-components.md#chips), [Day header](../components/pocket-components.md#day-header), [Transaction row](../components/pocket-components.md#transaction-row), [Avatars](../components/pocket-components.md#avatars), [Line progress](../components/pocket-components.md#line-progress), [Schedule summary](../components/pocket-components.md#schedule-summary), [Pending transfer row](../components/pocket-components.md#pending-transfer-row), [Lists](../components/system-components.md#lists), [FAB](../components/system-components.md#fab), [Snackbars](../components/system-components.md#snackbars), [Dialogs](../components/system-components.md#dialogs), [Date and time pickers](../components/system-components.md#date-and-time-pickers), [Pull to refresh](../components/system-components.md#pull-to-refresh), [Empty state](../components/pocket-components.md#empty-state).

## Data

- A transaction belongs to the budget month containing its date, or its *compte pour* month ([Transaction](../../spec/02-concepts.md#transaction)). The list for *Décembre* shows the operations that count for décembre, so a salary dated 4 December that counts for décembre appears here with the `event_repeat` meta, not in novembre.
- Day total = Σ expenses − refunds that day on any line (bills included, since they really left that day), excluding pot-paid expenses, transfers and income. This differs on purpose from *spent* in [Left to spend](../../spec/02-concepts.md#left-to-spend-this-month-one-pool), which leaves bills to *committed*: a day header answers "what left my accounts that day?".
- Filter summary = same rule over the filtered set; when only transfers or income are filtered, the sum of those instead, labelled *12 opérations, +4 800,00 €*.
- Pending transfers are not operations until confirmed; they're listed in Comptes, and shown in the detail of the expense that created them.

## States

| State | What shows |
|---|---|
| **Loading** | Skeleton: two day headers and five rows of static blocks. |
| **Empty month** | [Empty state](../components/pocket-components.md#empty-state): `receipt_long`, *Rien ce mois-ci pour l'instant*, button *Ajouter une dépense*. |
| **No search results** | *Aucune opération pour « vétérinaire »*, text button *Effacer la recherche*. |
| **First month** | Before-Pocket entries listed under a pseudo day header *Avant Pocket* at the bottom of the month, with the `history` avatar. |
| **Closed month** | Normal list; month switcher title shows *Novembre, clôturé*. Rows added after close carry `edit_calendar` *Ajoutée après clôture*. |
| **Future month** | Nothing has happened yet: *Rien ce mois-ci pour l'instant* without the button, plus a text button *Voir le plan de janvier* → Plan for that month. |
| **Offline (Android)** | Queued rows show `sync` meta (*Pas encore envoyée*) until sent; the amount stays ink. Fully usable. |
| **Sync failed** | Failed rows show `sync_problem` *Pas envoyée* with *Réessayer* in their detail. |
| **Offline (web)** | Read-only; edit and delete disabled with a tooltip. |
| **Deleted, undo window** | Row collapses; snackbar *Dépense supprimée*, *Annuler* (about 6s, or until the next action). |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Row | Tap | Transaction detail. |
| Row (Android) | Swipe end-to-start | Delete with undo ([Editing, deleting and undo](../patterns.md#editing-deleting-and-undo)). `GESTURE_THRESHOLD_ACTIVATE` past the threshold. No swipe the other way. |
| Row | Long-press | Nothing in v1 (multi-select edit is *Later*). |
| Detail delete icon | Tap | Deletes immediately and goes back, snackbar with *Annuler*. No confirmation dialog (undo is the safety net). Deleting an automatic entry also asks nothing: it simply turns the line back to *à valider* for that day. |
| Filter chip | Tap | Its picker in a [bottom sheet](../components/system-components.md#bottom-sheets) (Android) or [menu](../components/system-components.md#menus-and-selects) (web). |
| Month switcher | Tap chevrons / title | Previous / next month, month menu. |
| FAB | Tap | Add (expense), then back here with the snackbar. |
| List | Pull down (Android) | Sync. |

**Web keyboard:** `Tab` reaches search, chips, then the list; `↑`/`↓` move between rows in the list (roving focus), `Enter` opens the detail in the right pane, `Escape` in the detail returns focus to the row. `Delete` on a focused row deletes it with the undo snackbar. These are standard list behaviors, not app shortcuts.

## Motion

Delete collapses the row (spatial.default) with fade; undo reverses it. Auto-logged rows get the 2s highlight the first time they're seen. Month switch: shared axis X. List-detail on web: the detail pane cross-fades. See [Smaller moments](../06-motion-haptics.md#smaller-moments).

## Accessibility

- Headings: *Activité* (h1), month name (part of the switcher), day headers as h2, so screen-reader users can jump day by day.
- Row label: *Sorties, 38 euros, Ciné avec Léa, compte courant, mercredi 9 décembre.* Automatic: append *enregistrée toute seule*. Pot-paid: *payée avec la poche Voyage*.
- Swipe to delete has an accessibility action *Supprimer* on each row, so it never depends on the gesture.
- The filter summary row is a live region (polite) so result counts are announced as filters change.
- Search highlights are also conveyed by text (the match count in the summary row).

## Copy

From [09-content.md](../09-content.md): *Activité*, *Opération*, *Dépense*, *Revenu*, *Remboursement*, *Virement*, *Ajustement de solde*, *Hors plan*, *Compte pour novembre*, *Avant Pocket*, *Étiquettes*, *Rien ce mois-ci pour l'instant*, *Ajouter une dépense*, *Aucune opération pour « vétérinaire »*, *Effacer la recherche*, *Dépense supprimée*, *Annuler*, *C'est fait*, *Modifié après clôture : −12 €*, *Payé avec la poche…*.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Rechercher une opération*, *Ligne*, *Compte*, *Période*, *Type*, *Ligne : Courses*, *Effacer les filtres*, *12 opérations, 486,30 €*, *Virement vers Voyage*, *Payée avec la poche Voyage*, *Enregistrée toute seule le 5 déc.*, *Ajoutée le 9 déc. à 20:31*, *Ajoutée après clôture*, *Novembre est clôturé. Une modification sera reportée sur décembre.*, *Novembre, clôturé*, *Ce mois-ci*, *Ajouter*, *Changer pour ce mois seulement* (exists as action), *Voir le plan de janvier*, *Pas encore envoyée*, *Pas envoyée*, *Épargne : Voyage, décembre*.
