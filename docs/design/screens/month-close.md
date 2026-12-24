# Month close (Clôture)

[Motion decisions](../motion/references/reports-close-redesign.md) · [Play the reference](../motion-library.html#interaction-close.paymentflow.review-an-unconfirmed-bill) · `pnpm motion:find close`

**Answers:** how did last month go, and where does what's left go?

A ten-second ritual once a month (spec: _every month gets closed_ is a success criterion). It shows planned vs real for each line, the rollover carries, the month's leftover, asks what to do with the leftover, and locks the month with a snapshot ([Month close](../../spec/02-concepts.md#month-close)). It also serves as the read-only summary of any closed month.

Pattern: [Month close](../patterns.md#month-close). Routes: Android `/close/[month]` (e.g. `/close/2026-11`), web `/close/2026-11`. The same route shows the summary when the month is already closed.

## Entry points

| From                                                               | When                                                                   |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Notification _Novembre est terminé_ / _Clôture-le en 10 secondes._ | The day after the month's last day (5 décembre), if the reminder is on |
| Home's slip _Novembre est terminé_, _Clôturer_                     | Any time a past month is unclosed ([home.md](home.md#what-waits))      |
| Home on a past unclosed month: its slip, _Clôturer_                | Browsing back with the month heading or capsule                        |
| Home on a closed month: its figure                                 | Opens the read-only summary                                            |
| Ahead / year grid: closed month column header                      | Opens the summary (web)                                                |
| Month list: a month marked _Clôturé_ then _Voir la clôture_        |                                                                        |

Months close in order: if octobre and novembre are both open, the slip and the route lead to octobre first; novembre's screen says _Clôture d’abord octobre._ with a button to it.

## The example

_Novembre_ (5 nov. → 4 déc.), closed on samedi 5 décembre. The wireframes show the flow that day: Électricité was still _à valider_ when it opened, and was validated at 71,20 € in step 1.

|                                      | Réel         | Prévu      |
| ------------------------------------ | ------------ | ---------- |
| Revenus                              | 2 580,00 €   | 2 580 €    |
| Dépenses à date fixe                 | 1 191,68 €   | 1 188,48 € |
| Dépenses au fil du mois              | 390,70 €     | 475 €      |
| Épargne                              | 329,17 €     | 329,17 €   |
| Hors plan                            | 512,05 €     |            |
| Available on 4 déc.                  | 156,40 €     |            |
| Report (Cadeaux, rollover, 90 / 120) | 30,00 €      |            |
| **Reste du mois**                    | **126,40 €** |            |

Available on the last day = 2 580 − 1 191,68 − 329,17 − 390,70 − 512,05 = 156,40 €. Leftover = 156,40 − 30 = 126,40 €. The owner put it in the Voyage pot; the pending transfer was done on lundi 7 décembre. On mardi 8 décembre a forgotten 12 € hors plan expense dated 3 décembre was added, so novembre shows _Modifié après clôture : −12 €_, carried into décembre.

## As locked (D14)

Built to the [Clôture lock](../prototypes/README.md#cloture-point) (17 December 2026; D14, 18 December 2026), on web and Android; the prototype is [cloture-point/index.html](../prototypes/cloture-point/index.html) and wins where this page differs (D1). Its words are `CLOTURE_COPY` ([09-content § Month close](../09-content.md#month-close)). It replaces the three steps, their count and the table below; the sections after this one keep only the rules the lock didn't draw: an earlier month still open, no pots yet, a partial first month, the sync gate, _Clôture d’abord_ and the late change.

**Layout.** Header: × (_Fermer_) while open, what is done is kept; _Clôturer novembre_ over _Du 5 novembre au 4 décembre_. No dock on a phone. On a computer, the slips and the pocket on the left, the detail on the right.

**Slips.** Home's slips, the front one tall: one question and its answers. The others show their name (_5 à confirmer_, _Le reste du mois_, _Ce qui manque_). There is no step count: the stack says what is left. An answer drops the slip into the pocket, which moves up to take its place, and the next slip is in front. Every answer can be undone from the snackbar.

- **One bill to confirm:** _Électricité_, _Prévue le 10 novembre, à confirmer_, the planned amount in pencil; _Valider 68 €_, _Autre montant_ (a sheet: _Montant payé, Électricité_, the keypad, _[montant] de plus que prévu_, _Date et compte_ as in Home's _Valider_, _Valider_; leaving it with something changed [asks first](../patterns.md#leaving-unsaved-changes)), _Pas payée en novembre_.
- **Several bills:** one slip, _Tu as bien payé ça ?_ / _Décoche ce qui n’est pas passé_, every bill ticked (a checkbox each). Untick what wasn't paid; press an amount to change it, its date or its account. One button for all: _Valider les 5_, _Valider ces 3_, _Valider celui-là_, _Rien n’est passé_. One _Annuler_ takes them all back.
- **A purchase with no date not made:** its own slip after the bills, _25 € prévus, pas encore fait_: _Noter l’achat_ (its amount, day and account), _Déplacer en décembre_ or _Pas ce mois-ci_, each with _Annuler_. Until then the pocket counts it at its plan, like a bill to confirm. Three answers, like a bill: there is no _Plus tard_, since closing with it left would mean _Pas ce mois-ci_.
- **The leftover:** _Où vont les 126,40 € ?_ (over: _Où prendre les 150 € ?_). Comptes' filled pots in a radiogroup; choosing one shows its later level and balance. Or _En décembre_, with what it adds per day (_+4,07 € par jour_). Nothing is chosen in advance, and _Clôturer novembre_ without a choice says _Choisis d’abord une poche ou décembre_ and puts focus on the first pot.
- **Sharing:** with a pot chosen, − and + send part of it to the pot by 10 €; the rest goes to December, with its amount (_6,40 € de plus_ under _En décembre_). Press the amount to type it (_Montant pour la poche_, _sur 126,40 €_; leaving it changed asks first). A closed month stores both amounts (D14.1).
- **No pot at all:** _Créer une poche_ under _En décembre_; the pot made is then the choice.
- **A month that went over:** _Il a manqué 150 €_. The pots go down instead. A pot that holds less gives what it has, and the rest comes off December.
- **Nothing left:** _Il ne reste rien à répartir_ and _Clôturer novembre_.

**Pocket.** _Il devrait rester_ in pencil while a bill isn't confirmed, then _Reste de novembre_ in ink, with _sur [montant] de marge prévue_ under it. Then Plan's bar with what really happened: _À date fixe_, _Au fil du mois_ (money carried to the next month counts here), _Hors plan_ with a dashed outline, _Épargne_, and the leftover in yellow; over, the income marker _tes revenus_.

**The end.** After the last slip the pocket closes with the yellow stroke across its top, the same one as on +. The header turns to a back arrow, _Novembre_ over _Clôturé le 5 décembre_. The snackbar: _Novembre clôturé, 126,40 € à virer_, with _Annuler_.

**Novembre en détail.** One sum, from income to the leftover: _Revenus_, _À date fixe_, _Au fil du mois_, _Épargne_, _Hors plan_, _Reporté sur décembre_, then _Reste de novembre_. A row opens on its lines, with the plan in pencil beside the amount only when they differ (_sur 68 €_), and _à confirmer_, _pas ce mois-ci_ or _30 € passent en décembre_ under a line. No links to Activité; a _Hors plan_ purchase opens its own operation, and Back returns to the close (owner, 23 December 2026). So does a late purchase named under the sum.

**Closed month.** The same page: where the money went (_Mis dans ta poche Voyage_), the pot with its new balance (_Voyage, sur 3 000 €_), the transfer to make with _C’est fait_, then the detail. The pot opens its page, unless it is archived. _Voir dans les rapports_ (while the month has its column there) and _Rouvrir novembre_ are in the more_horiz menu (_Plus d’actions_), with its sheet _Rouvrir novembre ?_ / _Le virement de 126,40 € est annulé et le reste est recalculé._ A late purchase is one line under the sum: _Pharmacie, 12 €, ajoutée le 8 décembre : comptée en décembre._

<a id="changed-before-the-close"></a>
**Changed before the close.** The device catches up between the review and the close, so another device's changes can arrive in that moment. If a bill, a purchase with no date or any amount of the page changed, the close is refused and nothing is written. The snackbar says _Le mois a changé. Vérifie-le avant de clôturer._; the front slip then opens on _Ce qui a changé_, above its question, where focus lands: _Coiffeur : à confirmer_, _Électricité : 71,20 € confirmés_, _Électricité : plus à confirmer_, _Électricité : 72 € prévus au lieu de 68 €_, _Électricité : prévue le 1er décembre_, _Hors plan : 55 € au lieu de 42,50 €_. Four lines at most: past that, three and _Et 2 autres changements_. The rest of the page already shows the new figures, and the choice made for the leftover is kept. The note goes with the next answer. A change that only moves the leftover is said by what caused it. The comparison is `closeChanges`, one for the refusal and for the words.

**Motion.** `controls.message.open` (what changed), `close.step.continue-or-return-through-the-review` (the slip drops, the pocket moves up), `close.radio.choose-what-happens-to-the-leftover` (the pots' levels), `close.close.cloturer-the-budget-month` (the stroke closes the pocket). Approved on web and Android on 18 December 2026 ([decisions](../motion/references/reports-close-redesign.md)); with reduced motion everything goes straight to its final state.

## Android layout

Superseded by [As locked](#as-locked-d14) for the steps, their count and the table; kept for the rules the lock didn't draw.

Up to three steps, one per screen, in the order of [Month close](../patterns.md#month-close): _Toujours à valider_ (only when due items are unsettled), _Lignes_, _Reste du mois_. The step indicator is the top app bar's subtitle, _Étape 1 sur 3_ (`labelMedium`, `onSurfaceVariant`); without due items the flow has two steps (_Étape 1 sur 2_).

### Step 1: Toujours à valider (only when needed)

```
┌──────────────────────────────────────────┐
│  ✕  Clôture de novembre                  │ top app bar: close, title
│     Étape 1 sur 3                        │ subtitle: labelMedium, onSurfaceVariant
│                                          │
│  Toujours à valider                      │ titleMedium
│  Pas encore confirmés. Si tu clôtures    │ bodyMedium: what closing does to them,
│  sans les valider, ils comptent pour 0 €.│ the step's one sentence
│                                          │
│  ┊◎┊ Électricité                 68 €    │ Upcoming row, due date passed:
│      Prévu le 10, à valider              │ dashed ring, pencil amount
│           Pas ce mois-ci     Valider     │ text buttons
│                                          │
│  [             Continuer              ]  │ primary, Medium, full width; always enabled
└──────────────────────────────────────────┘
```

- Each item is an [Upcoming row](../components/pocket-components.md#upcoming-row) with two text buttons. _Valider_ opens the confirm sheet (amount editable). _Pas ce mois-ci_ records that the line didn't happen this month (a month override to 0 for that month), with undo.
- _Continuer_ is always enabled. Items still unresolved count as _Pas ce mois-ci_ for the closed month, which is what the step's one sentence says up front: _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._ No second line under the button: it said the opposite of the first, about another moment (owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), C5). In step 2 they're rows of their kind, _Pas ce mois-ci_ (§ Step 2). If one was actually paid, logging it later goes through _modifié après clôture_ and its difference is carried into the open month ([patterns.md](../patterns.md#month-close)).
- This keeps the snapshot real: a planned amount never enters a closed month's actual figures.

### Step 2: Lignes

```
┌──────────────────────────────────────────┐
│  ←  Clôture de novembre                  │
│     Étape 2 sur 3                        │
│                                          │
│  Lignes                                  │ titleMedium
│  5 nov. → 4 déc.                         │ bodySmall, onSurfaceVariant
│                                          │
│  Revenus                     2 580,00 €  │ total row: titleSmall, the real total at
│  prévu 2 580 €                           │ weight 600 on the lines' amount column,
│  Dépenses à date fixe        1 191,68 €  │ the plan in pencil under the name
│  prévu 1 188,48 €                        │
│  (◎) Électricité                71,20 €  │ Close line row (72dp min)
│      prévu 68 € [+3,20 €]                │ over its plan: Line row's tag
│      3,20 € de plus que prévu            │ difference in words, onSurfaceVariant; over: pocket.over (ink)
│  Dépenses au fil du mois       390,70 €  │
│  prévu 475 €                             │
│  (◎) Courses                   141,30 €  │
│      prévu 150 €                         │
│      8,70 € de moins que prévu           │
│  (◎) Carburant                  72,00 €  │
│      prévu 80 €   8 € de moins que prévu │
│  (◎) Sorties                    48,50 €  │
│      prévu 60 €                          │
│      11,50 € de moins que prévu          │
│  (◎) Animaux                    38,90 €  │
│      prévu 40 €                          │
│      1,10 € de moins que prévu           │
│  (◎) Coiffeur                    0,00 €  │
│      prévu 25 €   Rien dépensé           │
│  (◎) Cadeaux                    90,00 €  │
│      prévu 120 €                         │
│      ⟲ 30 € reportés sur décembre        │ rollover carry, redo icon
│  Épargne                       329,17 €  │
│  prévu 329,17 €                          │
│  Hors plan                     512,05 €  │ same anatomy as the rows: real in ink,
│  rien de prévu · 6 dépenses              │ the plan in pencil, here rien de prévu
│                                          │
│  Toutes les lignes                    ▾  │ expands lines equal to plan
│                                          │
│  Revenus                     2 580,00 €  │ the reconciliation, at the end: real
│  Dépenses à date fixe      − 1 191,68 €  │ figures, ink, amount.body, on the
│  Dépenses au fil du mois     − 390,70 €  │ amount column, in the table's order;
│  Épargne                     − 329,17 €  │ the minus is the equation's operator
│  Hors plan                   − 512,05 €  │
│  Reporté sur décembre         − 30,00 €  │ rollover carries out (Cadeaux)
│  ──────────────────────────────────────  │ rule, outlineVariant
│  Reste du mois                 126,40 €  │ the result, weight 600
│                                          │
│  [             Continuer              ]  │ primary, Medium (56dp), full width, bottom
└──────────────────────────────────────────┘
```

- Kinds in plan order (_Revenus_, _Dépenses à date fixe_, _Dépenses au fil du mois_, _Épargne_), then _Hors plan_. Each kind and _Hors plan_ is a [Total row](../components/pocket-components.md#total-row) (audit C2): `titleSmall`, the real total `amount.body` at weight 600 as the last thing of its row, on the lines' amount column, and the planned total in pencil under the name (_prévu 2 580 €_), as on a line ([Visual principles](../01-direction.md#visual-principles)). From 130 % text the total goes under the name.
- Bills and savings that matched their plan exactly are collapsed under _Toutes les lignes_; lines that differ, all spending lines and rollover lines are always shown. Most months, the step fits a screen and a half.
- **_Hors plan_ reads like the kinds** (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), C3): its real total in ink on the amount column, and under its name, where a line has _prévu 68 €_, _rien de prévu_ in pencil, then its count (_6 dépenses_). On the web it fills the _Prévu_ column with _rien de prévu_.
- **The table ends with its equation** (C3), so the parts visibly make _Reste du mois_: the kinds' real totals, _Hors plan_ and the rollover carries out of the month, each on the amount column with the operator before it, then a rule and the result. Two more terms appear when they exist: what the previous month carried in (_+ 18,00 € Reporté de novembre_ in décembre: Cadeaux +30, the late change −12), right after _Revenus_; and the items left _à valider_ and skipped at close, which stay in the table as rows of their kind, _Pas ce mois-ci_ with their usual amount in pencil (_68 € d’habitude_), counting 0 € in both columns, so their kind's planned total and the equation both leave them out where the reader can see it. The equation's figures are real, so they're ink; the same block closes the web table and the closed month's summary.
- **A zero term is left out** (_Phase 7, decided 15 December on the owner's delegation_, audit question 2): a kind, _Hors plan_ or a carry whose figure is 0,00 € gets no row in the equation, so an empty month never reads _− 0,00 €_. The rule and the _Reste du mois_ row always show, 0,00 € included. Kind headers and line rows above are unchanged.
- **On Android the result comes first** (_Phase 7, decided 15 December on the owner's delegation_, audit question 11): _Reste du mois_ and its figure (777,82 € in décembre's close), in the equation's result style, sit above the kinds, so the step shows its figure before any scroll and before _Toutes les lignes_; the equation still ends the list with the same result. The list gets bottom padding the height of the pinned _Continuer_ (its 56dp plus its margins), so the button never covers the equation's first rows.
- Differences are words ([Close line row](../components/pocket-components.md#close-line-row)): _3,20 € de plus que prévu_, _8,70 € de moins que prévu_, _Rien dépensé_, never a signed number or a color. When the words don't fit beside _prévu_, they wrap to a third line.
- A bill, spending or savings line over its plan (an overspent rollover line too) adds the [Line row](../components/pocket-components.md#line-row)'s `+3,20 €` tag `space.1half` after _prévu 68 €_, and its words turn `pocket.over` (ink, a tone step). The tag isn't spoken: the row's label already says _3 euros 20 de plus que prévu_. Income over plan keeps its calm words and gets no tag.

### Step 3: Reste du mois

```
┌──────────────────────────────────────────┐
│  ←  Clôture de novembre                  │
│     Étape 3 sur 3                        │
│                                          │
│  Reste du mois                           │ labelLarge
│  126,40 €                                │ amount.display, ink, no highlighter
│                                          │
│  156,40 € restaient le 4 décembre,       │ bodyMedium, how it's computed
│  moins 30 € reportés sur Cadeaux.        │
│                                          │
│  Que faire des 126,40 € ?                │ titleMedium
│                                          │
│  ╭────────────────────────────────────╮  │ Leftover choice: selected card,
│  │ ◉  Mettre dans une poche           │  │ secondaryContainer
│  │    Un virement à faire du compte   │  │
│  │    courant vers la poche.          │  │
│  │    [⌓ Voyage                    ▾] │  │ pot select, only when selected
│  │    Voyage : 1 800,00 € sur 3 000 € │  │ the pot after the move
│  ╰────────────────────────────────────╯  │
│  ╭────────────────────────────────────╮  │ pocket.object, 1dp outlineVariant
│  │ ○  Garder pour décembre            │  │
│  │    126,40 € de plus à dépenser en  │  │
│  │    décembre.                       │  │
│  ╰────────────────────────────────────╯  │
│                                          │
│  [         Clôturer novembre          ]  │ primary, Medium (56dp), full width; always enabled
└──────────────────────────────────────────┘
```

- No option is pre-selected: the spec default is "ask each time". _Clôturer novembre_ stays enabled, like every save button ([Forms and validation](../patterns.md#forms-and-validation)); tapping it without a choice shows the error _Choisis quoi faire du reste_ on the choice group and moves focus there ([Leftover choice](../components/pocket-components.md#leftover-choice)).
- The pot select lists pots with the last one used first; a pot with a target shows its balance after the move (_Voyage : 1 800,00 € sur 3 000 €_: 1 673,60 € before, + 126,40 €). The whole leftover goes to the pot: no split in v1 ([Decisions](../patterns.md#decisions), 8).
- **Negative leftover** (e.g. _−150,00 €_): the title is _Comment couvrir ces 150 € ?_ and the choices become _Garder pour décembre_ (_150,00 € de moins à dépenser en décembre._, a real amount with its cents, X3) and _Couvrir avec une poche_ (_Un virement à faire de la poche vers le compte courant._). A pot that holds less than the deficit covers what it has and the rest is kept for next month; the option then reads _La poche Voyage couvre 100 €, les 50 € restants sont gardés pour décembre._ The figure is in ink with the real minus sign, no color.
- **Zero leftover**: no choice; the step reads _Rien à reporter._ above the close button.

On _Clôturer novembre_: `CONFIRM`, a filled `task_alt` appears after the month's name in the header, snackbar _Novembre clôturé. Virement à faire : 126,40 €._ (_Novembre clôturé_ when nothing goes to a pot), then the screen returns to where it was opened (Home in most cases), where the close slip is gone and, if a pending transfer exists, the transfer slip takes its place.

## Closed month summary

Same content as step 2 on one page, read-only, with a header:

```
│  ←  Novembre                        ⋮    │ overflow: Rouvrir
│     Clôturé le 5 déc.                    │
│                                          │
│  ✎ Modifié après clôture : −12 €         │ edit_calendar, labelSmall; late changes only
│                                          │
│  Reste du mois        126,40 €           │ amount.display: step 3's block (C1)
│  Mis dans la poche Voyage                │ or Gardé pour décembre : 126,40 €
│  Mis dans la poche Voyage, virement      │ its transfer ignored only:
│  ignoré : l’argent est resté sur le      │ bodySmall, onSurfaceVariant
│  compte courant.                         │
│                                          │
│  (step 2 content)                        │
```

_Modifié après clôture_ shows when operations were added, edited or deleted after close; its value is the net change to the month's leftover, already carried into the current open month ([Month close](../../spec/02-concepts.md#month-close)). It is the first line of the content, as under the [Month switcher](../components/pocket-components.md#month-switcher). Tapping it filters Activity to those operations (_Ajoutée après clôture_).

**Its transfer ignored.** When the pending transfer this close created (`leftoverToPot` or `coverFromPot`) is ignored from _Virements à faire_ ([Ignoring a pending transfer](../patterns.md#ignoring-a-pending-transfer)), the money simply isn't moved: the month isn't reopened and its figures don't change. The summary keeps its choice (_Mis dans la poche Voyage_) and adds under it, `bodySmall` `onSurfaceVariant`: _Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant._, or for a cover _Couvert par la poche Voyage, virement ignoré : la poche a gardé son argent._ It reads the transfer both apps already hold, deleted ones included (the soft delete of `DELETE /api/transfers/pending/[id]`); _Annuler_ restores the transfer and the line goes. A transfer an earlier close made, removed when the month was reopened, isn't "ignored".

## Web layout

Superseded by [As locked](#as-locked-d14); kept for the rules the lock didn't draw.

Reading page, 720px, all steps as sections of one scrolling page at medium and up. Compact uses the Android steps.

```
┌──────────────┬──────────────────────────────────────────────────────────────────────────┐
│ Sidebar      │   Clôture de novembre                                                    │ headlineLarge
│              │   5 nov. → 4 déc.                                                        │
│              │                                                                          │
│              │   Toujours à valider                                                     │ step 1, only if needed
│              │   ┊◎┊ Électricité  Prévu le 10, à valider  68 €  Pas ce mois-ci  Valider │
│              │                                                                          │
│              │   Ligne                    Réel      Prévu   Différence                  │ table, 40px rows
│              │   Revenus            2 580,00 €    2 580 €                               │
│              │   Dépenses à         1 191,68 € 1 188,48 €                               │ one line on screen (wrapped here to fit)
│              │   date fixe                                                              │
│              │     Électricité         71,20 €       68 €   3,20 € de plus que prévu    │ Prévu: 68 € then the +3,20 € tag
│              │   Dépenses au fil      390,70 €      475 €                               │
│              │   du mois                                                                │
│              │     Courses            141,30 €      150 €   8,70 € de moins que prévu   │
│              │     ...                                                                  │
│              │     Coiffeur                  –       25 €   Rien dépensé                │
│              │     Cadeaux             90,00 €      120 €   ⟲ 30 € reportés sur décembre│
│              │   Épargne              329,17 €   329,17 €                               │
│              │   Hors plan            512,05 €  rien de prévu  6 dépenses               │ same anatomy as the kinds
│              │   Toutes les lignes ▾                                                    │
│              │                                                                          │
│              │   Revenus                                   2 580,00 €                   │ the equation closes the table
│              │   Dépenses à date fixe                    − 1 191,68 €                   │
│              │   Dépenses au fil du mois                   − 390,70 €                   │
│              │   Épargne                                   − 329,17 €                   │
│              │   Hors plan                                 − 512,05 €                   │
│              │   Reporté sur décembre                       − 30,00 €                   │
│              │   ──────────────────────────────────────────────────                     │
│              │   Reste du mois                               126,40 €                   │
│              │                                                                          │
│              │   Reste du mois                                                          │
│              │   126,40 €                                                               │ amount.display
│              │   156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux.     │
│              │                                                                          │
│              │   Que faire des 126,40 € ?                                               │
│              │   ◉ Mettre dans une poche   [⌓ Voyage ▾]                                 │ Leftover choice cards
│              │   ○ Garder pour décembre                                                 │
│              │                                                                          │
│              │                                                   [ Clôturer novembre ]  │
└──────────────┴──────────────────────────────────────────────────────────────────────────┘
```

- The leftover uses `amount.display` on web as on Android ([Leftover choice](../components/pocket-components.md#leftover-choice)).
- The table follows the web [Close line row](../components/pocket-components.md#close-line-row): _Ligne_, _Réel_, _Prévu_, _Différence_. A line over its plan shows the `+3,20 €` tag in the _Prévu_ column after the figure (hidden from screen readers, the difference says it) and its _Différence_ in `pocket.over`.
- _Clôturer novembre_ stays enabled; without a leftover choice (when one is needed) it shows _Choisis quoi faire du reste_ on the choice group.
- Step 1 items appear at the top of the page as a section _Toujours à valider_.
- A kind's row and _Hors plan_ are [Total rows](../components/pocket-components.md#total-row): `titleSmall`, figures `amount.body` at weight 600; lines stay `amount.small` (audit C2).
- The equation's figures sit in the _Réel_ column, so they line up with the kind totals they repeat.
- **The over-plan tag sits under the line's name** (_Phase 7, decided 15 December on the owner's delegation_, audit question 4): in the table the `+3,20 €` tag no longer follows the _Prévu_ figure, which kept the column from aligning; it goes on a second line under _Électricité_, so _Prévu_ keeps one right-aligned figure per row. Still hidden from screen readers.
- **Compact width has one amount column** (_Phase 7, decided 15 December on the owner's delegation_, audit question 3): below medium, where the page would otherwise show _Réel_ and _Prévu_ side by side, the table keeps only the real amount on the amount column, and the planned amount moves under the line's name in pencil (_prévu 68 €_, as on Android), with the over-plan tag after it. _Différence_ wraps under them.

The first month, started from the balances, is named as partial: the dates under the title read _5 déc. → 4 janv., depuis le 15 décembre_, and the equation opens with _Sur tes comptes au 15 décembre_.

## Content hierarchy

1. On Android step 2 and the web table, the kind totals carry the page; individual lines are secondary. The equation at the end shows how the kind totals, _Hors plan_ and the carries make _Reste du mois_.
2. _Reste du mois_ is the screen's one big figure. It's not highlighted: the highlighter belongs to Home's live number, and a closed figure is not "look here", it's a result.
3. The choice is the only decision; everything else is reading.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Close line row](../components/pocket-components.md#close-line-row), [Group header](../components/pocket-components.md#group-header) (used as kind headers here), [Money](../components/pocket-components.md#money), [Leftover choice](../components/pocket-components.md#leftover-choice), [Upcoming row](../components/pocket-components.md#upcoming-row) (step 0), [Menus and selects](../components/system-components.md#menus-and-selects), [Buttons](../components/pocket-controls.md#buttons), [Progress and loading](../components/system-components.md#progress-and-loading) (step indicator), [Snackbars](../components/system-components.md#snackbars), [Dialogs](../components/system-components.md#dialogs) (reopen).

## Data

| Figure              | Formula                                                                                                                                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Per line, real      | Σ its transactions in the month (bills and savings: the settling transaction; spending: expenses − refunds, excluding pot-paid)                                                                                                                             |
| Per line, planned   | the month's planned amount after overrides, plus rollover carried in                                                                                                                                                                                        |
| Kind totals         | Σ per kind; _Hors plan_ real only                                                                                                                                                                                                                           |
| Rollover carry      | for each rollover line: planned − real (positive = unspent, carried up; negative = overspend, carried down) ([Rollover](../../spec/02-concepts.md#rollover))                                                                                                |
| _Reste du mois_     | what was available on the month's last day − Σ rollover carries. What the lines planned and didn't use is free now, so it can be higher than the last _Reste à dépenser_ ([02-concepts](../../spec/02-concepts.md#left-to-spend-this-month-one-pool))       |
| Equation            | _Revenus_ (+ carried in from the previous month) − _Dépenses à date fixe_ − _Dépenses au fil du mois_ − _Épargne_ − _Hors plan_ − Σ rollover carries out = _Reste du mois_, all real. Novembre: 2 580 − 1 191,68 − 390,70 − 329,17 − 512,05 − 30 = 126,40 € |
| Keep for next month | a budget-only carried entry: next month's _Reste à dépenser_ + leftover; no account changes                                                                                                                                                                 |
| Put in a pot        | a pending transfer current account → the pot's account, for the leftover                                                                                                                                                                                    |
| Cover with a pot    | a pending transfer pot → current account, for the deficit                                                                                                                                                                                                   |
| Snapshot            | planned, real and leftover per line and in total, stored at close                                                                                                                                                                                           |
| Late change         | Σ real changes after close; shown as _Modifié après clôture_ and carried into the current month automatically                                                                                                                                               |

After closing novembre in this example, Home's décembre changes: _Cadeaux_ reads _sur 150 €_ (_dont 30 € reportés de novembre_, with the `redo` icon), and _Reporté de novembre_ is listed in the breakdown sheet. Had _Garder pour décembre_ been chosen, _Reste à dépenser_ would also rise by 126,40 €.

## States

A month is over the day after its last day: the budget’s, or the last of an active account that starts its months later ([accounts.md](accounts.md#account-form)). _Décembre se termine le 9 janvier._, Home’s _Décembre est terminé_ and the notification all wait for that day. A line’s link to its operations covers its account’s own dates.

| State                                   | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**                             | `LoadingIndicator` centered; _Calcul du mois…_ after 2s.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Month not over**                      | Route opened for the current month: _Décembre se termine le 4 janvier._ No close action; _Voir le mois en cours_ goes Home.                                                                                                                                                                                                                                                                                                                                       |
| **Earlier month open**                  | _Clôture d’abord octobre._ with _Clôturer octobre_.                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Due items left**                      | Step 1; skippable, leftovers count as _Pas ce mois-ci_.                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Positive / negative / zero leftover** | As described in step 3.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **No pots**                             | _Mettre dans une poche_ is disabled with _Crée d’abord une poche_ and a text button _Créer une poche_.                                                                                                                                                                                                                                                                                                                                                            |
| **First month**                         | Named as partial: step 2’s range reads _5 déc. → 4 janv. · depuis le 15 décembre_, and the closed month’s summary says _Depuis le 15 décembre_ under its table. The equation starts with _Sur tes comptes au 15 décembre_; the lines from before the start aren’t listed. A first month set up before the start was stored counts its before-Pocket entries, and the note under step 2 says _Inclut ce qui s’est passé avant Pocket._                             |
| **Closed**                              | Read-only summary with _Rouvrir_ in the overflow.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Its transfer ignored**                | The choice stays, with _Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant._ (or the cover's line) under it. Not reopened; figures unchanged.                                                                                                                                                                                                                                                                                   |
| **Changed after close**                 | `edit_calendar` _Modifié après clôture : −12 €_ as the first line under the header.                                                                                                                                                                                                                                                                                                                                                                               |
| **Reopen**                              | Dialog _Rouvrir novembre ?_ / _Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé._ / _Rouvrir_, _Annuler_. The pending transfer created at close, if not yet done, is removed; if already done, it stays (it really happened) and the next close shows it as _Déjà mis dans la poche Voyage : 126,40 €_. Only the latest closed month can be reopened: an older one's _Rouvrir_ says _Rouvre d’abord décembre._ instead, and leads to that month. |
| **Offline (Android)**                   | With sync on, closing needs the phone caught up (a recent complete pull): offline, _Clôturer novembre_ is disabled with _Disponible en ligne_ and _Pas de connexion. Tu pourras clôturer une fois en ligne._ sits above the figure; unsent changes are sent first. The steps are readable from the phone's own store.                                                                                                                                             |
| **Offline (web)**                       | As Android with sync on: _Clôturer_ is disabled with _Disponible en ligne_; the steps are readable from the browser's store.                                                                                                                                                                                                                                                                                                                                      |
| **Changed since the review**            | Refused, nothing written: [Changed before the close](#changed-before-the-close).                                                                                                                                                                                                                                                                                                                                                                                  |
| **Error on close**                      | Snackbar _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_; the screen keeps the choice.                                                                                                                                                                                                                                                                                                                                                      |

## Interactions

| Target              | Gesture | Result                                                                                                                                                                 |
| ------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line row            | Tap     | Activity filtered by that line and month.                                                                                                                              |
| _Hors plan_ row     | Tap     | Activity filtered to hors plan for the month.                                                                                                                          |
| _Toutes les lignes_ | Tap     | Expands lines equal to plan.                                                                                                                                           |
| Leftover choice     | Tap     | Selects (`SEGMENT_TICK`); pot select appears inside the chosen option; clears the _Choisis quoi faire du reste_ error if shown. _Clôturer novembre_ is always enabled. |
| _Continuer_         | Tap     | Next step (shared axis X).                                                                                                                                             |
| Back (Android)      | Gesture | Previous step; from step 1, leaves without asking (nothing is saved until the close).                                                                                  |
| _Clôturer novembre_ | Tap     | Closes, `CONFIRM`.                                                                                                                                                     |
| _Rouvrir_           | Tap     | Reopen dialog.                                                                                                                                                         |

**Web keyboard:** the leftover choice is a radio group (arrow keys); the pot select follows; _Clôturer novembre_ is the last tab stop.

## Motion

As locked: see [As locked § Motion](#as-locked-d14). The step slide and the `task_alt` mark are retired; the pocket closes with the stroke of +. No confetti.

## Accessibility

- Headings: _Clôture de novembre_ (h1), _Toujours à valider_, _Lignes_, _Reste du mois_ (h2), kinds as h3 on web. The leftover choice is a radio group labelled by its title (_Que faire des 126 euros 40 ?_).
- Step position announced with the step's name: _Étape 2 sur 3 : Lignes_.
- _Reste du mois_ label: _Reste du mois de novembre : 126 euros 40._ Negative: _Reste du mois de novembre : moins 150 euros._
- Close line row: _Courses, 141 euros 30 dépensés, 150 prévus, 8 euros 70 de moins que prévu._ _Cadeaux, 90 euros dépensés, 120 prévus, 30 euros reportés sur décembre._
- The web table has real column headers (_Réel_, _Prévu_) and row headers for kinds.
- The equation is a list read in its order, the operator spoken: _Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, moins hors plan 512 euros 05, moins reporté sur décembre 30 euros, reste du mois 126 euros 40._ The _Hors plan_ row: _Hors plan, 512 euros 05 dépensés, rien de prévu, 6 dépenses._

## Copy

From [09-content.md](../09-content.md): _Clôture_, _Clôturer novembre_, _Clôturé_, _Reste du mois_, _Mettre dans une poche_, _Garder pour décembre_, _Couvrir avec une poche_, _Rouvrir_, _Rouvrir novembre ?_ dialog, _Modifié après clôture : −12 €_, _Novembre clôturé_, _Novembre clôturé. Virement à faire : 126,40 €._, _Novembre est terminé_, _Clôture-le en 10 secondes._, _Étape 1 sur 3_, _Toujours à valider_, _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._, _Pas ce mois-ci_, _3,20 € de plus que prévu_, _8,70 € de moins que prévu_, _Rien dépensé_, _Comme prévu_, _30 € reportés sur décembre_, _Ligne_, _Réel_, _Prévu_, _Différence_, _Que faire des 126,40 € ?_, _Comment couvrir ces 150 € ?_, _Un virement à faire du compte courant vers la poche._, _Un virement à faire de la poche vers le compte courant._, _126,40 € de plus à dépenser en décembre._, _150,00 € de moins à dépenser en décembre._, _Rien à reporter._, _Choisis quoi faire du reste_, _Déjà mis dans la poche Voyage : 126,40 €_, _Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant._, _Couvert par la poche Voyage, virement ignoré : la poche a gardé son argent._, _Clôture d’abord octobre._, _Disponible en ligne_, _Hors plan_, _Valider_, _Continuer_, _rien de prévu_, _Reporté de [mois]_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Clôture de novembre_, _Lignes_, _Toutes les lignes_, _156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux._, _Voyage : 1 800,00 € sur 3 000 €_, _Clôturé le 5 déc._, _Mis dans la poche Voyage_, _Calcul du mois…_, _Décembre se termine le 4 janvier._, _Crée d’abord une poche_, _Inclut ce qui s’est passé avant Pocket._, _Reporté de novembre_, _Reporté sur décembre_, _68 € d’habitude_.
