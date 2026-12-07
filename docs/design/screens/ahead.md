# Ahead (À venir): coming months and year grid

**Answers:** what will the next months look like if things go to plan, and how did each line do across the year?

Two views of the plan over time:

- **Les mois à venir**: the next 12 budget months, each with its expected margin, pot balances and loan balances, all computed from the plan ([Coming months](../../spec/02-concepts.md#coming-months)). On Android and web.
- **Vue année**: the Notion table done right: lines down, months across, real and planned never in the same style ([Year grid](../../spec/03-features.md#looking-ahead)). Web only (compact web included, with horizontal scroll).

Everything future is pencil. Pattern: [Planned vs real](../patterns.md#planned-vs-real).

Routes: Android `/(tabs)/plan?view=ahead` (the _À venir_ segment of Plan); web `/ahead` (coming months) and `/ahead/year?year=2026` (year grid).

## Entry points

- Android: Plan tab, segmented button _À venir_.
- Web: sidebar _À venir_; the page has its own segmented button _Les mois à venir | Vue année_.
- Home on a future month: _Voir les mois à venir_.
- Pot detail and loan detail: _Voir la projection_ (opens coming months scrolled to that pot or loan).
- Month close summary (web): _Voir la vue année_.

## The example

Today is jeudi 10 décembre 2026; Pocket has been used since juillet 2026. Base monthly plan: income 2 580 €; bills 1 188,48 €; savings 329,17 € (Voyage 200 € until juin 2027, Épargne générale 100 €, Provision assurance auto 29,17 €); spending 225 € plus _Courses_ at 35 € a week (155 € in a 31-day month, 150 € in 30 days, 140 € in 28).

| Month 2027       | Days | Marge prévue         | Note                                                                                   |
| ---------------- | ---- | -------------------- | -------------------------------------------------------------------------------------- |
| Janvier          | 31   | 682,35 €             |                                                                                        |
| Février          | 28   | 697,35 €             | _Courses_ 140 €                                                                        |
| Mars             | 31   | 652,36 €             | _Stockage en ligne_ 29,99 € (yearly subscription)                                      |
| Avril            | 30   | 687,35 €             |                                                                                        |
| Mai              | 31   | 682,35 €             |                                                                                        |
| Juin             | 30   | 687,35 €             | _Voyage_ reaches 3 000 €, last 200 € transfer                                          |
| Juillet          | 31   | 882,35 €             | _Assurance auto_ 350 € paid by the provision (not in the margin); Voyage savings ended |
| Août to Novembre |      | 882,35 € or 887,35 € |                                                                                        |
| Décembre         | 31   | 882,35 €             | Last _Prêt étudiant_ payment                                                           |

## Android layout: coming months

```
┌──────────────────────────────────────────┐
│  Plan                          ↻    ⋮    │
│  ┌──────────────────┬─────────────────┐  │
│  │ Lignes           │ ✓ À venir       │  │ segmented buttons
│  └──────────────────┴─────────────────┘  │
│                                          │
│  Les mois à venir                        │ titleMedium
│  Calculés à partir du plan.              │ bodySmall, pencil
│                                          │
│  Janvier 2027               682,35 €  ▾  │ Coming month row: name, margin
│  5 janv. → 4 févr.        Marge prévue   │ (pencil, slanted)
│                                          │
│  Février                    697,35 €  ▾  │ year shown only on change
│  5 févr. → 4 mars                        │ of year and for January
│                                          │
│  Mars                       652,36 €  ▴  │ expanded row
│  5 mars → 4 avr.                         │
│  ┊ Revenus prévus            2 580 €     │ inline detail, pencil
│  ┊ Charges prévues        1 218,47 €     │
│  ┊ Épargne prévue           329,17 €     │
│  ┊ Dépenses courantes         380 €      │
│  ┊ Ce mois-ci : Stockage en ligne        │ month notes
│  ┊ 29,99 €                               │
│  ┊ Poches                                │
│  ┊ ⌓ Voyage                  2 400 €     │ projected end-of-month
│  ┊ ⌓ Épargne générale        2 500 €     │
│  ┊ ⌓ Provision assurance auto 233,36 €   │
│  ┊ Prêts                                 │
│  ┊ Prêt auto                  2 592 €    │
│  ┊ Prêt étudiant                855 €    │
│  ┊ Voir le plan de mars                  │ text button → Plan for mars
│                                          │
│  Avril                      687,35 €  ▾  │
│  ...                                     │
│  Juillet                    882,35 €  ▾  │
│  Assurance auto payée par la provision   │ one-line note when collapsed
│  ...                                     │
├──────────────────────────────────────────┤
│  ⌂ Accueil  ▤ Activité  ✎ Plan  ▣ Comptes│
└──────────────────────────────────────────┘
```

- 12 rows, janvier 2027 to décembre 2027. The current month is not listed: Home answers for it.
- Each collapsed row shows the month, its date range when it isn't a calendar month, and the margin. A one-line note appears under the collapsed row only for notable events: a pot reaching its target, a pot-paid bill, a line starting or ending, a negative margin.
- Expanding a row shows the four plan totals, the month's notable items, projected pot balances and loan balances at the end of that month, and _Voir le plan de mars_.
- All amounts are pencil. Planned amounts drop zero cents (`2 580 €`).
- The FAB _Ajouter_ of the Plan tab is hidden on _À venir_ (nothing to add here).

## Web layout: coming months

Wide page (max 1440px).

```
┌────────────┬───────────────────────────────────────────────────────────────────────────────────────────┐
│ Sidebar    │ À venir                                  ┌─────────────────────┬────────────┐            │
│            │                                          │✓ Les mois à venir   │ Vue année  │            │
│            │ Calculés à partir du plan.               └─────────────────────┴────────────┘            │
│            │                                                                                           │
│            │ Marge prévue                                                                              │
│            │  ┊▔▔┊ ┊▔▔┊ ┊▔▔┊ ┊▔▔┊ ┊▔▔┊ ┊▔▔┊ ┊▔▔▔┊ ┊▔▔▔┊ ┊▔▔▔┊ ┊▔▔▔┊ ┊▔▔▔┊ ┊▔▔▔┊                   │ pencil bars
│            │  ┊//┊ ┊//┊ ┊//┊ ┊//┊ ┊//┊ ┊//┊ ┊///┊ ┊///┊ ┊///┊ ┊///┊ ┊///┊ ┊///┊                   │ (hatched,
│            │  janv. févr. mars avr. mai  juin juil.  août  sept.  oct.  nov.  déc.                     │ dashed)
│            │                                                                                           │
│            │              janv.   févr.   mars    avr.    mai     juin    juil.   ...   déc.          │ sticky header
│            │ Revenus      2 580   2 580   2 580   2 580   2 580   2 580   2 580   ...   2 580         │ table, euros,
│            │ Charges      1 188   1 188   1 218   1 188   1 188   1 188   1 188   ...   1 188         │ pencil
│            │ Épargne        329     329     329     329     329     329     129   ...     129         │
│            │ Dép. cour.     380     365     380     375     380     375     380   ...     380         │
│            │ Marge prévue   682     697     652     687     682     687     882   ...     882         │ titleSmall
│            │                                                                                           │
│            │ Poches                                                                                    │
│            │ Voyage       2 000   2 200   2 400   2 600   2 800   3 000   3 000   ...   3 000         │
│            │ Ép. générale 2 300   2 400   2 500   2 600   2 700   2 800   2 900   ...   3 400         │
│            │ Provision       175     204     233     263     292     321      29   ...     175         │
│            │ Prêts                                                                                     │
│            │ Prêt auto    3 024   2 808   2 592   2 376   2 160   1 944   1 728   ...     648         │
│            │ Prêt étud.   1 045     950     855     760     665     570     475   ...       0         │
└────────────┴───────────────────────────────────────────────────────────────────────────────────────────┘
```

- Months run across, as in the year grid, so the two views read the same way. Figures are rounded to the euro in the table ([Money](../03-typography.md#money)); hovering a cell shows the exact amount in a [tooltip](../components/system-components.md#tooltips).
- The bar strip above the table shows the margin per month as pencil bars (dashed outline, hatch fill), per [08-data-viz.md](../08-data-viz.md). It exists because 12 margins are easier to compare as heights; it repeats the table's last row, which stays the accessible source.
- Notable months get a small `info` icon in their column header, with the notes in a tooltip and in the column's click-through.
- Clicking a column header opens Plan for that month (`/plan?month=2027-03`).
- **Medium:** the same table scrolls horizontally with a sticky first column; the bar strip is hidden.
- **Compact:** the Android list.

## Web layout: year grid

```
┌────────────┬──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar    │ À venir                        [ Les mois à venir | ✓ Vue année ]             │
│            │ Montants en €, arrondis à l'euro                                             │
│            │                  │ 2026                                  │ 2027               │ year row
│            │ Ligne            │ sept. ● │ oct. ● │ nov. ○ │ ░déc.░ ○  │ janv. ○ │ févr. ○ │ déc. highlighted
│            │ Revenus          │   2 580 │  2 580 │  2 592 │    2 580  │   2 580 │   2 580 │
│            │                  │   2 580 │  2 580 │  2 580 │    2 580  │         │         │
│            │  Salaire         │   2 400 │  2 400 │  2 412 │    2 400  │   2 400 │   2 400 │
│            │                  │   2 400 │  2 400 │  2 400 │    2 400  │         │         │
│            │  Électricité     │      69 │     70 │     71 │    ┊68┊   │      68 │      68 │ déc. still due:
│            │                  │      68 │     68 │     68 │      68   │         │         │ dashed, pencil
│            │ Sorties          │      60 │     62 │     49 │      80   │      60 │      60 │
│            │                  │      60 │     60 │     60 │      60   │         │         │
│            │ …                                                                            │
│            │ Hors plan        │     120 │     45 │    521 │      24   │         │         │ real only
│            │ Reste du mois    │      95 │    231 │ à clôturer │  786  │     702 │     702 │ sticky totals row
│            │                  │      80 │    190 │    140 │     690   │         │         │
└────────────┴──────────────────────────────────────────────────────────────────────────────┘
```

The grid itself is specified in [Year grid](../components/pocket-components.md#year-grid). On this screen:

- **One continuous timeline** from Pocket's first budget month to 12 months ahead, with a year row above the month headers. No year switcher and no yearly total: time doesn't restart ([../../spec/01-vision.md](../../spec/01-vision.md)). On open it's scrolled so the current month is the fourth visible column.
- **Cells:** past and current months show real (ink, `amount.small`) above planned (pencil, `amount.caption`); future months show one planned figure. Rows are 40px ([04-layout.md](../04-layout.md#fixed-sizes)).
- **Current month (décembre):** its header carries the highlighter, the screen's one highlight. Due items not yet confirmed show their planned amount in pencil with the dashed outline.
- **Rows:** plan order, group subtotal rows with the group avatar, _Hors plan_ (real only), and the sticky _Reste du mois_ row: closed months show the snapshot leftover over the planned margin, the current month _Reste à dépenser_ now over its margin, future months the expected margin. A month still to close reads _à clôturer_.
- Cells round to the euro; the cell popover shows exact real and planned.
- **Compact and medium:** the same grid, horizontally scrollable with the sticky first column; on compact a one-line note above it: _La vue année se lit mieux sur un grand écran._

### Year grid cell popover

Clicking a cell opens a small popover (a [menu](../components/system-components.md#menus-and-selects) surface):

```
  Courses, novembre
  Réel        141,30 €
  Prévu       150 €
  Voir les opérations
```

Future and current months add _Changer pour ce mois seulement_ (opens the override sheet) and _Modifier la ligne_.

## Content hierarchy

Coming months: the margin per month is the figure; totals and projections are the detail behind it. Year grid: the line names (sticky) and the current month column (highlighted) are the anchors; the reader scans across a row.

## Components

[Segmented buttons](../components/system-components.md#segmented-buttons), [Coming month row](../components/pocket-components.md#coming-month-row), [Year grid](../components/pocket-components.md#year-grid), [Money](../components/pocket-components.md#money), [Avatars](../components/pocket-components.md#avatars), [Lists](../components/system-components.md#lists), [Tooltips](../components/system-components.md#tooltips), [Menus and selects](../components/system-components.md#menus-and-selects), [Bottom sheets](../components/system-components.md#bottom-sheets) (override sheet), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure                         | Formula                                                                                                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Marge prévue_                 | Σ income planned − Σ bills planned (except bills paid from a pot) − Σ savings planned − Σ spending planned ([Coming months](../../spec/02-concepts.md#coming-months)) |
| Spending planned, weekly lines | weekly amount × days in that budget month ÷ 7                                                                                                                         |
| Pot projection                 | balance today + Σ planned savings into it − Σ pot-paid bills from it, month by month, never below zero                                                                |
| Loan projection                | remaining today − Σ planned payments, month by month, until 0                                                                                                         |
| Year grid, closed month        | the month's snapshot: real over planned                                                                                                                               |
| Year grid, current month       | real so far / planned                                                                                                                                                 |
| Year grid, future month        | planned                                                                                                                                                               |
| Year grid _Reste du mois_      | the closed month's leftover, adjusted by any change after close                                                                                                       |

Pending transfers (_à reprendre_) are counted in pot projections from the month they're created (the money is already owed).

## States

| State                                                             | What shows                                                                                                                                                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**                                                       | Coming months: 12 skeleton rows. Year grid: header plus skeleton rows.                                                                                                                         |
| **No plan**                                                       | [Empty state](../components/pocket-components.md#empty-state): `calendar_view_month`, _Rien de prévu pour l'instant_, button _Ajouter une ligne_.                                              |
| **Negative margin month**                                         | Margin in pencil with the real minus sign (`−48 €`); collapsed-row note _Le plan dépasse les revenus prévus de 48 €._ No color.                                                                |
| **Pot reaches its target**                                        | Note _Objectif Voyage atteint_; projection stops growing only if the savings line ends.                                                                                                        |
| **Pot would go below zero** (a pot-paid bill bigger than the pot) | Projection stops at 0 and the note says _La provision ne couvre que 320,87 € de l'assurance auto. Les 29,13 € restants comptent dans juillet._ and that month's margin includes the shortfall. |
| **Loan ends**                                                     | Note _Dernier paiement du prêt étudiant_; the loan row disappears after that month.                                                                                                            |
| **First month (year grid)**                                       | The grid starts at the current month: it's the first column with real data, followed by 12 planned months. _Avant Pocket_ entries count in its real figures.                                   |
| **Past month not closed** (novembre here)                         | Real figures in ink; header _Novembre, à clôturer_; the _Reste du mois_ cell reads _à clôturer_ and links to [month close](month-close.md).                                                    |
| **Closed month changed after close**                              | `edit_calendar` icon in the column header with the tooltip _Modifié après clôture : −12 €_.                                                                                                    |
| **Offline (Android)**                                             | Computed from local data; works.                                                                                                                                                               |
| **Offline (web)**                                                 | Readable with the app-level banner.                                                                                                                                                            |

## Interactions

| Target                         | Gesture         | Result                                        |
| ------------------------------ | --------------- | --------------------------------------------- |
| Coming month row               | Tap             | Expand / collapse (one at a time on Android). |
| _Voir le plan de mars_         | Tap             | Plan _Lignes_ for mars.                       |
| Pot or loan in an expanded row | Tap             | Its detail in Comptes.                        |
| Web column header              | Click           | Plan for that month.                          |
| Year grid cell                 | Click / `Enter` | Cell popover.                                 |
| Any row                        | Long-press      | Nothing.                                      |

**Web keyboard, year grid:** the grid is an ARIA `grid`: arrow keys move between cells, `Home` / `End` jump to the row's first and last month, `Ctrl+Home` to the first cell, `Enter` opens the popover, `Escape` closes it. Only one cell is in the tab order (roving tabindex). These are standard grid keys, not app shortcuts.

## Motion

_Lignes ↔ À venir_ and year switching: shared axis X. Row expand: height spring and chevron rotation. Grid cells don't animate when values change ([Motion system](../06-motion-haptics.md#motion-system): numbers in tables use the standard scheme, no overshoot).

## Accessibility

- Headings: _À venir_ (h1), _Les mois à venir_ / _Vue année_ (h2), on Android each month row is a heading-level button.
- Coming month row: _Mars 2027, marge prévue 652 euros 36. Ce mois-ci : stockage en ligne, 29 euros 99. Développer._
- Every figure on these screens is planned except closed and current real figures; planned ones are announced with _prévu_.
- Year grid: row headers are line names; column headers are month names with state (_Décembre, en cours_; _Novembre, clôturé_). Cell label: _Courses, novembre, réel 141 euros 30, prévu 150 euros._
- The bar strip has `aria-hidden="true"`; the table carries the data.
- The highlighter on the current month is backed by the words _en cours_ in the header.

## Copy

From [09-content.md](../09-content.md): _Les mois à venir_, _À venir_, _Marge prévue_, _Vue année_, _Reste du mois_, _prévu_, _Réel_, _Changer pour ce mois seulement_, _Modifié après clôture : −12 €_, _Poche_, _Prêt_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Calculés à partir du plan._, _Charges prévues_, _Épargne prévue_, _Ce mois-ci : Stockage en ligne 29,99 €_, _Poches_, _Prêts_, _Voir le plan de mars_, _Assurance auto payée par la provision_, _Objectif Voyage atteint_, _Dernier paiement du prêt étudiant_, _Voir la projection_, _Voir la vue année_, _en cours_, _à clôturer_, _Novembre, à clôturer_, _Montants en €, arrondis à l'euro_, _Voir les opérations_, _La vue année se lit mieux sur un grand écran._, _Rien de prévu pour l'instant_, _La provision ne couvre que 320,87 € de l'assurance auto. Les 29,13 € restants comptent dans juillet._
