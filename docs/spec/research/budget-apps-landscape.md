# Budget apps landscape (research for the Pocket spec)

Researched December 2026. Prices change often and many review sites disagree with each other, so every price here is "as reported" and should be checked on the vendor's page before it's quoted anywhere. **[unverified]** marks claims I could not confirm from a primary or reasonably neutral source. **[from memory]** marks background knowledge I did not re-check this session.

Contents:

1. App profiles
2. Feature catalog by domain
3. Budgeting methods explained
4. Bank sync in France/EU for a self-hosted app
5. Why people quit budget apps / what makes one feel simple

---

## 1. App profiles

### Envelope / zero-based

**YNAB (You Need A Budget).** Zero-based method: "give every dollar a job". You assign only money you already have to categories, and every euro gets a role ([ynab.com/llms.txt](https://www.ynab.com/llms.txt)). Built for people who want to change their habits and are fine putting in time each week. Standout features: category targets (goals), debt paydown planner, reports (net worth, spending, income vs expense, "age of money"), sharing one subscription with up to 6 people ([ynab.com/llms.txt](https://www.ynab.com/llms.txt)). Price: about $14.99/month or $109/year, 34-day free trial ([Penny Hoarder](https://www.thepennyhoarder.com/budgeting/ynab-review/), [Fincomparelab](https://www.fincomparelab.com/guides/ynab-pricing/)). Entry: bank sync (strongest in US/Canada; EU/UK coverage **[unverified]**), file import, or manual. Repeated price rises upset long-time users (see section 5).

**Actual Budget.** Free, open-source, "local-first" app inspired by YNAB ([GitHub README](https://raw.githubusercontent.com/actualbudget/actual/master/README.md)). Two modes: envelope budgeting (the default, money you have now) and "tracking budget" (plan against expected income) ([Actual tour](https://actualbudget.org/docs/tour), [envelope docs](https://actualbudget.org/docs/getting-started/envelope-budgeting)). Standouts: rules engine that cleans up imported payees and categories, scheduled transactions, goal templates (auto-fill the budget from text templates such as "save X by date" or "% of income") ([blog](https://actualbudget.org/blog/2023-12-15-automate-your-budget-with-goal-templates)), reports. Runs as a desktop app or a self-hosted server (Docker); managed hosting via PikaPods or Fly.io for roughly $1.50–2/month ([README](https://raw.githubusercontent.com/actualbudget/actual/master/README.md)). Entry: manual, file import (QIF/OFX/QFX/CAMT/CSV **[from memory]**), bank sync through Enable Banking (EU), SimpleFIN (US/CA), Akahu (NZ), Pluggy (BR); GoCardless only for existing users ([bank-sync docs](https://actualbudget.org/docs/advanced/bank-sync/)). Bank sync is pulled on demand, not automatic.

**Goodbudget.** Digital version of the cash-envelope system, designed for couples/families sharing a budget across devices. Deliberately plain ("a simple budgeting tool without bells and whistles", [Motley Fool](https://www.fool.com/money/personal-finance/good-budget-review/)). Free forever with 20 envelopes, 1 account, 2 devices; Premium about $10/month or $80/year for unlimited envelopes/accounts and US bank import ([Fincomparelab](https://www.fincomparelab.com/guides/goodbudget-budget-planner-guide/), [Finny](https://getfinny.app/blog/goodbudget-pricing-2026)). Entry: manual (the norm), bank import US only.

**Buckets.** Small, private, envelope-style desktop app. Data stays on your computer; a one-time $64 licence covers the household; free trial with no time limit; macOS/Windows/Linux plus Android and iOS (TestFlight) ([budgetwithbuckets.com](https://budgetwithbuckets.com/)). Entry: manual, file import, "private macros" (scripts that log into your bank), or SimpleFIN Bridge (US). Good example of "pay once, own your data".

### Tracking / dashboards

**Monarch Money.** All-in-one dashboard for households (the main "Mint replacement" in the US). Two budget styles: "Flex" (one number for flexible spending after fixed and non-monthly costs) or classic per-category budgeting ([Monarch blog](https://www.monarch.com/blog/flex-budgeting-simplify-your-spending-with-just-one-number), [help](https://help.monarch.com/hc/en-us/articles/360048883631-Understanding-Your-Budget-in-Monarch)). Standouts: recurring calendar of bills/subscriptions/paychecks, goals, investment tracking, partner sharing at no extra cost ([NerdWallet](https://www.nerdwallet.com/finance/learn/monarch-money-app-review)). Price: Core $99.99/year or $14.99/month; Plus $199.99/year adds forecasting and deeper investments ([monarch.com/pricing](https://www.monarch.com/pricing)). Entry: bank sync (US/Canada), manual accounts possible.

**Copilot Money.** Apple-only (iPhone, iPad, Mac, web; no Android) polished tracker with AI categorisation that learns from your corrections ([copilot.money/pricing](https://www.copilot.money/pricing), [Penny Hoarder](https://www.thepennyhoarder.com/budgeting/budgeting-copilot-money-review/)). Standouts: very good design, automatic recurring/subscription detection, optional rollover budgets, investments. Price: $9/month or $109/year ([pricing](https://www.copilot.money/pricing)). Entry: bank sync (US). Often cited as the "beautiful" reference.

**Lunch Money.** Web-first tracker for multi-currency people and developers. Features: multi-currency with totals in a home currency, rules, recurring expenses, tags, splits and grouped transactions, a query tool, calendar view, net worth, crypto, public API, unlimited collaborators, 2FA ([lunchmoney.app/features](https://lunchmoney.app/features)). Price: pay-what-you-want style, often reported around $10/month or ~$100/year; your price is locked for life; available in USD, CAD, EUR ([Lunch Money blog](https://lunchmoney.app/blog/an-update-to-our-annual-plan-minimum-effective-march-15-2026); exact figures **[unverified]**). Entry: bank sync, CSV, API, manual. Mobile app is limited ([Fincomparelab](https://www.fincomparelab.com/reviews/lunch-money-app-review/)).

**PocketGuard.** Built around one "safe to spend" number ("In My Pocket", possibly renamed "Leftover" **[unverified]**): available money minus upcoming bills, savings goals and budgets ([Penny Hoarder](https://www.thepennyhoarder.com/budgeting/pocketguard-review/)). For people who want one answer: "can I afford this?". Price: Plus about $12.99/month, $74.99/year or $149.99 lifetime (older listings say $34.99/year) ([Finny](https://getfinny.app/blog/pocketguard-pricing-2026), [Fincomparelab](https://www.fincomparelab.com/reviews/pocketguard-review/)). Entry: bank sync (US).

**Spendee.** Colourful, mobile-first tracker from Czechia. Separate "wallets" (cash, card, trip), budgets, and shared wallets with a partner on paid tiers. Price: Premium $5.99/month or $35.99/year per its own page, regional prices vary ([spendee.com/premium](https://www.spendee.com/premium)). Free tier: 1 cash wallet, 1 budget. Entry: manual plus bank sync (European coverage via an aggregator **[unverified]**).

**Wallet by BudgetBakers.** Feature-rich European (Czech) tracker. Free core with budgets and "planned payments" (recurring with due dates and reminders); Premium adds bank sync, more accounts and features, sold monthly/yearly/lifetime ([BudgetBakers support](https://support.budgetbakers.com/hc/en-us/articles/7151349344018), [Finder UK](https://www.finder.com/uk/wallet-budgetbakers-review)). Prices vary by store, e.g. €5.99/month, €22.99/year, €59.99 lifetime on one EU App Store listing ([App Store SK](https://apps.apple.com/sk/app/id1032467659?l=sk)). Entry: manual or bank sync through Salt Edge (BudgetBakers' connect site uses Salt Edge terms: [connect.budgetbakers.com terms](https://connect.budgetbakers.com/legal/terms_of_service)). Known gap: forecasts don't fully include planned payments ([support](https://support.budgetbakers.com/hc/en-us/articles/7151349344018)).

**Money Manager (Realbyte).** Popular manual tracker shaped like an old-fashioned account book. Calendar view of daily spending, accounts (cash, debit, credit, savings, investments), transfers, recurring entries, weekly/monthly/yearly budgets, and a "PC Manager" that edits data from a computer over Wi-Fi ([App Store listing](https://apps.apple.com/app/id560481810)). Price: free with ads on Android, paid ad-free version (~$5.99 on iOS) and an optional sync subscription (~$2.49/month or $19.99/year) ([App Store](https://apps.apple.com/us/app/id564730202?l=en-us)). Entry: manual only. Complaints: ads, no bank import ([App Store reviews](https://apps.apple.com/app/id560481810)).

**1Money.** Minimalist manual tracker (Android/iOS, package `org.pixelrush.moneyiq`): pick an account, tap a category, type the amount. Charts, budgets, debts, savings, multi-currency ([AppFollow](https://apps.appfollow.io/android/1money-expense-tracker-budget/org.pixelrush.moneyiq?country=kr), [itechguides](https://www.itechguides.com/products/1money/)). About 4.7/5 from ~125k ratings. Freemium; Pro contents and price **[unverified]**. Useful benchmark for fast entry.

### Self-hosted / open source

**Firefly III.** Self-hosted, double-entry personal finance manager (PHP). Philosophy: "if you know where your money goes, you can stop it going there"; self-hosted, no cloud, no AI ([README](https://raw.githubusercontent.com/firefly-iii/firefly-iii/main/readme.md)). Features: budgets, categories, tags, piggy banks (savings goals), bills/subscriptions, recurring transactions, a powerful rules engine, many reports, any currency, a near-complete REST API, 2FA. Separate Data Importer for CSV, camt.053, GoCardless, Enable Banking, SimpleFIN ([docs](https://docs.firefly-iii.org/tutorials/data-importer/eb/)). Free (AGPL). Reputation: powerful but heavy and accountant-like; double-entry vocabulary (asset/expense/revenue accounts) confuses beginners **[from memory, common community view]**.

**Maybe Finance → Sure.** Maybe was a well-funded open-source "net worth + budget" app. The company stopped development (final v0.6.0), dissolved, and sold its assets ([Maybe asset sale](https://maybefinance.notion.site/asset-sale), [discussion](https://scribe.disroot.org/comment/6081275)). The community fork **Sure** (AGPLv3) continues it: dashboard for cash flow, net worth and spending, category budgets, investments, optional AI assistant, web/macOS/mobile clients, Docker self-hosting ([Sure README](https://raw.githubusercontent.com/we-promise/sure/HEAD/README.md)). Bank sync via Plaid (US-centric) per secondary sources **[unverified]**. Lesson: a VC-backed finance app can vanish; data portability matters.

**Kresus (French).** Self-hosted, AGPL, French-made. Fetches transactions daily from French banks by scraping with **Woob** (formerly Weboob), then you categorise them, see charts, set budgets and alerts ([YunoHost](https://yunohost.org/en/app_kresus), [LinuxFR](https://linuxfr.org/forums/general-cherche-logiciel/posts/automatisation-quittance-et-synchro-banque-sur-mon-serv)). Free, but scraping breaks whenever a bank changes its site.

### French market

**Bankin'.** One of the two big French aggregators (it also runs the Bridge API). Connects 350+ banks, auto-categorises, shows balance forecasts; very high App Store rating (~4.7 from ~92k ratings) ([lessentieldeleco](https://lessentieldeleco.fr/1971-comparatif-des-meilleures-applis-de-gestion-de-budget/), [Empruntis](https://www.empruntis.com/rachat-credits/simulation-rachat-credits/reste-a-vivre/applications-gestion-budget/bankin-avis/)). Free tier with predefined categories; paid Plus/Pro tiers add custom categories and sub-categories, "pointage" (ticking off transactions), export, and more forecasting. Prices conflict wildly across sources (from ~€2.99 to €19.99/month) **[unverified]** ([MoneyVox](https://www.moneyvox.fr/votre-argent/gestion-de-budget.php), [La Fabrique du Net](https://www.lafabriquedunet.fr/logiciels/gestion/budget-personnel/)). Entry: bank sync only. Complaints: ads, hard-to-reach support, sync problems with some banks ([Empruntis](https://www.empruntis.com/rachat-credits/simulation-rachat-credits/reste-a-vivre/applications-gestion-budget/bankin-avis/)).

**Linxo.** The other big French aggregator, majority-owned by Crédit Agricole since 2020 ([Selectra](https://selectra.info/finance/guides/compte-bancaire/linxo)). 1,700+ bank connectors, automatic categories, charts. Premium (around €4/month **[unverified]**) adds a 30-day rolling forecast that anticipates recurring expenses, and custom categories ([Selectra comparatif](https://selectra.info/finance/guides/compte-bancaire/comparatif-agregateurs), [MoneyVox](https://www.moneyvox.fr/votre-argent/gestion-de-budget.php)). Newer "Linxo Lab" app adds QR payments ([linxo.com](https://www.linxo.com/)). Entry: bank sync only.

**Finary.** Net-worth tracker first (stocks, crypto, real estate, French wrappers such as PEA, assurance-vie), budget second; moving into selling investment products ([Finary shareholder letter 2026](https://finary.com/en/product-updates/shareholder-letter-2026)). Budget feature (formerly "Cashflow") gained category spending targets for Plus users and automatic internal-transfer detection ([Finary budget update](https://finary.com/en/product-updates/budget-improvements), [May 2025](https://finary.com/en/product-updates/may-2025)). Price: free tier; Plus ~$149.99/year on the US App Store; Pro €349.99/year (conflicting figures) ([Finary blog](https://finary.com/fr/blog/finance-perso/budget/meilleures-applications-budget)). A June 2025 redesign was criticised for promotional notifications ([lessentieldeleco](https://lessentieldeleco.fr/6643-quelle-appli-choisir-pour-gerer-son-budget/)). Entry: bank sync.

**Other French/EU names seen:** Tracky (manual envelope app, no bank link, [App Store FR](https://apps.apple.com/FR/app/id1663043762)), Toshl (Slovenian, ~200 currencies, free tier with 2 accounts/2 budgets, Pro ~$19.99/year, [App Store](https://apps.apple.com/us/app/toshl-finance-best-budget/id921590251)), HomeBank (free desktop, open source), Money Manager Ex (free desktop). The French bank apps themselves (BoursoBank, Crédit Agricole, etc.) now include basic categorisation and budgets **[from memory]**, which raises the bar for a standalone app.

### Shared spending

**Splitwise.** Tracks shared expenses and who owes whom across groups. Free tier caps new expenses per day (reported as 3–4) and shows ads; Pro (~$4.99/month) removes the cap and adds receipt scanning, search and currency conversion ([Money Crashers](https://www.moneycrashers.com/splitwise-review/)). Relevant to Pocket: the "partner paid, I owe half" pattern.

**Tricount (owned by bunq).** Free group expense splitter: custom/unequal splits, multiple currencies with a total in one currency, add expenses offline and sync later, suggested settle-up repayments, no daily cap ([tricount.com/features](https://www.tricount.com/en/features)). Tricount says no ads; one App Store review says ads returned and some features (search, stats, export) were removed **[conflicting]** ([App Store](https://apps.apple.com/app/id349866256)).

---

## 2. Feature catalog by domain

Ratings: **Table stakes** = nearly every app has it, users expect it. **Common** = most serious apps have it. **Niche** = a few apps, or a differentiator.
App shorthand: YNAB, Actual, GB (Goodbudget), Buckets, Monarch, Copilot, LM (Lunch Money), PG (PocketGuard), Spendee, Wallet, MM (Money Manager Realbyte), 1M (1Money), FF (Firefly III), Sure, Kresus, Bankin', Linxo, Finary, Splitwise, Tricount, Toshl.
Where a cell says "most", it means most of the list; the named apps are the clearest examples.

### Accounts

| Feature                                     | Plain description                                                                 | Seen in                                    | How common                                                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Multiple accounts                           | Separate balances for current account, savings, cash, credit card                 | All except GB free (1 account)             | Table stakes                                                                                          |
| Account types                               | Mark an account as checking, savings, credit, loan, investment, cash              | YNAB, Actual, Monarch, MM, Wallet, FF      | Common                                                                                                |
| On-budget vs off-budget / tracking accounts | Some accounts (e.g. retirement) count toward net worth but not the monthly budget | YNAB, Actual, FF                           | Common (envelope apps)                                                                                |
| Transfers between accounts                  | Moving money between your own accounts isn't counted as spending                  | All serious apps; Finary auto-detects them | Table stakes                                                                                          |
| Credit card handling                        | Card purchases reduce budget now, payment later isn't double-counted              | YNAB, Actual, Monarch                      | Common (US-centric; French deferred-debit cards "débit différé" are a similar case **[from memory]**) |
| Reconcile / tick off ("pointage")           | Confirm the app balance matches the bank and lock cleared transactions            | YNAB, Actual, FF, Bankin' Pro              | Common                                                                                                |
| Archive/close account                       | Hide old accounts but keep history                                                | YNAB, Actual, FF                           | Common                                                                                                |
| Starting balance                            | Begin from today's balance without entering history                               | All                                        | Table stakes                                                                                          |

### Transactions & entry

| Feature                          | Plain description                                            | Seen in                                                      | How common            |
| -------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------ | --------------------- |
| Manual add                       | Type date, amount, payee, category                           | All except pure aggregators (Bankin'/Linxo mostly sync-only) | Table stakes          |
| Fast entry (amount-first keypad) | Open app, type amount, tap category, done in ~3 seconds      | 1M, MM, Spendee, Wallet, Toshl                               | Common in manual apps |
| Payee memory / autofill          | Typing "Carrefour" suggests last category and amount         | YNAB, Actual, MM, FF                                         | Common                |
| Split transaction                | One receipt across several categories (groceries + pharmacy) | YNAB, Actual, LM, Monarch, FF, Copilot                       | Common                |
| Notes/memo                       | Free-text note per transaction                               | All                                                          | Table stakes          |
| Pending vs cleared status        | Mark whether the bank has posted it                          | YNAB, Actual, FF                                             | Common                |
| Edit/delete with undo            | Fix mistakes easily                                          | Actual (undo), most                                          | Table stakes          |
| Bulk edit                        | Change category of many transactions at once                 | Actual, YNAB, LM, Monarch, FF                                | Common                |
| Transaction grouping             | Merge several transactions into one (e.g. refund + purchase) | LM                                                           | Niche                 |
| Review queue / "needs review"    | Inbox of new imported transactions to confirm                | Monarch, Copilot, LM                                         | Common in sync apps   |
| Refunds                          | Money back counts against the category, not as income        | YNAB, Monarch, LM                                            | Common                |
| Attachments/receipts             | Photo of receipt attached to transaction                     | Wallet, Spendee, FF (attachments), Splitwise Pro (scan)      | Common                |
| Receipt OCR                      | Scan a receipt to prefill amount/date                        | Splitwise Pro, some others                                   | Niche                 |
| Location tagging                 | Record where you spent                                       | Wallet, Spendee **[from memory]**                            | Niche                 |

### Categories & tags

| Feature                              | Plain description                                     | Seen in                                | How common                 |
| ------------------------------------ | ----------------------------------------------------- | -------------------------------------- | -------------------------- |
| Default categories                   | Sensible starter list                                 | All                                    | Table stakes               |
| Custom categories                    | Add/rename/delete your own                            | All (paid on Bankin'/Linxo)            | Table stakes               |
| Category groups / sub-categories     | "Housing > Rent, Electricity"                         | YNAB, Actual, Monarch, Bankin' Pro, MM | Common                     |
| Icons and colours                    | Visual identity per category                          | Spendee, Wallet, 1M, Copilot, Monarch  | Common                     |
| Tags                                 | Cross-cutting labels ("holiday 2026", "work expense") | LM, Monarch, FF, Wallet, Spendee       | Common                     |
| Hide/archive category                | Remove from view without losing history               | YNAB, Actual                           | Common                     |
| Merge categories                     | Combine two and move history                          | Actual, Monarch **[from memory]**      | Niche                      |
| Automatic categorisation (bank data) | App guesses category from the merchant                | Bankin', Linxo, Copilot (AI), Monarch  | Table stakes for sync apps |
| Learned categorisation               | Learns from your corrections                          | Copilot, Actual (rules suggested)      | Common                     |

### Budgeting methods (in-app)

| Feature                             | Plain description                                         | Seen in                                                   | How common              |
| ----------------------------------- | --------------------------------------------------------- | --------------------------------------------------------- | ----------------------- |
| Monthly category limits             | "Groceries: €400/month", progress bar                     | Nearly all                                                | Table stakes            |
| Envelope / zero-based               | Assign money you have until "To be budgeted" is 0         | YNAB, Actual, GB, Buckets                                 | Common                  |
| Rollover / carry-over               | Unspent (or overspent) amount moves to next month         | YNAB, Actual, Copilot (optional), FF, Monarch             | Common                  |
| Overspending handling               | Show overspend and let you cover it from another category | YNAB, Actual                                              | Common in envelope apps |
| One-number budget ("Flex")          | Fixed costs are set aside; one pot for everything else    | Monarch Flex, PG                                          | Niche, growing          |
| Safe-to-spend / left today          | Money left after bills and goals, sometimes per day       | PG, Copilot **[from memory]**, Bankin' (forecast balance) | Niche                   |
| Budget templates / auto-fill        | Fill next month's budget from rules or last month         | Actual templates, YNAB "auto-assign"                      | Common                  |
| Weekly/yearly budgets               | Periods other than monthly                                | MM, Wallet, FF                                            | Common                  |
| Tracking budget (income-based plan) | Plan spending against expected income, no envelopes       | Actual tracking mode, Monarch                             | Common                  |
| Budget vs actual report             | Planned vs spent per category                             | Most                                                      | Table stakes            |

### Recurring, bills & subscriptions

| Feature                                | Plain description                                                   | Seen in                                               | How common            |
| -------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------- | --------------------- |
| Scheduled/recurring transactions       | Rent every 1st, auto-created or suggested                           | Actual, YNAB, MM, Wallet (planned payments), FF       | Table stakes          |
| Bill reminders                         | Notify before a bill is due                                         | Wallet, Monarch, PG                                   | Common                |
| Subscription detection                 | App spots repeating charges (Netflix, Spotify)                      | Copilot, Monarch, PG, Bankin'                         | Common in sync apps   |
| Recurring calendar                     | Calendar view of upcoming bills and paydays                         | Monarch, LM (calendar), MM (calendar of spending)     | Common                |
| "Cost of living" view                  | Total of all recurring costs per month/year                         | LM                                                    | Niche                 |
| Non-monthly expenses ("true expenses") | Spread annual costs (insurance, taxe foncière) into monthly savings | YNAB targets, Monarch "non-monthly", Actual templates | Common                |
| Balance forecast                       | Projected balance for the next 30 days given scheduled items        | Bankin', Linxo Premium, Monarch Plus                  | Common in French apps |

### Goals & savings

| Feature                              | Plain description                                      | Seen in                                   | How common             |
| ------------------------------------ | ------------------------------------------------------ | ----------------------------------------- | ---------------------- |
| Savings goal with target amount/date | "€3,000 for holiday by June", monthly amount suggested | YNAB, Monarch, FF piggy banks, Wallet, PG | Common                 |
| Goal progress visual                 | Progress bar/ring                                      | Most with goals                           | Common                 |
| Emergency fund goal                  | Preset goal type                                       | Many **[from memory]**                    | Niche                  |
| Sinking funds                        | Money set aside each month for a known future cost     | YNAB, Actual, GB                          | Common (envelope apps) |
| Auto-save suggestions                | App suggests or moves money to savings                 | Bank apps, some US apps                   | Niche                  |

### Income

| Feature                   | Plain description                                               | Seen in                                    | How common                                                                 |
| ------------------------- | --------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------- |
| Income categories         | Salary, freelance, refunds, gifts                               | All                                        | Table stakes                                                               |
| Expected income           | Plan the month around next paycheck                             | Actual tracking mode, Monarch              | Common                                                                     |
| Pay-period budgets        | Budget per paycheck instead of per calendar month               | Some (e.g. MM custom start day)            | Niche                                                                      |
| Custom month start day    | Month starts on payday (e.g. the 25th)                          | MM, Wallet, Finary custom periods          | Common, valued in France where salary arrives late month **[from memory]** |
| Irregular income handling | Budget with last month's income ("live on last month's income") | YNAB concept, Actual "hold for next month" | Niche                                                                      |

### Reports & insights

| Feature                          | Plain description                              | Seen in                                    | How common    |
| -------------------------------- | ---------------------------------------------- | ------------------------------------------ | ------------- |
| Spending by category (pie/donut) | Where the money went this month                | All                                        | Table stakes  |
| Trends over time                 | Monthly spending per category over 6–12 months | Most                                       | Table stakes  |
| Income vs expense / cash flow    | Did I save money this month?                   | Most                                       | Table stakes  |
| Month-over-month comparison      | This month vs last month vs average            | Monarch, Copilot, Bankin'                  | Common        |
| Year in review                   | Annual summary                                 | Copilot (iOS), YNAB                        | Niche         |
| Custom reports / query           | Build your own report or query                 | LM (query tool), Actual custom reports, FF | Niche         |
| Merchant/payee breakdown         | Top payees                                     | Monarch, Copilot, LM                       | Common        |
| Calendar heatmap                 | Spending per day                               | MM, LM                                     | Niche         |
| AI assistant / chat              | Ask questions about your money                 | Sure, Monarch, Bankin' ("coach IA")        | Niche, trendy |

### Net worth & investments

| Feature                                        | Plain description                               | Seen in                                      | How common             |
| ---------------------------------------------- | ----------------------------------------------- | -------------------------------------------- | ---------------------- |
| Net worth total and chart                      | Assets minus debts over time                    | YNAB, Monarch, Copilot, LM, FF, Sure, Finary | Common                 |
| Manual asset values                            | Add house, car, savings with a value you update | Monarch, LM, Sure, Finary                    | Common                 |
| Investment holdings and performance            | Positions, returns, allocation                  | Monarch, Copilot, Finary (strongest), Sure   | Common in premium apps |
| Crypto tracking                                | Wallet/exchange balances                        | LM, Finary, Toshl                            | Niche                  |
| French wrappers (PEA, assurance-vie, Livret A) | Native support for French products              | Finary, Linxo, Bankin'                       | Niche (France only)    |

### Debt

| Feature              | Plain description                             | Seen in                                  | How common            |
| -------------------- | --------------------------------------------- | ---------------------------------------- | --------------------- |
| Loan/credit accounts | Track balance owed                            | Most                                     | Common                |
| Payoff planner       | Snowball/avalanche simulation, debt-free date | YNAB (debt tools), Monarch goals         | Niche                 |
| Personal IOUs        | "Lent €50 to Paul"                            | 1M (debts), MM, Wallet **[from memory]** | Common in manual apps |

### Shared / household

| Feature                               | Plain description                              | Seen in                                                         | How common                               |
| ------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------- |
| Shared budget (same data, two logins) | Partner sees and edits the same budget         | YNAB (6 people), Monarch, GB, LM, Spendee shared wallets        | Common                                   |
| Shared expense splitting              | "I paid €80, we split 50/50, partner owes €40" | Splitwise, Tricount                                             | Niche in budget apps, core in split apps |
| Custom split ratios                   | 60/40 by income                                | Splitwise, Tricount                                             | Niche                                    |
| Settle-up suggestions                 | Who pays whom to clear balances                | Splitwise, Tricount                                             | Niche                                    |
| "Only my share" counts in my budget   | Personal budget shows €40, not €80             | Rarely done well; Splitwise integrations in LM **[unverified]** | Niche, real pain point                   |
| Personal vs shared visibility         | Keep some accounts private                     | Monarch                                                         | Niche                                    |

### Import/export & bank sync

| Feature                        | Plain description                             | Seen in                                                                                     | How common                              |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------- |
| CSV import with column mapping | Upload bank CSV, map columns once             | Actual, LM, FF, YNAB, Wallet                                                                | Common                                  |
| OFX/QFX/QIF import             | Standard bank files, include unique IDs (OFX) | Actual, YNAB, FF (via importer), HomeBank                                                   | Common                                  |
| CAMT.053 import                | European ISO 20022 statement XML              | Actual **[from memory]**, FF                                                                | Niche                                   |
| Duplicate detection            | Same transaction imported twice is caught     | Actual, YNAB, FF                                                                            | Common                                  |
| Bank sync (aggregator)         | Automatic import via PSD2 aggregator          | Bankin', Linxo, Finary, Wallet, Spendee, YNAB, Monarch, Copilot, Actual/FF (bring your own) | Table stakes in commercial apps         |
| Manual sync trigger            | Pull now button                               | Actual                                                                                      | Common                                  |
| Import from other apps         | YNAB/Mint/Toshl importers                     | Actual (YNAB4, nYNAB), Monarch (Mint)                                                       | Common                                  |
| Full export (CSV/JSON)         | Get all your data out                         | Actual, FF, LM, YNAB; paid on Bankin'                                                       | Common, very valued after Mint shutdown |
| Public API                     | Read/write data programmatically              | LM, FF, YNAB, Actual (API package), Sure                                                    | Common in dev-friendly apps             |

### Notifications

| Feature                   | Plain description                | Seen in                      | How common            |
| ------------------------- | -------------------------------- | ---------------------------- | --------------------- |
| Budget threshold alerts   | "You've used 80% of Restaurants" | Wallet, Spendee, Bankin', PG | Common                |
| Bill due reminders        | "Rent due in 2 days"             | Wallet, Monarch, PG          | Common                |
| Low balance alert         | Balance under €X                 | Bankin', Linxo, Kresus       | Common in French apps |
| Large transaction alert   | Spent more than €X in one go     | Kresus, Bankin'              | Common                |
| Daily/weekly summary      | "You spent €43 today"            | Copilot, Wallet              | Common                |
| Logging reminder          | Nudge to enter today's expenses  | 1M, MM, Spendee              | Common in manual apps |
| Promotional notifications | Upsells/ads via push             | Finary, Bankin' (criticised) | Anti-feature          |

### Multi-currency

| Feature                                         | Plain description                        | Seen in                                | How common           |
| ----------------------------------------------- | ---------------------------------------- | -------------------------------------- | -------------------- |
| Account in a foreign currency                   | USD account alongside EUR                | LM, FF, Wallet, Toshl, Spendee, MM     | Common               |
| Transaction in foreign currency, auto-converted | Holiday purchase in GBP converted to EUR | LM, Toshl, Tricount, Splitwise Pro     | Common               |
| Automatic exchange rates                        | Rates fetched daily                      | LM, Toshl (~200 currencies)            | Common               |
| Single-currency only                            | Simpler                                  | YNAB (one currency per budget), Actual | Common design choice |

### Search, rules & automation

| Feature                | Plain description                                 | Seen in                                     | How common   |
| ---------------------- | ------------------------------------------------- | ------------------------------------------- | ------------ |
| Search and filters     | Find by text, amount, date, category              | All decent apps (paid on Splitwise)         | Table stakes |
| Rules engine           | "If payee contains AMAZON, set category Shopping" | Actual, FF, LM, Monarch, YNAB (payee rules) | Common       |
| Payee renaming/cleanup | Turn "CB CARREFOUR 12/03 PARIS" into "Carrefour"  | Actual, Copilot, Monarch                    | Common       |
| Saved filters/views    | Reusable searches                                 | FF, LM                                      | Niche        |
| Webhooks/automation    | Trigger scripts on events                         | FF                                          | Niche        |

### Security & privacy

| Feature                      | Plain description                          | Seen in                                                     | How common             |
| ---------------------------- | ------------------------------------------ | ----------------------------------------------------------- | ---------------------- |
| Login with password + 2FA    | Second factor                              | LM, FF, Monarch                                             | Common                 |
| App lock (PIN/biometric)     | Lock the mobile app                        | MM, Wallet, Spendee, 1M, Bankin'                            | Table stakes on mobile |
| Encryption at rest           | DB encrypted on server                     | LM, Actual (optional end-to-end for sync) **[from memory]** | Common                 |
| End-to-end encryption        | Server can't read your data                | Actual (optional) **[from memory]**                         | Niche                  |
| Self-hosting / local data    | You own the data                           | Actual, FF, Sure, Kresus, Buckets                           | Niche, core for Pocket |
| No ads / no data resale      | Business model doesn't depend on your data | Paid apps; ad-supported free tiers otherwise                | Differentiator         |
| Hide balances (privacy mode) | Blur amounts in public                     | Copilot, Finary, Bankin' **[from memory]**                  | Niche                  |

### Platform & UX niceties

| Feature                                             | Plain description                                       | Seen in                                                  | How common                    |
| --------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- | ----------------------------- |
| Web + mobile                                        | Same data on both                                       | YNAB, Monarch, LM (weak mobile), Actual (responsive web) | Common                        |
| Home-screen widget                                  | See remaining budget or quick-add from home screen      | Copilot, Wallet, MM, 1M **[from memory]**                | Common on mobile              |
| Quick-add shortcut                                  | Long-press icon or notification shortcut to add expense | Several manual apps **[from memory]**                    | Niche                         |
| Offline mode                                        | Add expenses without signal, sync later                 | Tricount, Actual (local-first), MM                       | Common in manual apps         |
| Dark mode                                           |                                                         | Most                                                     | Table stakes                  |
| Onboarding / templates                              | Guided setup with starter categories                    | YNAB, Monarch                                            | Common                        |
| Demo mode                                           | Try with fake data                                      | Copilot (iOS), Actual                                    | Niche                         |
| Localisation (French, € formatting, comma decimals) |                                                         | Bankin', Linxo, Wallet, Spendee, Actual (Weblate)        | Table stakes for French users |
| Keyboard shortcuts (web)                            | Power use on desktop                                    | Actual, YNAB                                             | Niche                         |
| Undo                                                | Revert last action                                      | Actual                                                   | Niche, highly valued          |

---

## 3. Budgeting methods explained simply

**Zero-based / envelope (YNAB, Actual, Goodbudget, Buckets).** At the start of each month (or when money arrives), you split the money you actually have into envelopes until nothing is left unassigned. Spending comes out of an envelope; if one runs dry you move money from another.

- Pros: strongest control; answers "can I afford this?" per category; handles irregular costs well with sinking funds.
- Cons: needs regular attention (every paycheck, every overspend); a new vocabulary ("ready to assign", "age of money"); falling behind is demotivating. For a single person who wants simplicity, the full method is often more than needed.

**Category limits (classic budget: most trackers, Bankin', Wallet, Spendee, Monarch "category" mode).** Set a monthly cap per category and watch progress bars.

- Pros: intuitive, almost no learning curve, works with imported data.
- Cons: limits are often arbitrary; doesn't show whether the total plan is affordable; many categories = many things to maintain.

**Rolling / carry-over budgets (YNAB, Actual, Copilot optional, Firefly).** Unspent money in a category rolls into next month; overspending reduces next month.

- Pros: fair to lumpy spending (clothes, gifts); encourages saving within a category.
- Cons: balances drift and need occasional reset; slightly harder to explain.

**50/30/20 (Elizabeth Warren and Amelia Warren Tyagi, _All Your Worth_, 2005).** Split take-home pay: 50% needs, 30% wants, 20% savings/debt ([Kiplinger](https://www.kiplinger.com/personal-finance/how-to-save-money/50-30-20-budget-rule-save-money), [SoFi](https://www.sofi.com/learn/content/50-30-20-budget/)).

- Pros: three buckets only; easy to check monthly; good default for setting up.
- Cons: rough guide; doesn't suit very low/high incomes or high-rent cities (Paris); "need vs want" labelling is subjective.

**Pay-yourself-first.** Move a fixed savings amount out on payday (auto-transfer to a Livret A), then spend the rest freely.

- Pros: minimal tracking; savings happen automatically; very low effort.
- Cons: no insight into where the rest goes; doesn't catch overspending until the account is low.

**"Safe to spend" / one number (PocketGuard "In My Pocket", Monarch Flex).** Income minus fixed bills, non-monthly costs and savings goals = one number for everything else, sometimes per day or per week ([Monarch](https://www.monarch.com/blog/flex-budgeting-simplify-your-spending-with-just-one-number), [Penny Hoarder](https://www.thepennyhoarder.com/budgeting/pocketguard-review/)).

- Pros: one glance answers "how am I doing?"; very few categories to manage; good fit for a single person.
- Cons: depends on recurring bills and income being correctly set up; less insight per category; a wrong number destroys trust.

**Track-only (no budget).** Just record and look at reports.

- Pros: zero planning effort.
- Cons: awareness without a target rarely changes behaviour ("tracking isn't budgeting" theme, [Yahoo](https://finance.yahoo.com/news/spent-4-months-tracking-every-020109914.html)).

**Takeaway for a single person who wants simplicity:** a combination tends to work best: fixed costs + savings set aside first (pay-yourself-first), one "left to spend this month" number (safe-to-spend), and optional limits on 2–4 problem categories, with optional rollover. Full zero-based envelopes can be a later "power mode". (This is a synthesis, not a sourced claim.)

---

## 4. Bank sync in France/EU for a self-hosted personal app

### Background

- PSD2 lets licensed third parties (AISPs) read your bank data through official bank APIs with your consent. Running your own AISP needs an ACPR licence and eIDAS certificates (estimated €3k–15k/year for certificates alone, per a vendor blog: [dev.to](https://dev.to/johnfrandsen/self-hosted-bank-account-aggregation-in-2026-after-the-nordigen-free-tier-shutdown-3mdo)), so an individual has to go through an aggregator.
- Consent renewal: since 25 July 2023, EU rules (Delegated Regulation 2022/2360) allow AIS access for up to 180 days before the customer must re-authenticate (was 90) ([Financial Institutions News](https://www.financialinstitutionsnews.com/2022/12/05/sca-amendments-to-apply-from-25-july-2023/)). In practice aggregators and banks often still use 90 days; Actual's docs say Enable Banking access lasts "up to 90 days, some banks less" ([Actual Enable Banking docs](https://actualbudget.org/docs/advanced/bank-sync/enable-banking)). So the app needs a "reconnect your bank" flow every ~3 months.

### Provider status (as of late 2026)

| Provider                                       | Status for an individual self-hoster                                                                                                                                                                                                                                                                                                                        | Cost                                                                                                                                                   | Notes                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GoCardless Bank Account Data (ex-Nordigen)** | **Closed to new signups since July 2025**; existing accounts keep working ([Actual docs](https://actualbudget.org/docs/advanced/bank-sync/), [GoCardless page](https://bankaccountdata.gocardless.com/new-signups-disabled))                                                                                                                                | Was free; paid pricing (e.g. €0.25/requisition) seen in a search snippet **[unverified]**                                                              | Was the default for Actual/Firefly users in Europe. Not an option for Pocket.                                                                                                                                                                                                                                       |
| **Enable Banking** (Finland)                   | **Usable.** A production app runs in "restricted mode" limited to accounts you link yourself; terms allow "personal use of private individuals" ([Enable Banking linked accounts](https://enablebanking.com/docs/api/linked-accounts/), [terms](https://enablebanking.com/terms), [Firefly docs](https://docs.firefly-iii.org/tutorials/data-importer/eb/)) | Free for personal use, sandbox and evaluation ([Dec 2025 changelog](https://enablebanking.com/blog/2026/01/15/enable-banking-changelog-december-2025)) | Requires an HTTPS redirect URL (Pocket's VPS + Cloudflare Tunnel fits), an app key/certificate generated in their control panel, and re-consent every ≤90–180 days. Now the default EU option in Actual and supported in Firefly III. French bank coverage: check in their control panel **[unverified per bank]**. |
| **Salt Edge**                                  | Firefly III docs say Salt Edge stopped free-tier access for Firefly users as of 31 Oct 2025 and support will be removed ([Firefly third-party providers](https://docs.firefly-iii.org/how-to/data-importer/import/third-party-providers/), via search summary)                                                                                              | Sales-led                                                                                                                                              | Not realistic.                                                                                                                                                                                                                                                                                                      |
| **Powens (ex-Budget Insight)** (France)        | B2B only; custom pricing, no individual tier found ([apitracker](https://www.apitracker.io/a/powens), [Capterra](https://www.capterra.com/p/247868/Powens/reviews/))                                                                                                                                                                                        | Custom                                                                                                                                                 | Excellent French coverage but needs a company and contract.                                                                                                                                                                                                                                                         |
| **Bridge (by Bankin')** (France)               | B2B; sandbox available after creating a dashboard account, production pricing via sales ([docs](https://docs.bridgeapi.io/docs/quickstart), [openbankingtracker](https://openbankingtracker.com/bridgeapi-io))                                                                                                                                              | Not public                                                                                                                                             | Not realistic for an individual **[eligibility unverified]**.                                                                                                                                                                                                                                                       |
| **Tink, TrueLayer, Yapily, Plaid EU**          | Enterprise/sales-led ([dev.to comparison](https://dev.to/johnfrandsen/gocardless-bank-account-data-alternatives-what-to-use-when-signups-are-disabled-326d))                                                                                                                                                                                                | Custom                                                                                                                                                 | Not realistic.                                                                                                                                                                                                                                                                                                      |
| **Lunch Flow, Synci (resellers)**              | Paid consumer services that connect EU banks and forward data to Actual/Firefly (via SimpleFIN-compatible endpoint) ([Lunch Flow changelog](https://lunchflow.featurebase.app/changelog/actual-budget-support-and-new-website-pages-dart), [Synci](https://synci.featurebase.app/changelog))                                                                | Paid subscription, price **[unverified]**                                                                                                              | Option if Enable Banking doesn't cover a bank; adds a third party that sees your data.                                                                                                                                                                                                                              |
| **open-banking.io**                            | Vendor claims a certificate-free EU API, ~€3/month ([dev.to](https://dev.to/johnfrandsen/self-hosted-bank-account-aggregation-in-2026-after-the-nordigen-free-tier-shutdown-3mdo))                                                                                                                                                                          | ~€3/month **[unverified, self-promotional source]**                                                                                                    | Unknown track record.                                                                                                                                                                                                                                                                                               |
| **Woob scraping (used by Kresus)**             | Free, open source; logs into your bank website with your credentials ([Woob](https://pypi.org/project/woob), [Kresus](https://yunohost.org/en/app_kresus))                                                                                                                                                                                                  | Free                                                                                                                                                   | Breaks when banks change sites; storing bank passwords is a security liability; screen scraping is discouraged under PSD2 **[from memory]**.                                                                                                                                                                        |

**Realistic conclusion for Pocket:** Enable Banking restricted mode is the only free, official, self-hostable route in 2026. It's still a moving target (GoCardless and Salt Edge both closed free access within a year), so bank sync should be an optional add-on behind a provider interface, never a dependency. Fast manual entry plus file import must work well on their own.

### File import fallback (CSV / OFX / QIF)

- BoursoBank offers QIF and OFX exports from account movements, plus CSV from search results ([BoursoBank help](https://www.boursobank.com/aide-en-ligne/banque/releves-et-documents-bancaires/question/comment-et-sous-quels-formats-puis-je-exporter-mes-mouvements-de-compte-et-de-carte-bancaire-26780)).
- BNP Paribas: CSV/OFX/QIF for roughly the last 90 days; older data only as PDF (third-party guide, [invoicedataextraction](https://invoicedataextraction.com/blog/convertir-releve-bnp-paribas-pdf-excel-pennylane-cegid-ebp)) **[unverified with BNP]**.
- LCL: CSV and OFX; Société Générale: CSV/Excel; Crédit Mutuel/Caisse d'Épargne: CSV, CFONB on pro accounts (third-party, [Lido](https://www.lido.app/fr/releve-bancaire-excel)) **[unverified]**.
- French CSVs aren't standard: semicolon separators, comma decimals, dd/mm/yyyy dates, Latin-1 encoding, different headers per bank and even per Crédit Agricole regional bank ([Lido](https://www.lido.app/fr/releve-bancaire-excel)). An importer needs per-bank column mapping presets, a preview step, and duplicate detection.
- OFX is the most reliable format: it carries a per-transaction unique ID (FITID) that makes duplicate detection easy **[from memory]**. QIF has no IDs and ambiguous dates. CFONB120 is a fixed-width French business format, rarely available to individuals.
- Neobanks (Revolut, N26, Qonto, Shine) generally export CSV; Shine users ask about OFX ([Launchpad HomeBank](https://answers.launchpad.net/homebank/+question/809246)).

---

## 5. Why people quit, and what feels simple

### Why people quit budget apps

- **Manual entry fatigue.** Log everything for a week, miss a day, feel behind, quit ([MoneyPatrol](https://moneypatrol.com/moneytalk/budgeting/app-for-expenses-how-to-log-purchases-without-burnout)). "The manual data entry and endless categories" ([Product Hunt thread](https://www.producthunt.com/p/general/what-s-the-money-app-you-rage-quit-and-what-finally-did-it)).
- **Backlog of uncategorised transactions.** "Strong for two weeks, then a pile of uncategorised transactions I never wanted to open again" ([Product Hunt](https://www.producthunt.com/p/spendalyst/why-did-you-quit-your-last-budgeting-app)). Too many categories are blamed directly ([Product Hunt](https://www.producthunt.com/p/spendalyst/budgeting-categories-are-the-reason-people-quit-money-apps)). (Note: these threads are by people selling apps; anecdotal.)
- **Linking isn't using.** One survey: ~90% of 24–54 year-olds had linked a bank to an app, but only 20% had been active in the past three months (Aite-Novarica 2020, via [Inquirer](https://inquirer.com/business/mint-budgeting-app-shutting-down-tips-20231112.html)).
- **Guilt and a restrictive mindset.** Budgets feel like diets; overspending feels like personal failure, so people abandon the whole thing ([CNBC Select](https://www.cnbc.com/select/why-budgets-dont-work-for-people/)).
- **Irregular income or spending** makes fixed monthly limits feel wrong ([CNBC Select](https://www.cnbc.com/select/why-budgets-dont-work-for-people/)).
- **Price rises and broken trust.** YNAB price increases, poor communication and broken "grandfathering" promises drove people away ([r/ynab 2021](https://lr.us.psf.lt/r/ynab/comments/qlwr7p/the_worst_thing_is_not_the_price_increase), [r/ynab pricing history 2025](https://libreddit.winscloud.net/r/ynab/comments/1ik8su5/ynab_pricing_history_2016_2025)).
- **Bank sync breaks.** Disconnected banks, duplicates and bad data; reluctance to hand over credentials ([DEV](https://dev.to/eastkap/i-built-a-budget-tracker-in-a-weekend-heres-what-i-learned-about-why-people-hate-finance-apps-46km)). Bankin' complaints include sync problems with some banks ([Empruntis](https://www.empruntis.com/rachat-credits/simulation-rachat-credits/reste-a-vivre/applications-gestion-budget/bankin-avis/)). Free sync tiers disappear (GoCardless, Salt Edge, section 4).
- **The app disappears.** Mint shut down in 2024; budgets and customisations didn't carry over to Credit Karma, and data export was clumsy ([NerdWallet](https://www.nerdwallet.com/article/finance/mint-app-closing-what-it-means-how-to-pick-a-new-budget-service), [Intuit community](https://ttlc.intuit.com/community/taxes/discussion/comment-about-forced-migration-from-mint-to-credit-karma/00/3111213/amp)). Maybe Finance folded ([asset sale](https://maybefinance.notion.site/asset-sale)).
- **Ads, upsells and paywalled basics.** Invasive ads in Bankin' ([Empruntis](https://www.empruntis.com/rachat-credits/simulation-rachat-credits/reste-a-vivre/applications-gestion-budget/bankin-avis/)); promotional notifications after Finary's redesign ([lessentieldeleco](https://lessentieldeleco.fr/6643-quelle-appli-choisir-pour-gerer-son-budget/)); custom categories paywalled in Bankin'/Linxo; Splitwise daily expense cap ([Money Crashers](https://www.moneycrashers.com/splitwise-review/)); ads and missing bank import in Money Manager ([App Store](https://apps.apple.com/app/id560481810)).
- **Redesigns that make things harder.** r/ynab users said updates "complicated my use case" ([r/ynab](https://lr.us.psf.lt/r/ynab/comments/ql77om/an_outside_product_managers_perspective_on_ynabs)).
- **Wrong platform.** Copilot has no Android app ([Finny](https://getfinny.app/blog/copilot-money-vs-monarch-money-2026)); Lunch Money's mobile app is weak ([Fincomparelab](https://www.fincomparelab.com/reviews/lunch-money-app-review/)).
- **Numbers you can't trust.** Wallet's forecast doesn't fully include planned payments ([BudgetBakers support](https://support.budgetbakers.com/hc/en-us/articles/7151349344018)); a wrong "safe to spend" number kills trust **[synthesis]**.
- **Not knowing what you spent is the norm.** Over 60% of people didn't know how much they spent last month (Intuit 2020 survey, via [CNBC Select](https://www.cnbc.com/select/why-budgets-dont-work-for-people/)), so the app has to make the answer obvious.

### What people praise as "simple"

- **Few decisions per entry.** 1Money/Money Manager: amount, category, done; "single-tap transaction entry" ([itechguides](https://www.itechguides.com/products/1money/)).
- **No bells and whistles.** Goodbudget is praised for exactly this ([Motley Fool](https://www.fool.com/money/personal-finance/good-budget-review/)); Fudget: "no envelopes, no categories, no graphs" ([Gerald](https://joingerald.com/learn/financial-wellness/financial-planning-apps-manual-entry-features)).
- **One number.** PocketGuard's "In My Pocket" and Monarch Flex "simplify your spending with just one number" ([Monarch](https://www.monarch.com/blog/flex-budgeting-simplify-your-spending-with-just-one-number)).
- **Ease of use beats features.** Bankin' users mainly praise its simplicity ([Empruntis](https://www.empruntis.com/rachat-credits/simulation-rachat-credits/reste-a-vivre/applications-gestion-budget/bankin-avis/)).
- **Works without a bank link.** Tracky: envelopes, no bank connection needed ([App Store FR](https://apps.apple.com/FR/app/id1663043762)).
- **Works offline.** Tricount: add expenses without signal, sync later ([tricount.com](https://www.tricount.com/en/features)).
- **Fair, stable pricing, no ads.** Buckets one-time licence, Lunch Money "your price will never increase" ([Buckets](https://budgetwithbuckets.com/), [Lunch Money](https://lunchmoney.app/blog/an-update-to-our-annual-plan-minimum-effective-march-15-2026)).
- **Short check-ins, not daily chores.** A weekly look at one "discretionary money left" number, or tracking as a 2–4 week diagnostic sprint ([DEV](https://dev.to/dhg/stop-building-budget-apps-expense-tracking-isnt-the-fix-18k6)).

### Design implications for Pocket (synthesis, not sourced)

- Entry in under 5 seconds from the Android home screen (widget/shortcut), amount-first, last-used categories on top.
- Default to ~8–12 categories; never force categorisation (an "uncategorised" bucket is fine, with a gentle "review 3 items" prompt).
- Lead with one number ("left to spend this month"), categories second.
- No guilt UI: neutral colours for overspend, easy "move money" fix, no streak punishment.
- Recurring bills and payday-based month start so the number is right.
- Bank sync optional; CSV/OFX import with French presets and dedupe as the reliable path.
- Full export (CSV/JSON) from day one; self-hosted means no shutdown risk.
