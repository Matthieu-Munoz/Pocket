# Weekly check-in (Point de la semaine)

[Motion decisions](../motion/coverage.md#interaction-check-in.detail.open-a-weekly-line-or-upcoming-bill) · [Play the reference](../motion-library.html#interaction-check-in.detail.open-a-weekly-line-or-upcoming-bill) · `pnpm motion:find check-in`

**Answers:** how did this week go, and is anything left to tidy before the next one?

A two-minute review once a week, prompted on Sunday evening ([Weekly check-in](../../spec/02-concepts.md#weekly-check-in)). It replaces the envelope-budgeting ritual without envelopes: look at the week, give unplanned expenses a line if wanted, glance at what's due next week, and optionally check the main account's balance. Pattern: [Weekly check-in](../patterns.md#weekly-check-in).

Routes: Android `/check-in` (optionally `/check-in?week=2026-12-07`), web `/check-in`.

## Entry points

| From                                                                                                          | When                                                                                                     |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Notification _Le point de la semaine_ / _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._ | At the reminder time (default dimanche 19:00, set in [Settings](settings.md))                            |
| Home's slip _Point de la semaine_ / _2 dépenses à ranger_, _Commencer_                                        | From the reminder time until the end of Monday, if not done ([home.md](home.md#what-waits))              |
| Activity overflow _Faire le point_ (Android), Activity page header text button (web)                          | Any time                                                                                                 |

**Which week:** the week that ended most recently if its check-in isn't done and it ended less than two days ago (so Monday still reviews last week); otherwise the current week so far. Weeks are Monday to Sunday.

## The example

Dimanche 13 décembre, 19:05. Week _Semaine du 7 déc._ (7 → 13 décembre), all inside the décembre budget month.

- Spent this week: 189,00 € (expenses − refunds, lines and hors plan, bills and savings excluded): 172,30 € from Monday to Thursday as in [Activity](activity.md) (Resto 42,00 and Courses 22,00 on Tuesday; Ciné 38,00, Carburant 50,00 and Pharmacie 7,40 on Wednesday; Croquettes 12,90 on Thursday; the Prêt auto bill doesn't count), then Courses 12,50 € on Friday and a _Boulangerie_ 4,20 € on Saturday, paid in Espèces.
- Weekly line: _Courses_ 34,50 € sur 35 € (22,00 + 12,50).
- Hors plan this week: _Pharmacie_ 7,40 € (mercredi), _Boulangerie_ 4,20 € (samedi, Espèces).
- Month reminder: _Reste à dépenser_ 500,45 € = Home's 507,85 € on Thursday − 3,20 € (Électricité validated at 71,20 € instead of 68 €) − 4,20 € (Boulangerie, hors plan; Friday's Courses were planned and move nothing); 21,75 € par jour over the 23 days from 13 décembre to 4 janvier (500,45 ÷ 23 = 21,758…).
- Due next week (14 → 20 déc.): _Netflix_ 13,49 € le 15, _Prêt étudiant_ 95 € le 15, both automatic.
- Compte courant in Pocket: 1 395,16 € (Thursday's 1 482,35 € − Électricité 71,20 € − Téléphone 15,99 € on the 12th; the week's other expenses were on the meal-voucher card and in cash).

## Android layout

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
│  C’est le même solde                     │ text button
│                                          │
│                          [ Terminer ]    │ primary button
└──────────────────────────────────────────┘
```

- _Cette semaine_ gives the week's total as the one figure, then each weekly line's progress, then a one-line reminder of the month (_Reste à dépenser_ and per day) so the week is seen against the month.
- _Hors plan à ranger_ lists only this week's hors plan expenses. Tapping a chip assigns the line immediately (the row shows _Rangée dans Courses_ with _Annuler_ inline, then collapses after 2s). Rows not assigned stay hors plan; that's fine, and the copy says so.
- _La semaine prochaine_ lists bills, income and savings due Monday to Sunday of next week, including those in the next budget month when the week straddles two.
- _Solde du compte courant_ is the default account. Typing a value shows the live preview _Ajustement de −12,40 €_ and the field's own _Corriger_ button; _C’est le même solde_ records the check without an adjustment. Both are optional.
- _Terminer_ marks the week's check-in as done (the slip disappears) and returns to where the check-in was opened. Closing with `✕` doesn't mark it done; the assignments and the balance check already made are kept.

## Web layout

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
│              │   C’est le même solde                                        │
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
| Balance check        | default account balance in Pocket vs typed value; gap becomes an adjustment ([Correct balance](accounts.md#correct-balance))                                                                           |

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
| Weekly line row               | Tap           | Activity filtered by that line.                                                                           |
| Upcoming row                  | Tap           | Line editor.                                                                                              |
| _Corriger_                    | Tap           | Saves the adjustment, snackbar _Solde corrigé : ajustement de −12,40 €_ with _Annuler_.                   |
| _C’est le même solde_         | Tap           | Records the check (_Vérifié le 13 déc._ in the account detail), the section collapses to _Solde vérifié_. |
| _Terminer_                    | Tap           | Marks done, `CONFIRM`, returns.                                                                           |
| `✕` / back                    | Tap / gesture | Leaves without marking done; nothing to discard (every action was saved as it happened).                  |

**Web keyboard:** chips in a row are a toolbar (arrow keys between chips, `Enter` assigns). The balance field submits with `Enter`.

## Motion

Assigned hors plan rows collapse after their inline undo window, as a deleted row does. Progress bars use the standard spring. Nothing else moves. See [Other changes](../06-motion-haptics.md#other-changes).

## Accessibility

- Headings: _Le point de la semaine_ (h1), the four section titles (h2).
- Week total label: _Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre._
- Hors plan row: _Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Animaux, Autre._
- Assignment confirmation is announced politely: _Rangée dans Courses._
- The balance field has the label _Solde affiché par ta banque_ and the preview is its description.

## Copy

From [09-content.md](../09-content.md): _Point de la semaine_, _Le point de la semaine_, _Faire le point_, _Semaine du 7 déc._, _Hors plan_, _Reste à dépenser_, _par jour_, _8 € de plus cette semaine_, _Solde affiché par ta banque_, _Solde corrigé : ajustement de −12,40 €_, _Annuler_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._ (the notification, no figures), _189 € dépensés cette semaine._ (Home's slip, when nothing is to sort), _Cette semaine_, _dépensés du lundi 7 au dimanche 13 décembre_, _Reste à dépenser en décembre_, _33,29 € par jour jusqu’au 4 janvier_, _Hors plan à ranger_, _Donne-leur une ligne si tu veux._, _Rangée dans Courses_, _La semaine prochaine_, _Solde du compte courant_, _Solde dans Pocket_, _C’est le même solde_, _Corriger_, _Solde vérifié_, _Vérifié le 13 déc._, _Terminer_, _Fermer_, _Rien dépensé cette semaine._, _Rien à ranger cette semaine._, _Rien de prévu la semaine prochaine._, _Du 1er au 4 janvier en décembre, du 5 au 7 en janvier._, _Décembre est terminé._, _Clôturer décembre_, _Depuis tes premiers pas, mercredi 9._, _Fait dimanche à 19:05_, _Ranger dans_.
