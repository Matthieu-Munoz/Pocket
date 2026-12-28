# Setup (Premiers pas)

[Motion decisions](../motion/coverage.md#interaction-setup.step.continue-to-the-next-setup-step) · [Play the reference](../motion-library.html#interaction-setup.step.continue-to-the-next-setup-step) · `pnpm motion:find setup`

**Answers:** what do I need to tell Pocket so that _Reste à dépenser_ is right tonight?

First-run setup, a few minutes, by hand, no history to type ([Definition of done](../../spec/04-v1-scope.md#definition-of-done-for-v1), anti-goal: _setup takes more than about 10 minutes_). Four steps, each saved as it's done, so setup can be left and resumed. A new Pocket sees [the tour](#the-tour) first. Pattern: [First-run setup](../patterns.md#first-run-setup).

Routes: Android `/setup/[step]`, web `/setup/[step]`, with steps `start-day`, `accounts`, `lines`, `already`. The look is the [Découverte prototype](../prototypes/README.md#decouverte) (locked 28 December 2026, [design](../../superpowers/specs/2026-12-28-onboarding-design.md)).

The stored step names didn't change when setup went from six steps to four: a setup stopped at `pots` or `groups` reopens at `lines`, which makes the starter groups if there are none, and their old addresses lead there.

## Entry points

- On first launch, after [the tour](#the-tour), when no setup exists.
- Home before setup: _Commencer_, or _Reprendre_ when setup was left halfway ([home.md § States](home.md#states)).
- Plan empty state _Reprendre les premiers pas_.
- Never again once finished: everything it creates is edited from Plan, Comptes and Réglages afterwards. Its last step alone opens again for a [restart](#step-4-what-is-still-to-come).

## The tour

Five gestures on an example month, then _À toi_. Its own route, `/tour`, on both apps, as the prototype plays it; words in [09-content.md § The tour](../09-content.md#the-tour).

- **Who sees it:** a Pocket whose step 1 isn't saved, once per device, after the first full pull. On Android it comes after where the budget lives and the 12 words. Closed halfway, it starts again from the first gesture; skipped or finished, the next launch opens setup. A Pocket whose setup has begun never sees it, except from [Découvrir Pocket](settings.md#découvrir-pocket) (_Refaire le tour_), afresh each time.
- **It stores nothing in the budget.** The example lives in memory. Only _tour seen_, the gestures made and, at the end, Home's three tips seen are kept, on the device.
- **A gesture never fails.** Let go early, it comes back; a tap does it as well as a drag; _Continuer_ shows once it is done. Its sums are the app's: a planned expense leaves _Reste à dépenser_ still, one over its plan lowers it.
- **Leaving:** _Passer_ goes to setup at any time. The arrow, and Android's back, return to the previous gesture; on the first one Android's back leaves the app. _Plus tard_, at the end, opens Home before setup.
- **Short windows and text from 130 %:** the stage scrolls, the button stays at the bottom.

## Steps

| #   | Step name (09)  | Title                             | Required to continue           | Creates                                                   |
| --- | --------------- | --------------------------------- | ------------------------------ | --------------------------------------------------------- |
| 1   | _Début du mois_ | _Quand commence ton mois ?_       | yes (default the 5th, one tap) | the budget-month setting                                  |
| 2   | _Comptes_       | _Tes comptes aujourd’hui_         | at least one account           | accounts with today's balance, the default account, loans |
| 3   | _Lignes_        | _Ton plan_                        | no, but the hero needs income  | lines (all kinds), the ten starter groups                 |
| 4   | _À venir_       | _Ce qui reste à venir ce mois-ci_ | nothing to fill in             | the first month's start, and setup is done                |

Groups and pots have no step. The ten [starter groups](../02-color.md#group-colors) are saved with the first line, or at step 3's _Continuer_; _Plan_ › _Groupes_ edits them. The first pot comes with the usual line _Épargne_, or later from Comptes.

Step 4's button is _Commencer_: it finishes setup and opens Home on the current month.

## The frame

The same on both apps, and the tour's: a bar with the arrow to the previous step (from step 2), the [progress](../components/pocket-components.md#setup-progress) and `close`, then the step's title (25/31, 22/27 on a phone of 360 or less, both a step of `headlineSmall`), one sentence of help, the content, and the button at the bottom right in thumb reach. No step can be skipped, so there is no _Passer_.

### Step 1: start day

```
┌──────────────────────────────────────────┐
│       ▓▓▓▓▓▓▓  ░░░░░░░  ░░░░░░░  ░░░░░░░  ✕ │ the current segment on the highlighter
│                                          │
│  Quand commence ton mois ?               │
│  Le jour où ta paie arrive, en général.  │
│                                          │
│  ( ) Le 1er du mois                      │ radio list
│  (●) Le 5                                │
│  ( ) Un autre jour   [ 27 ▾ ]            │
│                                          │
│  Ton mois de décembre ira du             │ live preview, 15/21, pencil
│  5 décembre au 4 janvier.                │
│                                          │
│                          [ Continuer ]   │
└──────────────────────────────────────────┘
```

### Step 2: accounts

```
│  ←    ━━━━━━━  ▓▓▓▓▓▓▓  ░░░░░░░  ░░░░░░░  ✕ │
│  Tes comptes aujourd’hui                 │
│  Le solde affiché par ta banque          │
│  maintenant.                             │
│                                          │
│  (⊟) Compte courant      [ 1 482,35 € ]  │ there from the start, its balance to type
│  ─────────────────────────────────────── │
│  (⊟) Compte épargne      [ 6 200,00 € ]  │
│                                          │
│  ┆ Titres-restaurant ┆  ┆ Espèces ┆      │ the kinds left, added in one tap
│  ┆ Prêt ┆                                │ a loan opens its sheet
│                                          │
│                          [ Continuer ]   │
```

- _Compte courant_ is there from the start with an empty balance. The other kinds are added in one tap and take the cursor; a kind already there leaves the choices, _Prêt_ stays.
- **A balance left empty is 0.** One that can't be read (letters, a refused paste) is an error, never 0: _Continuer_ says _Indique un montant_ under it.
- **The name opens the account's sheet**: _Nom_, _Solde aujourd’hui_, _Compte par défaut_, _Supprimer_. Opened on a row in error, it asks for the balance again.
- The accounts are drafts until _Continuer_, with their ids chosen once: another press after a failure, a reload or Back never makes a second copy. Accounts already stored show their balance. When one has already moved, what is typed is today's balance, and its starting balance takes the difference.
- The first account is the default. _par défaut_ shows under it once there are two current accounts, or on the one chosen in its sheet.
- _Prêt_ opens a sheet: _Nom_, _Reste à payer_, _Mensualité_, _Prélevé le_, _Jusqu’à_. Its bill line is made with it, in a _Prêts_ group. Loans sit after the accounts under a small _Prêts_ heading (audit S7).

### Step 3: the plan

```
│  ←    ━━━━━━━  ━━━━━━━  ▓▓▓▓▓▓▓  ░░░░░░░  ✕ │
│  Ton plan                                │
│  Touche ce qui revient chaque mois.      │
│  Un montant suffit.                      │
│                                          │
│  ▐█ Salaire ███████████  2 400 € le 5 ▌  │ Plan's bars, flat, on one scale,
│  ▐█ Loyer █░░░░░░░░░░░░    780 € le 5 ▌  │ amounts in pencil: planned
│  ▐█░Épargne ░░░░░░░░░░░    80 € le 28 ▌  │
│                                          │
│  ┆ Courses ┆  ┆ Électricité ┆            │ the usual lines left
│  ┆ Téléphone ┆  ┆ Autre ligne ┆          │
├──────────────────────────────────────────┤
│  Marge prévue pour un mois      1 540 €  │ pinned, pencil
│                          [ Continuer ]   │
└──────────────────────────────────────────┘
```

- **The usual lines** are buttons: _Salaire_, _Loyer_, _Courses_, _Électricité_, _Téléphone_, _Transport_, _Sorties_, _Assurance_, _Épargne_. Each opens a short sheet with an amount and, when it is dated, a day with `−` and `+` (_prélevé le 12_); one spent through the month says _au fil du mois_. _Ajouter au plan_ turns the button into its bar.
- **_Épargne_ says where its money goes** and makes what is missing: the savings account's pot when there is one, else a pot _Épargne_, and a savings account too if there is none.
- **_Autre ligne_** opens **Plan's locked line editor** in a dialog (owner rule: reuse the parts of the locked screens; polish round WP-10, RC16), with _Enregistrer et ajouter_ as a tray action. In setup it has no month scope, its tray shows no margin of its own and its _Voir tous les abonnements_ link is hidden, so the step never leads out of setup. _Assurance_ is monthly as a usual line; a yearly one goes through the editor, which offers _Mettre de côté chaque mois_ ([Set-aside](plan.md#set-aside-provision)).
- **A bar reopens its short sheet** while that sheet can say all of the line, with _Enregistrer_ and _Supprimer_; any other line opens Plan's editor.
- **The pinned figure** is the plan's margin for a full ordinary month, updated as lines are added. Below zero it reads _[montant] de trop_; with no line, _—_.
- Yearly lines not due this month stay listed, as in Plan, with the month they fall in, and count neither in the bars nor in the margin (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), S3). A line that starts in a later month says so (_dès mars_).

### Step 4: what is still to come

Owner round 4, [design § 1.3](../../superpowers/specs/2026-12-15-owner-round-4-design.md). The first month starts from today's balances: nothing from before today is typed. The example is the spec's: set up on 15 décembre, months from the 5th.

```
│  ←    ━━━━━━━  ━━━━━━━  ━━━━━━━  ▓▓▓▓▓▓▓  ✕ │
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
│                          [ Commencer ]   │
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

The same frame in one column of 560px at most, as tall as the window, on the plain `surface`: no sidebar, no card around the content. The button stays at the bottom of the window with the pinned figure of steps 3 and 4 over it, so each line added or amount typed shows its effect without scrolling (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), S1). `close` (_Terminer plus tard_) leaves setup and lands on Home before setup. Sheets are dialogs.

On step 4 each balance's `✎` opens its amount field under its row, the figures above and below following what is typed; a line's `✎` opens a form dialog, _Téléphone, ce mois-ci_, with the one field _Montant_ and _Enregistrer_.

The restart from Home or Réglages opens this page, `/setup/already`, without the progress, the step's number or _Terminer plus tard_: its button is _Repartir d’aujourd’hui_, and its arrow goes to Home.

## Content hierarchy

One step, one question, one title. The live preview of steps 1, 3 and 4 (month range, margin, _Reste à dépenser_) is the reward: each step shows its effect. On steps 3 and 4 it's a [Result strip](../components/pocket-components.md#result-strip) pinned above the buttons on both platforms, always in view: the margin in pencil `amount.title`, _Reste à dépenser aujourd’hui_ in ink `amount.display`, the size of the money it previews.

## Components

[Setup progress](../components/pocket-components.md#setup-progress), [Selection controls](../components/pocket-controls.md#selection-controls), [Text fields](../components/pocket-controls.md#text-field-family), [Menus and selects](../components/system-components.md#menus-and-selects), [Bottom sheets](../components/system-components.md#bottom-sheets), [Spending bar](../components/pocket-objects.md#spending-bar), [Summary figures](../components/pocket-components.md#summary-figures), [Result strip](../components/pocket-components.md#result-strip), [Buttons](../components/pocket-controls.md#buttons).

## Data

- Budget month from the start day ([Budget month](../../spec/02-concepts.md#budget-month), including the day 29–31 rule: picking 31 previews _En février, ton mois commencera le 28._).
- Account balance = the typed balance as the starting balance, dated today.
- Margin preview: [Coming months](../../spec/02-concepts.md#coming-months) formula for the current month.
- The first month runs from the start: the opening (the balances of step 4), plus what is still to come, less what is spent since and what the lines still plan ([First month after setup](../../spec/02-concepts.md#first-month-after-setup)).
- Example (setup done on 15 décembre): 1 200 € on the accounts − Téléphone 16 € − Épargne 100 € = 1 084 €, the figure Home shows next. Salaire and Loyer, due on the 5th, are ignored this month. On the 5th itself nothing changes but the list: both are there, unticked.

## States

| State                        | What shows                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Resume**                   | Opens at the first unfinished step; done steps can be revisited with the arrow. `pots` and `groups`, stored by an older app, open step 3.                                                                                                                                                                                                                   |
| **No income line at step 3** | _Continuer_ still works. The pinned margin says it in words: _311 € de trop_.                                                                                                                                                                                                                                                                               |
| **Left before saving**       | What was changed on step 2 (accounts and balances) and step 4 (ticks, amounts, balances) is kept while the app is open: back, another step or `close` loses nothing, and it is dropped once saved. A balance typed at step 4 holds until its account moves. On the web, reloading the page asks first when something is unsaved. The restart keeps nothing. |
| **Validation**               | Inline errors from [Forms and validation](../patterns.md#forms-and-validation): _Donne un nom à cette ligne_ (or _à ce compte_ in its sheet), _Indique un montant_. An invalid _Continuer_ moves focus to the first invalid field and announces _[n] champs à corriger_ when more than one.                                                                 |
| **First day of the month**   | Step 4 shows as on any other day, with today's lines unticked.                                                                                                                                                                                                                                                                                              |
| **Offline (Android)**        | Works: each step is saved in the phone's own store and sent later ([Offline and sync](../patterns.md#offline-and-sync)).                                                                                                                                                                                                                                    |
| **Saving**                   | The fields are read-only while the step or a sheet saves; the button shows its progress after 300 ms ([Saving states](../patterns.md#saving-states)).                                                                                                                                                                                                       |
| **Server error**             | Message at the top of the step, or of the sheet that was saving: _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_; the values are kept ([Saving states](../patterns.md#saving-states)).                                                                                                                                                |

## Interactions

| Target               | Gesture | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Continuer_          | Tap     | Saves the step, next step (shared axis X). Never greyed out for something missing: `REJECT` with the field error, or with what the step still needs above the buttons (_Ajouter un compte_).                                                                                                                                                                                                                                                                                             |
| Back arrow / gesture |         | Previous step; values already saved stay.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| _Commencer_          | Tap     | Finishes setup, `CONFIRM`, Home (screen arrival).                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Account name, bar    | Tap     | Its sheet, pre-filled; _Supprimer_ inside the sheet for an account, a loan and a line. It closes the sheet and removes the row, with a snackbar and _Annuler_ (_Compte supprimé_, _Ligne supprimée_); a line that already has operations asks first. A loan takes its bill line with it, the default passes to the next account; an account that a pot, a line or an operation still uses, a loan with a payment on its line, or the only default account, stays and the sheet says why. |

**Web keyboard:** standard form order; `Enter` in the last field of a sheet saves it.

## Motion

Steps slide (shared axis X). The highlighter in the progress moves to the next step (spatial.default). A usual line's bar draws in once its sheet has left (`setup.plan.add-a-usual-line`). The tour's four are `setup.tour.*`: the pay slides in, a line colours in, one gesture gives way to the next, the example empties. Reduced motion: every change is immediate. On _Commencer_, Home plays its [screen arrival](../06-motion-haptics.md#screen-arrival), which draws the hero's swipe in for the first time (no roll).

## Accessibility

- Each step's title is the h1 and the pane title on Android; the progress is not a separate focus stop, the title's label carries it: _Étape 3 sur 4, Ton plan._
- Every gesture of the tour is a button or a slider, so a tap, a double tap with TalkBack and the keyboard all do it; its result is spoken once.
- The live previews are polite live regions.
- Checkbox rows in step 4: _Téléphone, le 20, 16 euros prévus, coché_, then _Modifier le montant de Téléphone_; a line due today says its sentence as the hint. A balance is one stop, _Compte courant, 1150 euros_, then _Modifier le solde de Compte courant_.

## Copy

From [09-content.md](../09-content.md): [The tour](../09-content.md#the-tour), [Setup](../09-content.md#setup) for steps 1 to 3 and [Starting from today’s balances](../09-content.md#starting-from-todays-balances) for step 4. The shared words are in `packages/shared/src/ui/onboarding`.
