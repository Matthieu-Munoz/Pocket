# Accounts (Comptes)

**Answers:** where is my money, roughly, and what do I still owe?

Accounts, pots and loans on one page, plus their detail screens, balance correction, transfers and pending transfers. Balances here are **loose** (spec principle 7): Pocket computes them from the starting balance and every operation, and the owner corrects them when the bank disagrees.

Routes:

| Screen                        | Android                                                 | Web                            |
| ----------------------------- | ------------------------------------------------------- | ------------------------------ |
| Accounts page                 | `/(tabs)/accounts`                                      | `/accounts`                    |
| Account detail                | `/accounts/[id]`                                        | `/accounts/[id]` (detail pane) |
| Pot detail                    | `/pots/[id]`                                            | `/accounts/pots/[id]`          |
| Loan detail                   | `/loans/[id]`                                           | `/accounts/loans/[id]`         |
| New / edit account, pot, loan | `/accounts/new?type=…`, `/pots/new`, `…/edit`           | dialog                         |
| Correct balance               | sheet over the detail                                   | dialog                         |
| Transfer                      | Add in _Virement_ mode ([add.md](add.md#virement-mode)) | Add dialog                     |

## Entry points

- Navigation bar _Comptes_ (Android), sidebar _Comptes_ (web).
- Home banner _Voir_ for pending transfers → this page, scrolled to _Virements à faire_.
- Weekly check-in balance step → Correct balance for the main account.
- Month close _Mettre dans une poche_ / _Couvrir avec une poche_ creates pending transfers listed here.
- Transaction detail of a pot-paid expense → its pending transfer.
- Setup steps 2 and 3 (accounts, pots) use the same forms.

## Android layout

```
┌──────────────────────────────────────────┐
│  Comptes                          ⋮      │ overflow: Comptes archivés
│                                          │
│  Virements à faire                       │ titleMedium, only if any
│  ┊⇄┊ 180 € à reprendre de la      C'est  │ Pending transfer row:
│      poche Voyage                 fait   │ dashed avatar, pencil amount
│      Livret A → Compte courant           │
│                                          │
│  Comptes                                 │
│  (⊟) Compte courant          1 642,18 €  │ Account row, amount.title
│      Par défaut                          │
│  (⊟) Livret A                4 530,00 €  │
│      3 poches                            │
│  (⊟) Carte titres-restaurant    96,40 €  │
│  (⊟) Espèces                    35,00 €  │
│  Ajouter un compte                       │ text button
│                                          │
│  Poches                                  │
│  ╭──────────────────────────────────────╮│ Pot tile (object: container ok)
│  │ ⌓  Voyage                 1 800,00 € ││ pocket-shaped avatar
│  │    ▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░           ││ ink fill to 1 800, track to 3 000
│  │    sur 3 000 € (objectif juin)       ││ pencil
│  │    180 € à reprendre                 ││
│  ╰──────────────────────────────────────╯│
│  ╭──────────────────────────────────────╮│
│  │ ⌓  Épargne générale       2 200,00 € ││ no target: no bar
│  │    100 € par mois                    ││
│  ╰──────────────────────────────────────╯│
│  ╭──────────────────────────────────────╮│
│  │ ⌓  Provision assurance auto  145,85 €││ set-aside
│  │    ▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░           ││
│  │    sur 350 € (juillet)               ││
│  ╰──────────────────────────────────────╯│
│  Créer une poche                         │ text button
│                                          │
│  Prêts                                   │
│  (⊟) Prêt auto              3 240,00 €   │ Loan row: reste à payer
│      216 € par mois, fin en mars 2028    │
│  (⊟) Prêt étudiant          1 140,00 €   │
│      95 € par mois, fin en décembre 2027 │
│  Ajouter un prêt                         │
├──────────────────────────────────────────┤
│  ⌂ Accueil  ▤ Activité  ✎ Plan  ▣ Comptes│ no FAB on this tab
└──────────────────────────────────────────┘
```

- Order: _Virements à faire_ first (only when there are any: they're actions waiting), then _Comptes_, _Poches_, _Prêts_.
- Account rows and loan rows are list rows on the page (no containers). Pot tiles are containers because each pot is an object with its own progress and actions ([Pages, not cards](../01-direction.md#visual-principles)). Tiles stack full width, one per pot.
- No grand total across accounts: net worth is _Later_ (spec), and adding a loan to a balance would be misleading.
- Loan remaining is a real balance, so it's ink with cents (`3 240,00 €`), like every real amount. The monthly payment beside it is planned, so it's pencil without zero cents (`216 € par mois`).
- No FAB here. Adding an expense from this tab goes through Home or Activity; transfers start from an account's detail.

## Account detail

```
┌──────────────────────────────────────────┐
│  ←  Livret A                       ⋮     │ overflow: Modifier, Archiver
│                                          │
│      4 530,00 €                          │ amount.display, ink
│      Compte épargne                      │
│                                          │
│  [ Corriger le solde ] [ Virement ]      │ tonal + outlined buttons
│                                          │
│  Dans ce compte                          │ savings accounts only
│  ⌓ Voyage                    1 800,00 €  │
│  ⌓ Épargne générale          2 200,00 €  │
│  ⌓ Provision assurance auto    145,85 €  │
│    Non attribué                204,15 €  │ pencil-free, ink, no avatar
│    À reprendre                 180,00 €  │ dashed, pending
│                                          │
│  Historique                              │
│  Samedi 5 décembre                       │ day headers
│  (⇄) Virement depuis Compte  +200,00 €   │ signed both ways
│      courant, Épargne Voyage             │
│  (⇄) Virement depuis Compte  +100,00 €   │
│      courant, Épargne générale           │
│  Dimanche 15 novembre                    │
│  (⊿) Ajustement de solde       +3,12 €   │ adjustment, signed
│  ...                                     │
└──────────────────────────────────────────┘
```

A pending transfer is not in the history until it's confirmed with _C'est fait_; until then it shows only under _À reprendre_.

- History amounts are signed both ways (`−12,40 €`, `+300,00 €`) because direction matters for a balance ([Money](../03-typography.md#money)).
- Current account history includes every expense, income, transfer and adjustment on it, with the same rows as Activity.
- Meal-voucher card: income from _Titres-restaurant_ and food expenses; no special layout.
- _Corriger le solde_ on a savings account with pots puts the gap on _Non attribué_.

## Pot detail

```
┌──────────────────────────────────────────┐
│  ←  Voyage                          ⋮    │ overflow: Modifier, Archiver
│                                          │
│   ⌓                                      │ pocket-shaped avatar, 40dp
│      1 800,00 €                          │ amount.display
│      sur 3 000 € (objectif juin)         │ pencil
│   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░        │ Line progress style, ink fill
│                                          │
│   En bonne voie : 200 € par mois         │ bodyMedium
│   jusqu'en juin                          │
│                                          │
│  ┊⇄┊ 180 € à reprendre        C'est fait │ Pending transfer row
│      Livret A → Compte courant           │
│                                          │
│  [ Payer avec cette poche ]              │ tonal button → Add
│                                          │
│  Alimentée par                           │
│  (◎) Épargne Voyage   200 € par mois     │ savings line, pencil; tap → editor
│      Viré le 5                           │
│                                          │
│  Historique                              │
│  ...                                     │
└──────────────────────────────────────────┘
```

- On-track sentence: required per month = (target − balance) ÷ months left until the target month, rounded up to the euro. If the savings line already covers it: _En bonne voie : 200 € par mois jusqu'en juin_. If not: _Pour juin, il faudrait 250 € par mois_ with text button _Changer l'épargne_ (opens the savings line editor). If the target date passed: _Objectif de juin dépassé de 120 €_ or _Il manquait 300 € en juin_. Calm wording, no color.
- Pot with no target: no bar, no on-track sentence.
- Set-aside pot: target is the bill (_sur 350 € (juillet)_), and _Alimentée par_ lists the savings line; a second section _Sert à payer_ lists the bill line _Assurance auto, 350 € en juillet_.
- _Payer avec cette poche_ opens Add with _Payé avec la poche Voyage_ on.

## Loan detail

```
│  ←  Prêt auto                       ⋮    │
│                                          │
│      3 240,00 €                          │ amount.display, ink
│      Reste à payer                       │
│                                          │
│   Mensualité      216 € le 8             │ pencil (planned)
│   Fin             Mars 2028              │
│   Restants        15 paiements           │
│                                          │
│  [ Corriger le reste à payer ]           │
│                                          │
│  Paiements                               │
│  Mardi 8 décembre                        │
│  (◎) Prêt auto            −216,00 €  ↯   │
│  Dimanche 8 novembre                     │
│  ...                                     │
```

- Remaining = starting remaining − Σ payments on the loan's bill line + adjustments ([Account](../../spec/02-concepts.md#account)). Pocket doesn't model interest.
- _Restants_ = remaining ÷ monthly payment, rounded up. _Fin_ is the bill line's end month; if the two disagree by more than one month, a sentence says so: _Au rythme actuel, le prêt finirait en mai 2028._ with _Corriger le reste à payer_.
- The bill line is edited from Plan; the overflow offers _Modifier la mensualité_ as a shortcut to the line editor.

## Pending transfers

[Pending transfer row](../components/pocket-components.md#pending-transfer-row), pattern in [Pots and pending transfers](../patterns.md#pots-and-pending-transfers). Two kinds:

| Kind          | Created by                                                | Row text                                           |
| ------------- | --------------------------------------------------------- | -------------------------------------------------- |
| Pot → account | Spending from a pot; month close _Couvrir avec une poche_ | _180 € à reprendre de la poche Voyage_             |
| Account → pot | Month close _Mettre dans une poche_                       | _212,40 € à mettre dans la poche Épargne générale_ |

_C'est fait_ records the transfer (dated today, editable in its detail), removes the row, snackbar _Virement noté_ with _Annuler_. The amount is pencil and the avatar dashed until then.

## Correct balance

A bottom sheet (Android) or dialog (web), from an account's detail, the weekly check-in, or the loan detail (_Corriger le reste à payer_).

```
│  Corriger le solde                       │ headlineSmall
│  Compte courant                          │
│                                          │
│  Solde dans Pocket       1 642,18 €      │ ink
│  Solde affiché par ta banque             │
│  ┌──────────────────────┐                │
│  │ 1 629,78 €           │                │ decimal field, focused
│  └──────────────────────┘                │
│  Ajustement de −12,40 €                  │ live preview, bodyMedium
│  Ne compte pas dans le budget.           │ helper, pencil
│                                          │
│              Annuler  [Corriger le solde]│
```

- Saving creates an adjustment transaction dated today, not counted as spending or income ([Transaction](../../spec/02-concepts.md#transaction)). Snackbar _Solde corrigé : ajustement de −12,40 €_ with _Annuler_.
- Same value as Pocket: the button reads _C'est le même solde_ and saves nothing but a "checked today" note (shown in the detail as _Vérifié le 10 déc._).
- Loans: _Reste à payer affiché par ta banque_.

## Web layout

Expanded: list-detail. The list pane shows the same four sections as Android (pot tiles become 72px rows with an inline progress bar, since the pane is narrow); the detail pane shows the selected account, pot or loan.

```
┌────────────┬────────────────────────────────────┬─────────────────────────────────────────┐
│ Sidebar    │ Comptes                 [+ Ajouter ▾]                                        │
│            │ Virements à faire                  │  Voyage                          ⋮      │
│            │ ┊180 € à reprendre de Voyage┊ C'est fait  1 800,00 €                        │
│            │ Comptes                            │  sur 3 000 € (objectif juin)            │
│            │ Compte courant         1 642,18 €  │  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░          │
│            │ Livret A               4 530,00 €  │  En bonne voie : 200 € par mois         │
│            │ Carte titres-restaurant   96,40 €  │  jusqu'en juin                          │
│            │ Espèces                   35,00 €  │                                         │
│            │ Poches                             │  [Payer avec cette poche] [Virement]    │
│            │▌Voyage  ▓▓▓▓▓▓░░░░     1 800,00 € ◀│                                         │
│            │ Épargne générale       2 200,00 €  │  Alimentée par                          │
│            │ Provision assurance auto 145,85 €  │  Épargne Voyage   200 € par mois        │
│            │ Prêts                              │                                         │
│            │ Prêt auto              3 240,00 €  │  Historique                             │
│            │ Prêt étudiant          1 140,00 €  │  ...                                    │
└────────────┴────────────────────────────────────┴─────────────────────────────────────────┘
```

- _+ Ajouter_ menu: _Compte_, _Poche_, _Prêt_.
- Medium and compact: list full width, detail as a page.

## Content hierarchy

On the list, balances are the figures (`amount.title`, ink) and names lead each row. In details, the balance is the one big figure (`amount.display`), with the main action right under it. Pending transfers go first because they're the only thing asking for action.

## Components

[Account row](../components/pocket-components.md#account-row), [Pot tile](../components/pocket-components.md#pot-tile), [Loan row](../components/pocket-components.md#loan-row), [Pending transfer row](../components/pocket-components.md#pending-transfer-row), [Line progress](../components/pocket-components.md#line-progress), [Avatars](../components/pocket-components.md#avatars), [Transaction row](../components/pocket-components.md#transaction-row), [Day header](../components/pocket-components.md#day-header), [Money](../components/pocket-components.md#money), [Buttons](../components/system-components.md#buttons), [Lists](../components/system-components.md#lists), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Text fields](../components/system-components.md#text-fields), [Menus and selects](../components/system-components.md#menus-and-selects), [Snackbars](../components/system-components.md#snackbars), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure          | Formula                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Account balance | starting balance + Σ its transactions and adjustments ([Account](../../spec/02-concepts.md#account))                                     |
| Savings account | Σ its pots + unassigned + amounts still to take back (_À reprendre_), which is what the bank shows                                       |
| Pot balance     | money in the pot for its goal: transfers in − transfers out − amounts owed back. Never below zero ([Pot](../../spec/02-concepts.md#pot)) |
| Target progress | pot balance ÷ target                                                                                                                     |
| On track        | (target − balance) ÷ months left to the target month, vs the savings line's amount                                                       |
| Loan remaining  | starting remaining − Σ payments + adjustments                                                                                            |
| Example         | Livret A 4 530,00 € = 1 800 + 2 200 + 145,85 + 204,15 (non attribué) + 180 (à reprendre)                                                 |

## States

| State                  | What shows                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**            | Skeleton rows per section.                                                                                                                  |
| **No pots**            | Under _Poches_: _Pas encore de poche_, _Une poche met de l'argent de côté pour un projet._, text button _Créer une poche_.                  |
| **No loans**           | The _Prêts_ section is hidden; _Ajouter un prêt_ moves to the overflow.                                                                     |
| **Only one account**   | Normal; _Par défaut_ still shown.                                                                                                           |
| **Pot target reached** | Bar full, _Objectif atteint_ in ink. No celebration.                                                                                        |
| **Pot empty**          | `0,00 €`, bar empty; _Payer avec cette poche_ disabled with _La poche est vide_.                                                            |
| **Loan paid off**      | Remaining `0,00 €`, _Remboursé_ and text button _Archiver le prêt_.                                                                         |
| **Archived account**   | Hidden from the list; _Comptes archivés_ in the overflow lists them read-only with _Désarchiver_. Archived accounts can't be picked in Add. |
| **Negative balance**   | Shown in ink with the minus sign (`−42,10 €`). No color. Overdrafts are information.                                                        |
| **Offline (Android)**  | Readable; balances include queued operations; correction and _C'est fait_ are queued like any operation.                                    |
| **Offline (web)**      | Read-only.                                                                                                                                  |

## Interactions

| Target              | Gesture                  | Result                                                                                                                                                                                                                                                                                                                   |
| ------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Account row         | Tap                      | Account detail.                                                                                                                                                                                                                                                                                                          |
| Pot tile            | Tap                      | Pot detail.                                                                                                                                                                                                                                                                                                              |
| Loan row            | Tap                      | Loan detail.                                                                                                                                                                                                                                                                                                             |
| _C'est fait_        | Tap                      | Confirms the pending transfer, `CONFIRM`, row collapses, snackbar _Virement noté_.                                                                                                                                                                                                                                       |
| Pending row         | Tap (outside the button) | Its detail: amount (editable before confirming), accounts, origin (_Créé par la clôture de novembre_ or the expense it comes from), _Supprimer_ (with undo; for a pot-paid expense, deleting it makes the expense count in the month instead, and the sheet says so: _La dépense comptera dans le budget de décembre._). |
| _Corriger le solde_ | Tap                      | Correct balance sheet.                                                                                                                                                                                                                                                                                                   |
| _Virement_          | Tap                      | Add in _Virement_ mode with _De_ set.                                                                                                                                                                                                                                                                                    |
| Detail overflow     | Tap                      | _Modifier_, _Archiver_ (account: snackbar _Compte archivé_ with _Annuler_), _Supprimer_ (dialog _Supprimer « Livret A » ?_ from 09-content).                                                                                                                                                                             |
| Any row             | Long-press               | Nothing in v1.                                                                                                                                                                                                                                                                                                           |

**Web keyboard:** list is roving focus, `Enter` opens in the detail pane. _C'est fait_ is a regular button in the tab order.

## Motion

Pending transfer confirmed: dashed outline becomes solid and the row collapses ([Smaller moments](../06-motion-haptics.md#smaller-moments)). Pot bars animate with the standard spring (no overshoot). Correct balance: the balance figure cross-fades to the new value.

## Accessibility

- Headings: _Comptes_ (h1), then _Virements à faire_, _Comptes_, _Poches_, _Prêts_ (h2).
- Account row: _Compte courant, solde 1 642 euros 18, compte par défaut._
- Pot tile: _Poche Voyage, 1 800 euros sur un objectif de 3 000 euros prévu pour juin, 180 euros à reprendre._
- Loan row: _Prêt auto, reste à payer 3 240 euros, 216 euros par mois, fin en mars 2028._
- Pending row: _Virement à faire : 180 euros de Livret A vers compte courant. Bouton C'est fait._
- Pocket-shaped avatars are decorative (`importantForAccessibility="no"`); the label carries the meaning.

## Copy

From [09-content.md](../09-content.md): _Comptes_, _Compte_, _Compte courant_, _Compte épargne_, _Carte titres-restaurant_, _Espèces_, _Prêt_, _Compte par défaut_, _Solde_, _Corriger le solde_, _Solde affiché par ta banque_, _Reste à payer_, _Reste à payer : 3 240 € (fin en mars 2028)_, _Poche_, _Objectif_, _1 800 € sur 3 000 € (objectif juin)_, _Provision_, _Payer avec une poche_, _À reprendre_, _180 € à reprendre de la poche Voyage_, _Virement à faire_, _C'est fait_, _Virement noté_, _Solde corrigé : ajustement de −12,40 €_, _Archivé_, _Archiver_, _Désarchiver_, _Pas encore de poche_, _Une poche met de l'argent de côté pour un projet._, _Créer une poche_, _Supprimer « Livret A » ?_ dialog.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Virements à faire_, _Poches_, _Prêts_, _Par défaut_, _3 poches_, _Ajouter un compte_, _Ajouter un prêt_, _Comptes archivés_, _100 € par mois_, _216 € par mois, fin en mars 2028_, _Dans ce compte_, _Non attribué_, _Historique_, _Virement depuis Compte courant_, _En bonne voie : 200 € par mois jusqu'en juin_, _Pour juin, il faudrait 250 € par mois_, _Changer l'épargne_, _Objectif de juin dépassé de 120 €_, _Il manquait 300 € en juin_, _Objectif atteint_, _Alimentée par_, _Sert à payer_, _Payer avec cette poche_, _La poche est vide_, _Mensualité_, _Fin_, _Restants_, _15 paiements_, _Corriger le reste à payer_, _Reste à payer affiché par ta banque_, _Au rythme actuel, le prêt finirait en mai 2028._, _Modifier la mensualité_, _Paiements_, _Remboursé_, _Archiver le prêt_, _212,40 € à mettre dans la poche Épargne générale_, _Créé par la clôture de novembre_, _La dépense comptera dans le budget de décembre._, _Solde dans Pocket_, _Ajustement de −12,40 €_, _Ne compte pas dans le budget._, _C'est le même solde_, _Vérifié le 10 déc._, _Compte archivé_, _Modifier_.
