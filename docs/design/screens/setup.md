# Setup (Premiers pas)

[Motion decisions](../motion/coverage.md#interaction-setup.step.continue-to-the-next-setup-step) · [Play the reference](../motion-library.html#interaction-setup.step.continue-to-the-next-setup-step) · `pnpm motion:find setup`

**Answers:** what do I need to tell Pocket so that _Reste à dépenser_ is right tonight?

First-run setup, about ten minutes, by hand, no history to type ([Definition of done](../../spec/04-v1-scope.md#definition-of-done-for-v1), anti-goal: _setup takes more than about 10 minutes_). Six steps, each saved as it's done, so setup can be left and resumed. Pattern: [First-run setup](../patterns.md#first-run-setup).

Routes: Android `/setup/[step]`, web `/setup/[step]`, with steps `start-day`, `accounts`, `pots`, `groups`, `lines`, `already`.

## Entry points

- On first launch, when no setup exists.
- Home empty state _Commencer_ (before setup) or _Reprendre les premiers pas_ (setup left halfway).
- Plan empty state _Reprendre les premiers pas_.
- Never again once finished: everything it creates is edited from Plan, Comptes and Réglages afterwards. Its last step alone opens again for a [restart](#step-6-what-is-still-to-come).

## Steps

| #   | Step name (09)  | Title (`headlineMedium`)          | Required to continue           | Creates                                                   |
| --- | --------------- | --------------------------------- | ------------------------------ | --------------------------------------------------------- |
| 1   | _Début du mois_ | _Quand commence ton mois ?_       | yes (default the 5th, one tap) | the budget-month setting                                  |
| 2   | _Comptes_       | _Tes comptes aujourd’hui_         | at least one account           | accounts with today's balance, the default account, loans |
| 3   | _Poches_        | _Tes poches_                      | no (_Passer_)                  | pots with balance, target                                 |
| 4   | _Groupes_       | _Tes groupes_                     | at least one group             | groups from the starter list or custom                    |
| 5   | _Lignes_        | _Ton plan_                        | no, but the hero needs income  | lines (all kinds)                                         |
| 6   | _À venir_       | _Ce qui reste à venir ce mois-ci_ | nothing to fill in             | the first month's start, and setup is done                |

The step names ([09-content.md](../09-content.md#schedules-subscriptions-setup)) are used in spoken summaries; each screen shows its own title. The example below is the example world's set-up as if it were done on Thursday 10 December, with the balances of that day ([Example data](../components/pocket-components.md#example-data)); a first month has nothing carried from novembre.

Step 6's button is _Commencer_: it finishes setup and opens Home on the current month. Progress always says six steps, on the month's first day too.

## Android layout

Every step shares a frame: the top app bar (`arrow_back` to the previous step, from step 2; `close` to leave setup), [Setup progress](../components/pocket-components.md#setup-progress) under it (label _Étape 1 sur 6_ above six segments, the current one on the highlighter, the screen's one highlight), the step title, one sentence of help, the step content, and the buttons at the bottom in thumb reach.

### Step 1: start day

```
┌──────────────────────────────────────────┐
│                                     ✕    │ top app bar: close
│  Étape 1 sur 6                           │ Setup progress: label above
│  ━━━━ ──── ──── ──── ──── ────           │ the bar, current segment highlighted
│                                          │
│  Quand commence ton mois ?               │ headlineMedium
│  Le jour où ta paie arrive, en général.  │ bodyMedium
│                                          │
│  ( ) Le 1er du mois                      │ radio list
│  (●) Le 5                                │
│  ( ) Un autre jour   [ 27 ▾ ]            │
│                                          │
│  Ton mois de décembre ira du             │ live preview, bodyMedium
│  5 décembre au 4 janvier.                │
│                                          │
│                          [ Continuer ]   │
└──────────────────────────────────────────┘
```

### Step 2: accounts

```
│  ←                                  ✕    │
│  Étape 2 sur 6                           │
│  ━━━━ ━━━━ ──── ──── ──── ────           │
│  Tes comptes aujourd’hui                 │
│  Le solde affiché par ta banque          │
│  maintenant. Rien à noter de ce qui      │
│  s’est passé avant.                      │
│                                          │
│  (⊟) Compte courant        1 482,35 €  ✎ │ added rows (Account row, setup variant)
│      par défaut                          │ a meta never repeats the name
│  (⊟) Livret A              6 200,00 €  ✎ │
│      Compte épargne                      │
│  (⊟) Carte titres-restaurant 143,50 €  ✎ │
│  (⊟) Espèces                  40,00 €  ✎ │
│                                          │
│  Prêts                                   │ titleSmall: a debt, not money you have
│  (▤) Prêt auto             3 240,00 €  ✎ │
│      Reste à payer                       │
│  (▤) Prêt étudiant         1 235,00 €  ✎ │
│      Reste à payer                       │
│                                          │
│  [+ Compte courant] [+ Compte épargne]   │ add chips by type
│  [+ Titres-restaurant] [+ Espèces]       │
│  [+ Prêt]                                │
│                                          │
│  [ Passer ]              [ Continuer ]   │ Passer hidden: 1 account needed
```

- Tapping an add chip opens a short sheet: _Nom_ (pre-filled with the type name), _Solde aujourd’hui_ (decimal field), and for a loan _Reste à payer_, _Mensualité_, _Prélevé le_, _Jusqu’à_ (the loan's bill line is created with it, in a _Prêts_ group).
- The first account added becomes the default, shown in its meta (_par défaut_, after the type when the name is another: _Compte courant, par défaut_; no badge; audit S8); long-press or `✎` to change.
- Loans sit after the accounts under a small _Prêts_ heading (audit S7).
- A loan's sheet in the example: Prêt auto, _Reste à payer_ 3 240 €, _Mensualité_ 216 €, _Prélevé le_ 10, _Jusqu’à_ mars 2028; Prêt étudiant, 1 235 €, 95 €, le 15, décembre 2027. Both lines go into the _Prêts_ group.

### Step 3: pots

```
│  Tes poches                              │
│  Une poche met de l’argent de côté pour  │
│  un projet. Elle vit dans un compte      │
│  épargne.                                │
│                                          │
│  (⊟) Livret A                6 200,00 €  │ the account leads, with its balance
│      Compte épargne, 3 poches            │
│      ⌓ Voyage                1 800,00 €  │ pots nested under it, amount.body,
│        ━━━━━━━━━━━━━━━━─────────         │ the same balance style as the account;
│        1 800,00 € sur 3 000 € (objectif  │ Comptes' nested pot row (pocket-components
│        juin)                             │ § Account row, Nested pots)
│      ⌓ Épargne générale      4 080,00 €  │
│      ⌓ Provision assurance     116,68 €  │
│        auto                              │
│        ━━━━━━━━━━──────────────          │
│        116,68 € sur 350 € (objectif      │
│        juillet)                          │
│        Sans poche              203,32 €  │ ink, no avatar: what's left, last row
│  Créer une poche                         │
│                                          │
│  [ Passer ]              [ Continuer ]   │
```

- The pot sheet, titled with its trigger's label (_Créer une poche_; _Modifier la poche_ when editing): _Nom_, _Dans le compte_ (savings accounts only), _Solde aujourd’hui_, _Objectif_ (optional amount and month), icon and color.
- A provision's pot can be created here with what it already holds (Provision assurance auto, 116,68 €); its bill and savings line are linked at step 5 (_Mettre de côté chaque mois_ on the yearly bill) or later from Plan ([Set-aside](plan.md#set-aside-provision)).
- The step shows pots as nested rows, the way Comptes did until 16 December 2026 (its redesign draws them as filled pockets; here a pot is a line in a sum) (owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), A1): each savings account as the header with its balance, its pots nested under it in the same balance style, and _Sans poche_ as the last row, so the check this step asks for (do the pots fit in the account?) is the list itself. With two savings accounts, each has its own nested list. A pot reads the same here as on Comptes: its target as _objectif juillet_ (never _prélevé_, which is for bills) and its own avatar, its icon on its group fill (_Phase 7, decided 15 December on the owner's delegation_, audit question 6). Pots holding more than the account close the list with _Les poches dépassent le solde de 20 €._ instead of a negative _Sans poche_ (audit item 14, [Account row](../components/pocket-components.md#account-row)).
- Livret A in the example: 1 800,00 + 4 080,00 + 116,68 = 5 996,68 € in 3 poches, so 203,32 € of its 6 200,00 € are _sans poche_.
- Skipped entirely if no savings account exists (the step shows _Ajoute d’abord un compte épargne pour créer une poche._ and _Continuer_).

### Step 4: groups

```
│  Tes groupes                             │
│  Coche ceux qui te servent. Tu pourras   │
│  en ajouter d’autres.                    │
│                                          │
│  [✓] (⌂) Logement                        │ checkbox list with avatars
│  [✓] (◎) Courses                         │ in their fixed starter colors
│  [✓] (◎) Transport                       │
│  [✓] (↻) Abonnements                     │
│  [✓] (◎) Sorties                         │
│  [✓] (+) Santé                           │
│  [✓] (◎) Animaux                         │
│  [✓] (◎) Cadeaux                         │
│  [✓] (♡) Épargne                         │
│  [✓] (€) Revenus                         │
│  [✓] (▤) Prêts                           │ created with the loans at step 2
│  Nouveau groupe                          │ text button
│                                          │
│                          [ Continuer ]   │
```

- Starter groups and colors from [Group colors](../02-color.md#group-colors). Only groups: lines are always created by hand (spec). The example keeps all ten starter groups plus Prêts, the eleventh, which shares Ardoise with Logement (its `request_quote` icon tells it apart).
- On a return to this step, a group that already holds lines can't be unchecked: its box is disabled and _Utilisé par 2 lignes_ under its name says why, on both platforms (audit S10). Every other box is enabled.
- Tapping a group's name (not the checkbox) opens the group editor to rename it or change icon and color.

### Step 5: lines

```
│  ←                                  ✕    │
│  Étape 5 sur 6                           │
│  ━━━━ ━━━━ ━━━━ ━━━━ ━━━━ ────           │
│  Ton plan                                │
│  Ce que tu prévois pour un mois complet :│
│  paie, loyer, courses… Rien à noter de   │
│  ce qui s’est passé avant aujourd’hui.   │
│                                          │
│  Revenus                              ▾  │ group, expanded
│  (◎) Salaire     2 400 €, reçu le 5      │ pencil amount
│  (◎) Titres-restaurant  180 €, reçu le 5 │
│  Ajouter une ligne                       │
│                                          │
│  Logement                             ▾  │
│  (◎) Loyer       780 €, prélevé le 5  ↯  │
│  Ajouter une ligne                       │
│  Courses                              ▸  │ collapsed, no lines yet
│  ...                                     │
├──────────────────────────────────────────┤
│  Marge prévue pour un mois               │ sticky footer, pencil
│  complet                      582,35 €   │
│  [ Passer ]              [ Continuer ]   │
└──────────────────────────────────────────┘
```

- _Ajouter une ligne_ is Plan's quiet text button, icon and label in `onSurfaceVariant` ([Decisions](README.md#decisions), 11). It opens **Plan's locked line editor** in a dialog, the same parts as Plan (owner rule: reuse the parts of the locked screens; polish round WP-10, RC16), with _Enregistrer et ajouter_ as a tray action. Its _Genre_ and _Quand ?_ are pre-set from the group (_Revenus_ → Revenu, _Épargne_ → Épargne, _Abonnements_ → Dépense à date fixe with _Abonnement_ on, _Logement_ → Dépense à date fixe, otherwise Dépense au fil du mois; [Fields by kind](plan.md#fields-by-kind)). In setup the editor has no month scope: an amount always changes the line itself (no _Dès décembre / Décembre seulement_), and its tray shows no margin of its own, since the step's sticky footer already gives the plan's margin for a full month. Its _Voir tous les abonnements_ link is hidden, so the step never leads out of setup. The lines are listed with Plan's bars (`plan-bars.tsx`); a line that starts in a later month says so (_dès mars_).
- The sticky footer is a [Result strip](../components/pocket-components.md#result-strip) and shows the plan's margin for a full ordinary month (_Marge prévue pour un mois complet_: the first month's own share would look wrong against a monthly plan), updating as lines are added. It's the feedback that the plan adds up. With all the example's lines entered: 2 580 − 1 188,48 − 329,17 − 480 = 582,35 €. It's 30 € more than Plan's 552,35 € in the example world because a first month has no rollover: Cadeaux plans 120 €, not 150 €.
- Yearly lines not due this month stay listed in their group on both platforms, as in Plan: the yearly amount in pencil with the month it falls in (_350 € · en juillet_ for Assurance auto, _29,99 € · en mars_ for Stockage en ligne), counted neither in the group nor in the margin (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), S3).
- A yearly bill offers _Mettre de côté chaque mois_ right in the quick form (creates the set-aside, see [Set-aside](plan.md#set-aside-provision)).

### Step 6: what is still to come

Owner round 4, [design § 1.3](../../superpowers/specs/2026-12-15-owner-round-4-design.md). The first month starts from today's balances: nothing from before today is typed. The example is the spec's: set up on 15 décembre, months from the 5th.

```
│  Étape 6 sur 6                           │
│  ━━━━ ━━━━ ━━━━ ━━━━ ━━━━ ━━━━           │
│  Ce qui reste à venir ce mois-ci         │
│  Décoche ce qui est déjà passé sur ton   │
│  compte.                                 │
│                                          │
│  Sur tes comptes aujourd’hui  1 200,00 € │ titleMedium, the total in weight 600
│  Compte courant            1 150,00 €  ✎ │ ink: real money
│  Espèces                      50,00 €  ✎ │
│                                          │
│  [✓] Téléphone, le 20          −16 €   ✎ │ pencil: planned, signed
│  [✓] Épargne, le 28           −100 €   ✎ │
├──────────────────────────────────────────┤
│  Reste à dépenser aujourd’hui            │ Result strip, pinned: amount.display,
│  1 084,00 €                              │ ink, the Home hero's next figure
│                          [ Commencer ]   │ no Passer
```

- **The balances** are those of the accounts whose money is spent: _Compte courant_, _Carte titres-restaurant_, _Espèces_. Savings accounts, pots and loans don't count. `✎` (_Modifier le solde de [compte]_) opens the amount sheet, _Solde aujourd’hui_, without going back to step 2; below zero is allowed.
- **The lines** are the dated ones due from today to the month's last day, by date. Due after today: ticked. **Due today: unticked**, with _Coche-le s’il n’est pas encore passé._ under it until it is ticked. Unticked means already in the balance: the line is ignored this month, like one due earlier.
- `✎` on a line (_Modifier le montant de [ligne]_) opens the sheet _[ligne], ce mois-ci_: the amount changes for this month only, never the line's.
- **The month's last five days** add _Déjà reçu pour janvier ?_: the income due in the next month's first five days, unticked. Ticked, its amount (editable, to what was really received) leaves the figure and counts as January's, moving no balance.
- **Nothing left to come:** _Rien d’autre n’est prévu ce mois-ci._ in place of the help, the balances and _Commencer_. When only the spending lines still plan something, neither sentence shows: the row _Dépenses au fil du mois, encore prévues_ says it.
- **What the lines still plan**, when there are any, is one more row under the dated ones: _Dépenses au fil du mois, encore prévues_, pencil, signed, not tickable and without `✎`. It is what Home takes off too, so the rows add up to the pinned figure. (The example above has no such line.)
- **A bill paid from a pot** keeps its full amount on its own row. One more row per pot, before the spending lines', gives back what the pot can cover of the ticked ones: _Payé avec la poche Voyage_, pencil, signed (_+16 €_), not tickable and without `✎`. The pot's money is not in the balances above, and the pinned figure only takes off what the pot can't cover.
- **The pinned figure** is the save itself run in memory, so it follows every tick, balance and amount, and is exactly what Home shows next. Below zero it reads _Il manque_ and a positive amount, as on Home.
- Nothing is stored before _Commencer_, which records the start (the moment, the opening, the lines unticked) in one write and finishes setup.
- From 130 % text each figure goes under its name.

**The restart.** A budget set up before this step existed can start its first month again from the same step, opened by [Home's offer](home.md#starting-again-from-todays-balances) or by its row in [Réglages](settings.md#starting-again-from-todays-balances). No progress, `arrow_back` instead of `close`, the current balances, and _Repartir d’aujourd’hui_ for the button. What the balances hold that already counts for the next month is shown under them and left out of the figure: _Déjà compté en janvier_.

## Web layout

Reading page, 720px, same steps and frame, on the plain `surface`: no card around the content. The header carries the same lockup as the web sidebar (the pocket mark with its _Surligneur_ bar, then the wordmark in _Encre_, both 20px, [Web sidebar](../components/system-components.md#web-sidebar)) and _Terminer plus tard_. [Setup progress](../components/pocket-components.md#setup-progress) is the same component as on Android, at the top of the page (label above the bar); there is no vertical list of steps. The buttons sit at the bottom of the content, not sticky, except on steps 5 and 6: there the preview and the buttons are pinned to the bottom of the window, as on Android, so each line added or amount typed shows its effect without scrolling (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), S1).

```
┌──────────────────────────────────────────────────────────────────────────┐
│  ⌓ pocket                                          Terminer plus tard    │ no sidebar during setup
│                                                                          │
│  Étape 5 sur 6                                                           │ Setup progress
│  ━━━━━━━━━  ━━━━━━━━━  ━━━━━━━━━  ━━━━━━━━━  ░░░░░░░░░  ─────────        │
│                                                                          │
│  Ton plan                                                                │
│  Ce que tu prévois pour un mois complet : paie, loyer, courses…          │
│  Rien à noter de ce qui s’est passé avant aujourd’hui.                   │
│                                                                          │
│  Revenus                                                                 │
│  Salaire              2 400 €   reçu le 5                                │
│  Titres-restaurant      180 €   reçu le 5                                │
│  Ajouter une ligne                                                       │
│  ...                                                                     │
├──────────────────────────────────────────────────────────────────────────┤ pinned to the window's bottom
│  Marge prévue pour un mois complet                            582,35 €   │ Result strip, pencil, amount.title
│                                                Passer   [ Continuer ]    │
└──────────────────────────────────────────────────────────────────────────┘
```

No sidebar during setup on web; the dock and the Add button hidden on Android (setup is a pushed screen). A `close` icon (Android) or _Terminer plus tard_ link (web) leaves setup and lands on Home's _Reprendre les premiers pas_ state.

Step 6 keeps the same column. Each balance's `✎` opens its amount field under its row, the figures above and below following what is typed; a line's `✎` opens a form dialog, _Téléphone, ce mois-ci_, with the one field _Montant_ and _Enregistrer_. There is no _Passer_ on step 6: _Commencer_ needs nothing filled in.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Étape 6 sur 6                                                           │
│  Ce qui reste à venir ce mois-ci                                         │
│  ...                                                                     │
│  Sur tes comptes aujourd’hui                                1 200,00 €   │
│    Compte courant                                           1 150,00 € ✎ │
│    Espèces                                                     50,00 € ✎ │
│                                                                          │
│  [✓] Téléphone, le 20                                         − 16 €   ✎ │
│  [✓] Épargne, le 28                                          − 100 €   ✎ │
├──────────────────────────────────────────────────────────────────────────┤ pinned to the window's bottom
│  Reste à dépenser aujourd’hui                               1 084,00 €   │ Result strip, ink, amount.display
│  Retour                                                  [ Commencer ]   │
└──────────────────────────────────────────────────────────────────────────┘
```

The restart from Home or Réglages opens this page, `/setup/already`, without the progress, the step's number or _Terminer plus tard_: its button is _Repartir d’aujourd’hui_, and _Retour_ goes to Home.

## Content hierarchy

One step, one question, one title. The live preview of steps 1, 5 and 6 (month range, margin, _Reste à dépenser_) is the reward: each step shows its effect. On steps 5 and 6 it's a [Result strip](../components/pocket-components.md#result-strip) pinned above the buttons on both platforms, always in view: the margin in pencil `amount.title`, _Reste à dépenser aujourd’hui_ in ink `amount.display`, the size of the money it previews.

## Components

[Setup progress](../components/pocket-components.md#setup-progress), [Selection controls](../components/pocket-controls.md#selection-controls), [Chips](../components/pocket-controls.md#chips), [Text fields](../components/pocket-controls.md#text-field-family), [Menus and selects](../components/system-components.md#menus-and-selects), [Bottom sheets](../components/system-components.md#bottom-sheets), [Account row](../components/pocket-components.md#account-row) (with its nested pot variant), [Line row](../components/pocket-components.md#line-row), [Group header](../components/pocket-components.md#group-header), [Avatars](../components/pocket-components.md#avatars), [Summary figures](../components/pocket-components.md#summary-figures), [Result strip](../components/pocket-components.md#result-strip), [Buttons](../components/pocket-controls.md#buttons).

## Data

- Budget month from the start day ([Budget month](../../spec/02-concepts.md#budget-month), including the day 29–31 rule: picking 31 previews _En février, ton mois commencera le 28._).
- Account balance = the typed balance as the starting balance, dated today.
- Savings account: Σ pots ≤ account balance; the rest is _sans poche_. A pot total above the account's balance is an error: _Les poches dépassent le solde du Livret A de 120 €._ On step 3 the list shows it as its last row (_Les poches dépassent le solde de 120 €._, the account being the list's header), with no second visible sentence; _Continuer_ announces the account-named one (_Phase 7, settled at the merge of wave 7b_).
- Margin preview: [Coming months](../../spec/02-concepts.md#coming-months) formula for the current month.
- The first month runs from the start: the opening (the balances of step 6), plus what is still to come, less what is spent since and what the lines still plan ([First month after setup](../../spec/02-concepts.md#first-month-after-setup)).
- Example (setup done on 15 décembre): 1 200 € on the accounts − Téléphone 16 € − Épargne 100 € = 1 084 €, the figure Home shows next. Salaire and Loyer, due on the 5th, are ignored this month. On the 5th itself nothing changes but the list: both are there, unticked.

## States

| State                        | What shows                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Resume**                   | Opens at the first unfinished step; done segments are ink, skipped ones dashed; done steps can be revisited with back.                                                                                                                                                                                                                       |
| **No income line at step 5** | _Continuer_ still works, with a note: _Sans revenu prévu, le reste à dépenser sera négatif._ The pinned margin says it in words, not as a signed figure: _Marge prévue pour un mois complet_ over _311 € de plus que les revenus prévus_ (pencil; visual hierarchy audit S4, audit round).                                                   |
| **Left before saving**       | What was changed on step 4 (groups) and step 6 (ticks, amounts, balances) is kept while the app is open: back, another step or `close` loses nothing, and it is dropped once saved. A balance typed at step 6 holds until its account moves. On the web, reloading the page asks first when something is unsaved. The restart keeps nothing. |
| **Validation**               | Inline errors from [Forms and validation](../patterns.md#forms-and-validation): _Donne un nom à cette ligne_ (or _à ce compte_, _à cette poche_, _à ce groupe_ in those sheets), _Indique un montant_. An invalid _Continuer_ moves focus to the first invalid field and announces _[n] champs à corriger_ when more than one.               |
| **First day of the month**   | Step 6 shows as on any other day, with today's lines unticked; six steps.                                                                                                                                                                                                                                                                    |
| **Offline (Android)**        | Works: each step is saved in the phone's own store and sent later ([Offline and sync](../patterns.md#offline-and-sync)).                                                                                                                                                                                                                     |
| **Saving**                   | The fields are read-only while the step or a sheet saves; the button shows its progress after 300 ms ([Saving states](../patterns.md#saving-states)).                                                                                                                                                                                        |
| **Server error**             | Message at the top of the step, or of the sheet that was saving: _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_; the values are kept ([Saving states](../patterns.md#saving-states)).                                                                                                                                 |

## Interactions

| Target               | Gesture | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Continuer_          | Tap     | Saves the step, next step (shared axis X). Never greyed out for something missing: `REJECT` with the field error, or with what the step still needs above the buttons (_Ajouter un compte_, _Coche ceux qui te servent._).                                                                                                                                                                                                                                                                                                |
| _Passer_             | Tap     | Next step without saving anything for this one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Back arrow / gesture |         | Previous step; values already saved stay.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| _Commencer_          | Tap     | Finishes setup, `CONFIRM`, Home (screen arrival).                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Added row or its `✎` | Tap     | Its sheet, pre-filled; _Supprimer_ inside the sheet for an account or a loan (web), a pot and a line. It closes the sheet and removes the row, with a snackbar and _Annuler_ (_Compte supprimé_, _Poche archivée_, _Ligne supprimée_); a line that already has operations asks first. A loan takes its bill line with it, the default passes to the next account; an account that a pot, a line or an operation still uses, a loan with a payment on its line, or the only default account, stays and the sheet says why. |

**Web keyboard:** standard form order; `Enter` in the last field of a sheet saves it.

## Motion

Steps slide (shared axis X). The highlighter in the progress moves to the next step (spatial.default). On _Commencer_, Home plays its [screen arrival](../06-motion-haptics.md#screen-arrival), which draws the hero's swipe in for the first time (no roll).

## Accessibility

- Each step's title is the h1 and the pane title on Android; the progress is not a separate focus stop, the title's label carries it: _Étape 5 sur 6, Ton plan._ Skipped steps are announced on the last step: _Étape passée : Poches._
- The live previews are polite live regions.
- Checkbox rows in step 6: _Téléphone, le 20, 16 euros prévus, coché_, then _Modifier le montant de Téléphone_; a line due today says its sentence as the hint. A balance is one stop, _Compte courant, 1150 euros_, then _Modifier le solde de Compte courant_.

## Copy

From [09-content.md](../09-content.md): _Premiers pas_, _Continuer_, _Passer_, _Commencer_, _Compte courant_, _Compte épargne_, _Carte titres-restaurant_, _Espèces_, _Prêt_, _Compte par défaut_, _Solde affiché par ta banque_, _Poche_, _Objectif_, _Pas encore de poche_, _Une poche met de l’argent de côté pour un projet._, _Créer une poche_, _Ajouter une ligne_, _Marge prévue_, _Reste à dépenser_, _Donne un nom à cette ligne_, _Donne un nom à ce compte_, _Donne un nom à cette poche_, _Donne un nom à ce groupe_, _Indique un montant_, _[n] champs à corriger_, _Le serveur ne répond pas. Réessaie dans un moment._, _Réessayer_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Quand commence ton mois ?_, _Le jour où ta paie arrive, en général._, _Le 1er du mois_, _Le 5_, _Un autre jour_, _Ton mois de décembre ira du 5 décembre au 4 janvier._, _En février, ton mois commencera le 28._, _Tes comptes aujourd’hui_, _Le solde affiché par ta banque maintenant. Rien à noter de ce qui s’est passé avant._, _Solde aujourd’hui_, _Mensualité_, _Tes poches_, _Elle vit dans un compte épargne._, _Dans le compte_, _Livret A : 6 200,00 €, dont 203,32 € sans poche_, _Ajoute d’abord un compte épargne pour créer une poche._, _Les poches dépassent le solde du Livret A de 120 €._, _Tes groupes_, _Coche ceux qui te servent. Tu pourras en ajouter d’autres._, _Ton plan_, _Ce que tu prévois pour un mois complet : paie, loyer, courses… Rien à noter de ce qui s’est passé avant aujourd’hui._, _Enregistrer et ajouter_, _Marge prévue pour un mois complet_, step 6 in [Starting from today’s balances](../09-content.md#starting-from-todays-balances), _Sans revenu prévu, le reste à dépenser sera négatif._, _Pas de connexion. Les premiers pas se font en ligne._, _Terminer plus tard_, step names _Début du mois_, _Comptes_, _Poches_, _Groupes_, _Lignes_, _Avant Pocket_, _Étape 5 sur 6_, _Étape passée : Poches_, _Compte courant, par défaut_, starter group names _Santé_ etc. (already in 02-color).
