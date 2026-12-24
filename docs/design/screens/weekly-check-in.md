# Weekly check-in (Point de la semaine)

[Motion decisions](../motion/references/reports-close-redesign.md) · [Play the reference](../motion-library.html#interaction-check-in.detail.open-a-weekly-line-or-upcoming-bill) · `pnpm motion:find check-in`

**Answers:** how did this week go, and is anything left to tidy before the next one?

A two-minute review once a week, prompted on Sunday evening ([Weekly check-in](../../spec/02-concepts.md#weekly-check-in)). It replaces the envelope-budgeting ritual without envelopes: look at the week, give unplanned expenses a line if wanted, glance at what's due next week, and optionally check the main account's balance. Pattern: [Weekly check-in](../patterns.md#weekly-check-in).

Routes: Android `/check-in` (optionally `/check-in?week=2026-12-07`), web `/check-in`.

## Entry points

| From                                                                                                          | When                                                                                        |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Notification _Le point de la semaine_ / _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._ | At the reminder time (default dimanche 19:00, set in [Settings](settings.md))               |
| Home's slip _Point de la semaine_ / _2 dépenses à ranger_, _Commencer_                                        | From the reminder time until the end of Monday, if not done ([home.md](home.md#what-waits)) |
| Activity overflow _Faire le point_ (Android), Activity page header text button (web)                          | Any time                                                                                    |

**Which week:** the week that ended most recently if its check-in isn't done and it ended less than two days ago (so Monday still reviews last week); otherwise the current week so far. Weeks are Monday to Sunday.

## The example

Dimanche 13 décembre, 19:05. Week _Semaine du 7 déc._ (7 → 13 décembre), all inside the décembre budget month.

- Spent this week: 189,00 € (expenses − refunds, lines and hors plan, bills and savings excluded): 172,30 € from Monday to Thursday as in [Activity](activity.md) (Resto 42,00 and Courses 22,00 on Tuesday; Ciné 38,00, Carburant 50,00 and Pharmacie 7,40 on Wednesday; Croquettes 12,90 on Thursday; the Prêt auto bill doesn't count), then Courses 12,50 € on Friday and a _Boulangerie_ 4,20 € on Saturday, paid in Espèces.
- Weekly line: _Courses_ 34,50 € sur 35 € (22,00 + 12,50).
- Hors plan this week: _Pharmacie_ 7,40 € (mercredi), _Boulangerie_ 4,20 € (samedi, Espèces).
- Month reminder: _Reste à dépenser_ 500,45 € = Home's 507,85 € on Thursday − 3,20 € (Électricité validated at 71,20 € instead of 68 €) − 4,20 € (Boulangerie, hors plan; Friday's Courses were planned and move nothing); 21,75 € par jour over the 23 days from 13 décembre to 4 janvier (500,45 ÷ 23 = 21,758…).
- Due next week (14 → 20 déc.): _Netflix_ 13,49 € le 15, _Prêt étudiant_ 95 € le 15, both automatic.
- Compte courant in Pocket: 1 395,16 € (Thursday's 1 482,35 € − Électricité 71,20 € − Téléphone 15,99 € on the 12th; the week's other expenses were on the meal-voucher card and in cash).

## As locked (D14)

Built to the [Point de la semaine lock](../prototypes/README.md#cloture-point) (17 December 2026; D14, 18 December 2026), on web and Android; the prototype is [cloture-point/index.html](../prototypes/cloture-point/index.html) and wins where this page differs (D1). Its words are `POINT_COPY` ([09-content § Weekly check-in](../09-content.md#weekly-check-in)). It replaces the sections, the chips with _Autre…_ and _Terminer_ below; the sections after this one keep only the rules the lock didn't draw (a week across two months, offline).

**Layout.** Header: × while open, what is done is kept; _Point de la semaine_ over _Du 7 au 13 décembre_. Once done, a back arrow and _Fait dimanche à 19:05_. No dock on a phone. On a computer, the slips and the pocket on the left, the week on the right.

**Slips.** One per unplanned purchase, then the bank balance, as on Clôture: the front one tall, the others show their name, no count. An answer drops the slip into the pocket, and every answer can be undone from the snackbar.

- **A purchase:** _Pharmacie_ with its amount, _Mercredi 9, pas dans ton plan_ (_, en espèces_ when paid so). Every everyday line is a chip (_Ranger dans_), each with what it has left this month (_reste 78,20 €_) or _dépassé_. Choosing one sets _Reste à dépenser_ to the engine's figure after the assignment (x-data's `catchesUnplanned` rules, [the surprises line](plan.md#the-surprises-line)), never a change worked out on screen. With no surprises line it rises by what that line still had planned, at most the purchase's amount. With a live _Imprévus_ line the purchase already counted in it, so moving it frees _Imprévus_' room and uses the chosen line's: the figure may not move, or may go down (_Imprévus_ 440 €, _Pharmacie_ 20 €, _Courses_ _reste 78 €_: no change; _Courses_ _dépassé_: 20 € down). It counts to the new value in the pocket, up or down. _Laisser hors plan_ is an answer too, and it is remembered: the purchase isn't asked about again (D14.1). The last tile is _Nouvelle ligne_ (actions round, 23 December 2026): Plan's form on the purchase's month, and once saved the purchase goes in that line, with the usual _Annuler_; left without saving, the question stays. A press on the purchase itself opens its operation.
- **The balance:** _Ta banque affiche ce solde ?_, _Compte courant, dans Pocket_, the balance; _Oui_, _Non, corriger_ (the correction sheet: _Ta banque affiche_, _Dans Pocket : [montant]_, _Corriger le solde_), _Plus tard_.

**Finishing.** The check-in is done after the last slip, _Plus tard_ on the balance included. There is no _Terminer_. The pocket closes with the yellow stroke, as on Clôture. _Annuler_ on the last answer brings its question back until the week is written done: on Android when the page is left or the app is put away, on the web also once _Annuler_ has gone. Left with it still on offer, its snackbar closes at that moment, since a done week asks nothing again; left with a question still open, the week stays open and _Annuler_ stays too.

**Pocket.** _Dépensé cette semaine_ with one column per day; yellow is what has no line yet (_11,60 € à ranger_). Tap, drag or the arrow keys read a day (_Dépensé mardi 8_), and its purchases are listed under the pocket; the same day, × or Escape, wherever the focus is, comes back to the week. Under it, _Reste à dépenser_ and the amount per day.

**Under the pocket.** _Budget de la semaine_: one of Home's bars per weekly line (_reste 0,50 €_, or _8 € de plus_). _La semaine prochaine_: Home's tickets, then _Il restera [montant] sur ton compte courant._ (_Rien de prévu._ when nothing is due). An open bar has _Opérations_, a purchase opens its operation, a ticket opens its line on the payment's month, and when a month ended in the week _Novembre est terminé._ with _Clôturer novembre_ comes first. On a computer, _Tes achats_ lists the week's purchases with their line, _à ranger_ or _hors plan_, and a right click on one has the operation's menu.

**Motion.** `check-in.chip.assign-a-line-to-an-unplanned-transaction` (what can be spent counts to its new value), `check-in.finish.terminer-the-weekly-review` (the stroke closes the pocket), with the slip's drop of `close.step.continue-or-return-through-the-review`. Approved on web and Android on 18 December 2026 ([decisions](../motion/references/reports-close-redesign.md)); with reduced motion everything goes straight to its final state.

## Android layout

Superseded by [As locked](#as-locked-d14); kept for the rules the lock didn't draw.

One scrolling page with four short sections, not a wizard: the whole check-in is visible at a glance and any section can be ignored.

```
┌──────────────────────────────────────────┐
│  ✕  Le point de la semaine               │ top app bar
│     Semaine du 7 déc.                    │
│                                          │
│  Cette semaine                           │ titleMedium
│                                          │
│        189,00 €                          │ amount.title, ink
│        dépensés du lundi 7 au            │ bodyMedium
│        dimanche 13 décembre              │
│                                          │
│  (◎) Courses                34,50 €      │ weekly line progress
│                             sur 35 €     │
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░             │
│                                          │
│  Reste à dépenser en décembre  500,45 €  │ bodyMedium + amount.body, ink
│  21,75 € par jour jusqu’au 4 janvier     │ bodySmall
│                                          │
│  Hors plan à ranger                      │ titleMedium
│  Donne-leur une ligne si tu veux.        │ bodySmall, pencil
│                                          │
│  ┊…┊ Pharmacie                7,40 €     │ transaction row
│      Mercredi 9 décembre                 │
│      [Courses] [Animaux] [Autre…]        │ suggestion chips
│  ┊…┊ Boulangerie              4,20 €     │
│      Samedi 12 décembre, Espèces         │
│      [Courses] [Sorties] [Autre…]        │
│                                          │
│  La semaine prochaine                    │ titleMedium
│  (◎) Netflix                 13,49 €     │ upcoming rows, pencil
│      Mardi 15, automatique ↯             │
│  (◎) Prêt étudiant              95 €     │
│      Mardi 15, automatique ↯             │
│                                          │
│  Solde du compte courant                 │ titleMedium
│  Solde dans Pocket       1 395,16 €      │
│  ┌──────────────────────┐                │
│  │ Solde affiché par ta │                │ optional field
│  │ banque               │                │
│  └──────────────────────┘                │
│  C’est le bon                     │ text button
│                                          │
│                          [ Terminer ]    │ primary button
└──────────────────────────────────────────┘
```

- _Cette semaine_ gives the week's total as the one figure, then each weekly line's progress, then a one-line reminder of the month (_Reste à dépenser_ and per day) so the week is seen against the month.
- _Hors plan à ranger_ lists only this week's hors plan expenses. Tapping a chip assigns the line immediately (the row shows _Rangée dans Courses_ with _Annuler_ inline, then collapses after 2s). Rows not assigned stay hors plan; that's fine, and the copy says so.
- _La semaine prochaine_ lists bills, income and savings due Monday to Sunday of next week, including those in the next budget month when the week straddles two.
- _Solde du compte courant_ is the default account. Typing a value shows the live preview _Ajustement de −12,40 €_ and the field's own _Corriger_ button; _C’est le bon_ records the check without an adjustment. Both are optional.
- _Terminer_ marks the week's check-in as done (the slip disappears) and returns to where the check-in was opened. Closing with `✕` doesn't mark it done; the assignments and the balance check already made are kept.

## Web layout

Superseded by [As locked](#as-locked-d14); kept for the rules the lock didn't draw.

Reading page, 720px. Same four sections in the same order. At expanded width the _Hors plan à ranger_ rows put the chips on the same line as the expense, and the balance field and _Corriger_ sit on one line. On mouse-first web the balance field is the dense 40px field (`size.textFieldDense`), its label _Solde affiché par ta banque_ inline before the value ([Text fields](../components/pocket-controls.md#text-field-family)); on touch it is the standard 56px field.

```
┌──────────────┬──────────────────────────────────────────────────────────────┐
│ Sidebar      │   Le point de la semaine                                     │ headlineLarge
│              │   Semaine du 7 déc.                                          │
│              │                                                              │
│              │   Cette semaine                                              │
│              │   189,00 € dépensés du lundi 7 au dimanche 13 décembre       │
│              │   Courses   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░   34,50 € sur 35 €           │
│              │   Reste à dépenser en décembre : 500,45 €, 21,75 € par jour  │
│              │                                                              │
│              │   Hors plan à ranger                                         │
│              │   Pharmacie    9 déc.   7,40 €   [Courses] [Animaux] [Autre…]│
│              │   Boulangerie 12 déc.   4,20 €   [Courses] [Sorties] [Autre…]│
│              │                                                              │
│              │   La semaine prochaine                                       │
│              │   Netflix         mardi 15, automatique ↯   13,49 €          │
│              │   Prêt étudiant   mardi 15, automatique ↯      95 €          │
│              │                                                              │
│              │   Solde du compte courant                                    │
│              │   Solde dans Pocket 1 395,16 €                               │
│              │   [Solde affiché par ta banque        €]  [Corriger]         │ dense field, label inline
│              │   C’est le bon                                        │
│              │                                                  [Terminer]  │
└──────────────┴──────────────────────────────────────────────────────────────┘
```

Compact: identical to Android.

## Content hierarchy

1. The week's total: the one figure.
2. Weekly lines: where the weekly plan stands.
3. Hors plan to tidy: the only section that invites action.
4. Next week: reading only.
5. Balance check: optional, last, because it's the slowest part.

No highlighter on this screen: nothing needs pointing at.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Money](../components/pocket-components.md#money), [Line row](../components/pocket-components.md#line-row) with [Line progress](../components/pocket-components.md#line-progress), [Transaction row](../components/pocket-components.md#transaction-row), [Chips](../components/pocket-controls.md#chips), [Line picker](../components/pocket-components.md#line-picker) (_Autre…_), [Upcoming row](../components/pocket-components.md#upcoming-row), [Text fields](../components/pocket-controls.md#text-field-family), [Buttons](../components/pocket-controls.md#buttons), [Snackbars](../components/system-components.md#snackbars).

## Data

| Figure               | Formula                                                                                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Spent this week      | Σ expenses − refunds dated Monday to Sunday, on spending lines and hors plan, excluding pot-paid (bills and savings excluded, as in _spent_)                                                           |
| Weekly line progress | spending on the line Monday to Sunday vs its weekly amount (plus this month's extra amount on the current week, if any), across budget months ([Weekly lines](../../spec/02-concepts.md#weekly-lines)) |
| Month reminder       | _Reste à dépenser_ and _par jour_ as on Home ([Left to spend](../../spec/02-concepts.md#left-to-spend-this-month-one-pool))                                                                            |
| Hors plan à ranger   | hors plan expenses dated in the week                                                                                                                                                                   |
| Chip suggestions     | the two most used spending lines (from [Line picker](../components/pocket-components.md#line-picker) ranking); never guessed from the description (spec: _Never_)                                      |
| Next week            | dated lines due Monday to Sunday of next week, not yet settled                                                                                                                                         |
| Balance check        | default account balance in Pocket vs typed value; gap becomes an adjustment ([Correct balance](accounts.md#solde-à-ta-banque))                                                                         |

## States

| State                                | What shows                                                                                                                                                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**                          | Skeleton blocks per section.                                                                                                                                                                                                                               |
| **No weekly lines**                  | The weekly-lines part of _Cette semaine_ is omitted; the total stays.                                                                                                                                                                                      |
| **Nothing spent**                    | _Rien dépensé cette semaine._ in place of the total.                                                                                                                                                                                                       |
| **First month**                      | The month’s block names it as partial: _Reste à dépenser en décembre, depuis le 15 décembre_. Same figure as Home’s.                                                                                                                                       |
| **No hors plan**                     | The section is replaced by one line: _Rien à ranger cette semaine._                                                                                                                                                                                        |
| **Nothing due next week**            | _Rien de prévu la semaine prochaine._                                                                                                                                                                                                                      |
| **Weekly line over**                 | _8 € de plus cette semaine_ under its bar (ink, weight 600, after the hatch swatch), the overspend segment past the plan mark and the `+8 €` tag before _sur 35 €_, as on Home ([Line row](../components/pocket-components.md#line-row)). No other change. |
| **Week straddles two budget months** | _Cette semaine_ counts the whole week; the month reminder shows the current budget month, and a note says _Le 4 janvier en décembre, du 5 au 10 en janvier._ when relevant.                                                                                |
| **Month to close**                   | If a month ended during the week, a line at the top: _Décembre est terminé._ with _Clôturer décembre_. The check-in itself still works.                                                                                                                    |
| **First week**                       | Expenses before setup aren't listed (they're before-Pocket totals); the total counts only logged operations, with a note _Depuis tes premiers pas, mercredi 9._                                                                                            |
| **Already done**                     | Opening it again shows the same page with _Fait dimanche à 19:05_ under the title; _Terminer_ becomes _Fermer_.                                                                                                                                            |
| **Offline (Android)**                | Works: assignments and the balance correction are saved in the phone's own store and sent later ([Offline and sync](../patterns.md#offline-and-sync)).                                                                                                     |
| **Offline (web)**                    | As Android: assignments and the correction are saved in this browser and sent later.                                                                                                                                                                       |

## Interactions

| Target                        | Gesture       | Result                                                                                                    |
| ----------------------------- | ------------- | --------------------------------------------------------------------------------------------------------- |
| Line chip on a hors plan row  | Tap           | Assigns the line, `SEGMENT_TICK`, inline _Annuler_ for 2s, row collapses.                                 |
| _Autre…_                      | Tap           | [Line picker](../components/pocket-components.md#line-picker) sheet.                                      |
| Hors plan row (outside chips) | Tap           | Transaction detail.                                                                                       |
| A purchase of the day read    | Tap; hold     | Its operation; on Android its [menu](activity.md), where _Supprimer_ offers _Annuler_                     |
| Weekly line row               | Tap           | Activity filtered by that line.                                                                           |
| Upcoming row                  | Tap           | Line editor.                                                                                              |
| _Corriger_                    | Tap           | Saves the adjustment, snackbar _Solde corrigé : ajustement de −12,40 €_ with _Annuler_.                   |
| _C’est le bon_                | Tap           | Records the check (_Vérifié le 13 déc._ in the account detail), the section collapses to _Solde vérifié_. |
| _Terminer_                    | Tap           | Marks done, `CONFIRM`, returns.                                                                           |
| `✕` / back                    | Tap / gesture | Leaves without marking done; nothing to discard (every action was saved as it happened).                  |

**Web keyboard:** chips in a row are a toolbar (arrow keys between chips, `Enter` assigns). The balance field submits with `Enter`.

## Motion

As locked: see [As locked § Motion](#as-locked-d14). Rows no longer collapse in place: each purchase is a slip that drops into the pocket.

## Accessibility

- Headings: _Le point de la semaine_ (h1), the four section titles (h2).
- Week total label: _Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre._
- Hors plan row: _Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Animaux, Autre._
- Assignment confirmation is announced politely: _Rangée dans Courses._
- The balance field has the label _Solde affiché par ta banque_ and the preview is its description.

## Copy

From [09-content.md](../09-content.md): _Point de la semaine_, _Le point de la semaine_, _Faire le point_, _Semaine du 7 déc._, _Hors plan_, _Reste à dépenser_, _par jour_, _8 € de plus cette semaine_, _Solde affiché par ta banque_, _Solde corrigé : ajustement de −12,40 €_, _Annuler_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._ (the notification, no figures), _189 € dépensés cette semaine._ (Home's slip, when nothing is to sort), _Cette semaine_, _dépensés du lundi 7 au dimanche 13 décembre_, _Reste à dépenser en décembre_, _21,75 € par jour jusqu’au 4 janvier_, _Hors plan à ranger_, _Donne-leur une ligne si tu veux._, _Rangée dans Courses_, _La semaine prochaine_, _Solde du compte courant_, _Solde dans Pocket_, _C’est le bon_, _Corriger_, _Solde vérifié_, _Vérifié le 13 déc._, _Terminer_, _Fermer_, _Rien dépensé cette semaine._, _Rien à ranger cette semaine._, _Rien de prévu la semaine prochaine._, _Du 1er au 4 janvier en décembre, du 5 au 7 en janvier._, _Décembre est terminé._, _Clôturer décembre_, _Depuis tes premiers pas, mercredi 9._, _Fait dimanche à 19:05_, _Ranger dans_.
