# Subscriptions (Abonnements)

[Motion decisions](../motion/coverage.md#interaction-ahead.detail.open-a-subscription) · [Play the reference](../motion-library.html#interaction-ahead.detail.open-a-subscription) · `pnpm motion:find ahead`

**How much do subscriptions cost, and what comes out next?**

Each row is a bill with _Abonnement_ enabled. Its settings and payments belong to the same Plan line.

## Entry points

Use _Abonnements_ in [Plan](plan.md), the web navigation, or _Voir tous les abonnements_ in a bill editor. The web pane uses `/plan?panel=subscriptions`. Keep `/subscriptions` available for direct links and Android.

## The example

| Line              | Schedule                 | Amount  | Monthly equivalent                    |
| ----------------- | ------------------------ | ------- | ------------------------------------- |
| Téléphone         | tous les mois, le 12     | 15,99 € | 15,99 €                               |
| Netflix           | tous les mois, le 15     | 13,49 € | 13,49 €                               |
| Stockage en ligne | tous les ans, le 20 mars | 29,99 € | 2,50 €                                |
| **Total**         | 3 abonnements            |         | **31,98 € par mois, 383,75 € par an** |

All three are automatic bills in the Abonnements group ([Example data](../components/pocket-components.md#example-data)). Per year: 15,99 × 12 + 13,49 × 12 + 29,99 = 191,88 + 161,88 + 29,99 = 383,75 €; per month: 383,75 ÷ 12 = 31,979… → 31,98 € (the same as 15,99 + 13,49 + 2,50).

## Android layout

Show the monthly average, yearly cost and upcoming debits. Order by next scheduled payment. Each row gives the date, line name and actual payment amount. Name the frequency where it differs from monthly. A line with no further payment sorts last.

## Web layout

Use the same order and amounts in Plan's detail pane, on compact screens and in the standalone reading column. Opening a payment selects that bill in Plan.

## Content hierarchy

Monthly average, yearly cost, then individual debits in date order.

## Components

Use the shared payment row on the web, native press targets on Android, and the standard empty state on both.

## Data

| Figure                       | Formula                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Monthly equivalent of a line | monthly: its amount; every N months: amount ÷ N; yearly: amount ÷ 12, rounded to the cent                                 |
| _par an_                     | Σ over subscription lines of amount × occurrences in 12 months                                                            |
| _par mois_                   | _par an_ ÷ 12, rounded to the cent (not the sum of rounded monthly equivalents)                                           |
| Which lines                  | active bill lines with _Abonnement_ on; archived and ended lines excluded; lines starting later included with their start |

The totals express the usual cost. Individual payments account for exceptions, including a skipped debit. Calculate dates in the line's own budget calendar.

## States

| State       | What shows                                                                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** | Two blocks for the totals, three skeleton rows.                                                                                                                      |
| **None**    | [Empty state](../components/pocket-components.md#empty-state): `autorenew`, _Aucun abonnement_, _Coche « Abonnement » sur une dépense à date fixe pour la voir ici._ |
| **Offline** | Readable from the device's store (Android and the web alike).                                                                                                        |

## Interactions

| Target | Gesture       | Result                     |
| ------ | ------------- | -------------------------- |
| Row    | Tap           | Line editor for that line. |
| Back   | Tap / gesture | Plan (Android).            |
| Row    | Long-press    | Nothing.                   |

Web rows are keyboard reachable. Opening the originating line on Android returns to its existing editor.

## Motion

Use the standard detail navigation and row press feedback.

## Accessibility

Name the totals once. Each row identifies the line, next debit and schedule.

## Copy

_Abonnements_, _Prochains paiements_, _Aucun abonnement_, _Voir tous les abonnements_.
