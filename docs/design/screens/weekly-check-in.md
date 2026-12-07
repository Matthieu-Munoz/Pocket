# Weekly check-in (Point de la semaine)

**Answers:** how did this week go, and is anything left to tidy before the next one?

A two-minute review once a week, prompted on Sunday evening ([Weekly check-in](../../spec/02-concepts.md#weekly-check-in)). It replaces the envelope-budgeting ritual without envelopes: look at the week, give unplanned expenses a line if wanted, glance at what's due next week, and optionally check the main account's balance. Pattern: [Weekly check-in](../patterns.md#weekly-check-in).

Routes: Android `/check-in` (optionally `/check-in?week=2026-12-07`), web `/check-in`.

## Entry points

| From | When |
|---|---|
| Notification *Le point de la semaine* / *189 € dépensés cette semaine. 2 dépenses hors plan à ranger.* | At the reminder time (default dimanche 19:00, set in [Settings](settings.md)) |
| Home banner *Faire le point* | From the reminder time until the end of Monday, if not done (priority 3, see [home.md](home.md#banners)) |
| Activity overflow *Faire le point* (Android), Activity page header text button (web) | Any time |

**Which week:** the week that ended most recently if its check-in isn't done and it ended less than two days ago (so Monday still reviews last week); otherwise the current week so far. Weeks are Monday to Sunday.

## The example

Dimanche 13 décembre, 19:05. Week *Semaine du 7 déc.* (7 → 13 décembre), all inside the décembre budget month.

- Spent this week: 189,00 € (expenses − refunds, lines and hors plan, bills and savings excluded).
- Weekly line: *Courses* 34,50 € sur 35 €.
- Hors plan this week: *Pharmacie* 7,40 € (mercredi), *Boulangerie* 4,20 € (samedi).
- Due next week (14 → 20 déc.): *Netflix* 13,49 € le 15, *Prêt étudiant* 95 € le 15, both automatic.
- Compte courant in Pocket: 1 550,79 €.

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
│  Reste à dépenser en décembre  765,75 €  │ bodyMedium + amount.body, ink
│  33,29 € par jour jusqu'au 4 janvier     │ bodySmall
│                                          │
│  Hors plan à ranger                      │ titleMedium
│  Donne-leur une ligne si tu veux.        │ bodySmall, pencil
│                                          │
│  ┊…┊ Pharmacie                7,40 €     │ transaction row
│      Mercredi 9 décembre                 │
│      [Courses] [Animaux] [Autre…]        │ suggestion chips
│  ┊…┊ Boulangerie              4,20 €     │
│      Samedi 12 décembre                  │
│      [Courses] [Sorties] [Autre…]        │
│                                          │
│  La semaine prochaine                    │ titleMedium
│  (◎) Netflix                 13,49 €     │ upcoming rows, pencil
│      Mardi 15                    ↯       │
│  (◎) Prêt étudiant              95 €     │
│      Mardi 15                    ↯       │
│                                          │
│  Solde du compte courant                 │ titleMedium
│  Solde dans Pocket       1 550,79 €      │
│  ┌──────────────────────┐                │
│  │ Solde affiché par ta │                │ optional field
│  │ banque               │                │
│  └──────────────────────┘                │
│  C'est le même solde                     │ text button
│                                          │
│                          [ Terminer ]    │ filled button
└──────────────────────────────────────────┘
```

- *Cette semaine* gives the week's total as the one figure, then each weekly line's progress, then a one-line reminder of the month (*Reste à dépenser* and per day) so the week is seen against the month.
- *Hors plan à ranger* lists only this week's hors plan expenses. Tapping a chip assigns the line immediately (the row shows *Rangée dans Courses* with *Annuler* inline, then collapses after 2s). Rows not assigned stay hors plan; that's fine, and the copy says so.
- *La semaine prochaine* lists bills, income and savings due Monday to Sunday of next week, including those in the next budget month when the week straddles two.
- *Solde du compte courant* is the default account. Typing a value shows the live preview *Ajustement de −12,40 €* and the field's own *Corriger* button; *C'est le même solde* records the check without an adjustment. Both are optional.
- *Terminer* marks the week's check-in as done (the banner disappears) and returns to where the check-in was opened. Closing with `✕` doesn't mark it done; the assignments and the balance check already made are kept.

## Web layout

Reading page, 720px. Same four sections in the same order. At expanded width the *Hors plan à ranger* rows put the chips on the same line as the expense, and the balance field and its buttons sit on one line.

```
┌──────────────┬──────────────────────────────────────────────────────────────┐
│ Sidebar      │   Le point de la semaine                                     │ headlineLarge
│              │   Semaine du 7 déc.                                          │
│              │                                                              │
│              │   Cette semaine                                              │
│              │   189,00 € dépensés du lundi 7 au dimanche 13 décembre       │
│              │   Courses   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░   34,50 € sur 35 €           │
│              │   Reste à dépenser en décembre : 765,75 €, 33,29 € par jour  │
│              │                                                              │
│              │   Hors plan à ranger                                         │
│              │   Pharmacie    9 déc.   7,40 €   [Courses] [Animaux] [Autre…]│
│              │   Boulangerie 12 déc.   4,20 €   [Courses] [Sorties] [Autre…]│
│              │                                                              │
│              │   La semaine prochaine                                       │
│              │   Netflix         mardi 15    13,49 €  ↯                     │
│              │   Prêt étudiant   mardi 15       95 €  ↯                     │
│              │                                                              │
│              │   Solde du compte courant                                    │
│              │   Solde dans Pocket 1 550,79 €   [Solde affiché…] [Corriger] │
│              │   C'est le même solde                                        │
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

[Top app bars](../components/system-components.md#top-app-bars), [Money](../components/pocket-components.md#money), [Line row](../components/pocket-components.md#line-row) with [Line progress](../components/pocket-components.md#line-progress), [Transaction row](../components/pocket-components.md#transaction-row), [Chips](../components/system-components.md#chips), [Line picker](../components/pocket-components.md#line-picker) (*Autre…*), [Upcoming row](../components/pocket-components.md#upcoming-row), [Text fields](../components/system-components.md#text-fields), [Buttons](../components/system-components.md#buttons), [Snackbars](../components/system-components.md#snackbars).

## Data

| Figure | Formula |
|---|---|
| Spent this week | Σ expenses − refunds dated Monday to Sunday, on spending lines and hors plan, excluding pot-paid (bills and savings excluded, as in *spent*) |
| Weekly line progress | spending on the line Monday to Sunday vs its weekly amount (override if any), across budget months ([Weekly lines](../../spec/02-concepts.md#weekly-lines)) |
| Month reminder | *Reste à dépenser* and *par jour* as on Home ([Left to spend](../../spec/02-concepts.md#left-to-spend-this-month-one-pool)) |
| Hors plan à ranger | hors plan expenses dated in the week |
| Chip suggestions | the two lines most used for similar descriptions, else the two most used spending lines (from [Line picker](../components/pocket-components.md#line-picker) ranking) |
| Next week | dated lines due Monday to Sunday of next week, not yet settled |
| Balance check | default account balance in Pocket vs typed value; gap becomes an adjustment ([Correct balance](accounts.md#correct-balance)) |

## States

| State | What shows |
|---|---|
| **Loading** | Skeleton blocks per section. |
| **No weekly lines** | The weekly-lines part of *Cette semaine* is omitted; the total stays. |
| **Nothing spent** | *Rien dépensé cette semaine.* in place of the total. |
| **No hors plan** | The section is replaced by one line: *Rien à ranger cette semaine.* |
| **Nothing due next week** | *Rien de prévu la semaine prochaine.* |
| **Weekly line over** | *8 € de plus cette semaine* under its bar, stripes past the plan mark. No other change. |
| **Week straddles two budget months** | *Cette semaine* counts the whole week; the month reminder shows the current budget month, and a note says *Du 1er au 4 janvier en décembre, du 5 au 7 en janvier.* when relevant. |
| **Month to close** | If a month ended during the week, a line at the top: *Décembre est terminé.* with *Clôturer décembre*. The check-in itself still works. |
| **First week** | Expenses before setup aren't listed (they're before-Pocket totals); the total counts only logged operations, with a note *Depuis tes premiers pas, mercredi 9.* |
| **Already done** | Opening it again shows the same page with *Fait dimanche à 19:05* under the title; *Terminer* becomes *Fermer*. |
| **Offline (Android)** | Works; assignments and the balance correction are queued like any operation. |
| **Offline (web)** | Readable; chips and correction disabled. |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Line chip on a hors plan row | Tap | Assigns the line, `SEGMENT_TICK`, inline *Annuler* for 2s, row collapses. |
| *Autre…* | Tap | [Line picker](../components/pocket-components.md#line-picker) sheet. |
| Hors plan row (outside chips) | Tap | Transaction detail. |
| Weekly line row | Tap | Activity filtered by that line. |
| Upcoming row | Tap | Line editor. |
| *Corriger* | Tap | Saves the adjustment, snackbar *Solde corrigé : ajustement de −12,40 €* with *Annuler*. |
| *C'est le même solde* | Tap | Records the check (*Vérifié le 13 déc.* in the account detail), the section collapses to *Solde vérifié*. |
| *Terminer* | Tap | Marks done, `CONFIRM`, returns. |
| `✕` / back | Tap / gesture | Leaves without marking done; nothing to discard (every action was saved as it happened). |

**Web keyboard:** chips in a row are a toolbar (arrow keys between chips, `Enter` assigns). The balance field submits with `Enter`.

## Motion

Assigned hors plan rows collapse (spatial.default) after their inline undo window. Progress bars use the standard spring. Nothing else moves. See [Smaller moments](../06-motion-haptics.md#smaller-moments).

## Accessibility

- Headings: *Le point de la semaine* (h1), the four section titles (h2).
- Week total label: *Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre.*
- Hors plan row: *Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Animaux, Autre.*
- Assignment confirmation is announced politely: *Rangée dans Courses.*
- The balance field has the label *Solde affiché par ta banque* and the preview is its description.

## Copy

From [09-content.md](../09-content.md): *Point de la semaine*, *Le point de la semaine*, *Faire le point*, *Semaine du 7 déc.*, *Hors plan*, *Reste à dépenser*, *par jour*, *8 € de plus cette semaine*, *Solde affiché par ta banque*, *Solde corrigé : ajustement de −12,40 €*, *Annuler*.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *189 € dépensés cette semaine. 2 dépenses hors plan à ranger.* (notification variant with real values), *Cette semaine*, *dépensés du lundi 7 au dimanche 13 décembre*, *Reste à dépenser en décembre*, *33,29 € par jour jusqu'au 4 janvier*, *Hors plan à ranger*, *Donne-leur une ligne si tu veux.*, *Rangée dans Courses*, *La semaine prochaine*, *Solde du compte courant*, *Solde dans Pocket*, *C'est le même solde*, *Corriger*, *Solde vérifié*, *Vérifié le 13 déc.*, *Terminer*, *Fermer*, *Rien dépensé cette semaine.*, *Rien à ranger cette semaine.*, *Rien de prévu la semaine prochaine.*, *Du 1er au 4 janvier en décembre, du 5 au 7 en janvier.*, *Décembre est terminé.*, *Clôturer décembre*, *Depuis tes premiers pas, mercredi 9.*, *Fait dimanche à 19:05*, *Ranger dans*.
