# Month close (Clôture)

**Answers:** how did last month go, and where does what's left go?

A ten-second ritual once a month (spec: *every month gets closed* is a success criterion). It shows planned vs real for each line, the rollover carries, the month's leftover, asks what to do with the leftover, and locks the month with a snapshot ([Month close](../../spec/02-concepts.md#month-close)). It also serves as the read-only summary of any closed month.

Pattern: [Month close](../patterns.md#month-close). Routes: Android `/close/[month]` (e.g. `/close/2026-11`), web `/close/2026-11`. The same route shows the summary when the month is already closed.

## Entry points

| From | When |
|---|---|
| Notification *Novembre est terminé* / *Clôture-le en 10 secondes.* | The day after the month's last day (5 décembre), if the reminder is on |
| Home banner *Clôturer* | Any time a past month is unclosed (priority 2, see [home.md](home.md#banners)) |
| Home on a past unclosed month: *Clôturer novembre* | Browsing back with the month switcher |
| Home on a closed month: *Voir la clôture* | Opens the read-only summary |
| Ahead / year grid: closed month column header | Opens the summary (web) |
| Month switcher menu: a month marked *Clôturé* then *Voir la clôture* | |

Months close in order: if octobre and novembre are both open, the banner and the route lead to octobre first; novembre's screen says *Clôture d'abord octobre.* with a button to it.

## The example

*Novembre* (5 nov. → 4 déc.), closed on jeudi 10 décembre:

| | Réel | Prévu |
|---|---|---|
| Revenus | 2 580,00 € | 2 580 € |
| Charges | 1 191,68 € | 1 188,48 € |
| Épargne | 329,17 € | 329,17 € |
| Dépenses courantes | 300,70 € | 375 € |
| Hors plan | 521,05 € | |
| Reste à dépenser on 4 déc. | 237,40 € | |
| Report (Coiffeur, rollover on, nothing spent) | 25,00 € | |
| **Reste du mois** | **212,40 €** | |

Leftover = *Reste à dépenser* on the last day − rollover carries = 237,40 − 25 = 212,40 €.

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

- Column order is real then planned ([Visual principles](../01-direction.md#visual-principles)). A small header row *Réel* / *Prévu* sits under the top app bar and stays pinned.
- Bills and savings that matched their plan exactly are collapsed under *Toutes les lignes*; lines that differ, all spending lines and rollover lines are always shown. Most months, the step fits a screen and a half.
- Differences are words in pencil (*3,20 € de plus que prévu*, *8,70 € de moins*), never a signed number or a color.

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
- The pot select lists pots with the last one used first; a pot with a target shows its progress after the move (*Voyage : 2 012,40 € sur 3 000 €*).
- **Negative leftover** (e.g. *−48,00 €*): the sentence is *48 € de plus que le plan en novembre.* and the choices become *Garder pour décembre* (*Retire 48 € du reste à dépenser de décembre.*) and *Couvrir avec une poche* (*Un virement à faire sera créé depuis la poche.*). The figure is in ink with the real minus sign, no color.
- **Zero leftover**: the choice is skipped; the step reads *Rien à répartir ce mois-ci.* and goes straight to step 3.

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

On *Clôturer novembre*: `CONFIRM`, the month name's dot in the top app bar turns from a pencil outline to filled ink, snackbar *Novembre clôturé*, then the screen returns to where it was opened (Home in most cases), where the banner is gone and, if the next pending transfer exists, the pending-transfers banner takes its place.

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

- *Valider* opens the confirm sheet (amount editable). *Pas ce mois-ci* records that the line didn't happen this month (a month override to 0 for that month), with undo.
- *Continuer* is always enabled. Items still unresolved count as *Pas ce mois-ci* for the closed month: under the button, *Les [n] éléments restants ne seront pas comptés.* If one was actually paid, logging it later goes through *modifié après clôture* and its difference is carried into the open month ([patterns.md](../patterns.md#month-close)).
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

*Modifié après clôture* shows when operations were added, edited or deleted after close; its value is the net change to the month's leftover, already carried into the current open month ([Month close](../../spec/02-concepts.md#month-close)). Tapping it filters Activity to those operations (*Ajoutée après clôture*).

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
- *Clôturer novembre* is disabled until a leftover choice is made (when one is needed), with a hint under it: *Choisis où va le reste.*
- Step 0 items appear at the top of the page as a section *À régler avant de clôturer*.

## Content hierarchy

1. On Android step 1 and the web table, the kind totals carry the page; individual lines are secondary.
2. *Reste du mois* is the screen's one big figure. It's not highlighted: the highlighter belongs to Home's live number, and a closed figure is not "look here", it's a result.
3. The choice is the only decision; everything else is reading.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Close line row](../components/pocket-components.md#close-line-row), [Group header](../components/pocket-components.md#group-header) (used as kind headers here), [Money](../components/pocket-components.md#money), [Leftover choice](../components/pocket-components.md#leftover-choice), [Upcoming row](../components/pocket-components.md#upcoming-row) (step 0), [Menus and selects](../components/system-components.md#menus-and-selects), [Buttons](../components/system-components.md#buttons), [Progress and loading](../components/system-components.md#progress-and-loading) (step indicator), [Snackbars](../components/system-components.md#snackbars), [Dialogs](../components/system-components.md#dialogs) (reopen).

## Data

| Figure | Formula |
|---|---|
| Per line, real | Σ its transactions in the month (bills and savings: the settling transaction; spending: expenses − refunds, excluding pot-paid) |
| Per line, planned | the month's planned amount after overrides, plus rollover carried in |
| Kind totals | Σ per kind; *Hors plan* real only |
| Rollover carry | for each rollover line: planned − real (positive = unspent, carried up; negative = overspend, carried down) ([Rollover](../../spec/02-concepts.md#rollover)) |
| *Reste du mois* | *Reste à dépenser* on the month's last day − Σ rollover carries |
| Keep for next month | a budget-only carried entry: next month's *Reste à dépenser* + leftover; no account changes |
| Put in a pot | a pending transfer current account → the pot's account, for the leftover |
| Cover with a pot | a pending transfer pot → current account, for the deficit |
| Snapshot | planned, real and leftover per line and in total, stored at close |
| Late change | Σ real changes after close; shown as *Modifié après clôture* and carried into the current month automatically |

After closing novembre in this example, Home's décembre changes: *Coiffeur* reads *sur 50 €* (25 € carried in, with the `redo` icon), and if *Garder pour décembre* was chosen, *Reste à dépenser* rises by 212,40 €, with *Reporté de novembre* listed in the breakdown sheet.

## States

| State | What shows |
|---|---|
| **Loading** | `LoadingIndicator` centered; *Calcul du mois…* after 2s. |
| **Month not over** | Route opened for the current month: *Décembre se termine le 4 janvier.* No close action. |
| **Earlier month open** | *Clôture d'abord octobre.* with *Clôturer octobre*. |
| **Due items left** | Step 0; skippable, leftovers count as *Pas ce mois-ci*. |
| **Positive / negative / zero leftover** | As described in step 2. |
| **No pots** | *Mettre dans une poche* is disabled with *Crée d'abord une poche* and a text button *Créer une poche*. |
| **First month** | Normal; before-Pocket entries are counted in the real figures, and a note under step 1 says *Inclut ce qui s'est passé avant Pocket.* |
| **Closed** | Read-only summary with *Rouvrir* in the overflow. |
| **Changed after close** | *Modifié après clôture : −12 €* under the leftover. |
| **Reopen** | Dialog *Rouvrir juillet ?* / *Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.* / *Rouvrir*, *Annuler*. The pending transfer created at close, if not yet done, is removed; if already done, it stays (it really happened) and the next close shows it as already moved. |
| **Offline (Android)** | Closing needs the server: *Continuer* on step 3 shows *Pas de connexion. La clôture se fera en ligne.* The recap is readable from local data. |
| **Offline (web)** | App-level banner; close disabled. |
| **Error on close** | Snackbar *Le serveur ne répond pas. Réessaie dans un moment.* with *Réessayer*; the screen keeps the choice. |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Line row | Tap | Activity filtered by that line and month. |
| *Hors plan* row | Tap | Activity filtered to hors plan for the month. |
| *Toutes les lignes* | Tap | Expands lines equal to plan. |
| Leftover choice | Tap | Selects (`SEGMENT_TICK`); pot select appears inside the chosen option. |
| *Continuer* | Tap | Next step (shared axis X). |
| Back (Android) | Gesture | Previous step; from step 1, leaves without asking (nothing is saved until the close). |
| *Clôturer novembre* | Tap | Closes, `CONFIRM`. |
| *Rouvrir* | Tap | Reopen dialog. |

**Web keyboard:** the leftover choice is a radio group (arrow keys); the pot select follows; *Clôturer novembre* is the last tab stop.

## Motion

Steps slide in from the right (shared axis X). The closed moment: the month dot fills from pencil outline to ink (spatial.default). No confetti, no highlighter. See [Smaller moments](../06-motion-haptics.md#smaller-moments).

## Accessibility

- Headings: *Clôture de novembre* (h1), *Novembre en chiffres*, *Reste du mois*, *Où va ce reste ?* (h2), kinds as h3 on web.
- Step position announced: *Étape 2 sur 3*.
- *Reste du mois* label: *Reste du mois de novembre : 212 euros 40.* Negative: *Reste du mois de novembre : moins 48 euros, 48 euros de plus que le plan.*
- Close line row: *Électricité, réel 71 euros 20, prévu 68 euros, 3 euros 20 de plus que prévu.*
- The web table has real column headers (*Réel*, *Prévu*) and row headers for kinds.

## Copy

From [09-content.md](../09-content.md): *Clôture*, *Clôturer novembre*, *Clôturé*, *Reste du mois*, *Mettre dans une poche*, *Garder pour décembre*, *Couvrir avec une poche*, *Rouvrir*, *Rouvrir juillet ?* dialog, *Modifié après clôture : −12 €*, *Novembre clôturé*, *Novembre est terminé*, *Clôture-le en 10 secondes.*, *Réel*, *prévu*, *Hors plan*, *Valider*, *Continuer*.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Clôture de novembre*, *1 sur 3*, *Étape 2 sur 3*, *3,20 € de plus que prévu* (pattern exists, this applies it to close), *8,70 € de moins*, *25 € reportés sur décembre*, *Toutes les lignes*, *Novembre en chiffres*, *237,40 € restaient le 4 décembre, moins 25 € reportés sur Coiffeur.*, *Où va ce reste ?*, *Un virement à faire sera créé.*, *Ajoute 212,40 € au reste à dépenser de décembre.*, *48 € de plus que le plan en novembre.*, *Retire 48 € du reste à dépenser de décembre.*, *Un virement à faire sera créé depuis la poche.*, *Rien à répartir ce mois-ci.*, *Récapitulatif*, *Vers la poche*, *Le mois sera verrouillé. Tu pourras le rouvrir si besoin.*, *À régler avant de clôturer*, *Pas ce mois-ci*, *Clôturé le 10 déc.*, *Mis dans la poche Épargne générale*, *Gardé pour décembre*, *Clôture d'abord octobre.*, *Choisis où va le reste.*, *Calcul du mois…*, *Décembre se termine le 4 janvier.*, *Crée d'abord une poche*, *Inclut ce qui s'est passé avant Pocket.*, *Pas de connexion. La clôture se fera en ligne.*, *Reporté de novembre*, *Voyage : 2 012,40 € sur 3 000 €*.
