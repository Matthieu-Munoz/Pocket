# Accounts (Comptes)

[Motion decisions](../motion/coverage.md#interaction-accounts.star.toggle) · [Play the reference](../motion-library.html#interaction-accounts.star.toggle) · `pnpm motion:find accounts`

**Answers:** where is my money, roughly, and what do I still owe?

Accounts, pots and loans on one page, plus their detail screens, balance correction, transfers and pending transfers. Balances here are **loose** (spec principle 7): Pocket computes them from the starting balance and every operation, and the owner corrects them when the bank disagrees.

Routes:

| Screen                        | Android                                            | Web                            |
| ----------------------------- | -------------------------------------------------- | ------------------------------ |
| Accounts page                 | `/(tabs)/accounts`                                 | `/accounts`                    |
| Account detail                | `/accounts/[id]`                                   | `/accounts/[id]` (detail pane) |
| Pot detail                    | `/pots/[id]`                                       | `/accounts/pots/[id]`          |
| Loan detail                   | `/loans/[id]`                                      | `/accounts/loans/[id]`         |
| New / edit account, pot, loan | `/accounts/new?type=…`, `/pots/new`, `…/edit`      | dialog                         |
| Correct balance               | sheet over the detail                              | dialog                         |
| Transfer                      | Add in _Virement_ mode ([add.md](add.md#virement)) | Add dialog                     |

## Entry points

- The dock's _Comptes_ tab (Android, web compact), sidebar or rail _Comptes_ (web).
- The dock's badge, and a transfer slip's detail on Home → this page, scrolled to _Virements à faire_.
- Weekly check-in balance step → Correct balance for the main account.
- Month close _Mettre dans une poche_ / _Couvrir avec une poche_ creates pending transfers listed here.
- Transaction detail of a pot-paid expense → its pending transfer.
- Setup steps 2 and 3 (accounts, pots) use the same forms.

## Android layout

```
┌──────────────────────────────────────────┐
│  Comptes                          ⋮      │ header 66dp: title (headlineSmall, no swipe)
│  Soldes au 10 déc.                       │ and its subtitle; no month capsule, since
│                                          │ balances aren't monthly; ⋮ Comptes archivés
│  Virements à faire                    1  │ titleMedium + count, only if any
│  ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  │ Pending transfer row: dashed outline,
│  ┊ (⌓) → (⊟)                    180 € ┊  │ source → destination, amount.title pencil
│  ┊ Poche Voyage vers Compte courant   ┊  │ the direction is the title
│  ┊ Pour Billets de train, payé avec   ┊  │ why · since when, bodySmall
│  ┊ la poche · depuis le 1er déc.      ┊  │
│  ┊        Ignorer  [ ✓ C’est fait ]   ┊  │ text button + tonal button
│  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘  │
│                                          │
│  Comptes                                 │
│  (⊟) Compte courant          1 482,35 €  │ Account row, amount.title
│      par défaut                          │ meta: type, par défaut (no badge); the type
│                                          │ left out when it repeats the name (S8)
│  (⊟) Livret A                6 200,00 €  │
│      Compte épargne, 3 poches            │
│      ⌓ Voyage                1 800,00 €  │ Pot row, nested: indented to the account
│        ▓▓▓▓▓▓▓▓▓▓▓▓▒▒░░░░░░░░░░░         │ name's edge, amount.body like the accounts;
│        1 800,00 € sur 3 000 € (objectif  │ fill to 1 620, ▒ 180 owed back, track 3 000
│        juin)                             │ target line, bodySmall
│        200 € par mois, à ce rythme       │ projection line, bodySmall, pencil
│        2 820 € en juin                   │
│        ◌ 180 € à reprendre               │ pending line: plain text, no chevron
│      ⌓ Épargne générale      4 080,00 €  │ no target: no bar
│        100 € par mois                    │
│      ⌓ Provision assurance     116,68 €  │ set-aside; lines wrap, money never
│        auto                              │ ellipsized
│        ▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░         │
│        116,68 € sur 350 € (objectif      │
│        juillet)                          │
│        29,17 € par mois                  │
│        Non attribué            203,32 €  │ ink, no avatar: the parts add up to 6 200
│  (⊟) Carte titres-restaurant   143,50 €  │ name = type: no meta line (S8)
│  (⊟) Espèces                    40,00 €  │
│  Ajouter un compte                       │ quiet text button (onSurfaceVariant)
│  Créer une poche                         │ quiet text button
│                                          │
│  Prêts                                   │
│  (⊟) Prêt auto            Reste à payer  │ Loan row
│      216 € par mois          3 240,00 €  │ meta: the monthly payment
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░    │ payments made ÷ total
│      Encore 15 paiements, jusqu’en mars  │ what's left, as Reste à payer (A4)
│      2028                                │
│  (⊟) Prêt étudiant        Reste à payer  │
│      95 € par mois           1 235,00 €  │
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░    │
│      Encore 13 paiements, jusqu’en       │
│      décembre 2027                       │
│  Ajouter un prêt                         │
│ ╭─────────────────────────────╮ ▔▔▔▔▔▔   │ navigation dock, Comptes selected; the
│ │  ⌂    ▤     ✎   (▣ Comptes) │ │ +  │   │ Add button adds an expense, as on every
│ ╰─────────────────────────────╯ ╲__╱     │ tab
└──────────────────────────────────────────┘
```

- Order: _Virements à faire_ first (only when there are any: they're actions waiting), then _Comptes_, _Prêts_.
- **Pots are nested under the account that holds them** (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), A1), as in the account detail's _Dans ce compte_: indented to the account name's edge, in the account's order of pots, and closed by _Non attribué_ (ink, no avatar) when the account holds money outside its pots. The account's balance is the total and the nested rows are its parts, so they visibly add up: Livret A 6 200,00 € = 1 800,00 + 4 080,00 + 116,68 + 203,32. A savings account with no pot has no nested rows.
- **The account outweighs its pots:** an account row's balance is `amount.title`, its nested pots' and _Non attribué_'s `amount.body`, all ink on the same amount column, so the total reads heavier than its parts, as the web already draws it (_Phase 7, decided 15 December on the owner's delegation_, audit question 12). Loans keep `amount.body`. A pot row keeps its target bar, target line, projection line and _à reprendre_ line under its name, one step smaller (`bodySmall`), with the pot's own avatar (its icon on its group fill, the same as in setup step 3).
- **The meta doesn't repeat the name** (_Phase 7, decided 15 December on the owner's delegation_, audit S8): when an account's name is its type's name (_Espèces_, _Carte titres-restaurant_, _Compte courant_), the meta shows only what's new: _par défaut_, or no meta line at all. The spoken label keeps the type.
- **Pots holding more than the account** (_Phase 7, decided 15 December on the owner's delegation_, audit item 14): when the pots add up to more than the account's balance, _Non attribué_ shows no negative figure; the row becomes the sentence _Les poches dépassent le solde de 20 €._ (`bodyMedium`, ink, no amount on the amount column; the figure is the excess, unsigned).
- **Loans count what's left** (_Phase 7, decided 15 December on the owner's delegation_, audit A4): the count line under the bar reads _Encore 15 paiements, jusqu’en mars 2028_ (48 − 33 made), the same framing as _Reste à payer_ and the detail's _Restants_. The bar still fills with the payments made. With the start month unknown, the bar is hidden and the line reads the same.
- Account rows, pot rows and loan rows are list rows on the page (no containers). On Comptes a pot is a part of its account, so it's a row, not a [Pot tile](../components/pocket-components.md#pot-tile); the tile stays where a pot is chosen on its own (the month close's pot choice), and the pot detail keeps its balance as the one big figure.
- No grand total across accounts: net worth is _Later_ (spec), and adding a loan to a balance would be misleading.
- Loan remaining is a real balance, so it's ink with cents (`3 240,00 €`), like every real amount. The monthly payment beside it is planned, so it's pencil without zero cents (`216 € par mois`).
- The Add button beside the dock adds an expense here too, as on every tab (D38, [bars spec](../../superpowers/specs/2026-12-09-bars-design.md), B3); transfers start from an account's detail.
- Offline, the subtitle reads _Soldes au 10 déc. · hors ligne_ ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#header-comptes)).

## The star

A pocket with a star, on each account's row (before its menu and balance) and in the account's page header. It puts the account first on Home: in one of the pocket's three account rows, and among its cards ([home.md](home.md#accounts-in-the-pocket)).

- **On:** the pocket in `primary`, its bar and star in `pocket.heroSwipe`. **Off:** its outline and star in `onSurfaceVariant`. The shape changes too, so color isn't the only sign.
- The main account's is always on. On the web it is `aria-disabled` and its tooltip says _[compte] est toujours à l’accueil_; on Android a press says it in a snackbar.
- A loan and an archived account have none. An archived account keeps its star for when it comes back.
- When the main account changes, the former one stays on Home only if it has a star of its own.
- Android: TalkBack has it as an action of the row. Web: at 200 % on a phone it is on the account's page only.

## Account detail

```
┌──────────────────────────────────────────┐
│  ←  Livret A                       ⋮     │ overflow: Modifier, Archiver
│                                          │
│      6 200,00 €                          │ amount.display, ink
│      Compte épargne                      │
│                                          │
│  [ Corriger le solde ]  Virement         │ tonal + text buttons
│                                          │
│  Dans ce compte                          │ savings accounts only
│  ⌓ Voyage                    1 800,00 €  │
│      dont 180 € à reprendre              │ pencil: owed back, still in the pot
│  ⌓ Épargne générale          4 080,00 €  │
│  ⌓ Provision assurance auto    116,68 €  │
│    Non attribué                203,32 €  │ ink, no avatar
│                                          │
│  Historique                              │
│  Lundi 7 décembre                        │ day headers
│  (⇄) Virement depuis Compte   +126,40 €  │ signed both ways
│      courant, reste de novembre          │
│  Samedi 5 décembre                       │
│  (⇄) Virement depuis Compte   +200,00 €  │
│      courant, Épargne Voyage             │
│  (⇄) Virement depuis Compte   +100,00 €  │
│      courant, Épargne générale           │
│  Dimanche 15 novembre                    │
│  (⊿) Ajustement de solde        +3,12 €  │ adjustment, signed
│  ...                                     │
└──────────────────────────────────────────┘
```

A pending transfer is not in the history until it's confirmed with _C’est fait_; until then the money is still in the pot at the bank, so it shows as _dont 180 € à reprendre_ under the pot and in _Virements à faire_.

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
│      dont 180 € à reprendre              │ pencil; its card is in the list only
│      sur 3 000 € (objectif juin)         │ pencil
│   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▒▒░░░░░░░░░░░░░      │ Line progress geometry; ▒ owed back
│                                          │
│   200 € par mois, à ce rythme            │ projection line, bodyMedium, pencil
│   2 820 € en juin                        │
│   Pour juin, il faudrait 230 € par mois  │ fact, no judgement
│   Changer l’épargne                      │ text button
│                                          │
│  [ Payer avec cette poche ]  Virement    │ tonal + text buttons → Add
│                                          │
│  Alimentée par                           │
│  (◎) Épargne Voyage   200 € par mois     │ savings line, pencil; tap → editor
│      Tous les mois, versé le 5           │
│                                          │
│  Historique                              │
│  ...                                     │
└──────────────────────────────────────────┘
```

- Projection line, as on the [Pot tile](../components/pocket-components.md#pot-tile): _200 € par mois, à ce rythme 2 820 € en juin_ (1 800 − 180 owed back + 6 × 200). When that falls short of the target, the detail adds the fact _Pour juin, il faudrait 230 € par mois_ ((3 000 − 1 620) ÷ 6 months left, rounded up to the euro) with text button _Changer l’épargne_ (opens the savings line editor). If the target date passed: _Objectif de juin dépassé de 120 €_ or _Il manquait 300 € en juin_. It describes, it doesn't judge: no _En bonne voie_, no color.
- Pot with no target: no bar, no _il faudrait_ sentence.
- Set-aside pot: target is the bill (_sur 350 € (objectif juillet)_: a pot's target reads _objectif_ everywhere, setup included, and _prélevé_ stays for bills; _Phase 7, decided 15 December on the owner's delegation_, audit question 6), and _Alimentée par_ lists the savings line; a second section _Sert à payer_ lists the bill line _Assurance auto, 350 € en juillet_.
- _Payer avec cette poche_ opens Add with _Payé avec la poche Voyage_ on.

## Loan detail

```
│  ←  Prêt auto                       ⋮    │
│                                          │
│      3 240,00 €                          │ amount.display, ink
│      Reste à payer                       │
│                                          │
│   Mensualité      216 € le 10            │ pencil (planned)
│   Fin             Mars 2028              │
│   Restants        15 paiements           │
│                                          │
│  [ Corriger le reste à payer ]           │
│                                          │
│  Paiements                               │
│  Aujourd’hui                             │
│  (◎) Prêt auto              −216,00 €    │
│      Compte courant, automatique  ↯      │
│  Mardi 10 novembre                       │
│  ...                                     │
```

- Remaining = starting remaining − Σ payments on the loan's bill line + adjustments ([Account](../../spec/02-concepts.md#account)). Pocket doesn't model interest.
- _Restants_ = remaining ÷ monthly payment, rounded up. _Fin_ is the bill line's end month; if the two disagree by more than one month, a sentence says so: _Au rythme actuel, le prêt finirait en mai 2028._ with _Corriger le reste à payer_.
- The bill line is edited from Plan; the overflow offers _Modifier la mensualité_ as a shortcut to the line editor.

## Pending transfers

[Pending transfer row](../components/pocket-components.md#pending-transfer-row), pattern in [Pots and pending transfers](../patterns.md#pots-and-pending-transfers). The section's heading _Virements à faire_ ends with the count (`bodySmall`, `onSurfaceVariant`, a plain number); rows are `space.2` apart. Three kinds:

| Kind            | Created by                           | Title (direction)                                                                                                                   | Why line                                      |
| --------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `potRepay`      | Spending from a pot                  | _Poche Voyage vers Compte courant_ (pot row: _180 € à reprendre de la poche Voyage_; Home's slip: _Reprendre 180 €_)                                | _Pour Billets de train, payé avec la poche_   |
| `leftoverToPot` | Month close _Mettre dans une poche_  | _Compte courant vers Poche Voyage_ (novembre's 126,40 €, done on 7 décembre; Home's slip: _Mettre 126,40 €_, _dans la poche Voyage_) | _Reste de novembre, mis de côté à la clôture_ |
| `coverFromPot`  | Month close _Couvrir avec une poche_ | _Poche Voyage vers Compte courant_                                                                                                  | _Pour couvrir novembre_                       |

Each row shows the source and destination avatars with an arrow, the amount in pencil (`amount.title`), the direction as its title, the why line with its age (_ · depuis le 1er déc._), then _Ignorer_ and _C’est fait_. _C’est fait_ records the transfer (dated today, editable in its detail), removes the row, snackbar _Virement noté_ with _Annuler_. The amount is pencil and the outline dashed until then.

_Ignorer_ (or, on Android, a swipe from the end edge towards the start, revealing `do_not_disturb_on` _Ignorer_ on a neutral `surfaceContainerHigh`) drops a transfer that won't be made: it is the existing delete, with undo. The money stays where it is, and the snackbar says what that means for the kind (_Virement ignoré. Billets de train compte dans décembre._, _Virement ignoré. Les 126,40 € restent sur le compte courant._, _Virement ignoré. La poche Voyage garde ses 150 €._), with _Annuler_. A close's transfer ignored doesn't reopen the month or change its figures ([Ignoring a pending transfer](../patterns.md#ignoring-a-pending-transfer)). The pot's _à reprendre_ and the _Comptes_ badge follow at once.

## Correct balance

A bottom sheet (Android) or dialog (web), from an account's detail, the weekly check-in, or the loan detail (_Corriger le reste à payer_).

```
│  Corriger le solde                       │ headlineSmall
│  Compte courant                          │
│                                          │
│  Solde dans Pocket       1 482,35 €      │ ink
│  Solde affiché par ta banque             │
│  ┌──────────────────────┐                │
│  │ 1 469,95 €           │                │ decimal field, focused
│  └──────────────────────┘                │
│  Ajustement de −12,40 €                  │ live preview, bodyMedium
│  Ne compte pas dans le budget.           │ helper, pencil
│                                          │
│  [          Corriger le solde          ] │ full-width primary button
```

- Android: a [bottom sheet](../components/system-components.md#bottom-sheets) titled with the trigger's label, one full-width primary button and no _Annuler_ (drag, back or the scrim dismiss it). Web medium and up: the same form in a dialog with end-aligned _Annuler_ (text) and the filled _Corriger le solde_.
- Saving creates an adjustment transaction dated today, not counted as spending or income ([Transaction](../../spec/02-concepts.md#transaction)). Snackbar _Solde corrigé : ajustement de −12,40 €_ with _Annuler_.
- Same value as Pocket: the button reads _C’est le même solde_ and saves nothing but a "checked today" note (shown in the detail as _Vérifié le 10 déc._).
- Loans: _Reste à payer affiché par ta banque_.

## Account form

New or edit: full screen on Android, a dialog on the web. _Nom_, the balance today (new only: later _Corriger le solde_ writes it), _Début du mois_, _Compte par défaut_; a loan has its payment fields instead of the last two.

```
│  Début du mois                           │
│  ┌──────────────────────────────────┐    │
│  │ Le 2                           ▾ │    │ select
│  └──────────────────────────────────┘    │
│  Décembre ira du 2 décembre au           │ live sentence, supporting text,
│  1er janvier.                            │ wraps
```

- _Début du mois_ gives the account [its own month](../../spec/02-concepts.md#budget-month): _Comme le budget_ (default), _Le 1er du mois_, _Le 2_ … _Le 31_. Both apps read the choices and the sentence from `@pocket/shared` (`ui/account-month.ts`).
- The sentence names the first month, from the one today is in for the account, whose dates change (_ira_), read from what the save will store: with the month before closed, only this month's end moves (_Décembre ira du 5 décembre au 1er janvier._); back to _Comme le budget_ in Pocket's first month applies at once. When no date changes, it says the month as it is (_Décembre va du 5 décembre au 4 janvier._).
- It is saved after the account's own changes, or after a new account is made, and only when the choice changed. If that second write fails, the form stays open with the choice kept, and _Réessayer_ finishes it. No _Annuler_ afterwards: going back is a change like any other.

## Web layout

Large and up (1200px): list-detail. The list pane shows the same sections as Android, pots nested under their account with _Non attribué_ (the same nested pot row as on Android, its bar, target line, projection and _à reprendre_ included, in the narrow pane too); the detail pane shows the selected account, pot or loan. One row style in both states, with or without a selection.

```
┌────────────┬────────────────────────────────────┬─────────────────────────────────────────┐
│ Sidebar    │ Comptes             [+ Ajouter ▾]  │  Voyage                          ⋮      │
│            │ Virements à faire               1  │  1 800,00 €                             │
│            │ ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  │  dont 180 € à reprendre                 │
│            │ ┊ (⌓) → (⊟)               180 € ┊  │  sur 3 000 € (objectif juin)            │
│            │ ┊ Poche Voyage vers Compte      ┊  │  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▒▒░░░░░░░░░░░░       │
│            │ ┊ courant                       ┊  │  200 € par mois, à ce rythme            │
│            │ ┊ Pour Billets de train, payé   ┊  │  2 820 € en juin                        │
│            │ ┊ avec la poche · depuis le     ┊  │                                         │
│            │ ┊ 1er déc.                      ┊  │                                         │
│            │ ┊ Ignorer  [ ✓ C’est fait ]     ┊  │                                         │
│            │ └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘  │  Pour juin, il faudrait 230 € par mois  │
│            │ Comptes                            │  Changer l’épargne                      │
│            │ Compte courant         1 482,35 €  │                                         │
│            │ Livret A               6 200,00 €  │  [Payer avec cette poche]  Virement     │
│            │▌  Voyage               1 800,00 € ◀│                                         │
│            │▌  ▓▓▓▓▓▓▓▓▓▒░░░░░░░░░             │  Alimentée par                          │
│            │   Épargne générale     4 080,00 €  │  Épargne Voyage   200 € par mois        │
│            │   Provision assurance    116,68 €  │                                         │
│            │   auto                             │  Historique                             │
│            │   Non attribué           203,32 €  │  ...                                    │
│            │ Carte titres-restaurant  143,50 €  │                                         │
│            │ Espèces                   40,00 €  │                                         │
│            │ Prêts                              │                                         │
│            │ Prêt auto              3 240,00 €  │                                         │
│            │ Prêt étudiant          1 235,00 €  │                                         │
└────────────┴────────────────────────────────────┴─────────────────────────────────────────┘
```

- _+ Ajouter_ menu: _Compte_, _Poche_, _Prêt_.
- **One tonal button per detail** (_Corriger le solde_, _Payer avec cette poche_, _Corriger le reste à payer_); _Virement_, _Voir la projection_ and _Changer l’épargne_ are text buttons (audit A5). The lists' own adds (_Ajouter un compte_, _Créer une poche_, _Ajouter un prêt_) are quiet, in `onSurfaceVariant`, as Plan's _Ajouter une ligne_ (X5).
- **A pending transfer's card shows once**, in the list, where it is settled. The pot's detail only says what it still owes back, _dont 180 € à reprendre_ in pencil under the balance (A2).
- An account row ends with its balance. Its `more_vert` comes before it, on hover or focus with a mouse, always on touch; under 600px, where the balance is under the name, it ends the row (X2).
- Below large (expanded, medium, compact): list full width, detail as a page.
- **Compact width (375px)** (_Phase 7, decided 15 December on the owner's delegation_, audit question 7): one column. Each row's balance goes under its name, on its own line, instead of on a trailing amount column, so neither the name nor the figure is squeezed; nested pots keep their indent, their bar and lines below the balance.

## Content hierarchy

On the list, names lead each row and balances are the figures, in ink on one amount column: `amount.title` for accounts, `amount.body` for their pots and for loans (Phase 7, audit question 12). A total looks like a total and its parts are visibly its parts: pots sit nested under their account and end with _Non attribué_, so they add up to the account's balance (owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), A1). In details, the balance is the one big figure (`amount.display`), with the main action right under it. Pending transfers go first because they're the only thing asking for action.

## Components

[Account row](../components/pocket-components.md#account-row) (with its nested pot variant), [Pot tile](../components/pocket-components.md#pot-tile) (its bar and lines, on the nested pot rows), [Loan row](../components/pocket-components.md#loan-row), [Pending transfer row](../components/pocket-components.md#pending-transfer-row), [Line progress](../components/pocket-components.md#line-progress), [Avatars](../components/pocket-components.md#avatars), [Transaction row](../components/pocket-components.md#transaction-row), [Day header](../components/pocket-components.md#day-header), [Money](../components/pocket-components.md#money), [Buttons](../components/pocket-controls.md#buttons), [Lists](../components/system-components.md#lists), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Text fields](../components/pocket-controls.md#text-field-family), [Menus and selects](../components/system-components.md#menus-and-selects), [Snackbars](../components/system-components.md#snackbars), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure          | Formula                                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account balance | starting balance + Σ its transactions and adjustments ([Account](../../spec/02-concepts.md#account))                                                                                                              |
| Savings account | Σ its pots + unassigned, which is what the bank shows                                                                                                                                                             |
| Pot balance     | what is in the pot at the bank: transfers in − transfers out. An amount owed back stays in it until _C’est fait_ and shows as the dashed part of the bar. Never below zero ([Pot](../../spec/02-concepts.md#pot)) |
| Target progress | pot balance ÷ target                                                                                                                                                                                              |
| Projection      | balance − owed back + the savings line × months to the target month; _il faudrait_ = (target − (balance − owed back)) ÷ months left, rounded up to the euro                                                       |
| Loan remaining  | starting remaining − Σ payments + adjustments                                                                                                                                                                     |
| Example         | Livret A 6 200,00 € = 1 800 (Voyage, 180 of it owed back) + 4 080 + 116,68 + 203,32 (non attribué)                                                                                                                |

## States

| State                  | What shows                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**            | Skeleton rows per section.                                                                                                                  |
| **No pots**            | Under the _Comptes_ list: _Pas encore de poche_, _Une poche met de l’argent de côté pour un projet._, text button _Créer une poche_.        |
| **No loans**           | The _Prêts_ section is hidden; _Ajouter un prêt_ moves to the overflow.                                                                     |
| **Only one account**   | Normal; _par défaut_ still in its meta.                                                                                                     |
| **Pot target reached** | Bar full, _Objectif atteint_ in ink. No celebration.                                                                                        |
| **Pot empty**          | `0,00 €`, bar empty; _Payer avec cette poche_ disabled with _La poche est vide_.                                                            |
| **Loan paid off**      | Remaining `0,00 €`, _Remboursé_. No archive button: the loan moves to _Comptes archivés_ by itself after the next month close.              |
| **Archived account**   | Hidden from the list; _Comptes archivés_ in the overflow lists them read-only with _Désarchiver_. Archived accounts can't be picked in Add. |
| **Negative balance**   | Shown in ink with the minus sign (`−32,10 €`). No color. Overdrafts are information.                                                        |
| **Offline (Android)**  | Readable; balances include queued operations; correction and _C’est fait_ are queued like any operation.                                    |
| **Offline (web)**      | As Android: readable from the browser's store; corrections and _C’est fait_ are saved in this browser and sent later.                       |

## Interactions

| Target                | Gesture                  | Result                                                                                                                                                                                                                                                                                                                   |
| --------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Account row           | Tap                      | Account detail.                                                                                                                                                                                                                                                                                                          |
| Pot row               | Tap                      | Pot detail.                                                                                                                                                                                                                                                                                                              |
| Loan row              | Tap                      | Loan detail.                                                                                                                                                                                                                                                                                                             |
| _C’est fait_          | Tap                      | Confirms the pending transfer, `CONFIRM`, row collapses, snackbar _Virement noté_.                                                                                                                                                                                                                                       |
| _Ignorer_             | Tap                      | Ignores the pending transfer (the delete, with the delete's haptic), row collapses, snackbar per kind with _Annuler_ ([Pending transfers](#pending-transfers)).                                                                                                                                                          |
| Pending row (Android) | Swipe end-to-start       | Same as _Ignorer_, with Activity's threshold and haptics; neutral reveal, never red. Not on web.                                                                                                                                                                                                                         |
| Pending row           | Tap (outside the button) | Its detail: amount (editable before confirming), accounts, origin (_Créé par la clôture de novembre_ or the expense it comes from), _Supprimer_ (with undo; for a pot-paid expense, deleting it makes the expense count in the month instead, and the sheet says so: _La dépense comptera dans le budget de décembre._). |
| _Corriger le solde_   | Tap                      | Correct balance sheet.                                                                                                                                                                                                                                                                                                   |
| _Virement_            | Tap                      | Add in _Virement_ mode with _De_ set.                                                                                                                                                                                                                                                                                    |
| Detail overflow       | Tap                      | _Modifier_, _Archiver_ (account: snackbar _Compte archivé_ with _Annuler_), _Supprimer_ (dialog _Supprimer « Livret A » ?_ from 09-content).                                                                                                                                                                             |
| Any row               | Long-press               | Nothing in v1.                                                                                                                                                                                                                                                                                                           |

**Web keyboard:** list is roving focus, `Enter` opens in the detail pane. _Ignorer_ and _C’est fait_ are regular buttons in the tab order.

## Motion

Pending transfer confirmed: dashed outline becomes solid and the row collapses ([Other changes](../06-motion-haptics.md#other-changes)). Ignored: the row fades, then collapses, like a delete with undo. Pot bars animate with the standard spring (no overshoot). Correct balance: the balance figure cross-fades to the new value.

## Accessibility

- Headings: _Comptes_ (h1), then _Virements à faire_, _Comptes_, _Prêts_ (h2). Nested pots are a list inside their account's item, so the nesting is heard: the account row says _3 poches_, and each pot row follows it.
- Account row: _Compte courant, compte par défaut, solde 1482 euros 35._
- Pot row: _Poche Voyage, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre._
- Loan row: _Prêt auto, reste à payer 3240 euros, 216 euros par mois, encore 15 paiements, jusqu’en mars 2028._
- Pending row: _Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre._ _Ignorer_ and _C’est fait_ are their own focus stops and, on Android, custom actions (so the swipe is never needed).
- Pocket-shaped avatars are decorative (`importantForAccessibility="no"`); the label carries the meaning.

## Copy

From [09-content.md](../09-content.md): _Comptes_, _Compte_, _Compte courant_, _Compte épargne_, _Carte titres-restaurant_, _Espèces_, _Prêt_, _Compte par défaut_, _Solde_, _Corriger le solde_, _Solde affiché par ta banque_, _Reste à payer_, _Reste à payer : 3 240 € (fin en mars 2028)_, _Poche_, _Objectif_, _1 800,00 € sur 3 000 € (objectif juin)_, _Provision_, _Payer avec une poche_, _À reprendre_, _180 € à reprendre de la poche Voyage_, _Virement à faire_, _C’est fait_, _Virement noté_, _Solde corrigé : ajustement de −12,40 €_, _Archivé_, _Archiver_, _Désarchiver_, _Pas encore de poche_, _Une poche met de l’argent de côté pour un projet._, _Créer une poche_, _Supprimer « Livret A » ?_ dialog.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Virements à faire_, _Prêts_, _par défaut_, _3 poches_, _Ajouter un compte_, _Ajouter un prêt_, _Comptes archivés_, _100 € par mois_, _216 € par mois_, _Encore 15 paiements, jusqu’en mars 2028_, _Dans ce compte_, _Non attribué_, _Historique_, _Virement depuis Compte courant_, _200 € par mois, à ce rythme 2 820 € en juin_, _dont 180 € à reprendre_, _Pour juin, il faudrait 230 € par mois_, _Changer l’épargne_, _Objectif de juin dépassé de 120 €_, _Il manquait 300 € en juin_, _Objectif atteint_, _Alimentée par_, _Sert à payer_, _Payer avec cette poche_, _La poche est vide_, _Mensualité_, _Fin_, _Restants_, _15 paiements_, _Corriger le reste à payer_, _Reste à payer affiché par ta banque_, _Au rythme actuel, le prêt finirait en mai 2028._, _Modifier la mensualité_, _Paiements_, _Remboursé_, _De la poche Voyage vers le compte courant_, _Du compte courant vers la poche Voyage_, _Depuis le 1er déc._, _Encore 15 paiements, jusqu’en mars 2028_, _Les poches dépassent le solde de 20 €._, _Créé par la clôture de novembre_, _La dépense comptera dans le budget de décembre._, _Solde dans Pocket_, _Ajustement de −12,40 €_, _Ne compte pas dans le budget._, _C’est le même solde_, _Vérifié le 10 déc._, _Compte archivé_, _Modifier_, _Début du mois_, _Comme le budget_, _Décembre ira du 2 décembre au 1er janvier._.
