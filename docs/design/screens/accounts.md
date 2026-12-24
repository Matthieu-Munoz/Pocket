# Accounts (Comptes)

[Composition rules](../12-composition.md) · [Its parts](../components/pocket-objects.md) · [Working prototype](../prototypes/README.md#comptes) · [Motion decisions](../motion/coverage.md#interaction-accounts.line.read-a-day) · `pnpm motion:find accounts`

**Where is my money, where is it going, and what do I still owe?** The blue pocket holds everyday money: the current account, its past month, and where it will be at the end of this one. Under it, savings in pots that fill, then loans as bars. Each has one total. The rest is one press away.

Balances are **loose** ([spec, principle 7](../../spec/01-vision.md)): Pocket works them out from the starting balance and every operation, and you correct them when the bank disagrees.

The example data is listed in [README.md](README.md#example-data). Locked by the owner on 16 December 2026 ([spec](../../superpowers/specs/2026-12-16-comptes-redesign-design.md), with every decision and its reason).

| Screen                                    | Android                                         | Web                      |
| ----------------------------------------- | ----------------------------------------------- | ------------------------ |
| Comptes                                   | `/(tabs)/accounts`                              | `/accounts`              |
| Account                                   | `/accounts/[id]`                                | `/accounts#account=<id>` |
| Pot                                       | `/pots/[id]`                                    | `/accounts#pot=<id>`     |
| A loan, open in its place                 | `/accounts?loan=[id]` (new), from `/loans/[id]` | `/accounts#loan=<id>`    |
| Archived accounts                         | `/accounts/archived`                            | dialog                   |
| New or edit account, pot, loan            | `/accounts/new?type=…`, `/pots/new`, `…/edit`   | dialog                   |
| Correct a balance, transfer, sort savings | sheet                                           | dialog                   |

## Entry points

- The dock's _Comptes_ tab, the sidebar or rail _Comptes_, with their badge when a transfer waits.
- A transfer slip on Home, a pot-paid expense's detail → Comptes with **that transfer's slip in front**. A link whose transfer is done opens the top of the page.
- An account sheet, a level card or a pot on Home → its page here.
- The weekly check-in's balance step → _Solde à ta banque_ for the main account.
- The close's _Mettre dans une poche_ and _Couvrir avec une poche_ make transfers that wait here.
- À venir's loan milestone → that loan, open.
- Setup's accounts and pots steps use the same forms.

## Phone layout

390 wide, Android and web compact. On wider Android displays the list keeps one column of at most 540 dp, aligned with the detail pages.

```
┌──────────────────────────────────────────┐
│  Comptes                   ( + Ajouter ▾)│ header 66: title, then Soldes au 10 déc.
│  Soldes au 10 déc.                       │ no month: balances aren't monthly
│  ╭────────────────────────────────────╮  │
│  │ Reprendre 180 €       ( C’est fait)│  │ Home's slips: transfers to confirm,
│  │ de la poche Voyage                 │  │ and the early warning
│ ╭┴────────────────────────────────────┴╮ │
│ │ Compte courant                     › │ │ opens the account
│ │ 1 482,35 €                           │ │
│ │ ▔▔╲▁▁▁▁╱▔▔▔╲▁▁●· · ·                 │ │ solid until today, dotted to come
│ │                  · · · ·  1 253,60 € │ │ where it ends
│ │ 10 nov.    ▓aujourd’hui▓    4 janv.  │ │
│ │ ▯ Titres-resto          143,50 €   › │ │ the other everyday accounts
│ │ ▯ Espèces                40,00 €   › │ │
│ │           1 665,85 € en tout         │ │ only with more than one account
│  ╲                                    ╱  │
│    ╲________________________________╱    │
│  Épargne  Livret A           6 200 €   › │ one savings account: named, pressable
│   ╭────╮      ╭────╮      ╭────╮         │
│   │▒▒▒▒│      │████│      │    │         │ filled to the goal
│   ╰████╯      ╰████╯      ╰▄▄▄▄╯         │
│   Voyage      Épargne     Assurance auto │
│   1 800 €     4 080 €     116,68 €       │
│  sur 3 000 € +100 € par mois  sur 350 €  │
│  203,32 € sans poche        ( Répartir ) │
│  Prêts                         4 475 €   │
│  ▐█ Prêt auto █████████████╱░ mars 2028▌ │ filled with what is repaid
│  ▐█ Prêt étudiant ███████╱░░░ déc. 2027▌ │
│  Comptes archivés                        │ only if any
│  ( ▢  ▢  ▢  Comptes )              ⌣+    │
└──────────────────────────────────────────┘
```

## Wide layout (web)

- **From 1 200:** two columns, the list (420 at most) and the open detail, 64 apart. The detail starts on the pocket's account, so nothing moves when you choose another. The chosen row, heading or pot is marked as current. The detail stays in view while the list scrolls. The address stays `/accounts` until you choose something.
- **From 600 to 1 199:** the phone's single column, 540 at most; a detail is a page.
- Sheets are dialogs, 430 wide. Reading and tab order are the phone's, then the detail.

## Parts

| Part              | Component                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header            | [Top app bars](../components/system-components.md#top-app-bars), with _Ajouter_ (_Un compte_, _Une poche_, _Un prêt_)                                                              |
| What waits        | [Slip](../components/pocket-objects.md#slip)                                                                                                                                       |
| The pocket        | [Pocket with one page](../components/pocket-objects.md#a-pocket-with-one-page), [Account line](../components/pocket-objects.md#account-line)                                       |
| _Épargne_         | [Section heading with a total](../components/pocket-objects.md#section-heading-with-a-total), [Filled pocket](../components/pocket-objects.md#filled-pocket)                       |
| _Prêts_           | The same heading, [Repaid bar](../components/pocket-objects.md#repaid-bar)                                                                                                         |
| An account or pot | [Detail page](../components/pocket-objects.md#detail-page), [Dated rows](../components/pocket-objects.md#dated-rows), [Later level](../components/pocket-objects.md#later-level)   |
| Sheets            | [Sheet rows](../components/pocket-objects.md#sheet-rows), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs) |

## What waits

Only what concerns the accounts. The other slips stay on Home.

| Slip                | Title                       | Detail                 | Button       | Pressing its text                                                                                    |
| ------------------- | --------------------------- | ---------------------- | ------------ | ---------------------------------------------------------------------------------------------------- |
| Planned today       | _Compte courant trop juste_ | _dès aujourd’hui_      | _Virer_      | The account                                                                                          |
| Going below zero    | _Compte courant trop juste_ | _à partir du 12 déc._  | _Virer_      | The account                                                                                          |
| Already below zero  | _Compte courant sous zéro_  | _32,10 € de découvert_ | _Virer_      | The account                                                                                          |
| Transfer from a pot | _Reprendre 180 €_           | _de la poche Voyage_   | _C’est fait_ | Its sheet: where from, where to, why, since when; _C’est fait_, _Autre montant_ (Android), _Ignorer_ |
| Transfer to a pot   | _Mettre 126,40 €_           | _dans la poche Voyage_ | _C’est fait_ | The same                                                                                             |

- **Order:** the warnings (main account first), then transfers, oldest first. Three slips, then _et 2 autres_, which opens _À faire_.
- _Autre montant_, as on [Home](home.md): another sum was moved. It corrects the amount to make, then _C’est fait_ records it.
- _C’est fait_ records the transfer, dated today. The snackbar says where the money is now, with _Annuler_.
- _Ignorer_ drops a transfer that won't be made and says what that changes: [Ignoring a pending transfer](../patterns.md#ignoring-a-pending-transfer).
- The warning watches the main account and every current account, until the end of each one's own month. With nothing to take from, its button is _Voir_.
- The badge counts transfers to confirm, not warnings.

### The proposed transfer

_Virer_ opens _Virement_ filled in: the deepest shortfall rounded up to 50 €, taken from the first place that covers it. In order: pots without a goal, savings in no pot, pots with a goal, pots that set a bill aside, another current account that stays above zero. Under the amount, _Compte courant au 4 janvier : 120 €_ and _Fais-le à ta banque, puis note-le ici._ If no place covers it: the largest, and _Il manquera encore 80 €_.

## The pocket

- **One account leads**: the main one when it is everyday money, else the first everyday account. Its name and balance open its page. Only the line reads a day.
- **The line** runs from 30 days ago (or the account's first day) to the end of the account's own month. [Account line](../components/pocket-objects.md#account-line) says how it is drawn and read.
- **Today** has a real point, then a planned one when something lands today or the account’s month ends today. A negative second point with a nonnegative real balance warns _dès aujourd’hui_.
- **The others** are plain rows: icon, name, balance. Every amount with its cents, so they line up.
- **_1 665,85 € en tout_** adds every everyday account. It is absent with one account.
- A main account that is a savings account stays in _Épargne_. No everyday account: the pocket holds _Ajouter un compte_.

## Épargne

- **One savings account:** the heading names it, carries its balance and opens it. **Several:** the heading carries the sum; each account is a row, followed by its own pots and its own loose money.
- **Pots** in rows of three, all of them, in the plan's order: name on two lines at most, amount, then one fact: _sur 3 000 €_, _objectif atteint_, or _+100 € par mois_ without a goal (_sans objectif_ when nothing goes in).
- **Loose money:** _203,32 € sans poche_ and _Répartir_, only with at least one pot and something to place. Pots that hold more than the account: _Les poches dépassent le solde de 20 €._
- **No pot:** one dashed pocket, _Créer une poche_, _Mets de côté, projet par projet._

### Répartir

_Ranger dans une poche_: an amount, filled with everything loose, then the account's pots. Pressing one puts the amount there. _Rien à faire à ta banque_: it is the same account. Above what is loose: _Il n’y a que 203,32 € à ranger_, and no pot can be pressed.

## Prêts

- The heading carries what is left to pay, all rows under it included.
- The bar is filled with what is repaid and ends with its last month. No start date known: an outline, no level.
- **Open, in place, one at a time:** _Il reste 3 240 € à rembourser_; _Et si tu payais chaque mois_ with _216 €_, _266 €_, _316 €_; _Fini en mars 2028_, or for a try _Fini vers déc. 2027, 3 mois plus tôt_ and _Calcul sans les intérêts_; then _Corriger le reste_, _Paiements_ and [the menu](#menus). A try that changes the payment offers _Garder 266 €_ under its result (owner, 23 December 2026): it changes the loan’s line, with _Annuler_ in the snackbar.
- A plan line that stops on another month by more than one: _Dans ton plan, il s’arrête en mai 2028._
- Made without its payment: _Ajouter la mensualité_ in the menu opens the form, where _Mensualité_, _Prélevé le_ and _Jusqu’à_ show again.
- One payment left, or no monthly payment: no try. Paid off: full, _remboursé_, archived at the next close.
- **A purchase paid in several times** is the same bar. Open: what is left, _2 paiements sur 4_, _Voir la ligne_, _Paiements_.

## An account's page

```
│  ←  Compte courant                  ⋮    │ the menu, below
│  1 482,35 €                              │ press: Solde à ta banque
│  vérifié le 29 nov.                      │ nothing if never checked
│  ( Corriger le solde )  Virement         │
│  D’ici au 4 janvier          1 253,60 €  │ pencil; ends where the pocket's line ends
│  aujourd’hui  Électricité        −68 €   │
│  12 déc.      Téléphone       −15,99 €   │
│  …            Dépenses du plan   …       │ what has no day, last
│  Passé                                   │
│  aujourd’hui  Prêt auto         −216 €   │ opens the operation
│  …                                       │
│  Voir tout                               │ Activité on this account, past ten rows
```

- A savings account lists _Dans ce compte_ first: its pots and _Sans poche_, which add up to the balance. Nothing to come: no _D’ici au…_.
- _D’ici au…_ adds up: today's balance and its rows make the planned one, to the cent. A row opens its line in Plan (owner, 23 December 2026, replacing the 16 December refusal).
- **_Visible à l’accueil_** puts the account right after the main one on [Home](home.md#accounts-in-the-pocket). The main account has no such item. When Home has neither a row nor a card left for it: _L’accueil est plein : retire un compte d’abord_.
- A negative balance is written with its minus, in ink.

### Solde à ta banque

Opens with Pocket's figure. Type the bank's, or press _C’est le bon_.

- Same figure: _Le même que dans Pocket_, _C’est le bon_. Nothing is added; the account is _vérifié aujourd’hui_.
- Another: _Ajustement de −12,40 €, hors budget_, _Corriger le solde_. An adjustment dated today, never spending or income ([Transaction](../../spec/02-concepts.md#transaction)), and the same date of check. On a savings account with pots, the gap goes to what has no pot.
- A loan: _Reste à payer affiché par ta banque_.

## A pot's page

```
│  ←  Voyage                          ⋮    │ the menu, below
│  ╭────────╮   1 800 €                    │
│  │▒▒▒▒▒▒▒▒│   sur 3 000 €                │ paler: where it will be in June
│  ╰████████╯   dont 180 € à reprendre     │
│  Chaque mois          (−)  200 €  (+)    │
│  2 820 € en juin         Viser 3 000 €   │ what that makes
│  ( Payer avec cette poche )              │
│  Passé                                   │
```

- While the amount is being changed, _Payer avec cette poche_ gives way to _30 € de moins à dépenser par mois, dès janvier_, _Garder 230 €_ and _Annuler_.
- Pressing _200 €_ opens the keypad: an exact amount, the same sentence and the same _Garder_. Holding − or + goes on by tens until the finger lifts.
- The stepper needs exactly one monthly savings line. None: _Mettre de côté_ opens the plan's form, filled in. Several, or another rhythm: one row per line, each opening its editor.
- Goal reached: _Objectif atteint_, full, with its lid; the amount can still change. Goal month passed: _Il manquait 300 € en juin_ or _Objectif de juin dépassé de 120 €_. No goal month: the result is read six months ahead.
- A pot that sets a bill aside names the bill when it has another name: _pour Assurance auto, 350 € en juillet_.
- Empty: _Payer avec cette poche_ is disabled with _La poche est vide_.

## Menus

An account, a pot and a loan have one menu each, the same everywhere: ⋮ on its page (in a loan’s open bar), a hold on Android, a right click on the web, and _Plus d’actions_ in TalkBack. Both apps read it from `@pocket/shared` (`ui/comptes/menu.ts`): the items, their order, their words, and why one can’t be used now.

| Object  | Items                                                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account | _Corriger le solde_, _Virement_, _Mettre de l’argent_, _Reprendre de l’argent_, _Créer une poche_ (savings); _Ajouter une dépense_, _Ajouter un revenu_; _Visible à l’accueil_, _Copier le solde_, _Modifier_, _Monter_, _Descendre_, _Archiver_, _Supprimer_ |
| Pot     | _Virement_, _Mettre de l’argent_, _Reprendre de l’argent_, _Payer avec cette poche_, _Voir le virement à faire_; _Modifier la ligne_, _Les mois à venir_; _Copier le solde_, _Modifier_, _Monter_, _Descendre_, _Archiver_, _Supprimer_                       |
| Loan    | _Corriger le reste_, _Paiements_; _Les mois à venir_, _Modifier la mensualité_ or _Ajouter la mensualité_, _Modifier_, _Monter_, _Descendre_, _Supprimer_                                                                                                     |

- _Mettre de l’argent_ and _Reprendre de l’argent_ open the transfer filled in, each its way round. _Virement_ leaves from an account, or goes to it when it has nothing to send. On a pot it puts money in (owner, 24 December).
- In the transfer, choosing for _De_ or _Vers_ the place the other one holds turns the transfer round. So does _Inverser le sens_ (`swap_vert`), the button beside the two fields; the amount stays.
- _Monter_ and _Descendre_ move it among the rows of its own section, and are absent at its ends. The leading account doesn’t move.
- _Supprimer_ is for a mistake: an account with no operation (it asks first), an empty pot (at once), each with _Annuler_. When it can’t, it stays in the menu, disabled, with why under it. A loan that was used is archived, as before.
- _Copier le solde_ copies _1482,35_.
- _Ajouter une dépense_ and _Ajouter un revenu_ open Add on this account.

## Account form

New or edit: full screen on Android, a dialog on the web. _Nom_, _Type_ (edit only, not a loan; refused with its reason on a savings account that has pots), the balance today (new only: later _Corriger le solde_ writes it), _Début du mois_, _Compte par défaut_; a loan has its payment fields instead of the last two.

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
- Saved, the form says so: _Compte ajouté_, _Poche ajoutée_, _Prêt ajouté_ or _Compte modifié_, with _Annuler_ (except after a new _Début du mois_). Nothing changed: nothing said.

## Data

| Figure                | Formula                                                                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Account balance       | Starting balance + Σ its operations and adjustments ([Account](../../spec/02-concepts.md#account))                                |
| Balance on a past day | The same sum, up to the end of that day                                                                                           |
| Planned balance       | Today's balance + everything still to come on the account until its month's end: Home's account path, the same figure to the cent |
| Everyday total        | Σ current, meal voucher and cash accounts                                                                                         |
| _Épargne_             | Σ savings accounts. Each is its pots + what has no pot                                                                            |
| Pot balance           | Transfers in − transfers out. An amount owed back stays in it until _C’est fait_ ([Pot](../../spec/02-concepts.md#pot))           |
| A pot later           | Balance − owed back + the monthly amount × the payments until the goal month                                                      |
| _Viser_               | (Goal − (balance − owed back)) ÷ the payments left, rounded up to the euro                                                        |
| Loan left             | Starting remaining − Σ payments + adjustments. No interest                                                                        |
| Loan level            | 1 − left ÷ (number of payments × the payment)                                                                                     |
| _Prêts_               | Σ what is left on the rows shown, split purchases included                                                                        |
| Example               | 1 482,35 + 143,50 + 40 = 1 665,85 €; Livret A 6 200 = 1 800 + 4 080 + 116,68 + 203,32; 3 240 + 1 235 = 4 475 €                    |

## States

| State                         | What shows                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nothing waiting**           | No slip, no message                                                                                                                                                                                                                                                                                                              |
| **Going below zero**          | The warning in front, a zero line on the drawing. No red                                                                                                                                                                                                                                                                         |
| **Just started**              | One account: no total, no past on its line; _Créer une poche_; no _Prêts_                                                                                                                                                                                                                                                        |
| **Loading**                   | The pocket with its blocks, three pots, two bars, still                                                                                                                                                                                                                                                                          |
| **Store didn't open**         | [Whole screen failed](../patterns.md#errors), _Réessayer_                                                                                                                                                                                                                                                                        |
| **Offline**                   | Everything works and is sent later. _Soldes au 10 déc. · hors ligne_                                                                                                                                                                                                                                                             |
| **A save failed**             | Nothing moved; the sheet, the slip or the stepper keeps its value, with the error and _Réessayer_                                                                                                                                                                                                                                |
| **Changed on another device** | The page follows; an amount being edited is kept. Gone: back to the list, _Ce compte n’existe plus_                                                                                                                                                                                                                              |
| **Archived**                  | Off the page. _Comptes archivés_ lists accounts and pots, read only, with _Désarchiver_. They can't be picked in Add. A pot of an archived account brings the account back with it; on the web the list then closes, so _Annuler_ can be pressed. An archived account's or pot's address opens this list; a loan's opens its bar |
| **Large text**                | Pots in two columns, then one; amounts under names; the drawing keeps its height, its labels stack. Checked at 200 %                                                                                                                                                                                                             |
| **High contrast**             | Planned as strong as past, still dotted; the marker has an ink ring                                                                                                                                                                                                                                                              |

## Interactions

| Target                        | Gesture                                 | Result                                                                |
| ----------------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| The account's name or balance | Press                                   | Its page                                                              |
| The line                      | Drag; mouse over                        | Reads the day under the finger; back to today on release or leave     |
| The line                      | Tap                                     | Keeps that day until a press elsewhere, the same day again, or Escape |
| The line                      | ← →, Page, Home, End; TalkBack up, down | One day; a week; the ends                                             |
| Account row, heading, pot     | Press                                   | Its page, or the detail on a wide screen                              |
| Loan                          | Press                                   | Opens in place and closes the other one                               |
| Slip                          | Its button; its text; a slip behind     | Acts; its detail; comes forward                                       |
| − and +                       | Press; hold                             | The next tens, once or on and on; nothing saved until _Garder_        |
| The pot's monthly amount      | Press                                   | The keypad                                                            |
| The balance, on its page      | Press                                   | _Solde à ta banque_                                                   |
| A planned row                 | Press                                   | Its line in Plan, or the transfer to make                             |
| A past row                    | Press                                   | The operation                                                         |
| A past row                    | Swipe; `Delete` (web)                   | Deletes it, with _Annuler_                                            |
| A past row                    | Hold; right click (web)                 | The operation’s menu                                                  |
| A transfer's purchase         | Press, in its sheet                     | The operation                                                         |
| Account, pot, loan            | Long press; right click (web)           | Its [menu](#menus)                                                    |
| An archived account or pot    | Press                                   | Its operations                                                        |
| The page (Android)            | Pull down                               | Syncs                                                                 |

## Motion

| What moves                            | Interaction                                              | Status                            |
| ------------------------------------- | -------------------------------------------------------- | --------------------------------- |
| The marker, reading a day             | `accounts.line.read-a-day`                               | Approved, 16 December             |
| The paler level, changing the amount  | `accounts.pot.change-the-monthly-amount`                 | Approved, 16 December             |
| A confirmed transfer                  | `accounts.ink.cest-fait`, as `home.slips.put-away`       | Approved for Comptes, 16 December |
| A loan                                | `accounts.loan.open-in-place`, as `home.lines.open`      | Approved for Comptes, 16 December |
| An account or a pot opening           | `accounts.detail.open-an-account-savings-pocket-or-loan` | Approved                          |
| A slip brought forward, a pot pressed | `home.slips.bring-forward`, `home.objects.press`         | Approved, 16 December 2026        |
| A balance, after a correction         | `home.balance.local`                                     | Approved                          |

With reduced motion every change is immediate. Haptics: `CONFIRM` on _C’est fait_, _Garder_ and a saved sheet; none while reading the line.

## Accessibility

- Headings: _Comptes_ (the page's), _À faire, 2_ (hidden text), the leading account's name, _Épargne_, _Prêts_.
- Reading order: header, slips (the front one first), the account, its line, the other accounts, the total, _Épargne_, pots, loose money, _Prêts_, archived, dock.
- The account: _Compte courant, 1 482 euros 35. Ouvrir le compte_. A row: _Titres-resto, 143 euros 50_.
- The line is a slider, _Compte courant, jour par jour_. Its value: _Aujourd’hui, 1 482 euros 35_; _Samedi 5 décembre, 2 103 euros 40. Salaire, plus 2 400 euros_; _Mardi 15 décembre, prévu 1 290 euros_.
- A pot: _Poche Voyage, 1 800 euros sur 3 000 euros_. An amount in a pot's drawing is always in its name.
- A loan: _Prêt auto, reste 3 240 euros à payer, fini en mars 2028_, expanded or collapsed. The try's result is a polite live region, like the pot's.
- A slip's button names its object: _C’est fait, 180 euros repris de la poche Voyage_; _Virer vers Compte courant_.
- TalkBack: a transfer slip has _Ignorer_ as an action.

## Copy

All strings are in [09-content.md](../09-content.md#comptes) and come from `@pocket/shared` for both apps.
