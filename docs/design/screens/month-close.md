# Month close (Clôture)

**Answers:** how did last month go, and where does what's left go?

A ten-second ritual once a month (spec: _every month gets closed_ is a success criterion). It shows planned vs real for each line, the rollover carries, the month's leftover, asks what to do with the leftover, and locks the month with a snapshot ([Month close](../../spec/02-concepts.md#month-close)). It also serves as the read-only summary of any closed month.

Pattern: [Month close](../patterns.md#month-close). Routes: Android `/close/[month]` (e.g. `/close/2026-11`), web `/close/2026-11`. The same route shows the summary when the month is already closed.

## Entry points

| From                                                                 | When                                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Notification _Novembre est terminé_ / _Clôture-le en 10 secondes._   | The day after the month's last day (5 décembre), if the reminder is on         |
| Home banner _Clôturer_                                               | Any time a past month is unclosed (priority 2, see [home.md](home.md#banners)) |
| Home on a past unclosed month: _Clôturer novembre_                   | Browsing back with the month switcher                                          |
| Home on a closed month: _Voir la clôture_                            | Opens the read-only summary                                                    |
| Ahead / year grid: closed month column header                        | Opens the summary (web)                                                        |
| Month switcher menu: a month marked _Clôturé_ then _Voir la clôture_ |                                                                                |

Months close in order: if octobre and novembre are both open, the banner and the route lead to octobre first; novembre's screen says _Clôture d'abord octobre._ with a button to it.

## The example

_Novembre_ (5 nov. → 4 déc.), closed on jeudi 10 décembre:

|                                               | Réel         | Prévu      |
| --------------------------------------------- | ------------ | ---------- |
| Revenus                                       | 2 580,00 €   | 2 580 €    |
| Charges                                       | 1 191,68 €   | 1 188,48 € |
| Épargne                                       | 329,17 €     | 329,17 €   |
| Dépenses courantes                            | 300,70 €     | 375 €      |
| Hors plan                                     | 521,05 €     |            |
| Reste à dépenser on 4 déc.                    | 237,40 €     |            |
| Report (Coiffeur, rollover on, nothing spent) | 25,00 €      |            |
| **Reste du mois**                             | **212,40 €** |            |

Leftover = _Reste à dépenser_ on the last day − rollover carries = 237,40 − 25 = 212,40 €.

## Android layout

Three steps, one per screen, with a step indicator in the top app bar. When there are unresolved due items, a step 0 comes first.

### Step 1: the month in figures

```
┌──────────────────────────────────────────┐
│  ✕  Clôture de novembre          1 sur 3 │ top app bar
│     5 nov. → 4 déc.                      │
│                                          │
│  Revenus                                 │ titleMedium + kind total
│                    2 580,00 €  2 580 €   │ Réel (ink), Prévu (pencil)
│  Charges                                 │
│                1 191,68 €  1 188,48 €    │
│  (◎) Électricité      71,20 €     68 €   │ Close line row (only lines that
│      3,20 € de plus que prévu            │ differ are listed by default)
│  Épargne                                 │
│                  329,17 €    329,17 €    │
│  Dépenses courantes                      │
│                      300,70 €   375 €    │
│  (◎) Courses         141,30 €    150 €   │
│  (◎) Carburant        72,00 €     80 €   │
│  (◎) Sorties          48,50 €     60 €   │
│  (◎) Animaux          38,90 €     40 €   │
│  (◎) Coiffeur          0,00 €     25 €   │
│      ↷ 25 € reportés sur décembre        │ rollover carry
│  (◎) Cadeaux           0,00 €     20 €   │
│                                          │
│  Hors plan           521,05 €            │
│  6 dépenses                         ›    │
│                                          │
│  Toutes les lignes                    ▾  │ expands equal-to-plan lines
│                                          │
│                         [ Continuer ]    │ filled button, bottom
└──────────────────────────────────────────┘
```

- Column order is real then planned ([Visual principles](../01-direction.md#visual-principles)). A small header row _Réel_ / _Prévu_ sits under the top app bar and stays pinned.
- Bills and savings that matched their plan exactly are collapsed under _Toutes les lignes_; lines that differ, all spending lines and rollover lines are always shown. Most months, the step fits a screen and a half.
- Differences are words in pencil (_3,20 € de plus que prévu_, _8,70 € de moins_), never a signed number or a color.

### Step 2: what's left

```
┌──────────────────────────────────────────┐
│  ←  Clôture de novembre          2 sur 3 │
│                                          │
│            Reste du mois                 │ labelLarge
│            212,40 €                      │ amount.display, ink, no highlighter
│                                          │
│   237,40 € restaient le 4 décembre,      │ bodyMedium, how it's computed
│   moins 25 € reportés sur Coiffeur.      │
│                                          │
│  Où va ce reste ?                        │ titleMedium
│                                          │
│  ╭──────────────────────────────────────╮│ Leftover choice (radio cards)
│  │ ( ) Mettre dans une poche            ││
│  │     [ Épargne générale          ▾ ]  ││ pot select, shown when picked
│  │     Un virement à faire sera créé.   ││
│  ╰──────────────────────────────────────╯│
│  ╭──────────────────────────────────────╮│
│  │ ( ) Garder pour décembre             ││
│  │     Ajoute 212,40 € au reste à       ││
│  │     dépenser de décembre.            ││
│  ╰──────────────────────────────────────╯│
│                                          │
│                         [ Continuer ]    │ disabled until a choice
└──────────────────────────────────────────┘
```

- No option is pre-selected: the spec default is "ask each time".
- The pot select lists pots with the last one used first; a pot with a target shows its progress after the move (_Voyage : 2 012,40 € sur 3 000 €_).
- **Negative leftover** (e.g. _−48,00 €_): the sentence is _48 € de plus que le plan en novembre._ and the choices become _Garder pour décembre_ (_Retire 48 € du reste à dépenser de décembre._) and _Couvrir avec une poche_ (_Un virement à faire sera créé depuis la poche._). The figure is in ink with the real minus sign, no color.
- **Zero leftover**: the choice is skipped; the step reads _Rien à répartir ce mois-ci._ and goes straight to step 3.

### Step 3: close

```
│  ←  Clôture de novembre          3 sur 3 │
│                                          │
│  Récapitulatif                           │
│  Reste du mois        212,40 €           │
│  Vers la poche        Épargne générale   │
│  Report               Coiffeur, 25 €     │
│                                          │
│  Le mois sera verrouillé. Tu pourras le  │ bodyMedium, pencil
│  rouvrir si besoin.                      │
│                                          │
│                   [ Clôturer novembre ]  │ filled button
```

On _Clôturer novembre_: `CONFIRM`, the month name's dot in the top app bar turns from a pencil outline to filled ink, snackbar _Novembre clôturé_, then the screen returns to where it was opened (Home in most cases), where the banner is gone and, if the next pending transfer exists, the pending-transfers banner takes its place.

### Step 0: before closing (only when needed)

```
│  ✕  Clôture de novembre                  │
│  À régler avant de clôturer              │ titleMedium
│                                          │
│  ┊◎┊ Électricité              68 €       │ due item still à valider
│      Prélevé le 10 nov.                  │
│      [ Valider ]   Pas ce mois-ci        │
│                                          │
│                         [ Continuer ]    │ always enabled
```

- _Valider_ opens the confirm sheet (amount editable). _Pas ce mois-ci_ records that the line didn't happen this month (a month override to 0 for that month), with undo.
- _Continuer_ is always enabled. Items still unresolved count as _Pas ce mois-ci_ for the closed month: under the button, _Les [n] éléments restants ne seront pas comptés._ If one was actually paid, logging it later goes through _modifié après clôture_ and its difference is carried into the open month ([patterns.md](../patterns.md#month-close)).
- This keeps the snapshot real: a planned amount never enters a closed month's actual figures.

## Closed month summary

Same layout as step 1 in one page, read-only, with a header:

```
│  ←  Novembre                        ⋮    │ overflow: Rouvrir
│     Clôturé le 10 déc.                   │
│                                          │
│  Reste du mois        212,40 €           │ amount.title
│  Mis dans la poche Épargne générale      │ or Gardé pour décembre
│  ⎘ Modifié après clôture : −12 €         │ only if late changes
│                                          │
│  (step 1 content)                        │
```

_Modifié après clôture_ shows when operations were added, edited or deleted after close; its value is the net change to the month's leftover, already carried into the current open month ([Month close](../../spec/02-concepts.md#month-close)). Tapping it filters Activity to those operations (_Ajoutée après clôture_).

## Web layout

Reading page, 720px, all three parts on one scrolling page (no steps) at medium and up. Compact uses the Android steps.

```
┌──────────────┬──────────────────────────────────────────────────────────────┐
│ Sidebar      │   Clôture de novembre                                        │ headlineLarge
│              │   5 nov. → 4 déc.                                            │
│              │                                                              │
│              │   Novembre en chiffres                      Réel     Prévu   │ table, 40px rows
│              │   Revenus                              2 580,00 €  2 580 €   │
│              │   Charges                           1 191,68 €  1 188,48 €   │
│              │     Électricité   3,20 € de plus          71,20 €     68 €   │
│              │   Épargne                             329,17 €    329,17 €   │
│              │   Dépenses courantes                     300,70 €    375 €   │
│              │     Courses                              141,30 €    150 €   │
│              │     ...                                                      │
│              │     Coiffeur  ↷ 25 € reportés               0,00 €     25 €   │
│              │   Hors plan (6 dépenses)                 521,05 €            │
│              │   Toutes les lignes ▾                                        │
│              │                                                              │
│              │   Reste du mois                                              │
│              │   212,40 €                                 (displayMedium)   │
│              │   237,40 € restaient le 4 décembre, moins 25 € reportés.     │
│              │                                                              │
│              │   Où va ce reste ?                                           │
│              │   ( ) Mettre dans une poche  [Épargne générale ▾]            │
│              │   ( ) Garder pour décembre                                   │
│              │                                                              │
│              │                                   [ Clôturer novembre ]      │
└──────────────┴──────────────────────────────────────────────────────────────┘
```

- The leftover uses `displayMedium` on web ([Type scale](../03-typography.md#type-scale)), `amount.display` on Android.
- _Clôturer novembre_ is disabled until a leftover choice is made (when one is needed), with a hint under it: _Choisis où va le reste._
- Step 0 items appear at the top of the page as a section _À régler avant de clôturer_.

## Content hierarchy

1. On Android step 1 and the web table, the kind totals carry the page; individual lines are secondary.
2. _Reste du mois_ is the screen's one big figure. It's not highlighted: the highlighter belongs to Home's live number, and a closed figure is not "look here", it's a result.
3. The choice is the only decision; everything else is reading.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Close line row](../components/pocket-components.md#close-line-row), [Group header](../components/pocket-components.md#group-header) (used as kind headers here), [Money](../components/pocket-components.md#money), [Leftover choice](../components/pocket-components.md#leftover-choice), [Upcoming row](../components/pocket-components.md#upcoming-row) (step 0), [Menus and selects](../components/system-components.md#menus-and-selects), [Buttons](../components/system-components.md#buttons), [Progress and loading](../components/system-components.md#progress-and-loading) (step indicator), [Snackbars](../components/system-components.md#snackbars), [Dialogs](../components/system-components.md#dialogs) (reopen).

## Data

| Figure              | Formula                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Per line, real      | Σ its transactions in the month (bills and savings: the settling transaction; spending: expenses − refunds, excluding pot-paid)                              |
| Per line, planned   | the month's planned amount after overrides, plus rollover carried in                                                                                         |
| Kind totals         | Σ per kind; _Hors plan_ real only                                                                                                                            |
| Rollover carry      | for each rollover line: planned − real (positive = unspent, carried up; negative = overspend, carried down) ([Rollover](../../spec/02-concepts.md#rollover)) |
| _Reste du mois_     | _Reste à dépenser_ on the month's last day − Σ rollover carries                                                                                              |
| Keep for next month | a budget-only carried entry: next month's _Reste à dépenser_ + leftover; no account changes                                                                  |
| Put in a pot        | a pending transfer current account → the pot's account, for the leftover                                                                                     |
| Cover with a pot    | a pending transfer pot → current account, for the deficit                                                                                                    |
| Snapshot            | planned, real and leftover per line and in total, stored at close                                                                                            |
| Late change         | Σ real changes after close; shown as _Modifié après clôture_ and carried into the current month automatically                                                |

After closing novembre in this example, Home's décembre changes: _Coiffeur_ reads _sur 50 €_ (25 € carried in, with the `redo` icon), and if _Garder pour décembre_ was chosen, _Reste à dépenser_ rises by 212,40 €, with _Reporté de novembre_ listed in the breakdown sheet.

## States

| State                                   | What shows                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading**                             | `LoadingIndicator` centered; _Calcul du mois…_ after 2s.                                                                                                                                                                                                                                   |
| **Month not over**                      | Route opened for the current month: _Décembre se termine le 4 janvier._ No close action.                                                                                                                                                                                                   |
| **Earlier month open**                  | _Clôture d'abord octobre._ with _Clôturer octobre_.                                                                                                                                                                                                                                        |
| **Due items left**                      | Step 0; skippable, leftovers count as _Pas ce mois-ci_.                                                                                                                                                                                                                                    |
| **Positive / negative / zero leftover** | As described in step 2.                                                                                                                                                                                                                                                                    |
| **No pots**                             | _Mettre dans une poche_ is disabled with _Crée d'abord une poche_ and a text button _Créer une poche_.                                                                                                                                                                                     |
| **First month**                         | Normal; before-Pocket entries are counted in the real figures, and a note under step 1 says _Inclut ce qui s'est passé avant Pocket._                                                                                                                                                      |
| **Closed**                              | Read-only summary with _Rouvrir_ in the overflow.                                                                                                                                                                                                                                          |
| **Changed after close**                 | _Modifié après clôture : −12 €_ under the leftover.                                                                                                                                                                                                                                        |
| **Reopen**                              | Dialog _Rouvrir juillet ?_ / _Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé._ / _Rouvrir_, _Annuler_. The pending transfer created at close, if not yet done, is removed; if already done, it stays (it really happened) and the next close shows it as already moved. |
| **Offline (Android)**                   | Closing needs the server: _Continuer_ on step 3 shows _Pas de connexion. La clôture se fera en ligne._ The recap is readable from local data.                                                                                                                                              |
| **Offline (web)**                       | App-level banner; close disabled.                                                                                                                                                                                                                                                          |
| **Error on close**                      | Snackbar _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_; the screen keeps the choice.                                                                                                                                                                               |

## Interactions

| Target              | Gesture | Result                                                                                |
| ------------------- | ------- | ------------------------------------------------------------------------------------- |
| Line row            | Tap     | Activity filtered by that line and month.                                             |
| _Hors plan_ row     | Tap     | Activity filtered to hors plan for the month.                                         |
| _Toutes les lignes_ | Tap     | Expands lines equal to plan.                                                          |
| Leftover choice     | Tap     | Selects (`SEGMENT_TICK`); pot select appears inside the chosen option.                |
| _Continuer_         | Tap     | Next step (shared axis X).                                                            |
| Back (Android)      | Gesture | Previous step; from step 1, leaves without asking (nothing is saved until the close). |
| _Clôturer novembre_ | Tap     | Closes, `CONFIRM`.                                                                    |
| _Rouvrir_           | Tap     | Reopen dialog.                                                                        |

**Web keyboard:** the leftover choice is a radio group (arrow keys); the pot select follows; _Clôturer novembre_ is the last tab stop.

## Motion

Steps slide in from the right (shared axis X). The closed moment: the month dot fills from pencil outline to ink (spatial.default). No confetti, no highlighter. See [Smaller moments](../06-motion-haptics.md#smaller-moments).

## Accessibility

- Headings: _Clôture de novembre_ (h1), _Novembre en chiffres_, _Reste du mois_, _Où va ce reste ?_ (h2), kinds as h3 on web.
- Step position announced: _Étape 2 sur 3_.
- _Reste du mois_ label: _Reste du mois de novembre : 212 euros 40._ Negative: _Reste du mois de novembre : moins 48 euros, 48 euros de plus que le plan._
- Close line row: _Électricité, réel 71 euros 20, prévu 68 euros, 3 euros 20 de plus que prévu._
- The web table has real column headers (_Réel_, _Prévu_) and row headers for kinds.

## Copy

From [09-content.md](../09-content.md): _Clôture_, _Clôturer novembre_, _Clôturé_, _Reste du mois_, _Mettre dans une poche_, _Garder pour décembre_, _Couvrir avec une poche_, _Rouvrir_, _Rouvrir juillet ?_ dialog, _Modifié après clôture : −12 €_, _Novembre clôturé_, _Novembre est terminé_, _Clôture-le en 10 secondes._, _Réel_, _prévu_, _Hors plan_, _Valider_, _Continuer_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Clôture de novembre_, _1 sur 3_, _Étape 2 sur 3_, _3,20 € de plus que prévu_ (pattern exists, this applies it to close), _8,70 € de moins_, _25 € reportés sur décembre_, _Toutes les lignes_, _Novembre en chiffres_, _237,40 € restaient le 4 décembre, moins 25 € reportés sur Coiffeur._, _Où va ce reste ?_, _Un virement à faire sera créé._, _Ajoute 212,40 € au reste à dépenser de décembre._, _48 € de plus que le plan en novembre._, _Retire 48 € du reste à dépenser de décembre._, _Un virement à faire sera créé depuis la poche._, _Rien à répartir ce mois-ci._, _Récapitulatif_, _Vers la poche_, _Le mois sera verrouillé. Tu pourras le rouvrir si besoin._, _À régler avant de clôturer_, _Pas ce mois-ci_, _Clôturé le 10 déc._, _Mis dans la poche Épargne générale_, _Gardé pour décembre_, _Clôture d'abord octobre._, _Choisis où va le reste._, _Calcul du mois…_, _Décembre se termine le 4 janvier._, _Crée d'abord une poche_, _Inclut ce qui s'est passé avant Pocket._, _Pas de connexion. La clôture se fera en ligne._, _Reporté de novembre_, _Voyage : 2 012,40 € sur 3 000 €_.
