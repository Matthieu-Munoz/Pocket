# Accounts (Comptes)

**Answers:** where is my money, roughly, and what do I still owe?

Accounts, pots and loans on one page, plus their detail screens, balance correction, transfers and pending transfers. Balances here are **loose** (spec principle 7): Pocket computes them from the starting balance and every operation, and the owner corrects them when the bank disagrees.

Routes:

| Screen | Android | Web |
|---|---|---|
| Accounts page | `/(tabs)/accounts` | `/accounts` |
| Account detail | `/accounts/[id]` | `/accounts/[id]` (detail pane) |
| Pot detail | `/pots/[id]` | `/accounts/pots/[id]` |
| Loan detail | `/loans/[id]` | `/accounts/loans/[id]` |
| New / edit account, pot, loan | `/accounts/new?type=…`, `/pots/new`, `…/edit` | dialog |
| Correct balance | sheet over the detail | dialog |
| Transfer | Add in *Virement* mode ([add.md](add.md#virement-mode)) | Add dialog |

## Entry points

- Navigation bar *Comptes* (Android), sidebar *Comptes* (web).
- Home banner *Voir* for pending transfers → this page, scrolled to *Virements à faire*.
- Weekly check-in balance step → Correct balance for the main account.
- Month close *Mettre dans une poche* / *Couvrir avec une poche* creates pending transfers listed here.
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

- Order: *Virements à faire* first (only when there are any: they're actions waiting), then *Comptes*, *Poches*, *Prêts*.
- Account rows and loan rows are list rows on the page (no containers). Pot tiles are containers because each pot is an object with its own progress and actions ([Pages, not cards](../01-direction.md#visual-principles)). Tiles stack full width, one per pot.
- No grand total across accounts: net worth is *Later* (spec), and adding a loan to a balance would be misleading.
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

A pending transfer is not in the history until it's confirmed with *C'est fait*; until then it shows only under *À reprendre*.

- History amounts are signed both ways (`−12,40 €`, `+300,00 €`) because direction matters for a balance ([Money](../03-typography.md#money)).
- Current account history includes every expense, income, transfer and adjustment on it, with the same rows as Activity.
- Meal-voucher card: income from *Titres-restaurant* and food expenses; no special layout.
- *Corriger le solde* on a savings account with pots puts the gap on *Non attribué*.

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

- On-track sentence: required per month = (target − balance) ÷ months left until the target month, rounded up to the euro. If the savings line already covers it: *En bonne voie : 200 € par mois jusqu'en juin*. If not: *Pour juin, il faudrait 250 € par mois* with text button *Changer l'épargne* (opens the savings line editor). If the target date passed: *Objectif de juin dépassé de 120 €* or *Il manquait 300 € en juin*. Calm wording, no color.
- Pot with no target: no bar, no on-track sentence.
- Set-aside pot: target is the bill (*sur 350 € (juillet)*), and *Alimentée par* lists the savings line; a second section *Sert à payer* lists the bill line *Assurance auto, 350 € en juillet*.
- *Payer avec cette poche* opens Add with *Payé avec la poche Voyage* on.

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
- *Restants* = remaining ÷ monthly payment, rounded up. *Fin* is the bill line's end month; if the two disagree by more than one month, a sentence says so: *Au rythme actuel, le prêt finirait en mai 2028.* with *Corriger le reste à payer*.
- The bill line is edited from Plan; the overflow offers *Modifier la mensualité* as a shortcut to the line editor.

## Pending transfers

[Pending transfer row](../components/pocket-components.md#pending-transfer-row), pattern in [Pots and pending transfers](../patterns.md#pots-and-pending-transfers). Two kinds:

| Kind | Created by | Row text |
|---|---|---|
| Pot → account | Spending from a pot; month close *Couvrir avec une poche* | *180 € à reprendre de la poche Voyage* |
| Account → pot | Month close *Mettre dans une poche* | *212,40 € à mettre dans la poche Épargne générale* |

*C'est fait* records the transfer (dated today, editable in its detail), removes the row, snackbar *Virement noté* with *Annuler*. The amount is pencil and the avatar dashed until then.

## Correct balance

A bottom sheet (Android) or dialog (web), from an account's detail, the weekly check-in, or the loan detail (*Corriger le reste à payer*).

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

- Saving creates an adjustment transaction dated today, not counted as spending or income ([Transaction](../../spec/02-concepts.md#transaction)). Snackbar *Solde corrigé : ajustement de −12,40 €* with *Annuler*.
- Same value as Pocket: the button reads *C'est le même solde* and saves nothing but a "checked today" note (shown in the detail as *Vérifié le 10 déc.*).
- Loans: *Reste à payer affiché par ta banque*.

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

- *+ Ajouter* menu: *Compte*, *Poche*, *Prêt*.
- Medium and compact: list full width, detail as a page.

## Content hierarchy

On the list, balances are the figures (`amount.title`, ink) and names lead each row. In details, the balance is the one big figure (`amount.display`), with the main action right under it. Pending transfers go first because they're the only thing asking for action.

## Components

[Account row](../components/pocket-components.md#account-row), [Pot tile](../components/pocket-components.md#pot-tile), [Loan row](../components/pocket-components.md#loan-row), [Pending transfer row](../components/pocket-components.md#pending-transfer-row), [Line progress](../components/pocket-components.md#line-progress), [Avatars](../components/pocket-components.md#avatars), [Transaction row](../components/pocket-components.md#transaction-row), [Day header](../components/pocket-components.md#day-header), [Money](../components/pocket-components.md#money), [Buttons](../components/system-components.md#buttons), [Lists](../components/system-components.md#lists), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Text fields](../components/system-components.md#text-fields), [Menus and selects](../components/system-components.md#menus-and-selects), [Snackbars](../components/system-components.md#snackbars), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure | Formula |
|---|---|
| Account balance | starting balance + Σ its transactions and adjustments ([Account](../../spec/02-concepts.md#account)) |
| Savings account | Σ its pots + unassigned + amounts still to take back (*À reprendre*), which is what the bank shows |
| Pot balance | money in the pot for its goal: transfers in − transfers out − amounts owed back. Never below zero ([Pot](../../spec/02-concepts.md#pot)) |
| Target progress | pot balance ÷ target |
| On track | (target − balance) ÷ months left to the target month, vs the savings line's amount |
| Loan remaining | starting remaining − Σ payments + adjustments |
| Example | Livret A 4 530,00 € = 1 800 + 2 200 + 145,85 + 204,15 (non attribué) + 180 (à reprendre) |

## States

| State | What shows |
|---|---|
| **Loading** | Skeleton rows per section. |
| **No pots** | Under *Poches*: *Pas encore de poche*, *Une poche met de l'argent de côté pour un projet.*, text button *Créer une poche*. |
| **No loans** | The *Prêts* section is hidden; *Ajouter un prêt* moves to the overflow. |
| **Only one account** | Normal; *Par défaut* still shown. |
| **Pot target reached** | Bar full, *Objectif atteint* in ink. No celebration. |
| **Pot empty** | `0,00 €`, bar empty; *Payer avec cette poche* disabled with *La poche est vide*. |
| **Loan paid off** | Remaining `0,00 €`, *Remboursé* and text button *Archiver le prêt*. |
| **Archived account** | Hidden from the list; *Comptes archivés* in the overflow lists them read-only with *Désarchiver*. Archived accounts can't be picked in Add. |
| **Negative balance** | Shown in ink with the minus sign (`−42,10 €`). No color. Overdrafts are information. |
| **Offline (Android)** | Readable; balances include queued operations; correction and *C'est fait* are queued like any operation. |
| **Offline (web)** | Read-only. |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Account row | Tap | Account detail. |
| Pot tile | Tap | Pot detail. |
| Loan row | Tap | Loan detail. |
| *C'est fait* | Tap | Confirms the pending transfer, `CONFIRM`, row collapses, snackbar *Virement noté*. |
| Pending row | Tap (outside the button) | Its detail: amount (editable before confirming), accounts, origin (*Créé par la clôture de novembre* or the expense it comes from), *Supprimer* (with undo; for a pot-paid expense, deleting it makes the expense count in the month instead, and the sheet says so: *La dépense comptera dans le budget de décembre.*). |
| *Corriger le solde* | Tap | Correct balance sheet. |
| *Virement* | Tap | Add in *Virement* mode with *De* set. |
| Detail overflow | Tap | *Modifier*, *Archiver* (account: snackbar *Compte archivé* with *Annuler*), *Supprimer* (dialog *Supprimer « Livret A » ?* from 09-content). |
| Any row | Long-press | Nothing in v1. |

**Web keyboard:** list is roving focus, `Enter` opens in the detail pane. *C'est fait* is a regular button in the tab order.

## Motion

Pending transfer confirmed: dashed outline becomes solid and the row collapses ([Smaller moments](../06-motion-haptics.md#smaller-moments)). Pot bars animate with the standard spring (no overshoot). Correct balance: the balance figure cross-fades to the new value.

## Accessibility

- Headings: *Comptes* (h1), then *Virements à faire*, *Comptes*, *Poches*, *Prêts* (h2).
- Account row: *Compte courant, solde 1 642 euros 18, compte par défaut.*
- Pot tile: *Poche Voyage, 1 800 euros sur un objectif de 3 000 euros prévu pour juin, 180 euros à reprendre.*
- Loan row: *Prêt auto, reste à payer 3 240 euros, 216 euros par mois, fin en mars 2028.*
- Pending row: *Virement à faire : 180 euros de Livret A vers compte courant. Bouton C'est fait.*
- Pocket-shaped avatars are decorative (`importantForAccessibility="no"`); the label carries the meaning.

## Copy

From [09-content.md](../09-content.md): *Comptes*, *Compte*, *Compte courant*, *Compte épargne*, *Carte titres-restaurant*, *Espèces*, *Prêt*, *Compte par défaut*, *Solde*, *Corriger le solde*, *Solde affiché par ta banque*, *Reste à payer*, *Reste à payer : 3 240 € (fin en mars 2028)*, *Poche*, *Objectif*, *1 800 € sur 3 000 € (objectif juin)*, *Provision*, *Payer avec une poche*, *À reprendre*, *180 € à reprendre de la poche Voyage*, *Virement à faire*, *C'est fait*, *Virement noté*, *Solde corrigé : ajustement de −12,40 €*, *Archivé*, *Archiver*, *Désarchiver*, *Pas encore de poche*, *Une poche met de l'argent de côté pour un projet.*, *Créer une poche*, *Supprimer « Livret A » ?* dialog.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Virements à faire*, *Poches*, *Prêts*, *Par défaut*, *3 poches*, *Ajouter un compte*, *Ajouter un prêt*, *Comptes archivés*, *100 € par mois*, *216 € par mois, fin en mars 2028*, *Dans ce compte*, *Non attribué*, *Historique*, *Virement depuis Compte courant*, *En bonne voie : 200 € par mois jusqu'en juin*, *Pour juin, il faudrait 250 € par mois*, *Changer l'épargne*, *Objectif de juin dépassé de 120 €*, *Il manquait 300 € en juin*, *Objectif atteint*, *Alimentée par*, *Sert à payer*, *Payer avec cette poche*, *La poche est vide*, *Mensualité*, *Fin*, *Restants*, *15 paiements*, *Corriger le reste à payer*, *Reste à payer affiché par ta banque*, *Au rythme actuel, le prêt finirait en mai 2028.*, *Modifier la mensualité*, *Paiements*, *Remboursé*, *Archiver le prêt*, *212,40 € à mettre dans la poche Épargne générale*, *Créé par la clôture de novembre*, *La dépense comptera dans le budget de décembre.*, *Solde dans Pocket*, *Ajustement de −12,40 €*, *Ne compte pas dans le budget.*, *C'est le même solde*, *Vérifié le 10 déc.*, *Compte archivé*, *Modifier*.
