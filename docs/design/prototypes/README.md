# Prototypes

Screens are redesigned as clickable prototypes first, then built. A prototype shows the look and the behaviour the owner approved. This folder is the copy every agent works from: it needs no account and no access to the conversations where it was made.

Nothing here ships: no app may import from this folder, and Biome doesn't check it.

| Prototype           | Screen                                    | Open it                                              | See it without a browser                                                                                                     | Status                                  |
| ------------------- | ----------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Home                | Accueil                                   | [home/index.html](home/index.html)                   | [phone 1](home/shots/phone-1.jpg), [phone 2](home/shots/phone-2.jpg), [desktop](home/shots/desktop.jpg)                      | Locked by the owner on 16 December 2026 |
| Comptes             | Comptes                                   | [comptes/index.html](comptes/index.html)             | [phone 1](comptes/shots/phone-1.jpg), [phone 2](comptes/shots/phone-2.jpg), [desktop](comptes/shots/desktop.jpg)             | Locked by the owner on 16 December 2026 |
| Plan                | Plan                                      | [plan/index.html](plan/index.html)                   | [phone 1](plan/shots/phone-1.jpg), [phone 2](plan/shots/phone-2.jpg), [desktop](plan/shots/desktop.jpg)                      | Locked by the owner on 17 December 2026 |
| Activité            | Activité                                  | [activite/index.html](activite/index.html)           | [phone 1](activite/shots/phone-1.jpg), [phone 2](activite/shots/phone-2.jpg), [desktop](activite/shots/desktop.jpg)          | Locked by the owner on 17 December 2026 |
| À venir             | À venir                                   | [avenir/index.html](avenir/index.html)               | [phone 1](avenir/shots/phone-1.jpg), [phone 2](avenir/shots/phone-2.jpg), [desktop](avenir/shots/desktop.jpg)                | Locked by the owner on 17 December 2026 |
| Rapports            | Rapports                                  | [rapports/index.html](rapports/index.html)           | [phone 1](rapports/shots/phone-1.jpg), [phone 2](rapports/shots/phone-2.jpg), [desktop](rapports/shots/desktop.jpg)          | Locked by the owner on 17 December 2026 |
| Clôture             | Clôture de novembre, and the closed month | [cloture-point/index.html](cloture-point/index.html) | [phone](cloture-point/shots/phone-1.jpg), [desktop](cloture-point/shots/desktop.jpg)                                         | Locked by the owner on 17 December 2026 |
| Point de la semaine | Point de la semaine                       | [cloture-point/index.html](cloture-point/index.html) | [phone](cloture-point/shots/phone-2.jpg), [desktop](cloture-point/shots/desktop.jpg)                                         | Locked by the owner on 17 December 2026 |
| Abonnements         | Abonnements                               | [abonnements/index.html](abonnements/index.html)     | [phone 1](abonnements/shots/phone-1.jpg), [phone 2](abonnements/shots/phone-2.jpg), [desktop](abonnements/shots/desktop.jpg) | Locked by the owner on 17 December 2026 |
| Découverte | The first-run tour, setup in four steps, _Découvrir Pocket_ | [decouverte/index.html](decouverte/index.html) | [tour](decouverte/shots/phone-1.jpg), [tour and plan](decouverte/shots/phone-2.jpg), [setup and after](decouverte/shots/phone-3.jpg), [desktop](decouverte/shots/desktop.jpg) | Locked by the owner on 28 December 2026 |

**Locked** means: build it as it is, and don't redesign it unless the owner asks. When a screen's doc in [screens/](../screens/) or its spec says something else, the doc wins if it is newer than the lock, because it also covers what the prototype never showed. Report any other disagreement instead of choosing.

Open `index.html` in a browser: no server is needed. The page loads its two fonts from Google, so it looks slightly different offline. Its own text is in English, the prototype inside is in French. The buttons at the top play each situation.

## The owner's rules for every screen

- Keep the deployed month header, dock and sidebar. On scroll the header shrinks and keeps the page's colour. Never a grey bar.
- _Reste à dépenser_ is the forecast, and the app's one headline figure.
- Reuse the parts of the locked screens. No new shape or colour without a strong reason: the first Comptes version was rejected for that.
- Nothing is drawn at the pocket's bottom: no line, stitching or shadow.
- What can be pressed is exactly what is drawn.
- Say a thing once, or when asked. No permanent explanation, no repeated amount.
- Alignment and padding matter. Simplify, but don't remove what is useful.
- No red and no guilt. Planned money is in pencil (slanted), real money in ink.
- Design the next screen as a prototype here before any app code.

## Home: what was locked

| Part           | Decision                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Slips          | One per thing to do, above the pocket. The front one has its button, the others show their name. First-use tips use the same slips, once   |
| Pocket, page 1 | _Reste à dépenser_ in the yellow stroke, then per day and until Sunday, both from the same forecast                                        |
| Pocket, page 2 | One row per account: today's balance, then the one planned for the month's end. Swipe, dots or arrow keys. Both pages have the same height |
| Spending lines | Thick bars in plan order. The colour left is the money left. Amounts appear when a line opens                                              |
| À venir        | Tear-off tickets, joined when they fall on the same day                                                                                    |
| Comptes        | The main account's path, the other accounts, then the filled pots                                                                          |
| +              | Hold or hover gives _Tester un achat_                                                                                                      |

<a id="comptes"></a>

## Comptes: what was locked

See the [Comptes redesign spec](../../superpowers/specs/2026-12-16-comptes-redesign-design.md) and [differences from the prototype](../../superpowers/specs/2026-12-16-comptes-redesign-design.md#where-the-build-will-differ-from-the-prototype).

| Part         | Decision                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slips        | Transfers to confirm, and a warning when the account will go below zero                                                                                                                                 |
| Blue pocket  | The current account leads, with its line: solid to today, dotted to the month's end. Drag, tap or arrow keys read any day. The other everyday accounts are plain rows, and their total is at the bottom |
| Épargne      | Total in the heading. Compact filled pots in one row: name, amount, goal. Savings in no pot are one line with _Répartir_                                                                                |
| Prêts        | Home's bars, filling with what is repaid, with the end date. A loan opens in place to try paying more a month                                                                                           |
| Pot page     | Amount per month with − and +, its result in words, and _Viser_ the goal in one tap                                                                                                                     |
| Account page | Balance, when it was last checked, then one list layout for what is coming and for the past                                                                                                             |
| Desktop      | The list on the left, the detail always open on the right                                                                                                                                               |
| Star         | Becomes _Visible à l'accueil_ in the account's menu                                                                                                                                                     |

## Plan: what was locked

| Part                      | Decision                                                                                                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                    | The deployed month header. One _Ligne_ button takes the place of the settings button and offers every kind of line, a purchase in several payments, a provision, and the groups                                |
| Pocket                    | _Marge prévue_ in pencil, then the month's income as one thick bar: fixed bills, everyday spending, savings, and the margin in yellow. A part opens its section                                                |
| Plan over income          | The pocket says _Il manque_, a mark shows where the income stops, and a slip offers to take the amount from another line                                                                                       |
| Lines                     | One bar per line, as long as its amount, compared within its section. Lines of one group touch and share a colour. One short word says when: _le 5_, _35 € par semaine_                                        |
| Long sections             | Above eight lines, a group of three or more folds into one bar with its total                                                                                                                                  |
| Group totals              | Not in the list. They are in the line's editor, and on a folded group                                                                                                                                          |
| Yearly and one-off bills  | In the list only in their month, and in _Ce qui change_ before that. A bill paid by its pot has an outline, no fill, and counts in no total                                                                    |
| Line editor               | Amount first, with − and +, then what it means in one sentence, then the settings. _Enregistrer_ appears with the first change and stays at the bottom. On a phone it shows the new margin and the dock leaves |
| This month or every month | _Dès décembre_ or _Décembre seulement_, beside the new amount. It replaces _Montants différents_                                                                                                               |
| Real spending             | Only inside a spending line: five months, then _Prévoir 75 €_ when the plan is off by more than 5 %. No suggestion for irregular or carried-over lines                                                         |
| Mois après mois           | Thirteen months of margin, the tightest one named, then only the lines that change. A month opens its plan                                                                                                     |
| Abonnements               | A page inside Plan, by next payment. Its [own prototype](#abonnements), locked later, replaces the short version drawn here                                                                                    |
| Desktop                   | The plan on the left, the editor always in view on the right. The pocket follows while typing. With no line selected, the right side shows the months                                                          |

The owner approved the four motions listed at the bottom of its page (one new, three changed) on 17 December 2026. See the [implementation review](../motion/references/plan-redesign.md).

Two decisions change the current [Plan](../screens/plan.md) doc, which is older than the lock: Plan now shows real spending inside a line, and group totals leave the list. The build updates that doc.

## Activité: what was locked

| Part               | Decision                                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header             | The deployed month header. One search button takes the place of the settings button. On a computer the search field sits in the header                                                         |
| Pocket, page 1     | _Dépensé au fil du mois_: everyday spending, without bills, transfers or what a pot paid for. One bar splits it by line, in the lines' colours, largest first                                  |
| Pocket, page 2     | _Entrées et sorties_: income, bills and loans, transfers. Each row lists its operations                                                                                                        |
| One line           | Press a part of the bar. The pocket gives that line's total and what it has left or _20 € de trop_, the other parts dim, the list follows. Press it again, or ×, to come back                  |
| Rows               | What was bought comes first, then its line in small text. The tile has the line's colour and icon, dashed when unplanned. Transfers and what a pot paid are in lighter ink                     |
| Days               | Newest first, sticky. A day shows its total only when it has several expenses. That total includes bills                                                                                       |
| Search             | Covers every month. Words combine, and match a name, line, tag, account, month or amount (_courses novembre_). The pocket totals the results. Before typing: tags, lines and accounts to press |
| Yellow             | Only marks the words found                                                                                                                                                                     |
| An expense         | Its page is the form. _Enregistrer_ appears with the first change, with the new _Reste à dépenser_. On a phone the dock leaves                                                                 |
| Unplanned expense  | The lines are offered under its amount, and nowhere else on the page. Choosing one says what it would have left                                                                                |
| Menu of an expense | _Refaire aujourd'hui_, _Séparer une partie_, _Supprimer_                                                                                                                                       |
| Noté deux fois ?   | A slip when two devices recorded the same amount, line and day. It compares them and never deletes on its own                                                                                  |
| Empty month        | No pocket: one sentence and one button                                                                                                                                                         |
| Desktop            | The list on the left, the expense on the right. With none selected, the right side shows each line as a bar, with its amount                                                                   |

The owner locked the page knowing three changes to earlier rules:

- **A figure.** [Composition](../12-composition.md) now reflects the spending figure on Activité. Home retains the forecast.
- **Filters.** The chips _Ligne_, _Étiquette_, _Compte_, _Type_ and _Période_ go, and with them choosing several lines at once or a range of dates.
- **_Faire le point_** leaves the screen. Home's slip still offers it at the end of the week.

The [Activité guide](../screens/activity.md) covers these changes and direct editing. On 17 December 2026 the owner separately approved all three motions on web and Android, including reduced motion. See [the catalogue](../motion/coverage.md#interaction-activity.pocket.filter). The prototype retains its original decision table.

## À venir: what was locked

Its question: where will I be in a year, and what happens before then? [Plan](../screens/plan.md) already shows thirteen margins, so this screen adds them up.

| Part                     | Decision                                                                                                                                                                                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                   | The title, with a back arrow to Plan on a phone, where the dock keeps Plan selected. One _Projet_ button                                                                                                                                                          |
| Pocket                   | _De côté fin décembre 2027_ in pencil: everything the pots will hold. Under it, the margin that builds up until then, marked in yellow. The two are never added together                                                                                          |
| Columns                  | One per month: put aside in white, margin in yellow above it. Drag, tap or arrow keys read a month, and the last line says what happens in it                                                                                                                     |
| No pots                  | The figure becomes the margin that builds up                                                                                                                                                                                                                      |
| Ce qui change            | Home's tickets, only for what breaks the routine in the next twelve months: a yearly bill, a last payment, a project. A ticket opens its month                                                                                                                    |
| Mois après mois          | One bar per month, as long as its margin. The tightest month is named in the heading. What happens in a month is written beside its name                                                                                                                          |
| A month                  | Opens in place: income, bills at a fixed date, everyday spending, savings, then what is put aside and what is left to repay. _Ouvrir le plan de mars_ goes further                                                                                                |
| Ligne par ligne          | Replaces _Vue année_, on the phone too. One row per line, 18 small columns: strong colour for the past, pale for the plan, both for the current month. One marker picks the month and one column gives its amounts. _Revenus_, _À date fixe_ and _Épargne_ unfold |
| Prévoir un projet        | Type a price. Pocket gives the earliest month that never empties a margin, the amount per month from January, and the smallest margin left. A later month can be chosen. _Ajouter au plan_ creates the pot and its monthly saving                                 |
| A month that falls short | A slip above the pocket. When one bill is the cause and spreading it is enough, _Préparer_ divides it over the months before and shows each new margin first. Otherwise _Voir_ opens the month                                                                    |
| No plan yet              | No pocket: one sentence and one button                                                                                                                                                                                                                            |
| Desktop                  | Pocket and months on the left, tickets and lines on the right. Reading a month in the pocket moves the lines to the same month                                                                                                                                    |

The owner locked the page knowing these changes:

- **The year table goes.** Every amount is no longer visible at once, a cell no longer opens its operations, and the marks for a month over its plan or changed after closing disappear.
- **Voyage stops in June**, as in the app, so July's margin is 782,35 €. The locked Plan prototype lets it continue and shows 582,35 €. Follow the app.

The lock also settles two directions in [12-composition.md](../12-composition.md) differently: the tickets show what changes over twelve months, not the coming month's payments, and the months are bars, not dated rows. These and the list above change the [À venir](../screens/ahead.md) doc, which is older than the lock. The build updates both docs.

The owner approved following the selected month and dimming the other columns, moving the marker and opening a month inline on web and Android. Reduced motion updates directly. See the [implementation review](../motion/references/outlook-redesign.md).

## Rapports: what was locked

Its question: what did I manage to save, and what decided it? Activité shows what was bought in a month and À venir looks ahead. This screen looks across the closed months.

| Part                       | Decision                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header                     | The title, with a back arrow to Plan on a phone, where the dock keeps Plan selected. No button                                                                                                                                             |
| Pocket                     | _Épargné de juillet à novembre_ in ink, then one sentence: how much a month, and what share of the income. Only closed months count                                                                                                        |
| Columns                    | One per month, up to twelve, across the full width. White is the saving that was planned, yellow is what was left at the end of the month and went to a pot. The month in progress is drawn, with what is still to come in a fainter white |
| One control                | Tap, drag or arrow keys read a month, and the whole page follows. The same month again, × or Escape comes back to all of them. It replaces _6 mois / 12 mois_ and the month switcher                                                       |
| Où sont passés tes 2 580 € | Four of Home's bars: _À date fixe_, _Hors plan_, _Au fil du mois_, _Épargné_. Largest average first, and the order never moves while months are read. Averages a month in whole euros, or one month to the cent                            |
| Under the bars             | What was spent, and what was kept for the next month or came from the one before, so the figures add up to the income                                                                                                                      |
| A month against the usual  | _d'habitude 484 €_ beside a bar when the closed month is more than 10 % away from the average                                                                                                                                              |
| A bar                      | Opens in place: each line with its months as small columns, its amount, and the plan when it differs. On a computer _Au fil du mois_ starts open                                                                                           |
| Ce qui n'était pas prévu   | The share of the planned margin it took. Then what comes back: the same name in at least three months and 60 % of them, with its cost a month. The rest is _Achats ponctuels_                                                              |
| Prévoir                    | Adds one of them to the plan from the next month. The amount is rounded up, with − and +, and the margin it leaves is said before saving. It can be undone                                                                                 |
| While reading a month      | That section becomes _Pas prévu en octobre_: the four largest purchases, then the others together                                                                                                                                          |
| A month to close           | A slip above the pocket with _Clôturer_. The month isn't counted until then                                                                                                                                                                |
| A month that went over     | _60 € dépensés de plus que tes revenus_ (the owner's words of 21 Dec; the prototype keeps its first version), under the bars. No colour, no warning                                                                                                                                                                      |
| First month                | No pocket: one sentence and one button                                                                                                                                                                                                     |
| Desktop                    | Pocket and unplanned purchases on the left, bars on the right                                                                                                                                                                              |

The owner locked the page knowing what goes:

- **The exact table.** Income, spending and savings of every month are no longer side by side. They are read one month at a time, and the columns' spoken text gives the saved amount.
- **Group totals.** _Logement_ or _Abonnements_ have no total here. Lines show under the four bars.

These change the [Rapports](../screens/reports.md) doc and its two charts in [08-data-viz.md](../08-data-viz.md), including _Voir en tableau_ for this screen. Both are older than the lock. The build updates them.

The owner answered the two questions listed on the page on 18 December 2026 (D14):

- **Android.** Rapports comes to the app, opened from Plan, as proposed.
- **A line for surprises.** _Prévoir_ on _Achats ponctuels_ creates a line at the monthly average of unplanned spending, and purchases outside the plan count in it. _Reste à dépenser_ therefore starts lower every month. See [Plan § The surprises line](../screens/plan.md#the-surprises-line).

The owner approved the three changed motions listed at the bottom of its page on web and Android on 18 December 2026 (D14). See [the motion decisions](../motion/references/reports-close-redesign.md).

<a id="cloture-point"></a>

## Clôture and Point de la semaine: what was locked

One prototype for both, because they work the same way. Clôture asks where the month's leftover goes. The check-in asks if anything from the week still needs you.

**Both**

| Part      | Decision                                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Slips     | Home's, but the front one is tall: one question and its answers. The others show their name. There is no step count, the stack says what is left |
| An answer | The slip drops into the pocket, which moves up to take its place. The next slip is in front. Every answer can be undone                          |
| The end   | After the last slip the pocket closes with the yellow stroke across its top, the same one as on +                                                |
| Header    | × to leave, what is done is kept. Once finished, a back arrow. No dock on a phone                                                                |
| Desktop   | Slips and pocket on the left, the detail on the right                                                                                            |

**Clôture**

| Part                   | Decision                                                                                                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pocket                 | _Il devrait rester_ in pencil while a bill isn't confirmed, then _Reste de novembre_ in ink, with the planned margin under it                                                            |
| Bar                    | Plan's bar with what really happened: fixed, everyday, unplanned (dashed outline), savings, and the leftover in yellow. Money carried to the next month counts in everyday spending      |
| One bill to confirm    | _Valider 68 €_, _Autre montant_, _Pas payée en novembre_                                                                                                                                 |
| Several bills          | One slip, all ticked. Untick what wasn't paid, press an amount to change it, one button for all of them                                                                                  |
| Où vont les 126,40 € ? | Comptes' filled pots. Choosing one shows its later level and balance. Or _En décembre_, with what it adds per day. Nothing is chosen in advance, and _Clôturer_ without a choice says so |
| Sharing                | − and + send part of it to the pot, by 10 €. The rest goes to December, with its amount                                                                                                  |
| A month that went over | _Il a manqué 150 €_. The pots go down instead. A pot that holds less gives what it has, and the rest comes off December                                                                  |
| Nothing left           | One sentence and _Clôturer novembre_                                                                                                                                                     |
| Novembre en détail     | One sum, from income to the leftover. A row opens on its lines, with the plan in pencil beside the amount only when they differ. It replaces the table and its second list of totals     |
| Closed month           | The same page: where the money went, the pot, the transfer to make with _C'est fait_, then the detail. _Rouvrir_ is in the menu. A late purchase is one line under the sum               |

**Point de la semaine**

| Part                 | Decision                                                                                                                                                                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slips                | One per unplanned purchase, then the bank balance                                                                                                                                                                                                                                                                          |
| Pocket               | _Dépensé cette semaine_ with one column per day, and under it _Reste à dépenser_ and the amount per day. Yellow is what has no line yet                                                                                                                                                                                    |
| Columns              | Tap, drag or arrow keys read a day, and its purchases are listed under the pocket                                                                                                                                                                                                                                          |
| A purchase           | The everyday lines, each with what it has left this month. Choosing one raises _Reste à dépenser_ by what that line still had planned (with no surprises line; with _Imprévus_ the engine's figure, which can stay or go down: [Point de la semaine](../screens/weekly-check-in.md)). _Laisser hors plan_ is an answer too |
| Balance              | _Ta banque affiche ce solde ?_ with _Oui_, _Non, corriger_ and _Plus tard_                                                                                                                                                                                                                                                 |
| Finishing            | The check-in is done after the last slip. No _Terminer_ button                                                                                                                                                                                                                                                             |
| Budget de la semaine | One of Home's bars per weekly line                                                                                                                                                                                                                                                                                         |
| La semaine prochaine | Home's tickets, then what the current account will hold after them                                                                                                                                                                                                                                                         |

The owner locked the page knowing these changes:

- **Sharing the leftover.** Today all of it goes to one place. A closed month has to store two amounts.
- **No _Terminer_.** _Plus tard_ on the balance also finishes the check-in.
- **_Laisser hors plan_ is remembered**, so the purchase isn't asked about again.
- **No links to Activité** from the month's lines. Since 23 December, a _Hors plan_ purchase opens its own operation.

These change the [Clôture](../screens/month-close.md) and [Point de la semaine](../screens/weekly-check-in.md) docs, which are older than the lock: the steps and their count, differences in words, and the table. The build updates both docs.

Not drawn: an earlier month still open, a week across two months, no pots yet, a partial first month. The docs' rules for them stand.

The owner approved the four changed motions listed at the bottom of its page on web and Android on 18 December 2026 (D14). The data the lock needs is approved too: a closed month stores its two amounts, and _Laisser hors plan_ is remembered. See [the motion decisions](../motion/references/reports-close-redesign.md).

<a id="abonnements"></a>

## Abonnements: what was locked

Its question: is this one still worth it? It shows what comes out next, what each one costs in a year, and the months without it.

| Part                 | Decision                                                                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Header               | The title, with a back arrow to Plan on a phone, where the dock keeps Plan selected. One _Nouveau_ button. On a computer it keeps its entry in the sidebar                                                                     |
| Pocket               | _Par mois en moyenne_ in pencil, then the cost per year and its share of the income                                                                                                                                            |
| Columns              | One per budget month, for twelve months, with what is really taken. A month with a yearly bill stands out. Tap, drag or arrow keys read a month. The same month again, × or Escape comes back                                  |
| List                 | By next payment, in two parts: _D'ici au 4 janvier_ (the end of the budget month) with what is left to pay, then _Plus tard_                                                                                                   |
| A row                | Home's bar, as long as what it costs in a year, with the next date and the price really taken. A yearly price ends with _/an_                                                                                                  |
| An open row          | Opens in place: cost per year, or the monthly average of a yearly one, what was paid since the first payment in Pocket, and the previous price. Then _Tester sans_, _Autre prix_ and _Modifier_, which opens the line's editor |
| Tester sans          | Sets one or several aside. The figure drops, and the money kept turns yellow in each month. The row gets an outline. A payment already made this month is never counted as kept. Nothing is saved                              |
| Arrêter              | In Plan's tray: _Dès maintenant_ or after the next payment, and the months follow the choice. It says to cancel with the company too. On a phone the dock leaves                                                               |
| Arrêtés              | At the bottom, with _Reprendre_. One that stops later shows _dernier paiement_ and can be kept                                                                                                                                 |
| A price that went up | A slip above the pocket when the last payment was corrected to another amount. _Mettre à jour_ uses it from now on                                                                                                             |
| Nouveau              | Amount, name, every month or every year, and the day. Typing the name of a bill already in the plan offers to count that one here instead of creating a second one                                                             |
| Yearly ones          | _Me prévenir_, a week or a month before                                                                                                                                                                                        |
| None yet             | No pocket: one sentence and one button                                                                                                                                                                                         |
| Desktop              | Pocket, tray and stopped ones on the left, the list on the right                                                                                                                                                               |

The owner locked the page knowing these changes:

- **Stopping.** _Arrêter_ archives the line now, or sets its last month. Its past payments stay.
- **The reminder is new** and has to be saved with the line. The proposal is a slip on Accueil that day, without a phone notification.
- **Plan's short list goes.** This page takes its place.

The figures keep the rules of the [Abonnements](../screens/subscriptions.md) doc. Its layout, its interactions and its permanent note are older than the lock. The build updates that doc.

Not drawn: one that repeats every few months, one that starts later. The doc's rules for them stand.

The owner approved inline subscription expansion and the trial countdown with yellow savings on web and Android, including immediate reduced-motion updates. Both pockets share the approved month reader. See the [implementation review](../motion/references/outlook-redesign.md).

<a id="decouverte"></a>

## Découverte: what was locked

Five gestures on an example month, then setup in four steps, then one slip at a time on each screen. Decisions, copy, rules and lanes are in the [onboarding design](../../superpowers/specs/2026-12-28-onboarding-design.md). The owner locked it on 28 December 2026 on its first version, with its five new motions on web and Android, reduced motion included, and knowing the three earlier decisions it changes: Home's "no separate tour", the six-step setup, and line names always typed by hand. The slips on the other screens are drawn, not playable: the design has their rules.

## Change or check one

`index.html` is generated. Edit the parts beside it (`app.js` holds the example data, the wording and the behaviour), then run:

```bash
sh docs/design/prototypes/home/build.sh
```

```bash
sh docs/design/prototypes/comptes/build.sh
```

```bash
sh docs/design/prototypes/plan/build.sh
```

```bash
sh docs/design/prototypes/activite/build.sh
```

```bash
sh docs/design/prototypes/avenir/build.sh
```

```bash
sh docs/design/prototypes/rapports/build.sh
```

```bash
sh docs/design/prototypes/cloture-point/build.sh
```

```bash
sh docs/design/prototypes/abonnements/build.sh
```

```bash
sh docs/design/prototypes/decouverte/build.sh
```

The checks drive Chrome through the repo's Playwright (`pnpm install` first). Run them with `node` from a scratch folder, because they write their screenshots where they run.

| Check                                | What it plays                                                                                                                                                                                              |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `home/checks/behaviour.mjs`          | Hold and hover on +, the arithmetic, the slips, opening a line, widths from 320 to 1440 px                                                                                                                 |
| `home/checks/pager.mjs`              | Swipe, dots, arrow keys and mouse drag between the pocket's two pages                                                                                                                                      |
| `home/checks/touch-zones.mjs`        | What each point of the pocket opens                                                                                                                                                                        |
| `comptes/checks/behaviour.mjs`       | Sums, reading a day, transfers, pots, loans, the warning, menus, widths from 320 to 1440 px                                                                                                                |
| `plan/checks/behaviour.mjs`          | Sums and months to the cent, editing for one month or for good, several payments, provisions, a plan over income, folding, the live margin on a computer                                                   |
| `plan/checks/widths.mjs`             | Every situation from 320 to 1440 px                                                                                                                                                                        |
| `activite/checks/behaviour.mjs`      | Every total against the rows below it, search, giving a line, correcting, splitting, deleting by swipe, doubles, months, returning to the same place                                                       |
| `activite/checks/widths.mjs`         | Every situation from 320 to 1440 px                                                                                                                                                                        |
| `avenir/checks/behaviour.mjs`        | Margins and balances against the À venir doc, every month adding up, reading a month by mouse, finger and keys, projects, spreading a bill, undo                                                           |
| `avenir/checks/widths.mjs`           | Every situation from 320 to 1440 px, with overlapping or cut text                                                                                                                                          |
| `rapports/checks/behaviour.mjs`      | Every month against the app's own table, bars and lines adding up, reading a month by mouse and keys, what comes back, adding it to the plan, undo                                                         |
| `rapports/checks/widths.mjs`         | Every situation from 320 to 1440 px, phone and computer                                                                                                                                                    |
| `cloture-point/checks/behaviour.mjs` | The month and the week adding up, confirming one or five bills, sharing the leftover, a month that went over, closing and reopening, sorting purchases, the balance, undo, reading a day by mouse and keys |
| `cloture-point/checks/widths.mjs`    | Every situation from 320 to 1440 px, phone and computer                                                                                                                                                    |
| `abonnements/checks/behaviour.mjs`   | Totals against the Abonnements doc, months adding up, reading a month by mouse and keys, trying without, stopping now or later, prices, adding one, undo                                                   |
| `abonnements/checks/widths.mjs`      | Every situation from 320 to 1440 px, phone and computer                                                                                                                                                    |
| `decouverte/checks/behaviour.mjs` | The five gestures by drag, tap and keyboard, going over the plan, setup's sums, widths from 320 to 1440 px |
| `*/checks/shots.mjs`                 | Screenshots of every state (`d` for dark)                                                                                                                                                                  |

## Known limits

Checked in Chrome only: no Safari, real phone or screen reader. Figures are the example budget on 10 December, and some of the past is invented (Home's line history from July to October, Comptes' operations in November, Plan's crèche and its long list of lines, Activité's November and its double entry, À venir's daily spending from July to October, its sofa and its property tax, the names of Rapports' unplanned purchases and its full-year example, Clôture's unplanned purchases, five of Abonnements' eight lines and its price change). Rapports' monthly totals are the app's own. More than twelve months and a partial first month aren't drawn there. On À venir, the first month of use and a bill larger than its pot aren't drawn. In the Plan and Activité prototypes an amount can split over two lines, because their space before € is an ordinary one. Use a non-breaking space. On Activité, refunds, balance corrections and entries from before Pocket aren't drawn. On Plan, the group manager, _À venir_ and the archived lines are buttons only. Comptes has no archived accounts in the prototype. Loading, offline and large-text states aren't drawn. Trying a bigger loan payment ignores interest, which Pocket doesn't track.

The same eight pages are published privately in the owner's Claude account: [Home](https://claude.ai/artifact/LPQXA5viFJGfCnYLpxGAKu), [Comptes](https://claude.ai/artifact/6KiWVg8J9dgeUeMEB4uMMS), [Plan](https://claude.ai/artifact/MsujpF7bKwuS5aUbB2vQfx), [Activité](https://claude.ai/artifact/6BSQvxSYiGpHebNz383wQV), [À venir](https://claude.ai/artifact/51sVTJ54ZJiUjnjwuZQ9Gg), [Rapports](https://claude.ai/artifact/9xtxHyHbPa2mZ45ewZM6ua), [Clôture and Point de la semaine](https://claude.ai/artifact/DuCXCPuM3JQLGHbnArTDqE), [Abonnements](https://claude.ai/artifact/S1AckDJRqFRQGu5YXqsV1j). The files here are identical to them, so no agent needs those links.

## Actions added after the locks

The owner approved these on 23 December 2026. None changes a screen at rest, apart from the tile and the buttons named here.

| Screen | What was added |
| --- | --- |
| Point de la semaine | _Nouvelle ligne_, a tile among the lines offered for a purchase |
| Comptes | Rows under _D'ici au 4 janvier_ open their line in Plan (refused on 16 December) |
| Comptes, a loan | The monthly payment just tried can be kept, shown only once the amount has changed |
| Clôture | A _Hors plan_ purchase in _en détail_ opens its operation |
| Home | _Opérations_ on the bars of a past month not closed yet |
| Abonnements | _Juste cette fois_ when a price went up |
| Android launcher | _Revenu_ and _Virement_ beside _Dépense_ |
| Comptes and Add, a transfer | _Inverser le sens_, a button beside _De_ and _Vers_ (24 December) |
| Add | The lines stay under _Créer « … »_ when the name typed is new (24 December) |

Not added: a `+` key on the keypad, and editing several operations at once (later).
