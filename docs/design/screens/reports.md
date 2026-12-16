# Reports (Rapports)

[Motion decisions](../motion/coverage.md#interaction-reports.chart.open-the-report) · [Play the reference](../motion-library.html#interaction-reports.chart.open-the-report) · `pnpm motion:find reports`

**Answers:** did I save money each month, and where did a month's money go?

Two reports, no more ([Reports in v1](../../spec/03-features.md#reports)): income, spending and saved per month; spending by group for one month. Web only ([What runs where](../../spec/04-v1-scope.md#what-runs-where)); the compact web layout exists for a phone browser, but the Android app has no Reports screen. Chart rules are in [08-data-viz.md](../08-data-viz.md).

Route: web `/reports`, with `?month=2026-11` for the second report.

## Entry points

- Web rail and sidebar _Rapports_; below 600px, Plan's overflow `⋮` › _Rapports_.
- Month close summary (web): _Voir les rapports_ under the leftover.
- Home on a closed month (web): the page header overflow _Voir dans les rapports_.

## The example

Pocket in use since juillet 2026; juillet to novembre closed (novembre on samedi 5 décembre, then changed after close), décembre in progress (as of jeudi 10 décembre).

| Month               | Épargné  | Reste du mois | Entrées    | Dépenses     |
| ------------------- | -------- | ------------- | ---------- | ------------ |
| Juillet             | 440,00 € | 140,00 €      | 2 580,00 € | 2 140,00 €   |
| Août                | 329,17 € | 188,00 €      | 2 580,00 € | 2 062,83 €   |
| Septembre           | 424,17 € | 95,00 €       | 2 580,00 € | 2 343,83 €   |
| Octobre             | 560,17 € | 231,00 €      | 2 580,00 € | 2 019,83 €   |
| Novembre            | 455,57 € | 126,40 €      | 2 580,00 € | 2 106,43 € ✎ |
| Décembre (en cours) | 300,00 € |               | 2 580,00 € | 1 290,70 €   |

_Épargné_ includes leftovers sent to a pot at close (juillet 140 €, septembre 95 €, octobre 231 €, novembre 126,40 €). Juillet saved 300 € through savings lines (the provision only started in août). Août's 188 € was kept for septembre, which is why septembre could spend more and still leave 95 €. Novembre's _Dépenses_ are the snapshot (2 094,43 €) plus the 12 € added after close; its _Reste du mois_ stays the snapshot's 126,40 € (the 12 € were carried into décembre). Décembre so far: the bills already paid (Loyer 780 € and Prêt auto 216 €) plus the 294,70 € spent; _Épargné_ 300 € (Voyage and Épargne générale, the provision is due on the 28th). The Ordinateur instalments are left out of these figures, as everywhere in the example.

## Web layout (expanded)

Wide page (max 1440px). The two reports stack; no dashboard grid.

```
┌────────────┬─────────────────────────────────────────────────────────────────────────────────────┐
│ Sidebar    │ Rapports                                                                            │ headlineLarge
│            │                                                                                     │
│            │ Entrées, dépenses et épargne par mois                                               │ titleMedium
│            │ ■ Entrées  ■ Dépenses  ■ Épargné                     [ 6 mois | 12 mois ]           │ legend + segmented
│            │                                                                                     │
│            │  2 580 ┤ ██          ██          ██          ██          ██          ██             │
│            │        │ ██ ▓▓       ██ ▓▓       ██ ▓▓       ██ ▓▓       ██ ▓▓       ██ ┊▓▓┊        │ Entrées and Dépenses
│            │        │ ██ ▓▓       ██ ▓▓       ██ ▓▓       ██ ▓▓       ██ ▓▓       ██ ┊▓▓┊        │ neutral greys,
│            │        │ ██ ▓▓ ░░    ██ ▓▓ ░░    ██ ▓▓ ░░    ██ ▓▓ ░░    ██ ▓▓ ░░    ██ ▓▓ ░░       │ Épargné the accent;
│            │      0 ┼──────────────────────────────────────────────────────────────────────      │ current month: real
│            │          juil.       août        sept.       oct.        nov. ✎      déc.           │ fill + dashed outline
│            │                                                                      en cours       │ to the planned figure
│            │                                                                                     │
│            │  Mois        Épargné   Reste du mois     Entrées      Dépenses                      │ table under the chart: the
│            │  Juillet    440,00 €        140,00 €  2 580,00 €   2 140,00 €                       │ answer first, weight 600
│            │  Août       329,17 €        188,00 €  2 580,00 €   2 062,83 €                       │ (the accessible source)
│            │  ...                                                                                │
│            │  Novembre   455,57 €        126,40 €  2 580,00 €   2 106,43 € ✎                     │ changed after close
│            │                                                                                     │
│            │ Dépenses par groupe                               ‹  Novembre  ›                    │ titleMedium + switcher
│            │                                                                                     │
│            │  Logement      ████████████████████████████████████│/ 851,20 € sur 848 €            │ group accent fill,
│            │  Prêts         █████████████┊                         311,00 € sur 311 €            │ 2dp tick at plan,   
│            │  Courses       ██████┊                                141,30 € sur 150 €            │ stripes past plan;
│            │  Cadeaux       ████ ┊                                 90,00 € sur 120 €             │ Hors plan: neutral,
│            │  Transport     ███┊                                   72,00 € sur 80 €              │ no tick
│            │  Sorties       ██ ┊                                   48,50 € sur 60 €              │
│            │  Animaux       ██┊                                    38,90 € sur 40 €              │
│            │  Abonnements   █┊                                     29,48 € sur 29,48 €           │
│            │  Santé          ┊                                     0,00 € sur 25 €               │
│            │  Hors plan     ██████████████████████                 524,05 € ✎                    │
│            │                                                                                     │
│            │  Total  2 106,43 € sur 1 663,48 € prévus, hors plan compris                         │
└────────────┴─────────────────────────────────────────────────────────────────────────────────────┘
```

- **Report 1** shows the last 6 months by default (12 with the segmented button), starting no earlier than the first month. Closed and ended months are real (solid fills). The current month shows real so far as a solid fill inside a dashed, hatched outline at its full planned height, per the pencil rule ([Planned vs real](../patterns.md#planned-vs-real)). A table with exact figures sits under the chart and is always visible.
- **Report 2** shows one month, chosen with a month switcher (default: the last ended month). Bars are horizontal, sorted by real amount descending, colored with each group's accent; the plan is a 2dp `onSurface` tick at the planned length ([Spending by group](../08-data-viz.md#spending-by-group-rapports-web-month-close)); spending past the plan shows the neutral overspend hatch, in ink. _Hors plan_ comes last whatever its amount, uses the neutral unplanned color and has no tick. Savings are excluded (they're not spending).
- Axes round to the euro; the table and bar labels show cents (real amounts).
- **Large (≥ 1200px):** the reports sit side by side only if each keeps at least 560px; otherwise they stack.
- **Medium:** stacked; report 1 shows 6 months.
- **Compact:** report 1 becomes the table only (one row per month) with a small inline bar per row; report 2 keeps horizontal bars at full width.

## Content hierarchy

Report 1 answers the most important question (_did I save money?_), so it comes first, and inside it the answer leads (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), R1): the table puts _Épargné_ and _Reste du mois_ first, right after the month, in a heavier style (`amount.body` at weight 600), then _Entrées_ and _Dépenses_ at the usual weight; the chart draws _Entrées_ and _Dépenses_ in neutral greys and gives the accent color, banded across the bar, to _Épargné_ alone ([Series colors](../08-data-viz.md#series-colors)). Report 2 drills into one month. Each chart has a title that says what it shows, in sentence case; no subtitles, no annotations beyond the month states (_à clôturer_, _en cours_). The highlighter appears only where it marks _now_: the current month's label in the charts, as on every chart and in the year grid ([The highlighter: where it's allowed](../02-color.md#the-highlighter-where-its-allowed); owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), R2). Nothing else on the page carries it.

## Components

[Segmented buttons](../components/pocket-controls.md#segmented-buttons), [Month switcher](../components/pocket-components.md#month-switcher), [Money](../components/pocket-components.md#money), [Tooltips](../components/system-components.md#tooltips), [Lists](../components/system-components.md#lists) (table rows), [Empty state](../components/pocket-components.md#empty-state). Chart anatomy and colors: [08-data-viz.md](../08-data-viz.md), [Charts and data](../02-color.md#charts-and-data).

## Data

| Figure          | Formula                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| _Entrées_       | Σ income transactions in the budget month (with or without a line)                                                         |
| _Dépenses_      | Σ expenses − refunds on bills, spending lines and hors plan, excluding pot-paid expenses (they lower a pot, not the month) |
| _Épargné_       | Σ savings-line transactions settled in the month + the leftover sent to a pot at that month's close                        |
| _Reste du mois_ | the closed month's leftover ([Month close](../../spec/02-concepts.md#month-close))                                         |
| Group real      | Σ expenses − refunds on the group's lines (bills and spending), excluding pot-paid                                         |
| Group planned   | Σ planned bills (except pot-paid) and spending of the group's lines for the month                                          |
| Current month   | real so far, against the month's plan                                                                                      |

Check: for a closed month without carries, _Entrées_ − _Dépenses_ − savings lines = _Reste du mois_ (juillet: 2 580 − 2 140,00 − 300 = 140). With carries, subtract them too (novembre: 2 580 − 2 094,43 − 329,17 − 30 reportés sur Cadeaux = 126,40). Closed months come from their snapshot plus changes after close.

## States

| State                           | What shows                                                                                                                                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**                     | Chart areas as blocks of their final height (no layout shift), table skeleton.                                                                                                                        |
| **Before the first close**      | Report 1: [Empty state](../components/pocket-components.md#empty-state) _Les rapports apparaissent après ton premier mois clôturé_. Report 2 still works for the current month (real so far vs plan). |
| **Fewer months than the range** | Only existing months, left aligned; no empty slots.                                                                                                                                                   |
| **No spending in a group**      | No bar; label and _0,00 € sur 25 €_ shown.                                                                                                                                                            |
| **Group over plan**             | The ink hatch past the dashed tick; the label adds _3,20 € de plus que prévu_. No color change.                                                                                                       |
| **Negative leftover**           | _Reste du mois_ with the real minus sign, ink.                                                                                                                                                        |
| **Changed after close**         | `edit_calendar` in the month's table row and on its axis label and report 2 bars it changed (novembre's _Hors plan_), tooltip _Modifié après clôture : −12 €_.                                        |
| **Offline (web)**               | Readable from the browser's store.                                                                                                                                                                    |

## Interactions

| Target                 | Gesture       | Result                                                |
| ---------------------- | ------------- | ----------------------------------------------------- |
| Month (report 1)       | Hover / focus | Tooltip with the three exact figures.                 |
| Month (report 1)       | Click         | Sets report 2 to that month and scrolls to it.        |
| Group bar (report 2)   | Click         | Activity filtered by the group's lines and the month. |
| _Hors plan_ bar        | Click         | Activity filtered to hors plan for the month.         |
| Range segmented button | Click         | 6 or 12 months.                                       |
| Month switcher         | Click         | Report 2 month.                                       |

**Web keyboard:** each month in report 1 and each bar in report 2 is a button in the tab order; `Enter` does the click action; tooltips also show on focus.

## Motion

Bars grow from zero once on first load (standard spatial.default, no overshoot); changing month in report 2 animates bar lengths with the standard spring. Reduced motion: values appear without growth. See [Screen arrival](../06-motion-haptics.md#screen-arrival).

## Accessibility

- Headings: _Rapports_ (h1), each report title (h2).
- Report 1 chart is `role="img"` with a summary label (_Entrées, dépenses et épargne de juillet à décembre. Détail dans le tableau suivant._); the table carries the data with real column headers.
- Report 2 bars are buttons labelled _Logement, 851 euros 20 sur 848 euros prévus, 3 euros 20 de plus que prévu._
- Color is never the only signal: the legend has labels, planned is dashed and hatched, overspend is hatched and written out.

## Copy

From [09-content.md](../09-content.md) and [02-color.md](../02-color.md#charts-and-data): _Rapports_, _Reste du mois_, _Hors plan_, _Les rapports apparaissent après ton premier mois clôturé_, _Modifié après clôture : −12 €_, _Entrées_, _Dépenses_, _Épargné_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Entrées, dépenses et épargne par mois_, _6 mois_, _12 mois_, _Mois_, _Dépenses par groupe_, _851,20 € sur 848 €_, _Total_, _2 106,43 € sur 1 663,48 € prévus, hors plan compris_, _en cours_, _à clôturer_, _Voir les rapports_, _Voir dans les rapports_, _Entrées, dépenses et épargne de juillet à décembre. Détail dans le tableau suivant._
