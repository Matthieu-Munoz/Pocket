# 2. Concepts

The words Pocket uses, what they mean, and how the numbers are worked out. The UI, the API (`packages/shared`) and the database (`packages/db`) all use these names. The UI is in French; the code and these docs use the English names below.

## The pieces

### Budget month

The unit of budgeting. A budget month **starts on a set day** and runs to the day before that date in the next month. The start day is a setting:

- **default: the 5th** (the owner's payday), so "July" runs from 5 July to 4 August;
- can be set to the 1st for calendar months.

A budget month is named after the calendar month it starts in. It is **open** (current or future) or **closed** (reviewed: its plan and leftover choice are frozen; see [month close](#month-close) for late transactions). Changing the start day takes effect **from the next budget month**: the current month keeps its dates, the next one runs from its usual start to the day before the new start day (the one transition month), and every month after starts on the new day. Closed months never change.

**Day 29–31 rule** (builder's call, confirm if it matters): if the start day is later than the last day of a month, that month starts on its last day.

#### An account's own month

An account (not a loan) can start its months on a day of its own: _Début du mois_, **Comme le budget** (default) or a day from 1 to 31. Months keep their names across accounts, so _December_ is still one plan, one close and one _Left to spend_; only the dates it covers differ.

- **A line** follows its default account's month; with no default account, the budget's.
- **A transaction** on a line follows the line, whichever account pays; with no line, the account that paid. A month chosen by hand (_Compte pour_) always wins.
- **One occurrence a month.** A dated line has one occurrence in each month. If a change of day shortens a month so that the line's day isn't in it and the next month plans that same day, the shortened month leaves it out; if a change lengthens a month so that the day comes twice, the second one isn't planned.
- **A change applies from the current month**; closed months never change. If the month before is closed, the current month keeps its first day and only its end moves. Transactions of open months that Pocket placed by itself are placed again; those moved by hand stay.
- **Left to spend**, its days and the hero stay the budget month's. On Home, a line whose account is in another month shows that month's progress and due items, and keeps the earlier ones still to validate.
- **A month can be closed** once it is over for the budget and for every active account.

Example: the budget starts on the 5th, the meal-voucher card on the 2nd. The card's December runs from 2 December to 1 January and plans five Wednesdays (2, 9, 16, 23, 30) instead of four; its January runs from 2 January to 1 February and plans four, the 3 February one going to February. Groceries bought on 3 January count for January, while Home's hero is still December's until the 4th.

### Week

Monday to Sunday (French convention). Weeks are used for weekly lines and the weekly check-in. A week can straddle two budget months; see [weekly lines](#weekly-lines).

### Group

A named set of lines with an icon and a colour: _Housing, Transport, Subscriptions, Going out, Pets…_ One level only: groups don't contain groups. Setup makes ten starter groups with the first line, inspired by the old Notion tags and fixed in the design ([Group colours](../design/02-color.md#group-colors)): Logement, Courses, Transport, Abonnements, Sorties, Santé, Animaux, Cadeaux, Épargne, Revenus. Lines are always created by hand; setup offers the usual ones by name (_Salaire_, _Loyer_…), never with an amount.

### Line

Something you plan for. Each line belongs to a group and has a **kind**:

| Kind         | Example                                  | What it means                               |
| ------------ | ---------------------------------------- | ------------------------------------------- |
| **Income**   | Salary, meal vouchers, bonus             | Money expected in                           |
| **Bill**     | Rent, phone, loan payment, car insurance | A planned amount that leaves on a known day |
| **Spending** | Groceries, fuel, going out               | A target for variable day-to-day spending   |
| **Savings**  | Trip fund, general savings               | Money set aside into a pot                  |

A line has a **schedule**:

- an amount and a **frequency**: monthly, **weekly** (spending lines only, except [purchases with no date](#purchases-with-no-date)), every 2, 3 or 6 months, yearly, or **once** in a given month;
- for bills, income and savings, a **day** it's due;
- an optional **start** and **end** month;
- **month overrides**: a different amount for one specific budget month, without touching the others (for a weekly line, an extra amount for that month: see [weekly lines](#weekly-lines)).

Dated lines (bills, income, savings) have an **automatic** flag:

- **on** (rent, subscriptions, a standing order to savings): logged by itself on the due day, at the planned amount;
- **off** (electricity, taxes, a salary that varies by a few euros): shows as _due_ and waits for one tap, where the amount can be changed.

Defaults: on for bills, off for income and savings. Bill lines can also be flagged **subscription**: listed in the subscriptions view with monthly and yearly totals.

A line can be **archived**: it stops appearing in new months but keeps its history.

### Purchases with no date

Something bought once in a month, on a day not known yet: _Haircut, €25, in January_. It is a spending line marked **no fixed date**, neither a budget to spread over the month nor a bill with a day.

- It is planned in full from the first day of its month, so doing it doesn't move _left to spend_.
- The first purchase logged on it **settles** it. €22 paid for €25 planned gives €3 back; €30 is €5 over. Refunded to zero or deleted, it is planned again. A second purchase just adds.
- Not done, it can move to the next month or be left out of this one. Home asks in the last five days of the month, and closing the month asks before it closes.
- It can repeat (every month, 2, 3, 6 months, every year), but not each week, and never rolls over.

### Weekly lines

A spending line can be planned **per week** instead of per month: _Groceries, €35 a week_. It still belongs to the monthly budget:

- a weekly line can name its **day** (_Courses, 35 € every Wednesday_). With a day, **planned for the month** = weekly amount × the number of times that day falls in the budget month. Example: the budget month that runs from 5 December to 4 January has four Wednesdays (9, 16, 23 and 30 December), so 4 × 35 € = 140 €; Wednesday 6 January belongs to January's plan;
- with no day, **planned for the month** = weekly amount × days in the budget month ÷ 7, rounded to the cent (35 € in that 31-day month: 155 €). It suits spending spread over the week, and needs no rule for a week that straddles two months;
- **this week's progress** = spending on that line from Monday to Sunday of the current week, against the weekly amount, whichever budget month the days fall in;
- a week that straddles two budget months counts each day's spending in the month it belongs to; only the "this week" view spans both.
- a **month override** on a weekly line is an extra amount for that month only (positive or negative), on top of the month's planned amount above. Moving money into or out of a weekly line (_take from another line_) writes such an override; the weekly amount itself doesn't change, and the extra shows on the current week's progress.

### Instalment purchase

A purchase paid over several months (_a computer, four monthly payments_). You enter the total and either the number of months or each payment; Pocket creates a bill line with a start and an end and shows _paid so far / still to pay_. Builder's call: whether this is a bill line with extra fields or its own small object, as long as it appears in the plan like any bill.

### Plan

For a given budget month, the plan is the set of planned amounts that every active line's schedule produces for it, after overrides. The plan for future months is always computed from the lines, never copied, so changing a line changes every month that isn't closed.

### Transaction

Something that really happened. Every transaction has a date, an amount in integer cents, an account, an optional line, an optional **description** and optional **tags**. An expense, a refund or an income can also carry a **name** and an **emoji** of its own, both optional, with or without a line: the name is its title in every list (_Carrefour_ with _Courses_ under it, _Pharmacie_ with _Hors plan_ under it), and the emoji stands in its avatar. Pocket remembers a name: the next time, the name brings back its emoji, line and account ([Adding an expense](../design/patterns.md#adding-an-expense)). Transfers and adjustments have no name. Types:

| Type           | Effect                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Expense**    | Money out of an account. With a line or _unplanned_ (no line).                                                                   |
| **Income**     | Money into an account, usually on an income line.                                                                                |
| **Refund**     | Money back into an account that lowers a line's spending (not income).                                                           |
| **Transfer**   | Money moved between two of your accounts or pots. Not spending. A transfer into a pot on a savings line _does_ settle that line. |
| **Adjustment** | The gap recorded when you correct an account balance to what the bank shows. Not counted as spending or income in the budget.    |

A transaction belongs to the budget month that contains its date, unless its **counts for** month says otherwise. That field exists for money that arrives or leaves a few days early or late across a month boundary (salary paid on Friday the 4th because the 5th is a Saturday):

- set automatically when a transaction on a dated line falls within 7 days before that line's due date in the next budget month;
- set automatically when a due item from a month that has ended but isn't closed yet is validated (a salary due on the 28th that arrives on the 7th counts for the month it was due in);
- shown on the transaction and changeable by hand.

A transaction dated before the [start of the first month](#first-month-after-setup) and typed after it changes no balance and no month: the balances given at the start already hold it.

### Tag

A free label on transactions, across lines: _Holidays Brittany_, _Birthday Léa_. Tags can be filtered on and totalled. They don't have a budget.

### Account

A place money sits, with a balance: **current account**, **savings**, **meal-voucher card**, **cash**, **loan**. Its balance is the starting balance plus all its transactions and adjustments (a loan's works differently, below). One account is the **default** for new expenses; a line can have its own default (groceries → meal-voucher card).

A **loan** account holds what you still owe. Payments on the loan's bill line are expenses from the account that pays them (the current account), and each one also lowers the loan's remaining by the full payment: _remaining = starting remaining − payments on the bill line + adjustments_. No transaction is recorded on the loan account itself. Pocket doesn't model interest. The _remaining_ figure is what's left to pay in total, interest included, which is what a fixed-payment French consumer loan shows anyway. A balance fix corrects it if needed. The end date is the bill line's end month.

### Left on an account

Home shows today's balance and a projection through the last day of the account's own cycle. Each projection names its end date.

```
projected balance = current balance
                  + outstanding income and incoming transfers
                  − outstanding bills, savings and outgoing transfers
                  − remaining flexible plan for this account's cycle
```

- A line uses its assigned account. The main account covers unassigned lines, marked _par défaut_ in the breakdown. If there is no payer, the budget still includes the line and explains the missing account.
- Actual spending moves the account that paid. It also reduces what the line still needs, even if another account is assigned to that line.
- Each outstanding transfer affects its two accounts once. A pot pays its part of a bill from the holding account. Only the uncovered part reduces the paying account's projection. A savings deposit to a pot is also a receipt on its holding account.
- Account projections can include earlier balances and cover different dates. They have no combined total. The budget's spending pace excludes savings balances.
- Home also draws the main account's way there: dated items and income on their day, what has no day spread evenly, something overdue today, a transfer to make tomorrow. The last day equals the projection to the cent.

The current account projects **€1,253.60** from €1,482.35 + €180 awaiting repayment − €221.65 outstanding commitments − €187.10 remaining flexible plan. Livret A projects **€6,049.17** from €6,200 − €180 + €29.17 still due into savings.

### Pot

A savings goal with a balance, optionally a target amount and date (_Trip fund: €1,800 of €3,000 by June_). Pots live inside a savings account; several pots can share one account, and the account balance is the sum of its pots plus anything unassigned. Money gets into a pot through a savings line (a transfer from the current account into the pot).

**Spending from a pot.** A savings account usually can't pay a card, so the holiday is paid from the current account. Logging an expense "from the trip fund":

1. records the expense on the account that paid it (current account), marked as paid from the pot: it doesn't count in _left to spend_;
2. creates a **pending transfer** from the pot back to the current account for the same amount, confirmed with one tap when the money is actually moved at the bank. Until then the pot shows it as _owed back_.

If the pot doesn't hold enough, the pot covers what it has and the rest counts as normal spending in the month. A pot never goes below zero.

### Set-aside (sinking fund)

A pot tied to a future, non-monthly bill: _Car insurance, €350 each July_. Pocket proposes the monthly savings amount (€350 ÷ 12) as a savings line into that pot, and when the bill comes it is paid from the pot, so the month it lands in isn't hit.

## The numbers

All amounts are integer cents (`@pocket/shared` money helpers). "Actual" means "transactions logged". A line is **settled** for a month once a transaction on it exists in that month.

### Left to spend this month (one pool)

The budget month has one spending pool, independent of the selected account. **Left to spend** is what will remain of it on the month's last day if you follow the plan. It is the app's one headline, and the only figure called _Reste à dépenser_ (owner's decision, 16 December 2026).

```
expected income  = Σ income lines:  actual if settled, else planned
                 + income with no line
committed        = Σ bill lines:    actual if settled, else planned,
                                    minus the part a pot pays (set-asides)
                 + Σ savings lines: actual if settled, else planned
spent            = Σ expenses − refunds in this budget month on spending lines
                   and unplanned, excluding anything paid from a pot
carried in       = carried entries into this month: rollover carries, a leftover
                   kept for this month at the last close, changes after close

available        = expected income + carried in − committed − spent
still planned    = Σ max(0, planned including override and carry − net spent)
                   for each flexible spending line in the budget month
left to spend    = available − still planned
per day          = floor(max(0, left to spend) ÷ days left in the budget month, today included)
left this week   = floor(max(0, left to spend) × days left in this week ÷ days left in the month),
                   this week's days that are in the budget month, today included, Monday–Sunday
```

_Available_ is a step of the calculation. It has no name in the app and no place on a screen. On the last day, what the lines didn't use is free: a closed month's **leftover** is its available amount (less the rollovers), so it can be higher than the last _left to spend_.

The first month also starts with what was on the accounts, the _opening_: see [First month after setup](#first-month-after-setup).

With €800 available and €300 still planned on the lines, €500 is left to spend. With ten days left and four through Sunday, that is €50 a day and €200 until Sunday, on top of the plan. Spend exactly that and the month ends at zero; spend nothing more than the plan and it ends at €500. The figure and its pace always lead to the same place.

A €10 purchase its line had planned lowers the available amount and what is still planned by €10 each: left to spend doesn't move, until the line runs out. A €10 unplanned expense lowers it by €10. One line's overspend isn't absorbed by another's plan, unless you move planned money between them. Each line counts for its full month here, weekly lines included; on Home a weekly line shows its week.

Transfers and adjustments never change this number, except transfers that settle a savings line.

A bill paid from a pot (set-aside) settles its line but doesn't reduce _left to spend_, up to what the pot covered. Bill and savings transactions are counted once, in _committed_, never again in _spent_. Income with no line still adds to expected income.

### Line progress

For each spending line in the current budget month: spent so far vs planned, plus rollover if that line has it on. Weekly lines also show this week's progress.

### Rollover

Off by default; can be turned on per spending line. At month close, a rollover line's unspent amount (or overspend) is **kept out of the leftover** and moves to next month:

- the line's planned amount next month goes up (or down) by that amount;
- next month's _left to spend_ goes up (or down) by the same amount, as a carried entry.

So the same euros are never both sent to a pot and kept on the line.

### Lines on their day

When a dated line's due day arrives, it is logged by itself (automatic on) or shows as _due_ (automatic off), on the line's default account. Until setup is finished, nothing is logged by itself: its last step asks what is still to come, and a line due today ticked there is logged as setup ends. Lines still due keep counting at their planned amount in _left to spend_ until the month closes (see [month close](#month-close) for what happens to those still due then).

### Coming months

For each future budget month, from the plan alone:

```
expected margin = Σ income planned − Σ bills planned (except bills paid from a pot)
                − Σ savings planned − Σ spending planned
```

Alongside it: pot balances and loan balances projected month by month from the savings and bill lines. A pot-funded bill lowers the pot's projection in its month, not the margin.

### Month close

When a budget month ends (for the budget and [every active account](#an-accounts-own-month)), Pocket shows each line's planned vs actual, the rollover lines' carry, and the month's **leftover** (what is available on its last day, minus rollover carries).

- **Positive leftover:** send it to a pot (creates a pending transfer current account → savings, confirmed with a tap once done at the bank), or carry it into next month (a budget-only entry: it raises next month's _left to spend_ and changes no account balance). Default: Pocket asks each time.
- **Negative leftover:** carry it into next month (lowers next month's _left to spend_) or cover it from a pot (pending transfer pot → current account).

Due items not validated yet are listed first: each is validated or skipped (_not this month_, an override to 0 for that month). Any still unresolved when the month is closed count as skipped, so a planned amount never enters a closed month's actual figures and the leftover is worked out without them. If one was paid after all, logging it later is a transaction after close (below).

Then the month is **closed**: Pocket stores a snapshot of its planned, actual and leftover figures.

**Transactions arriving after close** (an offline expense from the 4th synced on the 6th, a forgotten receipt) are accepted: they really happened, and balances must stay right. They count in the closed month's actual figures, the month shows _changed after close: −€12_, and that difference is carried into the current open month automatically. The leftover choice already made is not redone. A month can also be reopened by hand and closed again.

The carry is **derived, never stored** (local-first, December 2026): every device works it out from the records, as the closed month's figures recomputed now less its snapshot, minus what a later close already took in from that month. Each close records what it took in (and reopening drops that record), so two devices that wrote into a closed month offline agree once they have synced, and the number never drifts ([local-first design § 5.3](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#53-commands)). A month closed before local-first keeps a baseline from its migration, so its old snapshot still reads as it did.

### First month after setup

Setup's last step asks what is on your accounts today and what is still to come this month. Nothing that already happened has to be noted: today's balances hold it. The **start** is the moment setup finishes, and its day is the **start day**.

```
opening        = Σ today's balances of the current, cash and meal-voucher accounts
                 (savings accounts, pots and loans never count; it can be negative)
available      = opening + expected income + carried in − committed − spent
left to spend  = available − what the spending lines still plan, as in any month
```

counting only what comes after the start:

- **A dated line** due before the start day is ignored in the first month: not planned, not to validate, never logged, in no total. So is a line unticked in the last step, whose payment is already in the balance. Lines due after today come ticked, lines due today unticked.
- **A spending line** plans the share of the month that is left, today included, rounded to the euro; a weekly line counts its weeks from the start day on; an amount changed by hand for the month is taken as typed.
- **A transaction dated before the start day**, typed afterwards, changes neither _left to spend_ nor a balance. With its date corrected to the start day or later, it counts. On a dated line, it settles that line for the month it counts for: the opening already holds the payment, so it is no longer to come.
- **Income already received for the next month** (offered in the month's last five days) leaves the opening and counts for that month, without moving a balance.

From the second month on, everything is as usual, and the first month is closed like any other: its leftover starts from the opening.

Example: the month runs from 5 December to 4 January, and setup ends on 15 December with €1,200 on the accounts. Salary €2,400 and Rent €780 (both the 5th) are ignored; Phone €16 (the 20th) and Savings €100 (the 28th) are still to come. That leaves 1,200 − 16 − 100 = €1,084 available. Groceries, €300 a month, plans 21 days of 31, €203: left to spend is **€881**. Without a spending line it would be €1,084.

**Starting again from today's balances.** A budget set up before this existed can do the same once, during its first month, as long as that month was never closed. Each balance typed is recorded as an adjustment where it differs. Every transaction stays with its effect on the balances, but those typed before the restart no longer count in the month; what was already logged for the next month leaves the opening. Which ones did is kept: a transaction typed before the restart never counts twice, even if its month changes later. A payment or an income moved to another month settles its line there, so it is neither planned nor logged again; moved back, that month expects it again. One deleted before the restart counts if it is restored, since the balances didn't hold it. It can be undone. On several devices, the last restart wins.

Budgets set up the old way may hold **before-Pocket entries**: they count in the budget but don't change any account balance, and only their amount and line can change.

### Weekly check-in

A short weekly review, prompted by a notification (default: Sunday evening):

- this week's spending on weekly lines and in total;
- unplanned expenses to give a line, if you want;
- bills and income due next week;
- an optional balance check of the main account.

It replaces the "do it every week" ritual of envelope budgeting without the envelopes.

## Settings (v1)

- Budget month start day (default 5).
- Default account.
- Reminder times: daily logging reminder (on/off, time; skipped if something was logged that day), weekly check-in (day, time), month close (on/off).
- Theme follows the phone.
