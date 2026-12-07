# Subscriptions (Abonnements)

**Answers:** how much do my subscriptions cost me, per month and per year?

All bill lines flagged _Abonnement_, with their monthly and yearly totals (spec: _Subscriptions total, In v1_). It's a filtered view of the plan, not a separate object: every row is a line, edited in the line editor.

Routes: Android `/subscriptions` (pushed from Plan), web `/subscriptions`.

## Entry points

- Android: Plan top app bar `autorenew` icon (content description _Abonnements_).
- Web: sidebar _Abonnements_.
- Line editor: the _Abonnement_ switch's helper links here (_Voir tous les abonnements_).

## The example

| Line              | Schedule              | Amount  | Monthly equivalent                    |
| ----------------- | --------------------- | ------- | ------------------------------------- |
| Téléphone         | tous les mois, le 12  | 15,99 € | 15,99 €                               |
| Netflix           | tous les mois, le 15  | 13,49 € | 13,49 €                               |
| Stockage en ligne | tous les ans, en mars | 29,99 € | 2,50 €                                |
| **Total**         |                       |         | **31,98 € par mois, 383,75 € par an** |

## Android layout

```
┌──────────────────────────────────────────┐
│  ←  Abonnements                          │ small top app bar
│                                          │
│        31,98 €                           │ Subscription totals:
│        par mois                          │ amount.display (pencil)
│                                          │
│        383,75 € par an                   │ amount.title (pencil)
│                                          │
│  Tous les mois                           │ titleMedium
│  (◎) Téléphone                15,99 €    │ line row, pencil amount
│      Le 12, prochain : 12 déc.     ↯    │
│  (◎) Netflix                  13,49 €    │
│      Le 15, prochain : 15 déc.      ↯    │
│                                          │
│  Moins souvent                           │
│  (◎) Stockage en ligne        29,99 €    │
│      Tous les ans, en mars    2,50 €     │ monthly equivalent, bodySmall
│      par mois                            │
│                                          │
│  Une charge devient un abonnement avec   │ bodySmall, pencil
│  le réglage « Abonnement ».              │
└──────────────────────────────────────────┘
```

- The two totals are the content; the list explains them. Both totals are planned (pencil, slanted): they come from the plan, not from what was paid.
- Rows are sorted by amount within each section, largest first, so the expensive ones are on top.
- _Prochain_ is the next due date from today on (today included). Once a due date has passed this month, it shows next month's (_prochain : 12 janv._).
- No FAB. To add a subscription, create a bill line in Plan and turn on _Abonnement_; the footer sentence says so.
- Lines with an end month show it: _Jusqu'à mars 2027_. Subscriptions starting later show _À partir de février_.

## Web layout

Reading page, 720px.

```
┌────────────┬───────────────────────────────────────────────────────────┐
│ Sidebar    │  Abonnements                                              │ headlineLarge
│            │                                                           │
│            │  31,98 € par mois        383,75 € par an                  │ amount.display + amount.title
│            │                                                           │
│            │  Tous les mois                                            │
│            │  Téléphone          le 12    prochain 12 déc.   15,99 €  │ 40px rows
│            │  Netflix            le 15    prochain 15 déc.    13,49 €  │
│            │  Moins souvent                                            │
│            │  Stockage en ligne  en mars  2,50 € par mois     29,99 €  │
│            │                                                           │
│            │  Une charge devient un abonnement avec le réglage         │
│            │  « Abonnement ».                                          │
└────────────┴───────────────────────────────────────────────────────────┘
```

Clicking a row opens the line in Plan (`/plan/lines/<id>`). Medium and compact: as Android.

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

Overrides are ignored for the totals (they describe the usual cost); a line with an override this month shows _13,49 € d'habitude, 15,99 € en décembre_ under its name.

## States

| State                                  | What shows                                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**                            | Two blocks for the totals, three skeleton rows.                                                                                                         |
| **None**                               | [Empty state](../components/pocket-components.md#empty-state): `autorenew`, _Aucun abonnement_, _Coche « Abonnement » sur une charge pour la voir ici._ |
| **Only monthly or only less frequent** | The other section title is hidden.                                                                                                                      |
| **Offline**                            | Readable (Android from local data; web with the app-level banner).                                                                                      |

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

- Headings: _Abonnements_ (h1), _Tous les mois_, _Moins souvent_ (h2).
- Totals label: _Abonnements : 31 euros 98 prévus par mois, 383 euros 75 par an._
- Row label: _Stockage en ligne, 29 euros 99 prévus tous les ans en mars, soit 2 euros 50 par mois._

## Copy

From [09-content.md](../09-content.md): _Abonnements_, _Abonnement_, _Aucun abonnement_, _Coche « Abonnement » sur une charge pour la voir ici._

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _par mois_, _383,75 € par an_, _Tous les mois_ (exists as a frequency option, used here as a section title), _Moins souvent_, _Le 12, prochain : 12 déc._, _Tous les ans, en mars_, _2,50 € par mois_, _Une charge devient un abonnement avec le réglage « Abonnement »._, _Jusqu'à mars 2027_, _À partir de février_, _13,49 € d'habitude, 15,99 € en décembre_, _Voir tous les abonnements_.
