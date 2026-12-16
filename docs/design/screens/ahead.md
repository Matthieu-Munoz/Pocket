# Ahead (À venir): coming months and year grid

[Motion decisions](../motion/coverage.md#interaction-ahead.detail.open-a-coming-month) · [Play the reference](../motion-library.html#interaction-ahead.detail.open-a-coming-month) · `pnpm motion:find ahead`

**Answers:** what will the next months look like if things go to plan, and how did each line do across the year?

Two views of the plan over time:

- **Les mois à venir**: the next 12 budget months, each with its expected margin (plus, on web, pot and loan balances), all computed from the plan ([Coming months](../../spec/02-concepts.md#coming-months)). On Android and web.
- **Vue année**: the Notion table done right: lines down, months across, real and planned never in the same style ([Year grid](../../spec/03-features.md#looking-ahead)). Web only (compact web included, with horizontal scroll).

Everything future is pencil. Pattern: [Planned vs real](../patterns.md#planned-vs-real).

Routes: Android `/(tabs)/plan?view=ahead` (the _À venir_ segment of Plan); web `/ahead` (coming months) and `/ahead/year?year=2026` (year grid).

## Entry points

- Android: Plan tab, segmented button _À venir_.
- Web: sidebar _À venir_; the page has its own segmented button _Les mois à venir | Vue année_.
- Home on a future month: _Voir les mois à venir_.
- Pot detail and loan detail: _Voir la projection_ (web: opens coming months scrolled to that pot's or loan's row of the table; Android: opens the list, where the pot's or loan's milestones are chips).
- Month close summary (web): _Voir la vue année_.

## The example

Today is jeudi 10 décembre 2026; Pocket has been used since juillet 2026. Base monthly plan ([README.md](README.md#example-data)): income 2 580 €; bills 1 188,48 €; savings 329,17 € (Voyage 200 € until juin 2027, Épargne générale 100 €, Provision assurance auto 29,17 €); spending 325 € (Carburant 80 €, Sorties 60 €, Coiffeur 25 €, Cadeaux 120 €, Animaux 40 €) plus _Courses_ at 35 € a week (155 € in a 31-day month, 150 € in 30 days, 140 € in 28). So _Marge prévue_ = 2 580 − 1 188,48 − 329,17 − 325 − _Courses_ = 737,35 − _Courses_. The _Ordinateur_ instalment illustrates the instalment components only and isn't counted here.

| Month 2027       | Days | Marge prévue         | Note                                                                                                              |
| ---------------- | ---- | -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Janvier          | 31   | 582,35 €             | 737,35 − 155; _Dépenses prévues_ 1 997,65 €                                                                       |
| Février          | 28   | 597,35 €             | _Courses_ 140 €                                                                                                   |
| Mars             | 31   | 552,36 €             | _Stockage en ligne_ 29,99 € (yearly subscription, le 20 mars): 582,35 − 29,99                                     |
| Avril            | 30   | 587,35 €             |                                                                                                                   |
| Mai              | 31   | 582,35 €             |                                                                                                                   |
| Juin             | 30   | 587,35 €             | Last 200 € into _Voyage_, which ends at 2 820 € (1 800 − 180 owed back + 6 × 200), short of its 3 000 € objective |
| Juillet          | 31   | 782,35 €             | Voyage savings ended (+200 €); _Assurance auto_ 350 € on the 30th paid by the provision (not in the margin)       |
| Août to Novembre |      | 782,35 € or 787,35 € | 31-day or 30-day month                                                                                            |
| Décembre         | 31   | 782,35 €             | Last _Prêt étudiant_ payment                                                                                      |

Projected end-of-month balances: _Voyage_ 1 820 € (janvier) then +200 € a month to 2 820 € in juin; _Épargne générale_ 4 180 € (janvier) then +100 € a month; _Provision assurance auto_ 175,02 € (janvier), +29,17 € a month to 320,87 € in juin, 0,04 € in juillet (350,04 − 350), then 29,21 € in août; _Prêt auto_ 3 024 € (janvier), −216 € a month; _Prêt étudiant_ 1 045 € (janvier), −95 € a month, 0 in décembre 2027.

## Android layout: coming months

```
┌──────────────────────────────────────────┐
│  Plan                          ↻    ⋮    │ title row (no swipe): autorenew
│                                          │ (Abonnements), more_vert; no month strip:
├──────────────────────────────────────────┤ the segment shows many months
│  ┌──────────────────┬─────────────────┐  │
│  │ Lignes           │ ✓ À venir       │  │ segmented buttons
│  └──────────────────┴─────────────────┘  │
│                                          │
│  Les mois à venir                        │ titleMedium
│  Calculés à partir du plan.              │ bodySmall, pencil
│                                          │
│  Janvier 2027     Marge prévue 582,35 €  │ Coming month row: month titleMedium, then Marge prévue end-aligned on the same line
│  ┊/////////////////////////┊             │ pencil bar, scale shared by all rows
│  Revenus 2 580 €                         │ bodySmall, pencil amounts: on the first
│  Dépenses prévues 1 997,65 €             │ row, then only where it changes
│                                          │
│  Février 2027     Marge prévue 597,35 €  │ year always shown; label bodyMedium, amount.title, pencil
│                                  +15 €   │ the difference from the month above,
│  ┊//////////////////////////┊            │ amount.small, pencil
│  Dépenses prévues 1 982,65 €             │
│                                          │
│  Mars 2027        Marge prévue 552,36 €  │
│                               −44,99 €   │
│  ┊////////////////////////┊              │
│  Dépenses prévues 2 027,64 €             │
│  ...                                     │
│  Juillet 2027     Marge prévue 782,35 €  │
│                                 +195 €   │
│  ┊//////////////////////////////////┊    │
│  Dépenses prévues 1 797,65 €             │
│  ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  │ projection chip
│  ┊ ⌓ Assurance auto payée par la      ┊  │
│  ┊   provision                        ┊  │
│  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘  │
│  ...                                     │
│ ╭─────────────────────────────╮ ▔▔▔▔▔▔   │ navigation dock, Plan selected; the Add
│ │  ⌂    ▤    (✎ Plan)     ▣   │ │ +  │   │ button beside it
│ ╰─────────────────────────────╯ ╲__╱     │
└──────────────────────────────────────────┘
```

- 12 rows, janvier 2027 to décembre 2027, each a [Coming month row](../components/pocket-components.md#coming-month-row). The current month is not listed: Home answers for it.
- Each row shows the month with its year and, on the same line and end-aligned, _Marge prévue_ with the figure (when they don't fit, _Marge prévue_ and the figure wrap to a second line, still end-aligned), the pencil bar on a scale shared by all rows, and the _Revenus_ / _Dépenses prévues_ line. Projection chips appear only for notable events computed from the savings and bill lines: a pot reaching its target (_Voyage atteint 3 000 €_), a pot-paid bill (_Assurance auto payée par la provision_), a loan or instalment ending (_Prêt étudiant terminé_ in décembre 2027).
- **A row shows what changes** (_Phase 7, wave 7g_, audit H2): the margin carries its difference from the month above it (_+195 €_, `amount.small` pencil, under the margin on its column; nothing when it's the same), and _Revenus_ shows only when it isn't the month above's. The first row has no month above it: it shows _Revenus_ once, and no difference. The spoken row keeps every figure.
- Tapping a row opens that month's plan, line by line (Home's future-month view, [home.md](home.md#states)). Rows don't expand: projected pot and loan balances are in the web table; on Android their milestones are the chips, and each pot and loan detail carries its own projection line.
- All amounts are pencil. Planned amounts drop zero cents (`2 580 €`).
- The Add button beside the dock still adds an expense here, as on every tab (D38); _À venir_ itself has nothing to add.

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
│            │ À date fixe  1 188   1 188   1 218   1 188   1 188   1 188   1 188   ...   1 188         │ pencil; in full: Dépenses à date fixe
│            │ Épargne        329     329     329     329     329     329     129   ...     129         │
│            │ Au fil du m.   480     465     480     475     480     475     480   ...     480         │
│            │ Marge prévue   582     597     552     587     582     587     782   ...     782         │ titleSmall
│            │                                                                                           │
│            │ Poches                                                                                    │
│            │ Voyage       1 820   2 020   2 220   2 420   2 620   2 820   2 820   ...   2 820         │
│            │ Ép. générale 4 180   4 280   4 380   4 480   4 580   4 680   4 780   ...   5 280         │
│            │ Provision       175     204     233     263     292     321       0   ...     146         │
│            │ Prêts                                                                                     │
│            │ Prêt auto    3 024   2 808   2 592   2 376   2 160   1 944   1 728   ...     648         │
│            │ Prêt étud.   1 045     950     855     760     665     570     475   ...       0         │
└────────────┴───────────────────────────────────────────────────────────────────────────────────────────┘
```

- Months run across, as in the year grid, so the two views read the same way. Figures are rounded to the euro in the table ([Money](../03-typography.md#money)); hovering a cell shows the exact amount in a [tooltip](../components/system-components.md#tooltips). Each cell is its own exact amount rounded, so a column's rows may not add up to its rounded margin (583 against 582): no cell is adjusted to force the sum, since that would show a figure that is wrong. The exact amounts are in the tooltips (_Phase 7, decided 15 December on the owner's delegation_, audit question 1).
- The bar strip above the table shows the margin per month as pencil bars (dashed outline, hatch fill), per [08-data-viz.md](../08-data-viz.md). It exists because 12 margins are easier to compare as heights; it repeats the table's last row, which stays the accessible source.
- Notable months get a small `info` icon in their column header, with the notes in a tooltip and in the column's click-through.
- Clicking a column header opens Plan for that month (`/plan?month=2027-03`).
- **Medium:** the same table scrolls horizontally with a sticky first column; the bar strip is hidden.
- **Compact:** the Android list.

## Web layout: year grid

```
┌────────────┬──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar    │ À venir                        [ Les mois à venir | ✓ Vue année ]             │
│            │ Montants en €, arrondis à l’euro                                             │
│            │                  │ 2026                                  │ 2027               │ year row
│            │ Ligne            │ sept. ● │ oct. ● │ nov. ● ✎ │ ░déc.░ ○│ janv. ○ │ févr. ○ │ déc. highlighted
│            │ Revenus          │   2 580 │  2 580 │    2 580 │   2 580 │   2 580 │   2 580 │
│            │                  │   2 580 │  2 580 │    2 580 │   2 580 │         │         │
│            │  Salaire         │   2 400 │  2 400 │    2 400 │   2 400 │   2 400 │   2 400 │
│            │                  │   2 400 │  2 400 │    2 400 │   2 400 │         │         │
│            │  Électricité     │      69 │     70 │       71 │   ┊68┊  │      68 │      68 │ déc. still due:
│            │                  │      68 │     68 │       68 │     68  │         │         │ dashed, pencil
│            │ Sorties          │      52 │     55 │       49 │     80  │      60 │      60 │
│            │                  │      60 │     60 │       60 │     60  │         │         │
│            │ …                                                                            │
│            │ Hors plan        │      37 │     41 │    524 ✎ │     43  │         │         │ real only
│            │ Fin du mois      │      95 │    231 │      126 │    508  │     582 │     597 │ sticky totals row
│            │                  │     587 │    582 │      587 │    552  │         │         │
└────────────┴──────────────────────────────────────────────────────────────────────────────┘
```

The grid itself is specified in [Year grid](../components/pocket-components.md#year-grid). On this screen:

- **One continuous timeline** from Pocket's first budget month to 12 months ahead, with a year row above the month headers. No year switcher and no yearly total: time doesn't restart ([../../spec/01-vision.md](../../spec/01-vision.md)). On open it's scrolled so the current month is the fourth visible column.
- **Cells:** past and current months show real (ink, `amount.small`) above planned (pencil, `amount.caption`); future months show one planned figure. Two-figure rows are 48px (`size.yearGridRow`, [04-layout.md](../04-layout.md#fixed-sizes)), month columns at least 96px (`size.yearGridColumn`) after the 240px line column (`size.yearGridLabelColumn`).
- **Current month (décembre):** its header carries the highlighter, the screen's one highlight. Due items not yet confirmed show their planned amount in pencil with the dashed outline.
- **Rows:** plan order, group subtotal rows with the group avatar, _Hors plan_ (real only), and the sticky _Fin du mois_ row: closed months show the snapshot leftover over the planned margin, the current month _Reste à dépenser_ (the same figure as Home's) over its margin, future months the expected margin. A past month not yet closed reads _à clôturer_ (none in this example: novembre was closed on 5 décembre).
- Cells round to the euro, each on its own, never forced to add up to a rounded total (Phase 7, audit question 1); the hover or focus tooltip shows exact real and planned.
- **A cell over its plan** (a bill, spending or savings line, or its group's subtotal, whose real is above its planned; never income, a future month or _Fin du mois_): a 4px band of the ink overspend hatch (`pocket.over` stripes, 2px every 5px at 135°, on `pocket.overTrack`) across the bottom of the cell, inside its padding so the row keeps its 48px, and the real figure at weight 600. Two cues without color, so it reads in greyscale; the tooltip and the cell's name already say _3,20 € de plus que prévu_ (novembre's Électricité, 71 over 68).
- **Closed months show current figures:** changes after close are included, and the cell that changed carries `edit_calendar` after its figure (novembre's _Hors plan_, which received the late 12 € expense) as well as the column header. _Fin du mois_ is the exception: it keeps the leftover of the close day (novembre 126, from 126,40 €), because the 12 € were carried into décembre, whose figure already includes them; subtracting them here too would count them twice.
- **Clicking a cell** goes straight to its detail, with no popover: a real cell (past or current month) opens Activity filtered to that line and month; a planned cell (future month) opens the line editor at that month, with _Changer pour ce mois seulement_.
- **Compact and medium:** the same grid, horizontally scrollable with the sticky first column; on compact a one-line note above it: _La vue année se lit mieux sur un grand écran._

## Content hierarchy

Coming months: the margin per month is the figure; totals and projections are the detail behind it. Year grid: the line names (sticky) and the current month column (highlighted) are the anchors; the reader scans across a row.

## Components

[Segmented buttons](../components/pocket-controls.md#segmented-buttons), [Coming month row](../components/pocket-components.md#coming-month-row), [Year grid](../components/pocket-components.md#year-grid), [Money](../components/pocket-components.md#money), [Avatars](../components/pocket-components.md#avatars), [Lists](../components/system-components.md#lists), [Tooltips](../components/system-components.md#tooltips), [Bottom sheets](../components/system-components.md#bottom-sheets) (override sheet), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure                         | Formula                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _Marge prévue_                 | Σ income planned − Σ bills planned (except bills paid from a pot) − Σ savings planned − Σ spending planned ([Coming months](../../spec/02-concepts.md#coming-months))          |
| Spending planned, weekly lines | the month base (`weeklyBase`): with a day, weekly amount × the number of times that day falls in that budget month; with no day, weekly amount × days in that budget month ÷ 7 |
| Pot projection                 | balance today + Σ planned savings into it − Σ pot-paid bills from it, month by month, never below zero                                                                         |
| Loan projection                | remaining today − Σ planned payments, month by month, until 0                                                                                                                  |
| Year grid, closed month        | current real figures, including changes after close (changed cells marked `edit_calendar`), over the snapshot's planned amounts                                                |
| Year grid, current month       | real so far / planned                                                                                                                                                          |
| Year grid, future month        | planned                                                                                                                                                                        |
| Year grid _Fin du mois_        | the closed month's leftover as closed (changes after close are carried into the open month)                                                                                    |

Pending transfers (_à reprendre_) are counted in pot projections from the month they're created (the money is already owed).

## States

| State                                                             | What shows                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading**                                                       | Coming months: 12 skeleton rows. Year grid: header plus skeleton rows.                                                                                                                                                                                             |
| **No plan**                                                       | [Empty state](../components/pocket-components.md#empty-state): `calendar_view_month`, _Rien de prévu pour l’instant_, button _Ajouter une ligne_.                                                                                                                  |
| **Negative margin month**                                         | Margin in pencil with the real minus sign (`−120 €`); the bar extends left of the zero line and the row adds _Le plan dépasse les revenus de 120 €._ No color.                                                                                                     |
| **Pot reaches its target**                                        | Projection chip _Voyage atteint 3 000 €_ in that month; the projection stops growing only if the savings line ends. (Not in this example: Voyage ends at 2 820 € in juin.)                                                                                         |
| **Pot would go below zero** (a pot-paid bill bigger than the pot) | Projection stops at 0 and the row says _La provision ne couvre que 320,87 € de l’assurance auto. Les 29,13 € restants comptent dans juillet._ (what would happen if the bill came on the 12th, before July's 29,17 €); that month's margin includes the shortfall. |
| **Loan ends**                                                     | Projection chip _Prêt étudiant terminé_ in its last month (décembre 2027); the loan row of the web table shows 0 and disappears after that month.                                                                                                                  |
| **First month (year grid)**                                       | The grid starts at the current month: it's the first column with real data, followed by 12 planned months. _Avant Pocket_ entries count in its real figures.                                                                                                       |
| **Past month not closed**                                         | Real figures in ink; header _Novembre, à clôturer_; the _Fin du mois_ cell reads _à clôturer_ and links to [month close](month-close.md). (In the example novembre is closed.)                                                                                     |
| **Closed month changed after close**                              | `edit_calendar` icon in the column header with the tooltip _Modifié après clôture : −12 €_ (novembre in the example).                                                                                                                                              |
| **Offline (Android)**                                             | Computed from local data; works.                                                                                                                                                                                                                                   |
| **Offline (web)**                                                 | Computed from the browser's store; works.                                                                                                                                                                                                                          |

## Interactions

| Target            | Gesture         | Result                                                                                                        |
| ----------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| Coming month row  | Tap             | That month's plan (Home's future-month view).                                                                 |
| Web column header | Click           | Plan for that month.                                                                                          |
| Year grid cell    | Click / `Enter` | Real cell: Activity filtered to that line and month. Planned cell: the line editor at that month. No popover. |
| Any row           | Long-press      | Nothing.                                                                                                      |

**Web keyboard, year grid:** the grid is an ARIA `grid`: arrow keys move between cells, `Home` / `End` jump to the row's first and last month, `Ctrl+Home` to the first cell, `Enter` opens the cell (Activity or the line editor), `Escape` closes a tooltip. Only one cell is in the tab order (roving tabindex). These are standard grid keys, not app shortcuts.

## Motion

_Lignes ↔ À venir_ and _Les mois à venir ↔ Vue année_: shared axis X. Coming month bars grow from zero on first display (standard spring, staggered 20ms) and morph on plan changes; reduced motion: none. Grid cells cross-fade when values change, without moving ([Other changes](../06-motion-haptics.md#other-changes)).

## Accessibility

- Headings: _À venir_ (h1), _Les mois à venir_ / _Vue année_ (h2). On Android each month row is one focus stop with button role.
- Coming month row ([Coming month row](../components/pocket-components.md#coming-month-row)): _Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65._ With a chip: _Juillet 2027, marge prévue 782 euros 35, 195 euros de plus qu’en juin, revenus 2580 euros prévus, dépenses prévues 1797 euros 65, assurance auto payée par la provision._ The parts are joined with commas, as in the component.
- Every figure on these screens is planned except closed and current real figures; planned ones are announced with _prévu_.
- Year grid: row headers are line names; column headers are month names with state (_Décembre, en cours_; _Novembre, clôturé_). Cell label: _Courses, novembre, réel 141 euros 30, prévu 150 euros._
- The bar strip has `aria-hidden="true"`; the table carries the data.
- The highlighter on the current month is backed by the words _en cours_ in the header.

## Copy

From [09-content.md](../09-content.md): _Les mois à venir_, _À venir_, _Marge prévue_, _Vue année_, _Fin du mois_, _Reste du mois_, _Reste à dépenser_, _prévu_, _Réel_, _Changer pour ce mois seulement_, _Modifié après clôture : −12 €_, _Poche_, _Prêt_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Calculés à partir du plan._, _Revenus 2 580 €_, _Dépenses prévues 1 997,65 €_, _Poches_, _Prêts_, _Assurance auto payée par la provision_, _Voyage atteint 3 000 €_, _Prêt étudiant terminé_, _Le plan dépasse les revenus de 120 €._, _Voir la projection_, _Voir la vue année_, _en cours_, _à clôturer_, _Novembre, à clôturer_, _Montants en €, arrondis à l’euro_, _Voir les opérations_, _La vue année se lit mieux sur un grand écran._, _Rien de prévu pour l’instant_, _La provision ne couvre que 320,87 € de l’assurance auto. Les 29,13 € restants comptent dans juillet._
