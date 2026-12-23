# Comptes redesign: design

**Status:** decided. The owner locked the look on 16 December 2026 and delegated the open questions; every one is answered here with its reason.
**Plan:** [2026-12-16-comptes-redesign.md](../plans/2026-12-16-comptes-redesign.md).
**The look:** the [locked prototype](../../design/prototypes/README.md#comptes).
**The rules:** [12-composition.md](../../design/12-composition.md), [pocket-objects.md](../../design/components/pocket-objects.md) (the parts), [accounts.md](../../design/screens/accounts.md) (the screen, its data and its states).
**Built on:** the [Home redesign](2026-12-16-home-redesign-design.md). Comptes uses Home's parts and adds no shape of its own.

## Why

The [critique of 16 December](../../design/prototypes/README.md#comptes) asked one question of the screen: where is my money, and what do I still owe? Today's page can't answer it. Nothing adds up the accounts, the savings or the loans. Every thing has the same shape. An account says what it holds today, never where it is going. Voyage takes six lines and shows 1 800 € twice, and four buttons add something.

## Goals

- The current account, its past month and where it will be at the end of this one, in one glance.
- One total each for everyday money, savings and loans.
- An early warning when an account is going below zero, with the transfer that fixes it.
- A pot's monthly amount is changed where its effect shows.
- The additions to the design language are written so the next screens can use them.

**Not goals:** a net worth, interest on loans, bank connections, redesigning Add, Activité or Plan.

**It fails if** a figure on Comptes differs by a cent from the same figure on Home, À venir or Activité; or if a sentence has to explain the page.

## Fixed by the owner

- The header, the dock and the sidebar stay as deployed. A header that sticks keeps the page's colour.
- The pocket: no line, stitching, border or shadow at its bottom. What is drawn is what can be pressed.
- Say things once, or on a press. No permanent explanation, no amount written twice.
- _Reste à dépenser_ is the only figure with that name, and it is Home's. Comptes shows balances.
- Home's parts, never a new shape, a ruler, a hatch pattern of its own or a coloured card.
- Blue pocket, slips, _Épargne_ with filled pots, _Prêts_ as bars, the pot page, the account page, and on a desktop the detail always open: as in the prototype.

## Decisions

### 1. The star becomes _Visible à l’accueil_

It keeps Home's meaning: which accounts come right after the main one, in the pocket's three rows and among the cards. Only the control moves, from every row to the account's menu, as a checked item. Savings accounts have it too.

- **The main account has no such item.** It is always on Home, so there is nothing to choose. The pressed-but-locked star, its tooltip and its snackbar go away.
- **Past Home's limits** the account keeps its choice. Home shows three rows and four cards; the snackbar says _Ajouté à l’accueil_ when it gets one of them and _L’accueil est plein : retire un compte d’abord_ when it gets neither. Otherwise the menu would look broken.

_Why:_ it was the brightest thing in the list, for something people set once.

### 2. Archived accounts

A quiet text row _Comptes archivés_ closes the page, only when there are some. It opens today's list (accounts and their pots, _Désarchiver_).

_Why:_ one _Ajouter_ leaves no overflow menu in the header, and something rarely needed belongs last.

### 3. _vérifié le 29 nov._

It is the stored `checkedOn`. Correcting a balance sets it today, and so does pressing _C’est le bon_ with the same figure: both already do. No migration.

- _vérifié aujourd’hui_, _vérifié hier_, _vérifié le 29 nov._; another year adds it, _vérifié le 29 nov. 2025_.
- **Never checked: nothing.** _Jamais vérifié_ would blame someone for a feature they haven't met.

### 4. The account's line

**Which account.** The main one when it is an everyday account (current, meal voucher, cash); else the first everyday one. A main account that is a savings account stays in _Épargne_. With no everyday account at all, the pocket holds _Ajouter un compte_.

**The past** is the real balance at the end of each day, computed from the operations (`accountBalance` at that date). It goes back 30 days, or to the account's starting date if it is younger. An account created today has no past: only the planned part is drawn, at a smaller height.

**The planned part** is Home's account path, to the end of the account's own month. A joint account on its own month ends on its own day and says so on the axis. The last point is `accountsLeft` to the cent, the same figure as on Home.

**Joining the two.** Today starts with the real balance. When something lands today (including overdue items), or today ends the account's month, Home returns a second point for today with `real: false`. Read it separately as _Prévu au 10 déc._, or _Prévu au 4 janv._ on that last day. Keep both at today's x coordinate.

**Undated money** (what the plan still has to spend) goes down evenly. A day with nothing dated reads _Dépenses du plan_.

_Why not a curve or a forecast of habits:_ every point must be an amount the app can justify.

### 5. The early warning

A slip, in front of the others, when a planned day goes **strictly below zero** before the end of the account's own month. It watches the main account and every current account; not meal vouchers, cash or savings, where nothing planned can overdraw them by surprise. One slip per account, the main one first.

| State                | Title                       | Detail                 | Button  |
| -------------------- | --------------------------- | ---------------------- | ------- |
| Planned today        | _Compte courant trop juste_ | _dès aujourd’hui_      | _Virer_ |
| A planned day        | _Compte courant trop juste_ | _à partir du 12 déc._  | _Virer_ |
| Already below        | _Compte courant sous zéro_  | _32,10 € de découvert_ | _Virer_ |
| Nothing to take from | either title                | the same               | _Voir_  |

- **How much:** the deepest shortfall until the month's end, rounded **up** to the next 50 €. One transfer is enough for the whole month, and a round amount is what people really move.
- **From where:** the first of these that covers it: pots without a goal (largest first), savings in no pot, pots with a goal (largest first), pots that set a bill aside, then another current account that stays above zero until its own month's end. _Why this order:_ it disturbs a goal only when nothing else is enough. If none covers it, the largest is proposed and the sheet says what will still be missing.
- **_Virer_ opens the transfer sheet** with everything filled in, and shows where the account would end. Saving **records** a transfer dated today, because Pocket can't move money: the button says _Noter le virement_, and the sheet opened from the warning says _Fais-le à ta banque, puis note-le ici._ That is one press; a transfer to confirm later would be two for the same thing.
- **It doesn't count in the dock's badge.** The badge counts transfers waiting to be confirmed; a warning isn't one.
- It never says _Plus tard_: it goes when the line is back above zero.

**Not the same as Home's _Le mois est trop juste_.** Home's slip is about the plan: more is planned than earned. This one is about one account's position: the money may well exist, elsewhere. Both can be true; each is shown on its own screen and offers its own fix.

### 6. A pot's monthly amount

The stepper is drawn when **exactly one** monthly savings line feeds the pot, which is what setup and _Créer une poche_ make.

- − and + move to the next tens, from 10 € up. Nothing is saved until _Garder 230 €_; _Annuler_ goes back. Saving changes the line's amount for every month still open, as the plan's editor does. The snackbar _230 € par mois dès janvier_ has an _Annuler_.
- **_dès janvier_** names the first month the change reaches: this one when this month's payment isn't made yet, the next one when it is. A month with its own amount keeps it.
- **_Viser 3 000 €_** sets the amount the goal needs: what is missing ÷ the months left, rounded up to the euro. It shows only when the current amount falls short.
- **The effect on the month** is the difference in the line: _30 € de moins à dépenser par mois, dès janvier_. It is the same 30 € that _Reste à dépenser_ loses.
- **No line:** _Mettre de côté_ opens the plan's line form, filled in for this pot. Nothing is created in silence.
- **Several lines, or one that isn't monthly:** one row per line with its amount, each opening its editor. No stepper and no _Viser_: there would be no honest answer to "which line changes?".
- **No goal month:** the result is read six months ahead, _4 680 € en juin_. **Goal month passed:** the fact, _Il manquait 300 € en juin_, no future level.
- To stop paying into a pot, the line is edited in Plan: 0 € isn't an amount a line can have, so the stepper stops at 10 €.

### 7. _Répartir_

The savings account holds money that belongs to no pot: _203,32 € sans poche_. _Répartir_ opens an amount, filled with all of it, and the account's pots; pressing a pot puts it there.

- All of it or a part, never more than what is loose.
- It is a transfer inside the same account: the account's balance doesn't change, and the sheet says _Rien à faire à ta banque_.
- With several savings accounts, each has its own line and only its own pots.
- Pots that hold more than the account keep today's sentence, _Les poches dépassent le solde de 20 €._, without the button.

### 8. Loans

A loan is Home's bar, filling with what is **repaid**. Pressing it opens it in place.

- **Level:** 1 − what is left ÷ (number of payments × the payment). When the start isn't known, the bar is an outline with no level: Pocket never draws a share it doesn't know.
- **End date:** the remaining payments counted from the next one, the same month as À venir's milestone. When the plan's line ends on another month by more than one, the open panel says it once: _Dans ton plan, il s’arrête en mai 2028._
- **The try** says where one more 50 € or 100 € a month would end, and changes nothing by itself. Once the amount has changed, it can be kept as the monthly payment (owner, 23 December 2026). Pocket doesn't model interest, so the sentence is _Fini vers août 2027, 7 mois plus tôt_, with _Calcul sans les intérêts_ under it, only once a try is chosen. It isn't offered with one payment left, or without a monthly payment.
- **_Corriger le reste_** is the same sheet as an account's balance, with the same rounding and the same _hors budget_.
- **Its payments:** _Paiements_ opens Activité on the loan's line. A menu keeps _Modifier la mensualité_, _Modifier_ and _Supprimer_ as today.
- **No page of its own any more.** Its old address opens Comptes with that loan open, so a link or a notification still lands.
- **Paid off:** full, _remboursé_, until the month closes and archives it, as today.
- **Purchases paid in several times** stay in this section, as the same bar: full is paid, the end date on the right. Opening shows what is left and _Voir la ligne_. No try: their payments are fixed.

### 9. Totals

Three, each the sum of the rows under its heading:

| Total     | What it adds                                     |
| --------- | ------------------------------------------------ |
| Everyday  | Current, meal voucher and cash accounts          |
| _Épargne_ | Savings accounts, pots included once             |
| _Prêts_   | What is left to pay on loans and split purchases |

Negative balances count as negative. The everyday total is there only with more than one account: alone, it would repeat the balance above it. There is **no single total**: adding savings to a loan answers no question of this screen, and [the spec](../../spec/03-features.md) keeps net worth for later. This replaces "no grand total across accounts": three totals aren't a net worth.

### 10. What the prototype doesn't show

| Case                               | Decision                                                                                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| More than six pots                 | All of them, in rows of three. Comptes is where they live; only Home stops at six                                                                                 |
| Pots in several savings accounts   | One row per account, then its own pots, then its own loose money                                                                                                  |
| Savings account with no pot        | Its row, then _Créer une poche_                                                                                                                                   |
| Long names                         | Two lines under a pot, then an ellipsis; wrapped on a page; the spoken name is always whole. Amounts are never cut                                                |
| Negative balance                   | Ink, with its minus. A zero line appears on the drawing                                                                                                           |
| Several transfers and a warning    | Home's stack: three slips, then _et 2 autres_                                                                                                                     |
| A link to one transfer             | That transfer's slip comes to the front, even from inside the count, and gets the focus. Already done: the top of the page, nothing else                          |
| Loading                            | The pocket with its blocks, three pots, two bars, still                                                                                                           |
| Offline                            | Everything works. The header's small line ends with _hors ligne_                                                                                                  |
| A save that fails                  | Nothing moves before the save succeeds. The sheet, the slip or the stepper keeps what was typed, with the error and _Réessayer_                                   |
| A change from another device       | The page follows. An amount being edited is kept; if the pot or account is gone, the page goes back to the list with _Ce compte n’existe plus_                    |
| Text at 200 %                      | Pots go from three columns to two, then one; amounts go under names; the drawing keeps its height and its labels stack                                            |
| High contrast                      | The planned line is as strong as the past one and keeps its dots; the marker has an ink ring                                                                      |
| Reading the line without seeing it | It is a slider: arrows or TalkBack's increase and decrease move a day, Page a week, Home and End to the ends. Each value says the day, the balance, the movements |
| 600 to 1 199 px                    | One column of at most 540, as on Home. The detail is a page, as today. From 1 200, the list and the open detail                                                   |

### 11. Pressing a past movement

It opens the operation, on both platforms. Android already did; the web didn't. Planned rows open their line in Plan (owner, 23 December 2026; first refused).

### 12. The transfer sheet

_Virement_, from an account, a pot or the warning, is the short sheet of the prototype: amount, _De_, _Vers_, _Noter le virement_. Add keeps its transfer mode for someone who starts from +. Both save the same command.

## Motion

Approved by the owner on 16 December 2026: "Update motions etc. The goal of the new session is to fully deploy the compte redesign and everything that it implies", together with the lock of the prototype, whose page describes them. Reduced motion: every change is immediate.

| Interaction                                                                       | What moves                                                                                       |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `accounts.line.read-a-day` (new)                                                  | The marker follows the finger with no delay and is back on today on release. A tap keeps the day |
| `accounts.pot.change-the-monthly-amount` (new)                                    | The paler level rises or falls in 250 ms                                                         |
| `accounts.ink.cest-fait` (changed)                                                | The slip goes into the pocket. The same part and movement as `home.slips.put-away`               |
| `accounts.loan.open-in-place` (changed, from the loan part of the detail's entry) | The details open under the bar, like `home.lines.open`                                           |

Opening an account or a pot stays as approved. The owner separately approved Home’s seven motions on 16 December 2026 (`1fe1c1bd`). Home builds the shared slip and opening bar once. Comptes adds the blue-pocket rendering to Home’s card path and opts into the still yellow lid on a reached pot. Home leaves it off.

Retired with what they moved: `accounts.star.toggle`, `accounts.tooltip.inspect-the-main-account-star`, `accounts.snack.press-the-main-account-star`, `accounts.swipe.swipe-a-pending-transfer-to-ignore-it`, `accounts.bar.review-a-pockets-savings-target`, `accounts.detail.changer-lepargne-or-modifier-la-mensualite` (its loan half lives in the menu). The old screens and these six entries were removed together in `f82985f9` after both replacements landed.

## Where the build will differ from the prototype

1. **Amounts come from the engine,** not the prototype's simplified sums: the planned end of the example account is Home's.
2. **The stepper stops at 10 €,** not 0 (decision 6).
3. **_Fini vers_ and the interest note** on a loan's try (decision 8): the prototype said _Fini en_ with no note, which promised more than a division knows.
4. **_Passé_ rows can be pressed** (decision 11).
5. **_Comptes archivés_, split purchases and loan payments** have a place (decisions 2 and 8).
6. **The warning's sheet says the money must move at the bank** (decision 5).
7. **Home's own slips, bars and pockets** are used as Home ships them, where the prototype page drew its own copy.

## Data and release

- No migration, no new kind of record, no new server call.
- `checkedOn`, `starred`, transfers and line amounts are the existing commands.
- The web and the APK go out together, with Home's redesign: Comptes is built on it and can't ship before it.

## What was considered

|                                                                     | Trade-off                                                                            |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Comptes' own calculations now, screens on Home's parts (chosen)** | Waits for Home's parts before anything is visible. One set of parts in the app       |
| Build Comptes' parts first, adapt Home later                        | Visible sooner. Two copies of a pocket, a slip and a bar, then a merge of both       |
| Restyle today's rows                                                | Cheap. Answers none of the critique: still no total, no direction, six lines per pot |
