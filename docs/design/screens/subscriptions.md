# Subscriptions (Abonnements)

[Motion decisions](../motion/coverage.md#interaction-ahead.detail.open-a-subscription) · [Play the reference](../motion-library.html#interaction-ahead.detail.open-a-subscription) · `pnpm motion:find ahead`

**Answers:** how much do my subscriptions cost me, per month and per year?

All bill lines flagged _Abonnement_, with their monthly and yearly totals (spec: _Subscriptions total, In v1_). It's a filtered view of the plan, not a separate object: every row is a line, edited in the line editor.

Routes: Android `/subscriptions` (pushed from Plan), web `/subscriptions`.

## Entry points

- Android: the `autorenew` icon in Plan's title row (content description _Abonnements_).
- Web: rail and sidebar _Abonnements_; below 600px the `autorenew` icon in Plan's title row, as on Android.
- Line editor: the _Abonnement_ switch's helper links here (_Voir tous les abonnements_).

## The example

| Line              | Schedule                 | Amount  | Monthly equivalent                    |
| ----------------- | ------------------------ | ------- | ------------------------------------- |
| Téléphone         | tous les mois, le 12     | 15,99 € | 15,99 €                               |
| Netflix           | tous les mois, le 15     | 13,49 € | 13,49 €                               |
| Stockage en ligne | tous les ans, le 20 mars | 29,99 € | 2,50 €                                |
| **Total**         | 3 abonnements            |         | **31,98 € par mois, 383,75 € par an** |

All three are automatic bills in the Abonnements group ([Example data](../components/pocket-components.md#example-data)). Per year: 15,99 × 12 + 13,49 × 12 + 29,99 = 191,88 + 161,88 + 29,99 = 383,75 €; per month: 383,75 ÷ 12 = 31,979… → 31,98 € (the same as 15,99 + 13,49 + 2,50).

## Android layout

```
┌────────────────────────────────────────────────┐
│  ←  Abonnements                                │ small top app bar
│                                                │
│  31,98 € par mois                              │ Subscription totals, left aligned:
│  383,75 € par an                               │ amount.display, amount.title (pencil)
│  3 abonnements                                 │ bodyMedium, onSurfaceVariant
│                                                │
│  (◎) Téléphone                        15,99 €  │ Line row (plan variant), pencil amount;
│      Tous les mois, prélevé le 12    par mois  │ schedule summary, mode dropped to fit
│  (◎) Netflix                          13,49 €  │
│      Tous les mois, prélevé le 15    par mois  │
│  (◎) Stockage en ligne                 2,50 €  │ every row in euros a month, so they compare
│      29,99 € par an, en mars         par mois  │ what is really paid leads the summary; mode and
│                                                │ day dropped, never ellipsized (full text spoken)
│  Une dépense à date fixe devient un            │ bodySmall, pencil
│  abonnement avec le réglage « Abonnement ».    │
└────────────────────────────────────────────────┘
```

- The two totals are the content; the list explains them. Both totals are planned (pencil, slanted): they come from the plan, not from what was paid.
- One list, no sections: rows are [Line rows](../components/pocket-components.md#line-row) (plan variant), sorted by monthly equivalent, largest first, so the expensive ones are on top whatever their frequency. The amount column is one unit, euros a month, so it compares and follows the order: a yearly row shows its monthly equivalent, _2,50 €_ _par mois_, and its meta leads with what is really paid, _29,99 € par an_ (_15 € tous les 3 mois_). See [Subscription totals](../components/pocket-components.md#subscription-totals).
- The meta is the [Schedule summary](../components/pocket-components.md#schedule-summary). When it doesn't fit beside the unit, segments drop from the end (bounds, then mode, then day, then months; the frequency, or what is paid, never drops); it's never ellipsized, and the spoken label keeps the full text.
- No Add button. To add a subscription, create a bill line in Plan and turn on _Abonnement_; the footer sentence says so.
- Lines with an end month show it in the summary (_jusqu’à mars 2027_) and both totals count only their remaining months (the monthly one is the yearly ÷ 12), with _Calculé sur les 12 prochains mois_ under the yearly figure. At phone width, where the end is the first segment to drop from the row, the note keeps it: _Calculé sur les 12 prochains mois (Netflix jusqu’à mars 2027)_. Subscriptions starting later show _à partir de février_.

## Web layout

Reading page, 720px.

```
┌────────────┬────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Sidebar    │  Abonnements                                                                                   │ headlineLarge
│            │                                                                                                │
│            │  31,98 € par mois                                                                              │ amount.display, pencil
│            │  383,75 € par an                                                                               │ amount.title, pencil, space.1 below the first (stacked, as on Android)
│            │  3 abonnements                                                                                 │
│            │                                                                                                │
│            │  Téléphone          Tous les mois, prélevé le 12, automatique  15,99 € par mois                │ 40px rows, sorted by monthly
│            │  Netflix            Tous les mois, prélevé le 15, automatique  13,49 € par mois                │ equivalent
│            │  Stockage en ligne  29,99 € par an, en mars, prélevé le 20, automatique 2,50 € par mois    │ the amount a month; what is paid leads the meta
│            │                                                                                                │
│            │  Une dépense à date fixe devient un abonnement avec le réglage « Abonnement ».             │
└────────────┴────────────────────────────────────────────────────────────────────────────────────────────────┘
```

Clicking a row opens the line in Plan (`/plan?line=<id>`). Medium and compact: as Android.

## Content hierarchy

Monthly total first (the figure compared with income), yearly total second (the figure that surprises), then the rows.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Subscription totals](../components/pocket-components.md#subscription-totals), [Line row](../components/pocket-components.md#line-row), [Avatars](../components/pocket-components.md#avatars), [Schedule summary](../components/pocket-components.md#schedule-summary), [Lists](../components/system-components.md#lists), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure                       | Formula                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Monthly equivalent of a line | monthly: its amount; every N months: amount ÷ N; yearly: amount ÷ 12, rounded to the cent                                 |
| _par an_                     | Σ over subscription lines of amount × occurrences in 12 months                                                            |
| _par mois_                   | _par an_ ÷ 12, rounded to the cent (not the sum of rounded monthly equivalents)                                           |
| Which lines                  | active bill lines with _Abonnement_ on; archived and ended lines excluded; lines starting later included with their start |

Overrides are ignored for the totals (they describe the usual cost); a line with an override this month shows _13,49 € d’habitude, 15,99 € en décembre_ under its name.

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

**Web keyboard:** rows are links in the tab order.

## Motion

None specific. Standard push from Plan on Android.

## Accessibility

- Headings: _Abonnements_ (h1); the totals head has the heading role.
- Totals label (one focus stop): _Abonnements : 31 euros 98 prévus par mois, 383 euros 75 par an, 3 abonnements._
- Row label, with the full schedule: _Stockage en ligne, 29 euros 99 prévus, tous les ans, en mars, prélevé le 20, automatique, soit 2 euros 50 par mois._

## Copy

From [09-content.md](../09-content.md): _Abonnements_, _Abonnement_, _Aucun abonnement_, _Coche « Abonnement » sur une dépense à date fixe pour la voir ici._

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _31,98 € par mois_, _383,75 € par an_, _3 abonnements_, _29,99 € par an_, _Calculé sur les 12 prochains mois_, _Une dépense à date fixe devient un abonnement avec le réglage « Abonnement »._, _jusqu’à mars 2027_, _à partir de février_, _13,49 € d’habitude, 15,99 € en décembre_, _Voir tous les abonnements_; schedule summaries per [Schedule summary](../components/pocket-components.md#schedule-summary).
