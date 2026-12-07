# Subscriptions (Abonnements)

**Answers:** how much do my subscriptions cost me, per month and per year?

All bill lines flagged *Abonnement*, with their monthly and yearly totals (spec: *Subscriptions total, In v1*). It's a filtered view of the plan, not a separate object: every row is a line, edited in the line editor.

Routes: Android `/subscriptions` (pushed from Plan), web `/subscriptions`.

## Entry points

- Android: Plan top app bar `autorenew` icon (content description *Abonnements*).
- Web: sidebar *Abonnements*.
- Line editor: the *Abonnement* switch's helper links here (*Voir tous les abonnements*).

## The example

| Line | Schedule | Amount | Monthly equivalent |
|---|---|---|---|
| Téléphone | tous les mois, le 12 | 15,99 € | 15,99 € |
| Netflix | tous les mois, le 15 | 13,49 € | 13,49 € |
| Stockage en ligne | tous les ans, en mars | 29,99 € | 2,50 € |
| **Total** | | | **31,98 € par mois, 383,75 € par an** |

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
- *Prochain* is the next due date from today on (today included). Once a due date has passed this month, it shows next month's (*prochain : 12 janv.*).
- No FAB. To add a subscription, create a bill line in Plan and turn on *Abonnement*; the footer sentence says so.
- Lines with an end month show it: *Jusqu'à mars 2027*. Subscriptions starting later show *À partir de février*.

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

| Figure | Formula |
|---|---|
| Monthly equivalent of a line | monthly: its amount; every N months: amount ÷ N; yearly: amount ÷ 12, rounded to the cent |
| *par an* | Σ over subscription lines of amount × occurrences in 12 months |
| *par mois* | *par an* ÷ 12, rounded to the cent (not the sum of rounded monthly equivalents) |
| Which lines | active bill lines with *Abonnement* on; archived and ended lines excluded; lines starting later included with their start |

Overrides are ignored for the totals (they describe the usual cost); a line with an override this month shows *13,49 € d'habitude, 15,99 € en décembre* under its name.

## States

| State | What shows |
|---|---|
| **Loading** | Two blocks for the totals, three skeleton rows. |
| **None** | [Empty state](../components/pocket-components.md#empty-state): `autorenew`, *Aucun abonnement*, *Coche « Abonnement » sur une charge pour la voir ici.* |
| **Only monthly or only less frequent** | The other section title is hidden. |
| **Offline** | Readable (Android from local data; web with the app-level banner). |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Row | Tap | Line editor for that line. |
| Back | Tap / gesture | Plan (Android). |
| Row | Long-press | Nothing. |

**Web keyboard:** rows are links in the tab order.

## Motion

None specific. Standard push from Plan on Android.

## Accessibility

- Headings: *Abonnements* (h1), *Tous les mois*, *Moins souvent* (h2).
- Totals label: *Abonnements : 31 euros 98 prévus par mois, 383 euros 75 par an.*
- Row label: *Stockage en ligne, 29 euros 99 prévus tous les ans en mars, soit 2 euros 50 par mois.*

## Copy

From [09-content.md](../09-content.md): *Abonnements*, *Abonnement*, *Aucun abonnement*, *Coche « Abonnement » sur une charge pour la voir ici.*

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *par mois*, *383,75 € par an*, *Tous les mois* (exists as a frequency option, used here as a section title), *Moins souvent*, *Le 12, prochain : 12 déc.*, *Tous les ans, en mars*, *2,50 € par mois*, *Une charge devient un abonnement avec le réglage « Abonnement ».*, *Jusqu'à mars 2027*, *À partir de février*, *13,49 € d'habitude, 15,99 € en décembre*, *Voir tous les abonnements*.
