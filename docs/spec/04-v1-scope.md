# 4. v1 scope

What the first usable version of Pocket contains, the screens, and the order to build it in. Every item here is **In v1** in [03-features.md](03-features.md); the vocabulary and formulas are in [02-concepts.md](02-concepts.md).

## Definition of done for v1

The owner can, without any other tool:

1. set up accounts and all budget lines by hand in under ten minutes;
2. log every expense on the phone in under five seconds, with or without signal;
3. open the app and see _left to spend_, per day, left this week, and each line's progress;
4. close a budget month and send the leftover to a pot;
5. see the next twelve months and the year grid;
6. get reminded to log, to do the weekly check-in and to close the month;
7. export everything.

## What runs where

The same budget on both. From local-first ([design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md)), each device holds all of it, encrypted, works offline, and stays in step with the others through Cloud Sync; the server relays what it can't read. Layouts differ.

|                                                                       | Android                                                                                                        | Web                                            |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Add expense (keypad), quick-add shortcut                              | Main place                                                                                                     | Yes                                            |
| Home: left to spend, per day, left this week, line progress, upcoming | Yes                                                                                                            | Yes                                            |
| Activity: list, search, tags, edit, undo                              | Yes                                                                                                            | Yes                                            |
| Weekly check-in, month close                                          | Yes                                                                                                            | Yes                                            |
| Plan: groups, lines, schedules, overrides                             | Yes (simple form)                                                                                              | Main place                                     |
| Accounts, pots, loans, balance fix, transfers                         | Yes                                                                                                            | Yes                                            |
| Coming months, year grid, reports                                     | Coming months (margin, pot and loan milestones); month-by-month pot and loan balances, grid and reports on web | Main place                                     |
| Working offline                                                       | Yes: every write; the close and reopen wait for a connection with Cloud Sync on                                | Yes, the same                                  |
| Local notifications                                                   | Yes                                                                                                            | No                                             |
| App update (a newer APK offered from inside the app)                  | Yes (installed outside the Play Store)                                                                         | No                                             |
| Setup, settings, export                                               | Yes                                                                                                            | Yes                                            |
| Google sign-in, the 12 recovery words, adding a device                | Yes (scans the QR code)                                                                                        | Yes (shows the QR code, or takes the 12 words) |
| Cloud Sync off: one device keeps the budget (the data home)           | Yes                                                                                                            | No: shows where the budget is                  |
| Encrypted backup file, app lock                                       | Yes                                                                                                            | No                                             |

## Screens

- **Tour** (first run): five gestures on an example month, stored nowhere; skippable, and replayed from _Découvrir Pocket_ in settings.
- **Setup** (first run): month start day → accounts and today's balances → the plan, usual lines offered by name and any other by hand (the starter groups are made with it) → what is still to come this month. Can be left and resumed. Pots are made in _Comptes_.
- **Home**: _left to spend_ (large), with _per day_ and _left this week_ beside it; spending lines with progress (weekly lines show this week's spending against their weekly amount); bills and income still due this month; unplanned total.
- **Add**: amount keypad first, likely lines below (most used, due today), account (default pre-picked), date (today), description, tags. Save in one tap. Transfer and income are a switch on the same screen.
- **Activity**: the budget month's transactions grouped by day; search by text, amount, line, tag, account, date range; edit, delete with undo.
- **Plan**: groups and their lines; line editor (kind, amount, frequency incl. weekly, due day, start/end, automatic/subscription flags, rollover, default account); month overrides; instalment purchase; set-aside for a yearly bill; archive.
- **Accounts & pots**: balances, pots with target progress, loans with remaining and end date; correct a balance; spend from a pot; archive an account.
- **Weekly check-in** (see concepts).
- **Month close** (see concepts).
- **Ahead**: next 12 months' expected margin, pot and loan projections (month by month on web; on Android, milestone chips: a pot reaching its target, a pot-paid bill, a loan ending); **year grid** (lines × months, planned and actual side by side, closed months show actual, future months show planned, clearly styled apart).
- **Reports**: income / spending / saved per month; spending by group for a month.
- **Subscriptions**: subscription bills with monthly and yearly totals.
- **Settings**: start day, default account, reminders, export (CSV and JSON); _Synchronisation_ (Cloud Sync, _Appareils_, the 12 words); _Sécurité_ on Android (the app lock, the backup file); _Compte Google_ (sign out, delete the account).
- **Sign-in and keys** (local-first): Google sign-in, the first run (where the budget lives, the owner's migration), the 12 words (show, check, print), adding a device by QR code or the 12 words, unlocking a browser, the data-home screen when Cloud Sync is off.

## Build order

Each milestone ends with something usable and `pnpm verify` green.

### M1. Foundations

The data model for accounts, pots, groups, lines and schedules (all frequencies, overrides, start/end), the budget-month calendar with a configurable start day, French formats, dark mode. Web: setup flow (all but its last step, before-Pocket entries, which comes with M2) and Plan screen.
_Usable result:_ the whole plan can be entered on the web.

### M2. Logging

Transactions (expense, income, refund, transfer, adjustment, before-Pocket entries) with the _counts for_ month, tags and descriptions, default accounts, Add screen on Android and web, Activity with search, edit and undo, balance correction, offline queue on Android, quick-add shortcut.
_Usable result:_ daily logging on the phone.

### M3. This month

_Left to spend_, per day, left this week, line progress (monthly and weekly), calm overspend display with "move from another line", dated lines on their day (automatic or tap), upcoming list, subscriptions view.
_Usable result:_ the home screen answers "how much is left?".

### M4. Savings and loans

Pots inside accounts, targets, spending from a pot (with pending transfers and shortfall), set-asides for yearly bills, loans with remaining balance, instalment purchases.
_Usable result:_ the trip fund and loans are tracked without double counting.

### M5. Close and look ahead

Month close (planned vs actual, positive or negative leftover, rollover carries, snapshot, late transactions carried forward, reopen), past months, coming months, year grid, the two reports.
_Usable result:_ the monthly loop is complete.

### M6. Habits and data

Local notifications (daily log reminder, weekly check-in, month close), the weekly check-in screen, export, archiving lines and accounts, the in-app update of the Android app (added 11 December 2026).
_Usable result:_ the habits and the data are there.

### Local-first (added 11 December 2026)

Each device holds the whole budget, encrypted, and works offline for every write; the server only relays ciphertext between the owner's devices (Cloud Sync, on by default) or knows nothing but the account (Cloud Sync off, the phone is the data home). Google sign-in, the 12 recovery words, QR pairing, removing a device with a key change, the encrypted backup file and the app lock come with it, and production's data moves over by a checked migration ([design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md), [plan](../superpowers/plans/2026-12-11-local-first.md)). Then Phase 7 releases.
_Usable result:_ v1 done.

## Out of v1, on purpose

Everything marked **Later** in [03-features.md](03-features.md), notably: envelope mode, bank-file import, a projected balance beyond the current month, money owed to people, trends and comparisons, net worth, widget, 2FA. The fingerprint lock moved into v1 with local-first, as an option.

The password was removed on 8 December 2026. Google sign-in, with one Pocket per person, came into v1 with local-first ([design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#85-signing-out-switching-users-deleting-the-account), absorbing the [Google accounts design](../superpowers/specs/2026-12-08-google-accounts-design.md)); sign-up stays limited to the owner until ANSSI answers whether a declaration is needed. A session is needed to sync, not to use the budget.

## Left to the builder

- ~~Offline queue design and how conflicts are shown.~~ Decided by local-first: an outbox per device, the later write wins per record by a hybrid logical clock, and an overwritten operation says _Modifiée ailleurs, puis remplacée par cette version._ ([design § 7](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#7-sync-and-conflicts)).
- Exact data model and table names, following [02-concepts.md](02-concepts.md).
- How undo works (soft delete or an action log). Built as a soft delete; with local-first, a deleted record is a tombstone whose contents are wiped after 30 days.
- Rounding of weekly amounts into monthly ones (to the cent, remainder on the last day is fine).
- Visual design is no longer open: it is specified in [the design system](../design/README.md), rebranded in December 2026 (_Cahier à fond_: the home number in ink on a yellow swipe inside a blue pocket; Pocket's own controls on both platforms; categories and charts are secondary; overspend in neutral colours).
