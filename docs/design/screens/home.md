# Home (Accueil)

[Composition rules](../12-composition.md) · [Its parts](../components/pocket-objects.md) · [Working prototype](../prototypes/README.md) · [Motion decisions](../motion/coverage.md#interaction-home.arrival) · `pnpm motion:find home`

**How much can I still spend, if I follow the plan?** One figure answers, in a yellow stroke inside the blue pocket. What you have to do waits as slips in the pocket's mouth. Under it, what is left on each line; then what is coming, and where the accounts stand.

Routes: Android `/(tabs)/index`, web `/`. Both accept `?month=2026-11` to show another budget month.

The example data is listed in [README.md](README.md#example-data). Locked by the owner on 16 December 2026 ([spec](../../superpowers/specs/2026-12-16-home-redesign-design.md)).

## Entry points

- App launch (Android) and `/` (web), once set up; the app opened with no notification target.
- The dock's _Accueil_ tab, sidebar or rail _Accueil_.
- After saving an expense from Add opened on Home, after the quick-add shortcut, after setup, the weekly check-in or month close.

## Phone layout

390 × 844, Android and web compact. What is drawn fits without scrolling.

```
┌──────────────────────────────────────────┐
│  Décembre                [‹] [›]   ⚙     │ month header, 66
│  5 déc. → 4 janv.                        │
├──────────────────────────────────────────┤
│   ╭──────────────────────────────────╮   │
│   │ Reprendre 180 €                  │   │ a slip behind: its name
│  ╭┴──────────────────────────────────┴╮  │
│  │ Électricité             ( Valider )│  │ the front slip: one button
│  │ 68 € aujourd’hui                   │  │
│ ╭┴────────────────────────────────────┴╮ │
│ │ Reste à dépenser                     │ │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓╲               │ │ the figure is the button
│▓▓▓ 507,85 €            › ▓▓              │ │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓╲              │ │
│ │ 19,53 €         78,13 €            › │ │ the pace row
│ │ par jour        jusqu’à dimanche     │ │
│  ╲               ━━  ●                ╱  │ page 2: the accounts
│    ╲________________________________╱    │
│  Dépenses au fil du mois                 │
│  ▐█ Courses ██░░░░░░░░░░░░░░░░░░░░░░░░▌  │ the colour left is the money left
│  ▐█ Carburant ██╱░░░░░░░░░░░░░░░░░░░░░▌  │
│  ▐  Sorties            ╱╱╱╱╱╱ dépassé ▌  │
│  ▐█ Coiffeur █████████████████████████▌  │
│  ▐█ Cadeaux ██████████████╱░░░░░░░░░░░▌  │
│  ( Accueil  ▢  ▢  ▢ )              ⌣+    │ dock and Add
└──────────────────────────────────────────┘
   … Animaux, Hors plan
   À venir
   ┌12 sam. ▯┐ ┌15 mar. ▯╎      ▯┐ ┌…       one ticket per payment
   Comptes                  au 4 janvier
   [ Compte courant           1 253,60 € ]  its path to 4 January
   [ Titres-resto ] [ Espèces ]             what stays of today
   (Voyage) (Épargne) (Assurance auto)      pots, filled to their goal
```

## Wide layout (web)

The sidebar and the month header are the deployed ones. From 840 the page has two columns, 1.3 : 1, 44 apart, in a page of at most 1 056:

- **First:** slips and pocket, _Dépenses au fil du mois_.
- **Second:** _À venir_ (tickets wrap, two rows), _Comptes_ (path, levels, pots).

From 600 to 839 it is the phone's single column, 540 at most. Another month has no second column. Sheets are dialogs, 430 wide. Reading and tab order are the phone's.

## Parts

| Part                       | Component                                                                                                                                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header                     | [Top app bars](../components/system-components.md#top-app-bars), [Month switcher](../components/pocket-components.md#month-switcher), [Month navigation](../patterns.md#month-navigation)                                                                                |
| What waits                 | [Slip](../components/pocket-objects.md#slip)                                                                                                                                                                                                                             |
| The pocket                 | [Pocket with pages](../components/pocket-objects.md#pocket-with-pages), [Figure button](../components/pocket-objects.md#figure-button), [Pace row](../components/pocket-objects.md#pace-row), [Account rows](../components/pocket-objects.md#account-rows-in-the-pocket) |
| _Dépenses au fil du mois_  | [Spending bar](../components/pocket-objects.md#spending-bar)                                                                                                                                                                                                             |
| _À venir_                  | [Ticket](../components/pocket-objects.md#ticket)                                                                                                                                                                                                                         |
| _Comptes_                  | [Account path](../components/pocket-objects.md#account-path), [Level card](../components/pocket-objects.md#level-card), [Filled pocket](../components/pocket-objects.md#filled-pocket)                                                                                   |
| Add, and _Tester un achat_ | [Add button](../components/pocket-controls.md#add-button), [Second action](../components/pocket-objects.md#second-action)                                                                                                                                                |
| Sheets                     | [Sheet rows](../components/pocket-objects.md#sheet-rows), [Bottom sheets](../components/system-components.md#bottom-sheets), [Move money sheet](../components/pocket-components.md#move-money-sheet)                                                                     |
| Bottom chrome              | [Navigation dock](../components/system-components.md#navigation-dock), [Back-to-now accessory](../components/system-components.md#back-to-now-accessory), [Web sidebar](../components/system-components.md#web-sidebar)                                                  |

## Data and formulas

For the budget month shown. Definitions: [02-concepts.md](../../spec/02-concepts.md#left-to-spend-this-month-one-pool).

| Figure                  | Formula                                                                                       | Example                                      |
| ----------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **Reste à dépenser**    | what the month still has available − what each spending line still plans                      | 785,65 − 277,80 = **507,85 €**               |
| available (never shown) | expected income + carried entries − committed − spent                                         | 2 580 + 18 − 1 517,65 − 294,70 = 785,65 €    |
| still planned by lines  | Σ max(0, this month's plan with changes and rollover − spent)                                 | 90,70 + 30 + 0 + 25 + 105 + 27,10 = 277,80 € |
| _par jour_              | Reste ÷ days left, today included, rounded down                                               | 507,85 ÷ 26 = **19,53 €**                    |
| _jusqu’à dimanche_      | Reste × days left in the week ÷ days left, rounded down; the week stops with the budget month | 507,85 × 4 ÷ 26 = **78,13 €**                |
| Bar level, monthly line | (plan − spent) ÷ plan                                                                         | Cadeaux 105 ÷ 150                            |
| Bar level, weekly line  | min(left this week, left this month) ÷ the week's plan                                        | Courses 13 ÷ 35                              |
| An account, planned     | today's balance ± dated items, transfers and income still to come − what its lines still plan | Compte courant 1 482,35 → **1 253,60 €**     |
| Account path            | the same items on their day; what has no day runs down evenly                                 | ends on 1 253,60 €                           |
| _D’habitude_            | mean of the complete months known, at least three, at most five                               | Carburant 75,40, shown _75 €_                |
| _Hors plan_             | Σ expenses − refunds with no line this month                                                  | 42,50 €, 3 dépenses                          |

A purchase that was planned doesn't move _Reste à dépenser_: its money had already left it. Only what wasn't planned does: hors plan, an overspend, a bill that comes in different, a changed plan.

### D’où vient ton reste

Opened by the figure. It starts from the margin and lists only what moved it, each row opening on its details. A detail opens in turn: a line's month in Activité, or the operation when it has no line:

| Row                                                              | What                                                                                                                                                                    | Example      |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| _Marge prévue_                                                   | Plan's own figure, the same amount under the same name: planned income − bills − savings − spending lines, with this month's changes and rollovers. Opens on those four | 552,35 €     |
| _Reporté de novembre_                                            | what the last close kept for this month, and changes made after it (a line's rollover is in the margin)                                                                 | +18 €        |
| _Hors plan_                                                      | expenses with no line                                                                                                                                                   | −42,50 €     |
| _Dépassements_                                                   | what lines spent above their plan                                                                                                                                       | −20 €        |
| _Écart sur les factures_, _… sur les revenus_, _… sur l’épargne_ | real minus planned, once settled. Income with no line is in _revenus_; what a pot couldn't pay of its bill is in _factures_                                             | none yet     |
| **Reste à dépenser**                                             | the sum, exactly                                                                                                                                                        | **507,85 €** |

A line added, an amount changed or money taken from another line changes _Marge prévue_ itself, as it does in Plan: no row of its own. In the first month the margin also holds what was on the accounts, and opens on _Sur tes comptes au 15 décembre_, then what was still to come ([setup.md § Step 4](setup.md#step-4-what-is-still-to-come)). Under the rows: _Un achat prévu ne le fait pas bouger. Tes comptes montrent plus, car ils gardent aussi l’argent des mois passés._

## What waits

Every item below is one [slip](../components/pocket-objects.md#slip), in this order. All of them wait at once; the front one shows its button.

| Order | Slip                                 | When                                                                                  | Detail                                       | Button → result                                                                                         | In its detail                                        |
| ----- | ------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1     | _Note tes 12 mots_                   | Sync on, until noted or the kit is printed ([recovery-phrase.md](recovery-phrase.md)) | _Ils ouvrent ton budget ailleurs_            | _Les noter_ → the 12 words                                                                              | Why they matter                                      |
| 2     | _3 opérations pas envoyées_          | Still unsent after the retries                                                        | _Elles sont gardées ici_                     | _Réessayer_, in place                                                                                   | The list in [sync.md](sync.md)                       |
| 3     | _Reconnecte-toi_                     | Sync on, session expired                                                              | _pour synchroniser_                          | _Se reconnecter_ → [sign-in.md](sign-in.md)                                                             | —                                                    |
| 4     | _Repartir d’aujourd’hui ?_           | First month, while it can start again ([below](#starting-again-from-todays-balances)) | _Ton mois part de tes soldes_                | _Repartir_ → setup's last step                                                                          | _Plus tard_                                          |
| 5     | _Le mois est trop juste_             | _Reste à dépenser_ is below zero                                                      | _Prends sur une autre ligne_                 | _Choisir_ → _Trouver 52,15 €_ ([Move money sheet](../components/pocket-components.md#move-money-sheet)) | —                                                    |
| 6     | The bill's name, _Électricité_       | An item to confirm, due today or before; the oldest first                             | _68 € aujourd’hui_, _68 € prévus le 10_      | _Valider_ → _Montant de la facture_, 68 filled in                                                       | _Modifier_, _Pas ce mois-ci_                         |
| 6 bis | The purchase's name, _Coiffeur_      | A purchase with no date not made, in the last five days of its month                  | _25 € prévus en décembre_                    | _Noter_ → Add on its line, 25 filled in                                                                 | _Déplacer en janvier_, _Pas ce mois-ci_, _Plus tard_ |
| 7     | Tips, one after another              | First use, once nothing above waits                                                   | See [First use](#first-use)                  | _Compris_                                                                                               | —                                                    |
| 8     | _Novembre est terminé_               | A past month isn't closed                                                             | _Clôture-le en 10 secondes_                  | _Clôturer_ → [month-close.md](month-close.md)                                                           | _Plus tard_, until the next launch                   |
| 9     | _Point de la semaine_                | From the reminder time (Sunday 19:00) to the end of Monday, if not done               | _3 dépenses à ranger_, or _189 € dépensés_   | _Commencer_ → [weekly-check-in.md](weekly-check-in.md)                                                  | _Plus tard_, until the next launch                   |
| 10    | _Reprendre 180 €_, _Mettre 126,40 €_ | One per pending transfer                                                              | _de la poche Voyage_, _dans la poche Voyage_ | _C’est fait_, in place, with _Annuler_                                                                  | Why, since when, _Ignorer_                           |

- Offline is never a slip: the header's range line says it. With sync off, slips 1 to 3 don't exist. They are Android's, as today: the web signs in again on its own page and keeps no 12 words.
- _Plus tard_ hides a slip on this device until the next launch; the thing itself stays where it lives. Nothing hides slips 1, 2, 3 and 5. The restart is put off for good on this device, not until the next launch. A snackbar offers _Annuler_.
- _À faire_ lists them all in this order, each with its button. A press on a slip's words opens its detail. _C’est fait_ on a transfer closes the list, so _Annuler_ is in reach; on the web so does a bill validated or a month caught up from it.
- A transfer's detail has _Autre montant_, when another sum was moved: it corrects the amount to make, then _C’est fait_ records it.
- On the web, an amount typed in a sheet (_Montant de la facture_, _Autre montant_) is asked about before it is dropped: _Abandonner les modifications ?_ _Tester un achat_ never asks: nothing in it is kept.
- The dock's badge on Comptes still counts pending transfers.

### First use

Three tips, one at a time. What needs you today comes first: a short month and a bill to confirm stay in front of them. The rest waits visibly behind:

1. _Voici ton reste_ — _Tout ce qui est prévu en est déjà retiré._
2. _La couleur, c’est ce qu’il reste_ — _Touche une ligne pour voir combien._
3. _Envie d’un achat ?_ — _Garde + appuyé pour le tester avant._ (with a mouse: _Survole Ajouter pour le tester avant._)

Remembered on the device. Finishing [the tour](setup.md#the-tour) marks them seen: they are for whoever pressed _Passer_. Someone who already uses Pocket sees them once too, at the first launch of the new Home: the figure's meaning changed for them.

### Discovery slips

Onboarding round, locked 28 December 2026 ([design](../../superpowers/specs/2026-12-28-onboarding-design.md#3-one-slip-on-its-own-screen)). One slip introduces what a screen can do, on that screen, on the day it helps. Words in [09-content.md § Discovery slips](../09-content.md#discovery-slips); the rules are `packages/shared/src/ui/onboarding/discovery.ts`.

| Screen   | Slip                       | Shows when                 | Leaves for good when          |
| -------- | -------------------------- | -------------------------- | ----------------------------- |
| Accueil  | _Ta dernière dépense ?_    | Setup done, no expense yet | The first expense             |
| Activité | _Une couleur, une ligne_   | Two lines have spending    | A colour is touched           |
| Plan     | _Un mois différent ?_      | The second visit           | One month's amount is changed |
| Comptes  | _Un projet en tête ?_      | A savings account, no pot  | A pot exists                  |
| Comptes  | _Lis n’importe quel jour_  | After the one above        | The line is dragged           |
| À venir  | _Et ton prochain projet ?_ | The first visit            | A project is tried            |
| Rapports | _Compare deux mois_        | A closed month             | A month is read               |

- One new slip a day at most in the whole app, always behind what needs doing, and only in the 30 days after setup. One already shown stays until it is done with.
- Doing the gesture first removes the slip before it was ever shown. _Compris_ and _Plus tard_ put it away for good.
- A Pocket set up before this release never sees one.
- What was shown and tried is kept on the device, never synced: a second device may show a slip again within the 30 days.

### Starting again from today's balances

Owner round 4, [design § 1.5](../../superpowers/specs/2026-12-15-owner-round-4-design.md). A budget set up before setup ended on [what is still to come](setup.md#step-4-what-is-still-to-come) can start its first month again, once, until that month's last day or its close.

- The slip's detail says what is kept: _Ton mois part de ce que tu as sur tes comptes. Ton plan et tes opérations restent._ _Plus tard_ is the way out, for good on this device; the row in [Réglages](settings.md#starting-again-from-todays-balances) stays.
- _Repartir_ opens setup's last step on the current balances, with _Repartir d’aujourd’hui_ for its button. Confirmed, Home shows the new figure and the snackbar _Ton mois part d’aujourd’hui_ with _Annuler_.
- A restart synced from another device removes the slip and the row; an open step goes back to Home with the new figure.

## Accounts in the pocket

The pocket's second page: up to three [account rows](../components/pocket-objects.md#account-rows-in-the-pocket). The main account first, then starred accounts in list order, then the other everyday accounts. _Visible à l’accueil_, in an account's menu on [Comptes](accounts.md#an-accounts-page), decides who gets the rows (the docs of Home call those accounts _starred_); with no star, everyday accounts fill them.

_Comptes_, further down, shows the main account's path, then up to four [level cards](../components/pocket-objects.md#level-card) (other everyday accounts, then starred savings accounts), then up to six pots. Its header says _au 4 janvier_, in pencil.

- No account: the pocket has one page and no dots, and the section isn't there. No pot: no pots row.
- Every row, the path and each card open the account's sheet: _Aujourd’hui_, everything still to come, _Prévu au 4 janvier_, and _Voir les opérations_.
- Below zero: the planned amount with its minus, and _Sous zéro le 28 décembre_ in the sheet and on the path.

## Testing a purchase

_Tester un achat_, behind [+](../components/pocket-objects.md#second-action). Type a price; the sheet answers in one sentence, then shows what would be left in this month and the two after.

| Choice       | Yes                | No                                                                                                                                                                                        |
| ------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _Maintenant_ | _Oui, ça passe._   | 550 €: _Pas ce mois-ci, il manquerait 42,15 €. En janvier, oui._ · 600 €: _Pas d’un coup, il manquerait 92,15 €. En 3 fois, oui._ · 2 000 €: _Non, il manquerait 1 492,15 € en décembre._ |
| _En 3 fois_  | _Oui, en 3 fois._  | 2 000 €: _Non, il manquerait 158,82 € en décembre._                                                                                                                                       |
| _En janvier_ | _Oui, en janvier._ | 2 000 €: _Non, il manquerait 1 417,65 € en janvier._                                                                                                                                      |

- This month is _Reste à dépenser_; the next two are the margins [À venir](ahead.md) shows. Yes means no month **the purchase touches** goes below zero: with a short December, a purchase in January is judged on January. When several fail, the first is named. The choice is _En janvier_ already when Home shows January. Three payments are rounded as [an instalment purchase](plan.md#instalment-purchase) is.
- _Ajouter au plan_ opens a form filled in, where a name and a group are left to give. At once or next month: a line of _Dépenses au fil du mois_, _Une seule fois_, for that month. In three: [Paiement en plusieurs fois](plan.md#instalment-purchase), from this month, on today's day, from the main account. _C’est déjà acheté_ (_Maintenant_ only) logs it _hors plan_ at once, with _Annuler_.
- Nothing is kept until one of the two is pressed.

## States

| State                       | What changes                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Nothing waiting**         | No slips. The pocket is closed and moves up. No sentence about it.                                                                                                                                                                                                                                                                                                                         |
| **Three things or more**    | The front slip, two behind. Four or more: the last one says _et 2 autres_ and opens _À faire_.                                                                                                                                                                                                                                                                                             |
| **Short month**             | _Il manque_ **52,15 €** on the hatched stroke, no pace row, _pour tenir ton plan jusqu’au 4 janvier_, and slip 5.                                                                                                                                                                                                                                                                          |
| **Zero**                    | **0,00 €** without a stroke, _Ton plan utilise tout le budget._ No pace row.                                                                                                                                                                                                                                                                                                               |
| **First use**               | The tips. Empty sections aren't drawn.                                                                                                                                                                                                                                                                                                                                                     |
| **Before setup**            | One slip on an empty pocket: _Prépare ton premier mois_, _Quatre étapes, à ton rythme._, _Commencer_ → [setup.md](setup.md), or _Reprendre_ once step 1 is saved. No Add, no month keys.                                                                                                                                                                                                   |
| **No spending line**        | _Aucune dépense au fil du mois prévue._ and _Ajouter une ligne_ in place of the bars.                                                                                                                                                                                                                                                                                                      |
| **Nothing left to come**    | _Plus rien à venir avant le 4 janvier_ and the last ticket.                                                                                                                                                                                                                                                                                                                                |
| **Last day of the month**   | No pace row: it would repeat the figure. On a Sunday, only _par jour_ shows.                                                                                                                                                                                                                                                                                                               |
| **Future month**            | The pencil pocket: _Reste prévu_, the margin, _par jour_. Bars full at half strength, names in pencil; open, a line says _155 € prévus_. No slips, no À venir, no Comptes.                                                                                                                                                                                                                 |
| **Past month, closed**      | The night pocket: _Il restait_, the leftover at the close, _Partis dans la poche Voyage_ or _Gardés pour décembre_; changed since: _Modifié après clôture : −12 €_. The figure opens the close summary. Bars at the level the close froze; open, _Il restait 8,70 € sur 150 €_ alone, with no chart and no action; _Hors plan_ with its total, no count. No slips, no À venir, no Comptes. |
| **Past month, open**        | The night pocket with one slip: _Novembre est terminé_, _Clôturer_. Below zero: _Il a manqué_ and the amount. An open bar has _Opérations_ (TD-28).                                                                                                                                                                                                                                        |
| **Loading** (no local data) | The pocket with skeleton blocks for the figure and the pace, then five bar tracks. Still. With local data, the normal case, it isn't seen.                                                                                                                                                                                                                                                 |
| **Failed to load**          | `cloud_off`, _Le serveur ne répond pas. Réessaie dans un moment._, _Réessayer_.                                                                                                                                                                                                                                                                                                            |
| **Offline**                 | Everything works and is sent later. The range line ends with `cloud_off` _hors ligne_; when the header is scrolled and hides the range, the icon alone stays beside the name. On a wide screen the sidebar says it ([Sync status](../components/pocket-components.md#sync-status)). The web's offline banner doesn't show on Home; other screens keep it.                                  |
| **Large text**              | From 130 %: slip buttons go under their text, account amounts under their name, one level card per row. From 160 %: two pots per row. Nothing is cut at 200 %.                                                                                                                                                                                                                             |

## Interactions

| Target                                | Gesture                          | Result                                                                                                                      |
| ------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| The figure                            | Tap                              | _D’où vient ton reste_                                                                                                      |
| The pace row                          | Tap                              | _Ton rythme_: the two figures with their days, then what would remain on 4 January at 0 €, about half the pace and the pace |
| The pocket                            | Swipe, drag, dots, arrow keys    | The other page. Blank blue: nothing else                                                                                    |
| An account row, the path, a card      | Tap                              | The account's sheet                                                                                                         |
| An account row                        | Hold (Android)                   | Its [menu from Comptes](accounts.md#menus)                                                                                  |
| A slip's button, its text, one behind | Tap                              | Does it, its detail, brings it forward                                                                                      |
| _Modifié après clôture_               | Tap                              | What changed since the close                                                                                                |
| Back, on another month (Android)      | System back                      | This month first, then out of the app                                                                                       |
| A bar                                 | Tap                              | Opens or closes it. One open at a time                                                                                      |
| A bar near the dock                   | Tap                              | Opens it, and the page scrolls just enough for its actions to clear the dock (D14.4)                                        |
| In an open bar                        | _Rattraper_                      | _Rattraper 20 €_: lines with room, as bars with their amount; a tap takes what is needed, with _Annuler_                    |
|                                       | _Ajouter_, _Opérations_          | Add on that line; Activité filtered on it for the month, where _Modifier la ligne_ is                                       |
| A ticket                              | Tap                              | Its sheet: day, amount, account; _Valider_ if it waits, _Modifier_, _Pas ce mois-ci_                                        |
|                                       | _Changer pour ce mois seulement_ | An automatic payment's amount, for its month alone, with _Annuler_                                                          |
| An expense in _Hors plan_             | Tap                              | Its operation, where it can be given a line; _Opérations_ lists the month's                                                 |
| A payment in an account's sheet       | Tap                              | That payment's own sheet, or its slip's                                                                                     |
| _Voir les mois à venir_               | Tap                              | [À venir](ahead.md)                                                                                                         |
| A pot                                 | Tap                              | The pot                                                                                                                     |
| Add                                   | Tap                              | [Add](add.md) for a new expense                                                                                             |
| Add                                   | Hold, hover, arrow up            | _Tester un achat_                                                                                                           |
| Month heading                         | Tap, or swipe at least 40        | _Choisir un mois_; the next or previous month                                                                               |
| Month keys                            | Tap                              | Previous, next month: from the first month to 12 months ahead                                                               |
| _Revenir à décembre_                  | Tap                              | The current month: the accessory above the dock, or a text button at the end of the month row on wide screens               |
| _Accueil_ in the dock, selected       | Tap                              | To the top; at the top, the current month                                                                                   |
| The page                              | Pull down (Android)              | Syncs now                                                                                                                   |

## Motion

| What moves                           | Interaction                                       | Status                                                              |
| ------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------- |
| The figure, after a change of yours  | `home.balance.local`                              | Approved. Only when it changes                                      |
| The figure, after a sync             | `sync.remote.edit`                                | Approved                                                            |
| A level, after an expense            | `home.bar.record-spending-against-a-line`         | Approved                                                            |
| Month to month                       | `navigation.month.press-previous-or-next-month`   | Approved                                                            |
| The pocket's page                    | `home.pocket.turn-the-page`                       | Built, replaces `home.accounts.swipe`                               |
| The header on scroll                 | `navigation.header.keep-the-page-colour`          | Built, replaces `navigation.header.scroll-under-a-top-bar-and-back` |
| Add's second action                  | `navigation.add.second-action`                    | Built                                                               |
| A slip put away, brought forward     | `home.slips.put-away`, `home.slips.bring-forward` | Built                                                               |
| Touching the figure, a ticket, a pot | `home.objects.press`                              | Built                                                               |
| Opening a line                       | `home.lines.open`                                 | Built                                                               |
| An opened line clearing the dock     | `home.lines.reveal-above-the-dock`                | Approved 18 December 2026 (D14), to build                           |

The new ones were approved on 16 December 2026. With reduced motion every change is immediate.

**An opened line above the dock** (D14.4, superseding D13's note). When the opened line's panel would end under the floating dock, the page scrolls by the overrun plus `space.4`, so _Rattraper_, _Ajouter_ and _Opérations_ are in view. It never scrolls the bar's top out of view, never scrolls back up, does nothing on closing, and does nothing without a dock (web medium and up). Opening a line while the one above it is still closing measures the settled layout. Only Home does it: Comptes' loans, À venir and the sheets keep their scroll. With reduced motion the scroll happens at once. Focus stays on the bar.

Haptics: `CONFIRM` on _Valider_ and _C’est fait_, `SEGMENT_TICK` on a month change, `LONG_PRESS` when the second action appears.

## Accessibility

- Headings: the month is the page's, then _À faire, 2_ (hidden text), _Reste à dépenser_, _Dépenses au fil du mois_, _À venir_, _Comptes_.
- Reading order: month, front slip, slips behind, figure, pace, page dots, bars, tickets, accounts, pots, back-to-now, dock, Add.
- Each part's spoken name is in [pocket-objects.md](../components/pocket-objects.md). Every amount the closed screen only draws is in one of those names: a screen reader gets more figures than the eye, not fewer.
- After a change, a polite live region says the new figure once: _Reste à dépenser, 504 euros 65_. It says nothing when it didn't move.
- TalkBack: Add's actions include _Tester un achat_; a ticket that waits has _Valider_; a transfer slip has _Ignorer_.

## Copy

All strings are in [09-content.md](../09-content.md#home) and come from `@pocket/shared` for both apps.
