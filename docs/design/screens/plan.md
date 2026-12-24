# Plan

[Locked design and examples](../prototypes/README.md#plan-what-was-locked) · [Motion decisions](../motion/coverage.md#interaction-plan.margin.preview) · [Play the reference](../motion-library.html#interaction-plan.margin.preview) · `pnpm motion:find plan`

**How much room does this budget leave, and which change will help?**

Choose a budget month in the same header as Home. _Ligne_ offers income, fixed bills, everyday spending, savings, a purchase in instalments, a provision and _Groupes_. It is the only header action besides month navigation.

## Entry points

Open Plan from the main navigation. Existing links to a line open its editor. Back returns to the list or to the originating detail. The month picker gives each month's margin.

| Destination                       | Android                               | Web                                   |
| --------------------------------- | ------------------------------------- | ------------------------------------- |
| Plan                              | `/(tabs)/plan`                        | `/plan`                               |
| Line                              | `/plan/line/[id]` or `/plan/line/new` | `/plan?line=<id>` or `/plan?line=new` |
| Groups                            | `/plan/groups`                        | `/plan?panel=groups`                  |
| Purchase                          | `/plan/instalment/new`                | `/plan?panel=split`                   |
| Set-aside                         | `/plan/set-aside/new`                 | `/plan?panel=provision`               |
| [Subscriptions](subscriptions.md) | `/(tabs)/plan?view=subscriptions`     | `/subscriptions`                      |
| [À venir](ahead.md)               | Plan with `view=ahead`                | `/ahead`                              |
| Archive                           | `/plan/archived`                      | `/plan?archived=1`                    |

## Android layout: lines

_Marge prévue_ leads the blue pocket. The pencil amount includes cents. One bar divides resources among fixed bills, everyday spending, savings and the remaining yellow margin. The sections are reachable from the pocket. The opening balance appears separately in a partial first month.

When spending exceeds resources the heading becomes _Il manque_ and a mark locates the end of income. A slip points to a future shortfall or offers to reduce a line in this month. Offer monthly spending and savings lines with enough available funds to cover the full amount. Respect payments already made and leave carry intact. Selecting a source opens a draft for review. Only _Enregistrer_ commits it. If none qualifies, leave the budget alone and explain the constraint.

Show each section's total and the lines that occur this month. Bars compare amounts within the section. Group neighbours touch and share a colour and icon. Use one short timing hint. Above eight rows, fold groups of at least three. Show a group total on the folded bar and in the editor. Bills paid by a pot are outlined and excluded from totals. A yearly or one-off line appears in its due month and under _Ce qui change_ beforehand. On both, a button under the sections opens the lines that have not started yet, each opening its editor.

## Mois après mois

Show thirteen margins from the current budget month through the same month next year. Name the tightest month or flag a shortfall. Choosing a month opens its plan. _Ce qui change_ lists upcoming starts, ends, exceptions and occasional payments: a row opens its line in the month of the change, and past eight _Tout voir_ opens the rest. Keep the detailed _À venir_ view, subscriptions and archived lines reachable.

## Line editor

An existing line opens with its amount and step buttons, followed by a sentence explaining the schedule and its effect. A weekly amount converts using the selected month's actual days or weekday count. Keep carry and the chosen month's exception distinct. New lines also need a name; on Android the first empty field has the focus and _Suivant_ goes from the amount to the name. Start from the chosen kind and group. On Android − and + go on while held. Its address can ask for one month alone (`scope=month`), open on _Nom_ (`rename=1`), edit a month other than the one Plan shows (`month=2027-03`, which leaves Plan’s month as it is for Back) or fill a new line from another (`from`); a save that changes several months says _Plan modifié_ with _Annuler_. Keep optional settings under _Plus d’options_.

Show the save tray on the first change. On phones it includes the resulting margin, occupies the bottom edge and displaces the dock. A dirty editor asks before discarding. Validate hidden fields too and reveal the first problem. Preserve the draft on failure.

### Fields by kind

| Field                             | Revenu         | Dépense, à date fixe | Dépense, au fil du mois     | Épargne                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------- | -------------- | -------------------- | --------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nom                               | yes            | yes                  | yes                         | yes                      | Required: _Donne un nom à cette ligne_                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Genre                             | yes            | yes                  | yes                         | yes                      | _Genre_, then _Quand ?_ for a _Dépense_. A new line starts from its group’s name: _Revenus_ → Revenu, _Épargne_ → Épargne, _Abonnements_ → à date fixe with _Abonnement_ on, _Logement_ → à date fixe, anything else → au fil du mois. Another answer keeps every compatible value; what it can’t hold (the week and its day, _Automatique_, the day typed) comes back with the answer that uses it. Editing an existing line: one row with _Changer_, which opens both radio groups |
| Groupe                            | yes            | yes                  | yes                         | yes                      | Defaults to the group the editor was opened from                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Icône                             | yes            | yes                  | yes                         | yes                      | Behind _Plus d’options_ (D14.6). Shows the chosen icon's name, or _Celle du groupe_ while the line uses its group's. Opens the curated grid of [Group icons](../07-iconography.md#group-icons) (a dialog on web, a sheet on Android) with _Celle du groupe_ as its first cell, spoken _Celle du groupe, Voiture_. Choosing it stores no icon (`icon: null`), so the line follows a later change of its group's icon. Changing the group keeps an own icon                            |
| Montant                           | yes            | yes                  | yes, per week if weekly     | yes                      | Integer cents; planned amounts display without zero cents                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Fréquence                         | all but weekly | all but weekly       | all, incl. _Chaque semaine_ | all but weekly           | _Tous les mois_, _Chaque semaine_, _Tous les 2 mois_, _Tous les 3 mois_, _Tous les 6 mois_, _Tous les ans_, _Une seule fois_                                                                                                                                                                                                                                                                                                                                                         |
| Jour (weekly)                     | no             | no                   | only for _Chaque semaine_   | no                       | Select under _Fréquence_: _Pas de jour fixe_ (the default, and every existing weekly line), _Lundi_ … _Dimanche_. With a day the line plans one occurrence per time that day falls in the budget month ([Weekly lines](../../spec/02-concepts.md#weekly-lines)). No helper: the sentence at the top shows the result. Cleared when the line stops being weekly                                                                                                                       |
| Mois (for every N months, yearly) | yes            | yes                  | yes                         | yes                      | _Premier mois_ for every N months; _Mois_ for yearly (_Juillet_)                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Mois (once)                       | yes            | yes                  | yes                         | yes                      | _Mois_ picker, replaces start/end                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Day                               | _Reçu le_      | _Prélevé le_         | no                          | _Versé le_               | 1 to 31; _Choisis un jour entre 1 et 31_. Days past a month's end fall on its last day ([Budget month](../../spec/02-concepts.md#budget-month))                                                                                                                                                                                                                                                                                                                                      |
| À partir de / Jusqu’à             | yes            | yes                  | yes                         | yes                      | Months; _Jusqu’à_ defaults to _Sans fin_; _La fin doit être après le début_                                                                                                                                                                                                                                                                                                                                                                                                          |
| Automatique                       | default off    | default on           | no                          | default off              | Helper _Enregistré tout seul le jour prévu._                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Abonnement                        | no             | yes                  | no                          | no                       | Lists the line in Subscriptions                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Report                            | no             | no                   | yes, default off            | no                       | _Reporter le reste au mois suivant_ ([Rollover](../../spec/02-concepts.md#rollover))                                                                                                                                                                                                                                                                                                                                                                                                 |
| Compte par défaut                 | yes            | yes                  | yes                         | yes (the _from_ account) | Defaults to the global default                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Vers la poche                     | no             | no                   | no                          | yes, required            | Which pot the transfer feeds                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Payé avec une poche               | no             | yes                  | no                          | no                       | Bill paid from a set-aside pot                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### Purchases with no date

_Dépense sans date fixe_ is one of the choices in the page's + menu and in _Genre_. It starts as _Une seule fois_ in the month shown, and can also repeat, except each week. No day, no _Reporter le reste_. A saved _Une seule fois_ line becomes one by choosing it in _Genre_; none is converted on its own. The row stays among _Au fil du mois_, with _sans date fixe_, then _fait_.

### Month overrides

Next to a changed recurring amount offer _Dès décembre_ and _Décembre seulement_ for the chosen open month. The latter replaces one month's base for a monthly line. For a weekly line store the difference between the two monthly conversions. Carry is added separately. Zero skips the month.

_Dès décembre_ changes the regular amount, preserves earlier open months through exceptions, replaces the selected exception and respects explicit later exceptions. These writes are atomic. Editing a name alone must never turn an exception into the regular rate. The individual exceptions remain manageable for existing adjustments, irregular schedules and instalments: a press on one opens _Changer pour un mois_ on its month, and its bin removes it. One in a closed month can't be pressed. Closed months retain their snapshots.

### History and goals

Only a spending editor shows actual outlay. Each past month's column opens its operations, and each payment of a purchase's bar opens its month's. Use up to five complete months, excluding partial months and unknown history. Treat an ordinary monthly or weekly line as regular with at least four months of positive spending. Offer a rounded _Prévoir_ amount only beyond a 5% difference. Withhold it for carried or irregular spending. A savings goal uses the projected pot balance and the contribution needed by its deadline. Applying either suggestion edits the draft.

### Archive and delete

- **The menu.** One list per line, for its row (right click or the context-menu key on web, a hold on Android) and its editor's `more_vert`: _Voir les opérations_ (the month shown), _Ajouter une dépense_ (a spending line, in the current month), _Prendre sur une autre ligne_ ([Move money sheet](../components/pocket-components.md#move-money-sheet)), _Déplacer en janvier_ (a [purchase with no date](../../spec/02-concepts.md#purchases-with-no-date) not made yet, unless it is already planned that month), _Pas ce mois-ci_ (an exception that plans nothing, snackbar with _Annuler_), _Voir_ and the pot or loan it pays; then _Renommer_ (the editor on _Nom_), _Dupliquer_ (a new line filled from this one, from the month shown), _Monter_ and _Descendre_ (one drawn row at a time, each left out at its edge), _Archiver la ligne_; then _Groupe_ when the line is its group's only row (Android: when its group has no header of its own to hold); _Supprimer la ligne_ last. An item that can't be used now is left out. A write that touches the line whose editor is open asks _Abandonner les modifications ?_ first when its draft has changes, from the menu or from the snackbar's _Annuler_. On web, Delete on a focused row is _Supprimer la ligne_, and a folded group's row opens the group's menu.
- _Archiver la ligne_: no dialog; the line leaves future months, snackbar _Ligne archivée_ with _Annuler_.
- **_Lignes archivées_** lists the archived lines, each with _Désarchiver_ (snackbar _Ligne désarchivée_ with _Annuler_) and a menu: _Voir les opérations_ and _Supprimer_. As for a live line, _Supprimer_ asks when the line has operations, in a dialog with no _Archiver_, else deletes at once with _Annuler_. _Annuler_ here puts the records back as they were, the archive's date included, or says so when one of them changed since (`plan.restore`); an archived group's _Désarchiver_ says _Modification enregistrée_ with the same _Annuler_. A line of an archived group brings the group back, and none of its other lines. With none, the section empty state _Aucune ligne archivée._ Then the lines whose last month is over, _Terminé en juin_, which open their editor; then _Groupes archivés_, each with _Désarchiver_.
- _Supprimer la ligne_: if it has operations, the dialog from [Confirmation dialogs](../09-content.md#confirmation-dialogs): _Supprimer « Courses » ?_, _Ses 46 opérations passeront hors plan. Pour garder l’historique, archive-la plutôt._, buttons _Archiver_, _Supprimer_, _Annuler_. With no operations: deleted directly with undo. See [Confirmations and destructive actions](../patterns.md#confirmations-and-destructive-actions).

## Group editor

A bottom sheet on Android, a dialog on web, titled with its trigger's label: _Nouveau groupe_ or _Modifier le groupe_ ([Bottom sheets](../components/system-components.md#bottom-sheets)). As in every Android sheet, the action is a full-width primary _Enregistrer_ with no _Annuler_ (drag, back or the scrim dismiss it); the web dialog ends with _Annuler_ (text) and the primary _Enregistrer_ ([Bottom sheets](../components/system-components.md#bottom-sheets)). _Archiver le groupe_ is in the group's menu, not in the sheet: a dialog first when it has lines, else at once with _Groupe archivé_ and _Annuler_.

```
│  Nouveau groupe                          │ headlineSmall: the trigger's label
│                                          │ (Modifier le groupe when editing)
│  Nom                                     │
│  [ Logement                          ]   │
│  Icône                                   │
│  [cottage] [bolt] [water_drop] [wifi] ...│ curated group icons from
│  (grid grouped by theme, 48dp cells)     │ 07-iconography, by theme
│  Couleur                                 │
│  (●Ardoise) (Bleuet) (Ciel) (Lagon)      │ 15 named colour swatches with
│  (Menthe) (Pistache) (Olive) (Mimosa)    │ names as labels, selected
│  (Sable) (Abricot) (Cacao) (Corail)      │ has a check, a taken one its
│  (Pivoine) (Orchidée) (Lilas)            │ group's icon
│  Déjà utilisée par Logement.             │ who has the chosen one
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            Enregistrer             │  │ full-width primary button
│  └────────────────────────────────────┘  │
```

- Preview avatar at the top updates live.
- A new group gets the next unused color ([Group colors](../02-color.md#group-colors)). Once all are used, colors repeat and the icon tells groups apart: the example's Prêts (`request_quote`) shares Ardoise with Logement (`cottage`).
- A color another live group has shows that group's icon on its swatch, and its spoken name says who. Under the swatches: _Déjà utilisée par Transport._ (_Logement et Prêts_; from three, _3 groupes_) for the chosen one, else _Une icône marque une couleur déjà prise._ Archived groups hold no color.
- Archiving a group with active lines asks: _Archiver « Sorties » et ses 2 lignes ?_ A group can be deleted only when it has no lines.

## Instalment purchase

Choose _Achat en plusieurs fois_ from _Ligne_. Enter the total, payment count or individual amounts, first payment, due day, group and account. Keep the schedule and its effect visible as the draft changes.

- _Chaque paiement_ mode lists one amount field per month, for uneven schedules; the total updates from them. A total that doesn't divide evenly gets an uneven last payment, and the preview says so: 899,99 € in 4 reads _4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027_.
- Creates a bill line with start and end months, automatic on ([Instalment purchase](../../spec/02-concepts.md#instalment-purchase)). An uneven last payment needs no override: the schedule plans the last month at the remainder (899,99 € in 4 → 224,99 € in avril). _Chaque paiement_ with payments that differ otherwise writes one override per month whose payment isn't the line's amount.
- Show progress on the row and full payment details in the editor.

## Set-aside (provision)

Choose _Provision pour une facture_ from _Ligne_ or _Mettre de côté chaque mois_ from a yearly bill. Show the expense, funding pot and savings line together before saving. Keep the proposed monthly amount editable.

- The proposed amount is the bill amount ÷ months between occurrences (12 for yearly, 3 for quarterly), rounded up to the cent so the pot is never short ([Set-aside](../../spec/02-concepts.md#set-aside-sinking-fund)). The example's provision is set up this way: 29,17 € a month from août 2026, twelve payments (350,04 €) ready for the bill on 30 juillet 2027. If the first bill comes sooner than a full cycle, Pocket shows the catch-up figure instead and lets the owner pick: with seven months to go before a bill in juillet, _Pour être prêt en juillet : 50 € par mois pendant 7 mois_ (350 ÷ 7).
- Count the saving once. The resulting pot-funded bill is outlined in its payment month.

## The surprises line

D14.3 (owner, 18 December 2026), from the [Rapports lock](../prototypes/README.md#rapports-what-was-locked). Purchases outside the plan can have a line of their own, so _Reste à dépenser_ stops assuming they won't happen.

- **Where it comes from.** _Prévoir_ on _Achats ponctuels_ in [Rapports](reports.md#ce-qui-nétait-pas-prévu) creates it: a monthly spending line named _Imprévus_, at the monthly average of the closed months' one-off purchases rounded up to 10 € (_Prévoir 440 € par mois_), from the next month. − and + move 10 €, and the sheet says the margin it leaves before saving. The snackbar _Imprévus, 440 € par mois dès janvier_ has _Annuler_.
- **What it is.** An ordinary spending line with the flag `catchesUnplanned`: every month, no rollover, at most one live at a time. It lives in its group and its editor like any line; archiving it ends the flag's effect.
- **What counts in it.** Every expense without a line (_Hors plan_) in the month counts against it; the expenses keep no line (`lineId` stays empty), so Activité still calls them _Hors plan_ and the check-in still asks about them. They are never counted twice: the engine counts them in the surprises line instead of beside it.
- **What changes.** The plan's margin is smaller by the line's amount from its first month, so _Reste à dépenser_ starts lower every month. As purchases outside the plan come in, the line fills like Home's bars and the figure doesn't drop again until the line is spent; past it, the overspend shows as on any line. The month's leftover at close is unchanged: it is income less what really happened.
- **Where it shows.** Home's bars and Plan, as a spending line (_Imprévus_, with its group's icon unless it has its own). How Rapports and Clôture split its purchases between the line and _Hors plan_ follows the shared engine (x-data's `catchesUnplanned` rules).

## Web layout

On desktop the month stays on the left. The right pane initially shows the outlook. Selecting a line replaces the outlook with its editor. As a valid draft changes, the pocket previews the result. Cancelling restores the saved plan. A phone uses one page at a time.

## Content hierarchy

Margin, distribution, section amounts, then individual plans. No spending progress in the list. The outlook and subscriptions help find the next exceptional payment.

## Components

Use the shared month header, pocket, slanted fills, group icons, amount controls, selectors, confirmation dialogs and empty states. Preserve existing Home and setup entry points that share an editor.

## Data

Both clients use the local [Plan view](../../../packages/shared/src/views/plan-board.ts) and [schedule](../../../packages/shared/src/engine/schedule.ts). All amounts are integer cents. The margin is opening balance plus income less bills paid from income, everyday spending including carry, and savings. Use the same calendar rules, overrides and frozen months as the rest of Pocket.

## States

- While loading, show quiet placeholders in the pocket and list positions.
- With no lines, offer creation and explain the empty outlook. Keep the group manager available.
- Read and save locally when offline. Report failed writes and retain the user's input.
- Mark ignored payments _avant Pocket_ in the first month and exclude them from the totals.
- Preserve closed figures and the indication of changes after close. Do not offer one-month edits for closed months.

## Interactions

A bar opens its editor. A folded group discloses its members. _Groupes_ manages new, empty and existing groups, their order and actions; on web its rows open the editor. Lines, _Abonnements_ and _Lignes archivées_ are links on web, so a new tab works. A _Ce qui change_ row opens the line on the month it changes. Keep archive, restore, delete, undo and their confirmation rules. Calendar, group and account changes retain compatible values.

## Motion

The owner approved all four treatments on 17 December 2026. A phone editor slides in and the desktop detail fades. Saving counts the margin and resizes the bar over 450 ms with a fading outline. The adjacent month choices update the result immediately. Desktop typing and cancellation use the 450 ms preview. Reduced motion presents the final state immediately. See the [review](../motion/references/plan-redesign.md).

## Accessibility

Give each section a name, each bar its label, amount and timing, and every month a full spoken date and amount. Indicate the shortfall in words and the funded status independently of colour. Keep keyboard navigation, visible focus, dismissal and focus return. Use still history columns and allow names and settings to wrap.

## Copy

Use _Marge prévue_, _Il manque_, _Ligne_, _Mois après mois_, _Ce qui change_, _Abonnements_ and _Lignes archivées_. Name the actual budget month in the scope choices.
