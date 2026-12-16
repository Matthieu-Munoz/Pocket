# 1. Vision and principles

## What Pocket is

A personal budget app for **one person**. You plan the month, log what you spend as you spend it, and Pocket tells you **how much is left this month** and **what the coming months look like**.

It runs on Android (main use: logging and checking) and the web (planning, looking back), on the owner's own server, in euros.

## Why it exists

The owner ran the budget in Notion twice (2025 and 2026): one row per budget line, one column per month, plus a planned amount, a type and a category. Both attempts were dropped, for these reasons:

- **Plan and reality lived in the same cell.** Future months were pre-filled with the planned amount, so an estimate and a real number looked the same.
- **It only did planning.** The months held "what I think I'll spend", never what was actually spent, so there was no "how much is left right now".
- **Every year started over.** A new table each year; nothing carried over (savings pot balances, loan progress).
- **Starting and keeping it up was tedious.** Both years were started mid-year. Rows were kept empty "just in case", some had no name or type.
- **Savings and their spending were counted twice.** Money went into a trip fund every month, then the holiday was entered as a new expense.

Pocket keeps what worked (lines, planned amounts, recurring things, a year view) and fixes those.

## The loop

```
  PLAN ──────────► LOG ──────────► SEE ──────────► CLOSE
  what you expect   what you spend   left to spend     planned vs actual,
  (once, then it    (5 seconds,      this month, and   leftover to savings
  repeats itself)   on the phone)    the next months   or next month
        ▲                                                  │
        └──────────────────── adjust the plan ◄────────────┘
```

## Principles

These break ties when a design question comes up.

1. **Logging an expense takes under 5 seconds.** Amount first, likely lines on top, today's date, the default account. Anything slower than that is a bug.
2. **One number first.** Home leads with what will remain if you follow the plan. The money available for everyday spending and its daily and weekly pace sit directly below.
3. **Plan and actual never share a cell.** Every number is planned, real, or a stated mix of both (_left to spend_ counts what is still due at its planned amount), and the app always shows which.
4. **Never force a choice at the till.** An expense can be logged without a line ("unplanned"); it still counts.
5. **Fixed things happen by themselves.** Rent, loans and subscriptions show up on their day without being typed again.
6. **Time is continuous.** No yearly restart. Lines, pots and loans carry on from month to month.
7. **Loose accounts, not accounting.** Pocket knows roughly how much is in each account and corrects itself when you type the real balance. No ticking off bank statements.
8. **No guilt.** Overspending is shown plainly, in neutral colours, with a way to fix it (move money from another line). No red alarms, no streaks.
9. **Your data stays yours.** Self-hosted, no ads, full export at any time.
10. **Fewer features, finished.** A feature ships complete on every platform it's meant for (see [the v1 split](04-v1-scope.md#what-runs-where)), or not at all. When in doubt, it goes to _Later_.

## Not doing (non-goals)

- Sharing with a partner or anyone else, split expenses, settle-up.
- Matching every transaction against bank statements (pending/cleared, reconciliation).
- Investments, net-worth tracking of stocks or crypto, French wrappers (PEA, assurance-vie).
- Multiple currencies.
- Envelope (zero-based) budgeting, YNAB style, as the way Pocket works. An optional envelope mode is _Later_ in [03-features.md](03-features.md).
- AI assistants, receipt scanning.
- iPhone app.

## What failure looks like (anti-goals)

Pocket fails, even if every feature works, if:

- logging feels like a chore and gets skipped for days;
- the _left to spend_ number is wrong often enough that it isn't trusted;
- setup takes more than about 10 minutes, or needs typing a year of history;
- it turns back into a spreadsheet you have to maintain.

## What success looks like

- Still used every week after three months.
- Every month gets closed.
- The owner checks _left to spend_ before a non-routine purchase, and trusts it.
