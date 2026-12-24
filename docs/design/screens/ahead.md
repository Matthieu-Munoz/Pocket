# À venir

[Locked design](../prototypes/README.md#à-venir-what-was-locked) · [Motion decisions](../motion/coverage.md#interaction-ahead.pocket.read) · [Play the reader](../motion-library.html#interaction-ahead.pocket.read)

## Entry points

Open _Mois après mois_ in Plan or use the web navigation. The phone keeps Plan selected and offers Back and _Projet_. Web uses `/ahead`, Android uses `/(tabs)/plan?view=ahead`. Older web year links redirect to `/ahead#lines`. A pot or loan link from Comptes opens the first forecast month with its individual balance. The selection follows subsequent month openings.

## Reading the year

The pocket answers how much the pots will hold at the end of the next twelve budget months. White shows the projected pot balance. Yellow shows the sum of margins from next month through the selected month. Keep the two separate. With no pots, use cumulative margin as the figure and explain that it assumes no further spending. Keep signed amounts in text even when the chart has no positive height.

The first of thirteen columns represents the current month. Tap, drag or use the arrow keys to read a month and move the marker on _Ligne par ligne_. Tap it again or close to reset. On the web, Home, End and Escape also work. Both readers expose the month as an adjustable value.

_Ce qui change_ uses tickets for exceptions over the whole year, including annual bills, projects and final payments. Each opens its month. A purchase with no date says its month where a ticket has its day (_en janvier_), after the month's dated tickets. _Mois après mois_ compares twelve margins on one scale. Name the tightest month or put the first shortfall on a slip. A bar opens income, fixed bills, everyday spending, savings, projection notes, pot balances and remaining debt in place. _Ouvrir le plan_ continues to that month. Only the uncovered part of a provisioned bill reduces margin.

In an open month, each figure opens on the lines it is made of, which add up to it. A bill its pot pays whole says _avec sa poche_ instead of an amount. A line opens its editor on that month. A note about a pot opens the pot, the pot or loan followed from Comptes opens its page, and the end-of-month sentence opens on the pots with money and the loans still to repay. An archived pot's note leads nowhere.

On the web the month read stays in the address as `read` and the open month as `month`, so Back from a line or a pot finds the page as it was left. They replace the history entry rather than add one.

## Ligne par ligne

Show up to five earlier months, the current one and twelve forecasts. A single marker selects the column for the amounts. Strong colour records actuals, lighter colour shows the plan and the current month can have both. Expand _Revenus_, _À date fixe_ or _Épargne_ to see individual lines. A line's name opens its editor on the month shown, _Hors plan_ stays plain. The month's words open the list of months. The shared projection supplies closed figures and actuals. The old web table, per-cell links and closing markers are retired.

Under 300 px wide (a phone at 200 % zoom), the chart stacks: each name sits above its strip and amount, and nothing scrolls sideways (D14.5, supersedes D12's first point). The month track spans the full width above the stacked rows, since a strip column of about 60 px at 195 px can't hold two month captions (D15). The scrubber reads the same columns and keeps its keys and its adjustable value.

On large screens the pocket and margins sit on the left, tickets and the timeline on the right.

## Projects and shortfalls

For a price in cents and a horizon of N months, round the monthly contribution up to a cent. Test every affected margin from next month through the target. Offer the earliest affordable target, allow later affordable choices and show the smallest remaining margin. For 1 200 € in the example, March costs 400 € a month and leaves at least 152,36 €. If no target fits, show the highest affordable price over the next twelve months. For each horizon, multiply the smallest margin so far by the month count and take the largest nonnegative result. A savings account is required: without one, _Ajouter un compte épargne_ makes it and the project comes back as it was typed. Enter or the keyboard's _Terminé_ saves. Once saved, the project's month opens. On the web, _Fermer_, Escape, the scrim, the browser's arrows and links ask before what was typed is lost, as Android's sheet does.

Save a new pot, its time-limited monthly saving and a planned one-off purchase paid from that pot in one local change. Any rounding surplus stays in the pot. _Préparer_ instead links the existing yearly or one-off bill, removing its direct cost from that month's margin before testing the contributions. Show each revised margin before saving. If spreading cannot cover the gap, _Voir_ opens the month. Recheck the schedule and balances on save. Undo restores the previous rows unless another change intervened.

## States

Read the local store offline. Keep loading placeholders still. If there are no active lines, show _Rien de prévu pour l’instant_ and _Ajouter une ligne_. With reduced motion all amounts, highlights, expanded details and the marker update directly.

## The example

Today is jeudi 10 décembre 2026; Pocket has been used since juillet 2026. Base monthly plan ([README.md](README.md#example-data)): income 2 580 €; bills 1 188,48 €; savings 329,17 € (Voyage 200 € until juin 2027, Épargne générale 100 €, Provision assurance auto 29,17 €); spending 325 € (Carburant 80 €, Sorties 60 €, Coiffeur 25 €, Cadeaux 120 €, Animaux 40 €) plus _Courses_ at 35 € a week (155 € in a 31-day month, 150 € in 30 days, 140 € in 28). So _Marge prévue_ = 2 580 − 1 188,48 − 329,17 − 325 − _Courses_ = 737,35 − _Courses_. The _Ordinateur_ instalment illustrates the instalment components only and isn't counted here.

| Month 2027       | Days | Marge prévue         | Note                                                                                                              |
| ---------------- | ---- | -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Janvier          | 31   | 582,35 €             | 737,35 − 155; _Dépenses prévues_ 1 997,65 €                                                                       |
| Février          | 28   | 597,35 €             | _Courses_ 140 €                                                                                                   |
| Mars             | 31   | 552,36 €             | _Stockage en ligne_ 29,99 € (yearly subscription, le 20 mars): 582,35 − 29,99                                     |
| Avril            | 30   | 587,35 €             |                                                                                                                   |
| Mai              | 31   | 582,35 €             |                                                                                                                   |
| Juin             | 30   | 587,35 €             | Last 200 € into _Voyage_, which ends at 2 820 € (1 800 − 180 owed back + 6 × 200), short of its 3 000 € objective |
| Juillet          | 31   | 782,35 €             | Voyage savings ended (+200 €); _Assurance auto_ 350 € on the 30th paid by the provision (not in the margin)       |
| Août to Novembre |      | 782,35 € or 787,35 € | 31-day or 30-day month                                                                                            |
| Décembre         | 31   | 782,35 €             | Last _Prêt étudiant_ payment                                                                                      |

Projected end-of-month balances: _Voyage_ 1 820 € (janvier) then +200 € a month to 2 820 € in juin; _Épargne générale_ 4 180 € (janvier) then +100 € a month; _Provision assurance auto_ 175,02 € (janvier), +29,17 € a month to 320,87 € in juin, 0,04 € in juillet (350,04 − 350), then 29,21 € in août; _Prêt auto_ 3 024 € (janvier), −216 € a month; _Prêt étudiant_ 1 045 € (janvier), −95 € a month, 0 in décembre 2027.
