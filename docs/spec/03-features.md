# 3. Features

Every feature commonly found in budget apps, and what Pocket does with it. Sorted by the owner on 7 December 2026, starting from suggestions based on the vision and the research.

- **In v1**: in the first usable version (see [04-v1-scope.md](04-v1-scope.md) for the build order).
- **Later**: wanted, not now. Revisit after v1 has been used for a few months.
- **Never**: decided against, with the reason. Reopening one needs a new reason.

**Totals: 65 in v1, 19 later, 22 never** (out of 106; recounted on 14 December 2026, after local-first moved sign-in, the fingerprint lock and end-to-end encryption into v1 and added Cloud Sync, the recovery words and the backup file).

## Answers to the open questions

| Question                             | Answer                                                                                                                         | Why                                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| What “left to spend” counts          | **What will remain if you follow the plan**: expected income − bills − savings − what is spent − what the lines still plan.    | It says what is free, and its pace agrees with it. Changed on 16 December 2026: it was the whole pool before.                           |
| When a bill's day comes              | **Automatic if the amount is fixed, confirm if it varies**: Rent and subscriptions go in alone; electricity or tax asks first. | No chores for fixed amounts, but no wrong numbers for the ones that move.                                                               |
| Unspent money on a line at month end | **You choose per line (off by default)**: Turn rollover on for lumpy lines like clothes or gifts.                              | Most lines are simpler without it; a few lumpy ones need it.                                                                            |
| What happens to the month's leftover | **Ask me at month close**: Move it to a savings pot, or keep it for next month.                                                | A 10-second month-close moment is the habit that makes the plan real.                                                                   |
| When a month starts                  | **On payday**: You pick a day (e.g. the 27th). The month runs payday to payday.                                                | Owner's choice: payday is the 5th, so a month runs from the 5th to the 4th. The start day is a setting, and can be set back to the 1st. |
| App language                         | **French**: Labels, dates and amounts in French.                                                                               | It's your app and your Notion was in French. Built so a second language can be added later.                                             |

## Planning the month

| Feature                             | What it means                                                                                           | Decision  | Why                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Budget lines                        | Each thing you plan for (rent, groceries, salary, trip fund) is a line with an expected monthly amount. | **In v1** | The heart of the app: your Notion rows.                                                                                                                           |
| Lines repeat on their own           | A monthly line shows up in every future month without retyping. No new table each year.                 | **In v1** | Fixes the yearly restart from Notion.                                                                                                                             |
| Non-monthly lines                   | Every 2, 3 or 6 months, or yearly (car insurance once a year, taxes in September).                      | **In v1** | Your car insurance and taxes need it.                                                                                                                             |
| One-off planned items               | Something expected once, in a given month: a bonus in July, a tax bill in September.                    | **In v1** | Makes the coming months accurate.                                                                                                                                 |
| Change one month only               | Rent goes up in July; this month's groceries planned higher. Without touching other months.             | **In v1** | Happens every year with rent and charges.                                                                                                                         |
| Start and end dates on a line       | A loan ends in 2028, a subscription stops in March, a new one starts.                                   | **In v1** | Keeps the future right without cleanup.                                                                                                                           |
| Spread a purchase over months       | One purchase paid in several monthly instalments (e.g. a computer paid over four months).               | **In v1** | Owner's call: big purchases (like a computer) get paid over several months.                                                                                       |
| Set aside monthly for a yearly cost | Put €30 aside each month so the €350 insurance doesn't hurt when it lands.                              | **In v1** | Owner's call: spread yearly costs (insurance, taxes) into monthly set-asides.                                                                                     |
| Weekly budgets                      | Plan per week instead of per month.                                                                     | **In v1** | Owner's note: life runs monthly, but groceries are spent weekly. A line planned per week (around €35 a week, varying) gives precision next to the monthly budget. |
| Suggest amounts from history        | “You spent €152 a month on groceries lately, plan that?”                                                | Later     | Needs a few months of real data first.                                                                                                                            |
| Envelope (zero-based) budgeting     | Give every euro you have a job until nothing is unassigned (YNAB style).                                | Later     | Later, as an optional mode. The owner is fine with a weekly session, so the weekly check-in reminder ships in v1.                                                 |
| 50/30/20 rule view                  | Split income into needs, wants and savings and check the ratios.                                        | Never     | A rough rule, little use once you have a real plan.                                                                                                               |

## Logging what you spend

| Feature                           | What it means                                                                 | Decision  | Why                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------- |
| Add an expense                    | Amount, line, date (today by default), optional description.                  | **In v1** | Core.                                                                                         |
| Five-second entry                 | Open, type amount, tap a line, done. The keypad is the first thing you see.   | **In v1** | Entry fatigue is the #1 reason people quit.                                                   |
| Likely lines first                | Your most used lines (and ones due today) appear first, so you rarely scroll. | **In v1** | Makes five-second entry real.                                                                 |
| Log income received               | Salary actually arrived, possibly a little different from what was planned.   | **In v1** | Planned vs actual needs both sides.                                                           |
| Edit and delete, with undo        | Fix a wrong amount, delete a mistake, undo it right after.                    | **In v1** | Mistakes are normal when entry is fast.                                                       |
| Spending outside the plan         | Log something with no line yet. It still counts, and shows as unplanned.      | **In v1** | Never force a choice at the till.                                                             |
| Refunds                           | Money back lowers that line's spending instead of counting as income.         | **In v1** | Cheap, and keeps numbers honest.                                                              |
| List of everything logged         | Scroll the month's spending, newest first, grouped by day.                    | **In v1** | Basic trust: see what's in there.                                                             |
| Search and filter                 | Find by text, amount, line, account or date.                                  | **In v1** | “When did I last pay the vet?”                                                                |
| Tags                              | Labels across lines, like “Holidays 2026”, to total a trip.                   | **In v1** | Owner's note: some details don't fit in a line. Tags plus a free description on each expense. |
| Edit many at once                 | Move ten expenses to another line in one go.                                  | Later     | Matters mostly once import exists.                                                            |
| Split one purchase across lines   | A €60 supermarket receipt: €45 groceries, €15 pharmacy.                       | Never     | Owner's note: almost never needed; two entries do the job.                                    |
| Receipt photo                     | Attach a photo of the receipt to an expense.                                  | Never     | Owner's call: not needed.                                                                     |
| Scan a receipt to fill the amount | Read the total from a photo.                                                  | Never     | Slower than typing a number.                                                                  |
| Where you spent (location)        | Record the place on each expense.                                             | Never     | Noise for a budget.                                                                           |
| Pending vs cleared status         | Mark whether the bank has posted each transaction.                            | Never     | You chose loose accounts, not bank matching.                                                  |

## Bills and recurring

| Feature                            | What it means                                                                             | Decision  | Why                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------- | --------- | --------------------------------------------- |
| Bills logged on their day          | Rent, loans and subscriptions get recorded on their date (see the answers above for how). | **In v1** | Removes most of the monthly typing.           |
| What's coming up                   | List of bills and income still due this month, with dates.                                | **In v1** | Answers “what's still going to leave?”        |
| Subscriptions total                | All your subscriptions together: €40/month, €480/year.                                    | **In v1** | Owner's call.                                 |
| Calendar view                      | Month calendar with paydays and bills on their days.                                      | Later     | The upcoming list does the job first.         |
| Detect subscriptions automatically | Spot repeating charges from bank data.                                                    | Never     | Needs bank sync; you know your subscriptions. |

## This month at a glance

| Feature                  | What it means                                                                                         | Decision  | Why                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------ |
| Left to spend this month | One big number on the home screen (see the answers above).                                            | **In v1** | The question you open the app for.               |
| Per day until month end  | “€23 a day for 12 days.”                                                                              | **In v1** | Shown next to the weekly figures (owner's note). |
| Progress on each line    | Groceries €92 of €155, Fuel €50 of €50, Going out €70 of €50.                                         | **In v1** | Shows where the number comes from.               |
| Calm overspending        | Going over shows clearly but without red alarms or guilt; you can move money from another line.       | **In v1** | Guilt is a top reason people quit.               |
| Month close              | At month end: planned vs actual per line, and what to do with the leftover. Then the month is closed. | **In v1** | The step your Notion couldn't do.                |
| Browse past months       | Go back to any closed month and see its plan and actuals.                                             | **In v1** | History is the point of logging.                 |

## Looking ahead

| Feature           | What it means                                                                                  | Decision                                                   | Why                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| The next months   | For each coming month: expected income, planned spending and savings, and what should be left. | **In v1**                                                  | You asked for it explicitly.                                         |
| Year grid         | Lines down, months across, planned and actual side by side. Your Notion table, done right.     | **In v1**                                                  | Your familiar view, without the mixing.                              |
| Projected balance | An account's balance day by day, 30 days back and to the month's end.                          | **In v1** to the month's end (Home, Comptes), longer Later | Brought forward by the Home and Comptes redesigns, 16 December 2026. |
| What-if           | “If I buy this now, in three payments or next month, does it fit?”                             | **In v1** for one purchase (_Tester un achat_)             | Checking before a purchase is a success criterion.                   |

## Accounts

| Feature                    | What it means                                                                                                              | Decision  | Why                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------- |
| A few accounts             | Current account, savings, meal-voucher card, cash. Each with its balance.                                                  | **In v1** | Decided: option B.                            |
| Start from today's balance | Type each account's current balance once; no history needed.                                                               | **In v1** | Easy start, no backfilling.                   |
| Default account            | Expenses come from the main account unless you pick another. Lines can have their own default (groceries → meal vouchers). | **In v1** | Keeps entry fast.                             |
| Transfers                  | Moving €300 to savings is not spending.                                                                                    | **In v1** | Required for savings to make sense.           |
| Correct a balance          | Type what the bank shows; Pocket records the gap as an adjustment.                                                         | **In v1** | How loose accounts stay honest.               |
| Meal-voucher card          | An account your employer credits every month, spent on food.                                                               | **In v1** | You receive meal vouchers on a separate card. |
| Archive an account         | Hide a closed account, keep its history.                                                                                   | **In v1** | Cheap housekeeping.                           |
| Deferred-debit card        | French “débit différé”: card spending leaves the account once at month end.                                                | Never     | Owner's call: not needed.                     |
| Other currencies           | Accounts or expenses in USD, GBP… converted to euros.                                                                      | Never     | Log what your bank charged in euros.          |
| Full bank matching         | Tick every transaction against the statement (option C).                                                                   | Never     | Decided: too heavy.                           |

## Savings and goals

| Feature                          | What it means                                                                   | Decision  | Why                                                                |
| -------------------------------- | ------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------ |
| Savings pots with a balance      | General savings and trip fund, each showing how much is in it.                  | **In v1** | Your two Notion savings lines, with memory.                        |
| Target and progress              | Trip fund: €1,800 of €3,000 by June; €200 a month would get there.              | **In v1** | Small to build, motivating.                                        |
| Spend from a pot                 | Pay the holiday from the trip fund: it lowers the pot, not this month's budget. | **In v1** | In Notion the holiday counted twice: saved, then spent.            |
| Several pots in one bank account | Trip fund and general savings both live in one Livret A, split inside Pocket.   | **In v1** | Likely how your pots really sit. Say if they're separate accounts. |
| Automatic saving suggestions     | Pocket moves money to savings, or nudges you to, on its own.                    | Never     | You decide at month close.                                         |

## Loans and money owed

| Feature                | What it means                                                                 | Decision  | Why                             |
| ---------------------- | ----------------------------------------------------------------------------- | --------- | ------------------------------- |
| Loans with what's left | Each loan shows its monthly payment, how much is still owed and when it ends. | **In v1** | You have two loans running.     |
| Money owed to people   | What you still owe a friend or relative, going down as you pay back.          | Later     | A budget line works until then. |
| Debt payoff planner    | Snowball or avalanche simulations, debt-free date.                            | Never     | Fixed loans don't need it.      |

## Categories

| Feature                   | What it means                                                                       | Decision  | Why                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------- |
| Groups of lines           | Lines sit in groups: Housing, Transport, Subscriptions, Social… (your Notion tags). | **In v1** | One level of grouping, no deeper.                                             |
| Starter groups            | Ten suggested groups (inspired by the old Notion tags) made with the plan at setup. | **In v1** | The lines are created by hand: setup offers the usual names, never an amount. |
| Icon and colour per group | Recognise a group at a glance.                                                      | **In v1** | Helps five-second entry.                                                      |
| Archive a line            | Stop a line without losing its history.                                             | **In v1** | Replaces keeping empty rows “just in case”.                                   |
| Merge two lines           | Combine “Restaurant” and “Going out” with their history.                            | Later     | Occasional cleanup.                                                           |
| Automatic categorising    | Guess the line from a merchant name.                                                | Never     | Only matters with bank import.                                                |

## Reports

| Feature                           | What it means                                        | Decision                            | Why                                                               |
| --------------------------------- | ---------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------- |
| Income, spending, saved per month | Did I save money this month? A simple bar per month. | **In v1**                           | The one chart that matters most.                                  |
| Spending by group                 | Where this month's money went, by group.             | **In v1**                           | Table stakes.                                                     |
| Trends over 12 months             | Each group or line month by month.                   | Later                               | The year grid covers most of it at first.                         |
| This month vs usual               | Six months of a line, and what it usually costs.     | **In v1** in an opened line on Home | Rest Later: needs history.                                        |
| Net worth                         | Accounts and pots minus loans, over time.            | Later                               | Comptes shows three totals (everyday, savings, loans), never one. |
| Year in review                    | An end-of-year summary.                              | Later                               | Fun, not essential.                                               |
| Custom reports                    | Build your own charts and queries.                   | Never                               | Power-user territory.                                             |
| AI assistant                      | Ask questions about your money in chat.              | Never                               | Not the app's job.                                                |

## Import, export and bank

| Feature                    | What it means                                                                        | Decision  | Why                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| Export everything          | Download all your data as CSV or JSON, any time.                                     | **In v1** | Your data, never locked in.                                                                                               |
| Import bank files          | Load an OFX or CSV export from your bank, with a preview and duplicate check.        | Later     | Check which formats Sumeria exports before building it.                                                                   |
| Rules for imports          | “If it says CARREFOUR, put it in Groceries.”                                         | Later     | Comes with bank import.                                                                                                   |
| Import your Notion budgets | One-time import of 2025–2026 lines and amounts as the starting plan and history.     | Never     | Owner's note: Pocket starts from scratch, entered by hand. Notion stays a reference for categories and dev planning only. |
| Automatic bank sync        | Pull transactions from your bank (Enable Banking, free, reconnect every 3–6 months). | Never     | Owner's note: the bank (Sumeria) isn't on any sync service such as Enable Banking.                                        |

## Notifications

| Feature              | What it means                                                                    | Decision  | Why                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| Reminder to log      | An evening nudge if nothing was logged today.                                    | **In v1** | Owner's call. A local reminder on the phone; no push server needed.                                           |
| Month close reminder | “July is over, close it in 10 seconds.”                                          | **In v1** | Owner's call. A local reminder when a budget month ends.                                                      |
| Weekly summary       | Sunday recap: spent, left, anything unusual.                                     | **In v1** | Owner's call. Also the reminder for the weekly check-in.                                                      |
| Line almost used     | “Going out: 80% used.”                                                           | Later     | The home screen shows it already.                                                                             |
| Bill coming up       | “Car insurance €350 in 3 days.”                                                  | Later     | Most bills leave automatically.                                                                               |
| Low balance alert    | Main account under €200.                                                         | Never     | Loose balances make it unreliable.                                                                            |
| Going below zero     | Comptes says from which planned day, and prepares the transfer. No notification. | **In v1** | Added by the Comptes redesign, 16 December 2026. It reads your plan, not a threshold, and only when you look. |

## Sign-in and privacy

| Feature                            | What it means                                                                                                                                                     | Decision  | Why                                                                                                                                                                                                                                                                                                         |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in                            | Only you can open your Pocket: Google sign-in, one Pocket per person. The password was removed on 8 December 2026.                                                | **In v1** | Moved in on 11 December 2026 with local-first: syncing needs an identity ([design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md), absorbing the [Google accounts design](../superpowers/specs/2026-12-08-google-accounts-design.md)). Sign-up stays limited to the owner until ANSSI answers. |
| Second factor or passkey           | Phone or passkey on top of the sign-in.                                                                                                                           | Later     | Good hardening after v1. A passkey as an extra way to unlock the budget on a new device is in the roadmap's backlog ([design § 4.3](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#43-where-the-key-comes-from)).                                                                               |
| Fingerprint lock on Android        | The app asks for your fingerprint (or the screen lock) when opened and after 5 minutes away: _Verrouiller Pocket_, off by default.                                | **In v1** | Moved in on 11 December 2026: with the whole budget on the phone, it covers an unlocked phone in someone's hands ([design § 8.6](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#86-at-rest-backups-and-the-app-lock)).                                                                          |
| Hide amounts                       | Blur numbers when showing the app to someone.                                                                                                                     | Later     | Cheap if wanted.                                                                                                                                                                                                                                                                                            |
| Cloud Sync                         | Your devices stay in step through the server, encrypted. Off, the Android phone is the only copy (the _data home_) and nothing but your account is on the server. | **In v1** | On by default: a lost phone is the likelier risk. The web needs it ([design § 8](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#8-cloud-sync-on-and-off-and-the-data-home)).                                                                                                                    |
| Recovery words and adding a device | 12 words to get the budget back on a new device; a new device is added by scanning a QR code from one you have.                                                   | **In v1** | The key never reaches the server, so it needs a way back that doesn't.                                                                                                                                                                                                                                      |
| Encrypted backup file              | A `.pocket` file saved on the phone, restored with the 12 words.                                                                                                  | **In v1** | With Cloud Sync off it is the only copy away from the phone. Cut-able with the app lock if local-first runs long.                                                                                                                                                                                           |
| End-to-end encryption              | The server can't read your data: each device encrypts the budget before it leaves, and the key stays on your devices and in your 12 words.                        | **In v1** | Reversed on 11 December 2026 (it was _Never_, "it's your own server"): the owner's call, with local-first ([design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md)).                                                                                                                           |

## Apps and comfort

| Feature                  | What it means                                                                                                                                                               | Decision  | Why                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------- |
| Android app              | The main way to log and check.                                                                                                                                              | **In v1** | Already set up.                        |
| Web app                  | Same data on a computer: planning, year grid, month close.                                                                                                                  | **In v1** | Planning is nicer on a big screen.     |
| Quick-add shortcut       | Long-press the app icon → “Add expense”, straight to the keypad.                                                                                                            | **In v1** | Cheap, and saves seconds every day.    |
| Log without signal       | Everything you change is kept on the device and sent when back online, on the phone and the web. Only the month close and reopen wait for a connection, with Cloud Sync on. | **In v1** | Entry must never fail at the till.     |
| Dark mode                | Follows the phone's setting.                                                                                                                                                | **In v1** | Table stakes.                          |
| French formats           | 1 234,56 €, dates as 07/12/2026, weeks start Monday.                                                                                                                        | **In v1** | Table stakes in France.                |
| First-run setup          | A one-minute tour, then accounts and their balances, your plan, and what is still to come.                                                                                  | **In v1** | A working app the same evening.        |
| Home-screen widget       | See “left to spend” and add an expense without opening the app.                                                                                                             | Later     | Android widgets are their own project. |
| Keyboard shortcuts (web) | Add, search and move between months from the keyboard.                                                                                                                      | Never     | Owner's call.                          |
| iPhone app               | An iOS version.                                                                                                                                                             | Never     | You use Android.                       |

## Sharing with others

| Feature                      | What it means                    | Decision | Why                                  |
| ---------------------------- | -------------------------------- | -------- | ------------------------------------ |
| Shared budget with a partner | Two people on the same data.     | Never    | Decided: just you.                   |
| Split costs with others      | “I paid €80, we split it 50/50.” | Never    | Splitwise and Tricount do this well. |
