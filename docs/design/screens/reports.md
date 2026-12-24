# Reports (Rapports)

[Motion decisions](../motion/references/reports-close-redesign.md) · [Play the reference](../motion-library.html#interaction-reports.chart.select-a-month) · `pnpm motion:find reports`

**Answers:** what did I manage to save, and what decided it?

Built to the [Rapports lock](../prototypes/README.md#rapports-what-was-locked) (17 December 2026; D14, 18 December 2026). Activité shows what was bought in a month and À venir looks ahead; Rapports looks across the closed months. Web and Android (D14.2): on a phone, web and app alike, it opens from Plan. The prototype is [rapports/index.html](../prototypes/rapports/index.html); where this page and the prototype differ, the prototype wins (D1). Chart rules are in [08-data-viz.md](../08-data-viz.md).

Routes: web `/reports`, with `?month=2026-10` while a month is read; Android `/(tabs)/plan?view=reports`, a view of the Plan tab with the dock showing, like À venir (`/reports` stays as a link and hands over to it).

## Entry points

- Web sidebar and rail _Rapports_. On a compact web window and on Android, Plan's entry (the same place as _À venir_ and _Abonnements_); the dock keeps _Plan_ selected on `/reports`.
- Home on a closed month (web): the header overflow _Voir dans les rapports_.
- Back: the arrow _Retour au plan_ on a phone, system Back on Android.

## The example

Pocket's example budget on 10 December 2026: July to November closed, December in progress. Income 2 580 € a month, a planned margin of 582,35 €. What was bought outside the plan from July to October is the prototype's invention; November and December are the app's.

## Layout

```
┌──────────────────────────────────────────┐
│ ←  Rapports                              │  no button
│ ┌─ slip: Novembre est à clôturer ───────┐│  only when a month waits
│ │ Il comptera ensuite ici    Clôturer   ││
│ ╞═══════════════════════════════════════╡│
│ │ Épargné de juillet à novembre      ×  ││  × only while a month is read
│ │ [montant]                             ││
│ │ [montant] par mois, [n] % de tes rev… ││
│ │ ▮ ▮ ▮ ▮ ▮ ▯                           ││  one column per month, up to 12
│ │ juil. août sept. oct. nov. déc.       ││
│ │ ▪ dont [montant] de restes du mois    ││
│ └───────────────────────────────────────┘│
│ Où sont passés tes 2 580 €     par mois  │
│ ▬▬▬▬▬▬▬▬▬▬ À date fixe       [montant]   │  four of Home's bars,
│ ▬▬▬▬▬ Hors plan              [montant]   │  largest average first
│ ▬▬▬▬ Au fil du mois          [montant]   │
│ ▬▬▬ Épargné                  [montant]   │
│ [montant] dépensés par mois.             │
│ Ce qui n’était pas prévu       par mois  │
│ [n] % de ta marge y passe.               │
│ ▬▬▬▬▬ Achats ponctuels       [montant]   │
│       [n] en 5 mois                      │
│ ▬ Pharmacie                  [montant]   │
│       5 mois sur 5                       │
└──────────────────────────────────────────┘
```

- **Desktop:** the pocket and _Ce qui n’était pas prévu_ on the left, the bars on the right, with _Au fil du mois_ open from the start.
- **Pocket:** _Épargné de [mois] à [mois]_ in ink, the figure, then one sentence: how much a month and what share of the income. Only closed months count. The columns span the full width, one per month, up to twelve: white is the saving that was planned, yellow what was left at the end of the month and went to a pot. The month in progress is drawn, with what is still to come in a fainter white, and never counted in the total or the averages.
- **The reader:** the columns are one control. Tap, drag or the arrow keys read a month, and the whole page follows: _Épargné en octobre_, the share, _ton meilleur mois_ when it is the best of three or more; _En cours, 300 € prévus_ or _Pas encore clôturé, …_ for a month not counted. The same month again, ×, Escape or End comes back to all of them. It replaces _6 mois / 12 mois_ and the month switcher.
- **Où sont passés tes [revenus]:** _À date fixe_, _Hors plan_, _Au fil du mois_, _Épargné_, ordered by their average over all closed months; the order never moves while months are read. Averages are a month in whole euros; one month is to the cent. Beside a bar, _d’habitude [montant]_ when a closed month read is more than 10 % away from the average.
- **Under the bars:** what was spent, then what was kept for the next month or came from the one before, so the figures add up to the income: _[montant] dépensés par mois_, _[montant] gardés pour décembre_, _[montant] venaient de septembre_. A month that went over with nothing kept before: _60 € dépensés de plus que tes revenus_. No colour, no warning. A closed month changed late, once the month after it was closed too, sends that change further: it has its own line, _1,02 € ajoutés à décembre._ (or _retirés de décembre_), and the net above names no month (_31,02 € gardés_). When nothing else was kept, only that line shows.
- **A bar opens in place:** each line with its months as small columns, its amount, and the plan in pencil when it differs (_sur 155 €_). _Épargné_ adds _Restes du mois_. It ends with _Voir les opérations_, or _Voir octobre dans Activité_ while a month is read.
- **Ce qui n’était pas prévu:** the share of the planned margin it took (_[n] % de ta marge y passe._, or _Plus que toute ta marge y passe._). Then what comes back: the same name in at least three closed months and at least 60 % of them, with its cost a month (_5 mois sur 5_). The rest is _Achats ponctuels_ (_[n] en 5 mois_) when there are three or more. Opened, a habit lists its months, _Achats ponctuels_ its five largest, then _Prévoir [montant] par mois_.
- **While reading a month** that section becomes _Pas prévu en octobre_: the four largest purchases, then _[n] autres_ together, and _Dont 12 € ajoutés après la clôture._ when some came later.
- **A month to close:** a slip above the pocket, _Novembre est à clôturer_, _Il comptera ensuite ici_, _Clôturer_ (to [Clôture](month-close.md)). The month isn't counted until then.
- **First month:** no pocket. _Ton premier rapport arrive quand tu clôtures décembre_, with _Voir le mois en cours_.
- **Where the figures lead (23 December 2026):** every row leads to what it counts, with nothing added to the resting look. With all the months read, the operations opened start at the first month shown. A purchase without a name shows its description.

## Prévoir

_Prévoir_ adds one of them to the plan from the next month, in Plan's tray (an object sheet):

- Title _Prévoir [nom]_, or _Prévoir les imprévus_ for _Achats ponctuels_.
- _Par mois, dès janvier_ with the amount, rounded up (5 € for a habit, 10 € for _Achats ponctuels_), with − (_Moins_) and + (_Plus_) by that step. + stops before the margin runs out. Press the amount to type another one (437 €).
- _Ta marge prévue passe de [montant] à [montant]._ before saving (the lock's example: 582,35 € to 142,35 € for 440 €).
- _Ajouter au plan_ (primary, full width), _Plus tard_.
- The snackbar _[nom], [montant] par mois dès janvier_ has _Annuler_. The section then says _[montant] par mois dans ton plan dès janvier._

A habit creates a spending line with that name. _Achats ponctuels_ creates the [surprises line](plan.md#the-surprises-line), _Imprévus_.

## Data

All amounts are integer cents; the view model is shared by both apps (`@pocket/shared`, x-data), and the words are `REPORTS_COPY`.

| Figure              | Formula                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| Épargné (a month)   | savings lines' real amounts + the leftover sent to a pot at that month's close                                  |
| Spent (a month)     | bills + everyday spending + _Hors plan_, real, excluding pot-paid expenses                                      |
| Kept                | income − spent − saved: positive is kept for the next month, negative came from the one before or went over     |
| Planned margin      | income − planned bills, everyday spending and savings                                                           |
| An average          | the sum over the closed months ÷ their count, rounded to whole euros                                            |
| Share of income     | Épargné ÷ income, whole per cent                                                                                |
| Share of the margin | Σ _Hors plan_ ÷ Σ planned margin over the closed months, whole per cent                                         |
| A habit             | the same purchase name in ≥ 3 closed months and ≥ 60 % of them; its cost a month is its sum ÷ the closed months |
| _d’habitude_        | shown when \|month − average\| > 10 % of the average, for a closed month read                                   |

Closed months come from their snapshot plus changes after close. A closed month stores its two amounts, what went to the pot and what went to the next month (D14.1).

## States

| State                     | What shows                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **No closed month**       | No pocket: the first month's sentence and button.                                                           |
| **A month to close**      | Its slip above the pocket; the month is drawn but not counted.                                              |
| **Fewer than 3 one-offs** | No _Achats ponctuels_; nothing at all when nothing comes back either.                                       |
| **A month went over**     | _[montant] dépensés de plus que tes revenus_, or _venaient de [mois]_. No colour, no warning.               |
| **Offline**               | The data is the local store's, so the page reads the same offline; _Prévoir_ saves locally and syncs later. |

Not drawn by the lock: more than twelve months, a partial first month, loading and very large text. They are open questions for the owner, not decided here.

## Interactions

| Target                      | Gesture                   | Result                                                                     |
| --------------------------- | ------------------------- | -------------------------------------------------------------------------- |
| The columns                 | Tap, drag, ← →, Home, End | Read a month; the same month again, End or past the last comes back to all |
| × in the pocket, Escape     | Tap, key                  | Back to all the months; focus returns to the columns                       |
| A bar                       | Tap                       | Opens or closes it in place; one open at a time                            |
| _Voir les opérations_       | Tap                       | Activité on those lines (and that month while one is read)                 |
| A line in an opened bar     | Tap                       | Its operations, of the month read or of every month shown                  |
| _Restes du mois_            | Tap                       | The close of the month read, once closed; only read otherwise              |
| A habit, _Achats ponctuels_ | Tap                       | Opens it; _Prévoir…_ opens the tray                                        |
| A purchase                  | Tap                       | The operation; a habit's months are only read                              |
| _[n] autres_                | Tap                       | That month's _Hors plan_ operations                                        |
| _Dont … après la clôture._  | Tap                       | The operations added after that close                                      |
| _… dans ton plan dès …_     | Tap                       | The line, in the month it starts                                           |
| _Prévoir_'s amount          | Tap                       | It is typed, to the cent; − and + stay; leaving it changed asks first      |
| The slip's _Clôturer_       | Tap                       | [Clôture](month-close.md) for that month                                   |

## Motion

| What moves       | Interaction                                                                            |
| ---------------- | -------------------------------------------------------------------------------------- |
| Opening the page | `reports.chart.open-the-report`: at rest, nothing grows                                |
| Reading a month  | `reports.chart.select-a-month`: the figure follows, the other months fade              |
| The bars         | `reports.month.change-the-breakdown-month`: they slide to the month's lengths (450 ms) |
| A bar            | `reports.detail.choose-a-group-bar-or-hors-plan`: it opens in place                    |
| _Prévoir_'s tray | the object sheet's own; the snackbar's _Annuler_                                       |

Approved on web and Android on 18 December 2026 (D14). With reduced motion every change is immediate. `reports.chart.hover-or-focus-a-month` and `reports.segment.switch-between-six-and-twelve-months` retire with the old chart.

## Accessibility

- Headings: _Rapports_ (h1), each section title (h2).
- The columns are one slider named _Mois_; its value text says the month and what it saved, or _tous les mois clôturés, [montant] épargnés_. It is the only way to read a month, by touch or keys.
- Each bar is a button that says its name, its amount (_par mois_ over several months), _d’habitude_ when shown, and whether it is open.
- Colour is never the only signal: the yellow key under the columns has its sentence, the plan is written in pencil, nothing over budget is red.

## Copy

All in [09-content.md § Rapports](../09-content.md#rapports), from `REPORTS_COPY`.
