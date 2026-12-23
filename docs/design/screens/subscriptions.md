# Abonnements

[Locked design](../prototypes/README.md#abonnements-what-was-locked) · [Motion decisions](../motion/coverage.md#interaction-ahead.detail.open-a-subscription) · [Play the trial](../motion-library.html#interaction-ahead.amount.change-a-subscription)

## Entry points

Open _Abonnements_ from Plan, web navigation or the bill editor. The full page replaces Plan's short list. Web uses `/subscriptions` and redirects the old Plan panel. Android uses `/(tabs)/plan?view=subscriptions` and keeps the direct editor route. The phone header has Back and _Nouveau_. Plan stays selected until the stop tray takes the dock's place.

## Monthly cost and next payments

Show the usual monthly average, annual cost and share of the coming year's planned income. Omit the share when there is no income. The twelve columns start with this budget month. They use actual payments net of refunds and remaining debits on their own dates. A yearly debit can produce a high column. Tap, drag or use the arrows to read a month. Repeat a tap, close or press Escape to return.

Group rows by the end date of the current budget month and _Plus tard_. Order by next unpaid payment in the line's own calendar, skipping exceptions. Each bar compares annual costs and names the next date and debit. A final payment shows the remaining debit and offers only _Le garder_ and _Modifier_. Open it for annual cost or the monthly equivalent, paid history, previous price when known, _Tester sans_, _Autre prix_ and _Modifier_. A differing payment can offer _Mettre à jour_. When it went up in a month still open, _Juste cette fois_ gives that month the amount paid and keeps the price, with _Annuler_. Preserve earlier amounts, explicit exceptions and recorded payments.

_[montant] payés depuis [mois]_ opens the line's operations over all periods. A right click, a hold, the menu key or TalkBack's _Plus d’actions_ opens a row's menu with the same actions as the open row, then _Voir les opérations_. A payment of an earlier month offers its operations only. A stopped row opens too, on its payments, its previous price and _Modifier_, whose editor can delete the line. _Voir_ on Accueil's reminder arrives on that subscription, open.

## Trying and saving

_Tester sans_ previews one or several removals in memory. Yellow shows only avoidable future debits. _Après le prochain_ keeps each selected line's next payment. The headline describes ongoing cost without the selected lines. The columns and tray show the timing. _Tout garder_ discards the preview. On desktop keep the tray, pocket and stopped subscriptions on the left and the payment list on the right.

_Arrêter_ archives immediately or sets a last month. Keep the history, suppress any unpaid current debit for an immediate stop and identify the final payment for a scheduled stop. _Reprendre_ restores the line without charging for the pause. The user must still cancel with the provider. Saved changes offer _Annuler_ until another change makes the receipt stale.

_Nouveau_ takes an amount, name, schedule and day. New subscriptions use the default current account when available. Yearly bills also take a month. Offer matching bills from Plan as the name is typed, from four letters at the start of the bill's name. _Créer un autre abonnement_ adds a separate one. Attaching keeps the original line and payments. Exclude one-off purchases, loans and instalments. Recheck the price on save and the scheduled payment for each line before committing a group stop. _Me prévenir_ saves a week or a calendar month of notice with a yearly line. Clamp to the last day of a shorter month. Show a slip on Accueil on the reminder day. A last payment has no reminder to set. On the web, leaving a sheet asks before what was typed is lost, as on Android. There is no system notification.

## States

The local store works offline. On Android, pull down to sync. Loading is still. With no subscriptions show one invitation to add the first. Keep stopped lines accessible if all have stopped. Expose expansion and adjustable month values. Reduced motion skips counting, travel and unfolding.

## The example

| Line              | Schedule                 | Amount  | Monthly equivalent                    |
| ----------------- | ------------------------ | ------- | ------------------------------------- |
| Téléphone         | tous les mois, le 12     | 15,99 € | 15,99 €                               |
| Netflix           | tous les mois, le 15     | 13,49 € | 13,49 €                               |
| Stockage en ligne | tous les ans, le 20 mars | 29,99 € | 2,50 €                                |
| **Total**         | 3 abonnements            |         | **31,98 € par mois, 383,75 € par an** |

All three are automatic bills in the Abonnements group ([Example data](../components/pocket-components.md#example-data)). Per year: 15,99 × 12 + 13,49 × 12 + 29,99 = 191,88 + 161,88 + 29,99 = 383,75 €; per month: 383,75 ÷ 12 = 31,979… → 31,98 € (the same as 15,99 + 13,49 + 2,50).

## Data

| Figure                       | Formula                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Monthly equivalent of a line | monthly: its amount; every N months: amount ÷ N; yearly: amount ÷ 12, rounded to the cent                                 |
| _par an_                     | Σ over subscription lines of amount × occurrences in 12 months                                                            |
| _par mois_                   | _par an_ ÷ 12, rounded to the cent (not the sum of rounded monthly equivalents)                                           |
| Which lines                  | active bill lines with _Abonnement_ on; archived and ended lines excluded; lines starting later included with their start |

The totals express the usual cost. Individual payments account for exceptions, including a skipped debit. Calculate dates in the line's own budget calendar.
