# Home's account pages: design

Approved by the owner on 16 December 2026. Built in one session on `feat/home-account-pages`, no wave: the owner asked for a small budget.

## Intent

See what is left on the account about to pay, from Home, without opening Comptes. _Reste à dépenser_ stays the budget's one pool; it belongs to no account, so an account page needs a figure of its own.

## What it does

- On the current month, Home's hero card becomes pages: the main account (`settings.defaultAccountId`), each starred account in Comptes' order, then the recap. Home opens on the main account.
- **Account page:** the account's name, _Reste sur ce compte_, its balance. The figure opens _D’où vient ce chiffre_.
- **Savings account** (starred, or main): its balance only, labelled _Solde_. It has no breakdown.
- **Recap:** today's hero card unchanged (_Reste à dépenser_, per day, this week, its actions), plus one row for each active current, cash and meal-voucher account, starred or not. A row opens the account. Savings and loans are never in it.
- **Star:** a pocket with a star, on each row of Comptes and on the account's page. It is stored on the account, so it syncs. The main account's is always on and can't be changed. A loan has none.
- **Moving:** a swipe or the dots on the phone; the same plus arrows and the keyboard on the web.
- **Today's card, with no pages:** a past or future month; no main account; or no starred account and at most one everyday account.

## The figure

    left on the account = balance
                        + income lines still to come on it
                        + pending transfers into it
                        − bills and savings lines still to come on it
                        − pending transfers out of it

- "Still to come" is `dueToday`'s items that are due or upcoming: a line with its account's own month is read in that month. A line with no account is on the main one.
- A bill paid from a pot counts only for what the pot can't cover, as in _Reste à dépenser_. Pots are drawn on in plan order across every account.
- Spending lines are not subtracted, as in _Reste à dépenser_.
- The rows don't add up to _Reste à dépenser_: balances hold money from earlier months. The recap says _Reste par compte_ over them, never a total.

## Approaches

- **A. What is free on the account (picked by the owner).** It matches the bank; pages don't add up to the pool.
- **B. Its share of the pool.** It adds up, but an account holding old money can read negative.

## Data

`Account.starred`, a boolean that defaults to false, so a record from before still reads. A new command `account.star` writes it (as `account.monthStart`, create and patch don't take it). No database migration. An app from before this feature that edits an account drops its star: update the phone first, then pair browsers, as in owner round 4.

When the main account changes, the former one keeps its own star or leaves Home.

## Not in it

An Android launcher widget, choosing the pages' order by hand, remembering the last page.

## Tasks

1. `packages/shared`: field, command, `accountLeft` (engine), `homePages` (view) and the hero, breakdown and recap words, each test first.
2. Web: the pager around `HeroCard`, the star in Comptes and the account's page.
3. Android: the same around `HomeHero`.
4. Docs: `02-concepts.md`, `09-content.md`, `home.md`, `accounts.md`.
5. Targeted tests and one look at each app, then `pnpm verify` once.

## Shipped

`807578b0`, on 16 December 2026, on the owner's word ("Merge and deploy"), after `pnpm verify --docker` passed on that commit. `main` fast-forwarded and pushed; the database backed up, then the web deployed; the APK published (`versionCode` 1970, Pocket's release key), its download equal to the build's SHA-256. No new migration. `/api/health` reports the commit. An app older than 1970 that edits an account drops its star: the phone is updated first. Not tried: TalkBack on the pages and the star.
