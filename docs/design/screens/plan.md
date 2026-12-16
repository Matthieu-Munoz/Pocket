# Plan

[Motion decisions](../motion/coverage.md#interaction-plan.segment.switch-lignes-and-a-venir) · [Play the reference](../motion-library.html#interaction-plan.segment.switch-lignes-and-a-venir) · `pnpm motion:find plan`

**Answers:** what do I expect to earn, pay, save and spend, month after month?

The plan is everything in pencil: groups and their lines, each line's schedule, month overrides, instalment purchases and set-asides. On Android it's a simple form for occasional changes; on the web it's the main place to plan ([What runs where](../../spec/04-v1-scope.md#what-runs-where)).

The plan for any month is computed from the lines, never copied ([Plan](../../spec/02-concepts.md#plan)). The screen therefore always shows lines, with their amounts **for a chosen month**, so overrides and weekly-to-monthly conversions are visible where they apply.

Routes:

| Screen              | Android                                                                 | Web                                                                                   |
| ------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Plan, lines         | `/(tabs)/plan` (segment _Lignes_)                                       | `/plan`                                                                               |
| Coming months       | `/(tabs)/plan?view=ahead` (segment _À venir_, see [ahead.md](ahead.md)) | `/ahead` (own sidebar item)                                                           |
| Line editor         | `/plan/line/[id]`, `/plan/line/new?group=<id>&kind=bill`                | `/plan?line=<id>`, `/plan?line=new&group=<id>` (detail pane from large, a page below) |
| Group editor        | `/plan/group/[id]` (sheet)                                              | dialog over `/plan`                                                                   |
| Instalment purchase | `/plan/instalment/new`                                                  | dialog over `/plan`                                                                   |
| Set-aside           | `/plan/set-aside/new`                                                   | dialog over `/plan`                                                                   |
| Archived lines      | `/plan/archived`                                                        | `/plan?archived=1`                                                                    |

## Entry points

- The dock's _Plan_ tab (Android, web compact), sidebar or rail _Plan_ (web).
- Home upcoming row → line editor. Activity line header _Modifier la ligne_ → line editor.
- _Changer pour ce mois seulement_ from Activity or Home → the override sheet with the month fixed (§ Month overrides).
- Year grid cell → line editor for that line and month. (A Coming months row opens that month's plan on Home, not this screen: [ahead.md](ahead.md).)
- Subscriptions row → line editor.
- Setup's lines step reuses the line editor in a compact form ([setup.md](setup.md)).
- Empty-state _Ajouter une ligne_ anywhere.

## Android layout: lines

```
┌──────────────────────────────────────────┐
│  Plan                          ↻    ⋮    │ title row 56dp, no swipe; autorenew =
│                                          │ Abonnements; collapses on scroll
│  Décembre                 ( ‹ │ › )      │ month strip, sticky: amounts for this
│  5 déc. → 4 janv.                        │ month; range line, month capsule
├──────────────────────────────────────────┤
│  ┌──────────────────┬─────────────────┐  │ segmented buttons, first row of the content
│  │ ✓ Lignes         │ À venir         │  │
│  └──────────────────┴─────────────────┘  │
│                                          │
│  Revenus prévus               2 580 €    │ Summary: a receipt, pencil, amount.title,
│  Dépenses prévues         − 2 027,65 €   │ right-aligned on the amount column
│  ──────────────────────────────────────  │ rule, outlineVariant
│  Marge prévue                 552,35 €   │ the screen's figure: amount.display, pencil
│                                          │
│⌃ Revenus                      2 580 €    │ band: titleMedium, subtotal amount.title
│ ╭──────────────────────────────────────╮ │ group container, surfaceContainerLow; its one
│ │   (€) Salaire              2 400 €   │ │ group is Revenus too: no group header, the band
│ │       Tous les mois, reçu le 5       │ │ takes its chevron and menu (Phase 7)
│ │   (€) Titres-restaurant      180 €   │ │
│ │       Tous les mois, reçu le 5       │ │
│ │      + Ajouter une ligne             │ │ quiet text button, onSurfaceVariant
│ ╰──────────────────────────────────────╯ │
│                                          │
│  Dépenses à date fixe      1 188,48 €    │ Logement 848 + Abonnements 29,48 + Prêts 311
│ ╭──────────────────────────────────────╮ │
│ │ ⌃ ⌂ Logement                 848 €   │ │
│ │   (⌂) Loyer                  780 €   │ │
│ │       Tous les mois, prélevé le 5 ↯  │ │
│ │   (⌂) Électricité             68 €   │ │
│ │       Tous les mois, prélevé le 10 ◷ │ │ schedule = à valider
│ │      + Ajouter une ligne             │ │
│ ╰──────────────────────────────────────╯ │
│ ╭──────────────────────────────────────╮ │
│ │ ⌄ ↻ Abonnements            29,48 €   │ │ collapsed group (chevron turned back)
│ ╰──────────────────────────────────────╯ │
│ ╭──────────────────────────────────────╮ │
│ │ ⌄ ▤ Prêts                    311 €   │ │ Prêt auto 216, Prêt étudiant 95
│ ╰──────────────────────────────────────╯ │
│                                          │
│⌄ Épargne                     329,17 €    │ one group, Épargne too: the band alone,
│                                          │ collapsed (Voyage 200, Épargne générale 100,
│                                          │ Provision assurance auto 29,17)
│                                          │
│  Dépenses au fil du mois        510 €    │
│ ╭──────────────────────────────────────╮ │
│ │ (⊕) Courses                  155 €   │ │ one-line group: one row, no header
│ │     35 € par semaine  ▥              │ │ weekly: month total, weekly amount as meta
│ │      + Ajouter une ligne             │ │
│ ╰──────────────────────────────────────╯ │
│ ╭──────────────────────────────────────╮ │
│ │ ◎ Transport                 80 €   ⌃ │ │ two rows, so a header; line order
│ │   (◎) Assurance… 350 € · en juillet  │ │ not due in décembre, still listed: the
│ │       Tous les ans                   │ │ yearly amount and its month, pencil,
│ │   (◎) Carburant              80 €    │ │ counted in no total
│ │       Tous les mois                  │ │
│ │      + Ajouter une ligne             │ │
│ ╰──────────────────────────────────────╯ │
│  ...                                     │ Sorties, Santé, Animaux
│ ╭──────────────────────────────────────╮ │
│ │ (⌘) Cadeaux                  150 €   │ │ 120 € + 30 € carried from novembre
│ │     Tous les mois  ↷                 │ │ redo = rollover
│ │      + Ajouter une ligne             │ │
│ ╰──────────────────────────────────────╯ │
│                                          │ new groups and special lines in ⋮
│ ╭─────────────────────────────╮ ▔▔▔▔▔▔   │ navigation dock, Plan selected; the Add
│ │  ⌂    ▤    (✎ Plan)     ▣   │ │ +  │   │ button beside it adds an expense, as on
│ ╰─────────────────────────────╯ ╲__╱     │ every tab
└──────────────────────────────────────────┘
```

Notes:

- **The summary is a receipt** (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P1): _Revenus prévus_ and _Dépenses prévues_ as two rows, labels `bodyLarge` and figures `amount.title`, right-aligned on the amount column; then a 1dp `outlineVariant` rule; then _Marge prévue_, label `titleMedium` and figure `amount.display`, so the margin reads as the result of the two rows above it: 2 580 − 2 027,65 = 552,35 €. All three are pencil. The minus before _Dépenses prévues_ is the equation's operator, not a sign on an amount; a negative margin keeps its own sign (§ States). On the web the receipt is sized to its content, not stretched across the list pane.
- **From 150 % font on Android the receipt leads with its result** (_Phase 7, decided 15 December on the owner's delegation_, audit question 10): when the rows stack (label above figure), _Marge prévue_ and its figure come first, then _Revenus prévus_ and _Dépenses prévues_ under it, so the margin keeps its lead at 200 %. Below 150 % the receipt stays in its equation order.
- **Groups are banded by kind** (P2): _Revenus_, _Dépenses à date fixe_, _Épargne_, _Dépenses au fil du mois_, in that order, the order of the summary's terms. Each band starts with its name (`titleMedium`, `onSurface`) and its subtotal (`amount.title`, pencil) on the same amount column as the receipt, so the bands add up to the summary: _Revenus_ is _Revenus prévus_, and _Dépenses à date fixe_ + _Épargne_ + _Dépenses au fil du mois_ is _Dépenses prévues_ (1 188,48 + 329,17 + 510 = 2 027,65 €). A group sits in the band of its first line's kind (line order, so it stays in the same band every month; an archived group, shown in the months it still planned, keeps the band it had: the lines archived with it choose, not one archived before it), so a group whose lines are of different kinds goes with its first line; a bill paid from a pot doesn't choose the band, since it never counts in _Dépenses à date fixe_ (Transport, led by the pot-paid Assurance auto, sits with Carburant in _Dépenses au fil du mois_); a group with no line yet sits in _Dépenses au fil du mois_, the default kind of a new line, until its first line decides. A line always counts in its own kind's subtotal, even inside a group placed in another band, so the subtotals add up to the summary whatever the groups hold. Inside a band the groups keep the owner's order. A band with no group and nothing planned is not shown; a band with no group of its own still shows when another band's group holds lines of its kind, so the subtotals keep adding up.
- **A band whose only group has its name shows the band alone** (_Phase 7, decided 15 December on the owner's delegation_, audit question 8): when a band holds one group and that group is named like the band (_Revenus_ in _Revenus_, _Épargne_ in _Épargne_), the group header isn't drawn, so _Revenus 2 580 €_ reads once. The group's container and its rows stay; the band row takes the header's chevron (collapse) and its `more_vert` menu, and its subtotal is the group's total. Any other name, or a second group, and the header comes back.
- **A total is on its lines' column and heavier than them** (_Phase 7, wave 7g_, audit P3, X1, X2): the group header is a [Total row](../components/pocket-components.md#total-row), `expand_more` first, then the avatar, the name and the planned total, `amount.body` at weight 600, last. Nothing comes after an amount: the group's `more_vert` sits before the total on the web (with a mouse it shows on hover and focus) and opens on a long press on Android. A band standing for its sole group follows the same order.
- **A group with one line is one row** (P4): the group's avatar and name, the line's schedule as meta, the amount once. When the line's name differs from the group's, the meta starts with it (_Coiffeur, tous les mois_ under _Santé_). The row opens the line editor, like a line row. It has no chevron (there is nothing to collapse) and is still followed by the group's _Ajouter une ligne_. At two lines the group becomes a header and line rows.
- **Yearly lines not due this month stay in their group** (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), S3), so a line you've saved never disappears and never reads as free: Stockage en ligne stays under Abonnements in décembre, its amount slot reading _29,99 € · en mars_ in pencil (the yearly amount, then the month it falls in), its meta its schedule as usual. It counts neither in the group's total nor in the month's figures: Abonnements stays 29,48 €. In the line count, a group with one due line and one such line has two lines, so it has a header.
- **Each group sits in its own container** (P6): `surfaceContainerLow`, `corner.large`, like grouped settings blocks, `space.3` between containers and `space.6` above a band's name. The containers separate the groups; the add button no longer does that job.
- Cadeaux shows a rollover: 120 € a month plus 30 € carried from novembre, so 150 € for décembre, with the `redo` marker; the spoken label and the editor add _dont 30 € reportés de novembre_. A month override shows the month's amount with _[montant] d’habitude_ and the `edit_calendar` marker (the example has none).
- Courses has no day, so it plans 155 € (35 € × 31 ÷ 7) with _35 € par semaine_ as meta. A weekly line with a day keeps its month total as the figure and names the day in the meta: Courses on Wednesdays shows _140 €_ (four Wednesdays in décembre) over _35 € chaque mercredi_.
- The groups are the example's ([Example data](../components/pocket-components.md#example-data)): Prêts holds Prêt auto (216 €, le 10, until mars 2028) and Prêt étudiant (95 €, le 15, until décembre 2027). Ordinateur, the instalment example, would also sit in Prêts; it's left out of the figures on this page ([Instalment purchase](#instalment-purchase)).
- Groups are ordered by the owner within their band (drag in the group's overflow _Déplacer_, or on web by drag handle); a group can't be dragged into another band. Within a group, a new line takes its place by kind (income, bills, savings, spending), then due day, then name; the owner can then drag lines to any order, which is kept. The plan's order is the order of Home's spending lines. On Android, _Déplacer_ and _Réorganiser les groupes_ open one screen, _Réorganiser les groupes_: the groups under their band's name, each dragged by its `drag_handle` at the row's end (the row lifts to level 2, the others make room), a tap on the row opening _Monter_ / _Descendre_. The order saves at once. The only group of its band has no handle and no _Déplacer_.
- Group header total = Σ planned amounts of its lines this month; income lines count positive, everything else positive too (the header shows what the group plans, not a margin).
- Groups expand and collapse; the state is remembered per device. All expanded by default the first time.
- The [Add button](../components/pocket-controls.md#add-button) beside the dock adds an expense here too, as on every tab: it never changes meaning (D38, [bars spec](../../superpowers/specs/2026-12-09-bars-design.md), B3). Plan's own adds are text buttons and menus: every expanded group ends with a text button _Ajouter une ligne_ (leading `add` 18, [Text button](../components/pocket-controls.md#buttons)) in the quiet style, icon and label in `onSurfaceVariant` rather than `primary`, so eleven of them don't outshout the figures (P6): it opens the line editor with that group pre-selected and _Genre_ pre-set from the group (_Revenus_ → Revenu, _Épargne_ → Épargne, otherwise Dépense à date fixe in _Logement_ and _Abonnements_ and au fil du mois elsewhere, [Fields by kind](#fields-by-kind)), as in setup. The button sits after the group's last line with its icon on the line names' edge (72; the button starts at 60, M3's 12 padding before an icon), 40 tall in a 48 target, inside the group's container. A collapsed group hides it with its lines. The overflow `⋮` keeps the adds that don't belong to one group: its first section is _Nouvelle ligne_, _Paiement en plusieurs fois_, _Provision_, _Nouveau groupe_; a group header's own overflow also has _Ajouter une ligne_ ([Decisions](README.md#decisions)).
- Overflow `⋮`, after a divider: _Lignes archivées_, _Réorganiser les groupes_; on compact web also _Rapports_ (the only way to reach Reports at that width, since the dock has four items; from 600px the rail leads there and the menu leaves it out).
- The title row's `autorenew` icon opens [Subscriptions](subscriptions.md) (content description _Abonnements_); on the web below 600px only, where the dock has no place for it (Phase 7, G-28).
- The month strip stays when the title row collapses on scroll ([Top app bars](../components/system-components.md#top-app-bars)). Away from the current month, the back-to-now accessory _Revenir à décembre_ rises above the dock. On the _À venir_ segment, which shows many months, there is no month strip ([ahead.md](ahead.md)).

## Line editor

A full screen on Android (pushed); on web the detail pane from large width, a page with `close` below it. The form adapts to the kind. Pattern: [Forms and validation](../patterns.md#forms-and-validation).

Like every full-screen form, the top app bar has `close`, the title and no save action; the primary _Enregistrer_ is pinned at the bottom ([Top app bars](../components/system-components.md#top-app-bars), [Buttons](../components/pocket-controls.md#buttons)). The `more_vert` menu holds _Archiver la ligne_, then after a divider _Supprimer la ligne_ (last, `error`). When the line is its group's only line, the group has no header and so no menu of its own: its actions sit in this menu, in a section headed _Groupe_ between _Archiver la ligne_ and the divider: _Modifier le groupe_, _Déplacer_, _Archiver le groupe_ (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P4). The one-line group's row opens the same menu as a shortcut, by long-press on Android and right-click on the web; rows gain no visible `more_vert`. _Genre_ is a radio group ([Radio button](../components/pocket-controls.md#radio-button)), not a select: three options, all visible.

**An expense is one thing** (owner round 3, 15 December). _Genre_ offers _Revenu_, _Dépense_, _Épargne_; _Dépense_ then asks _Quand ?_ right under it, a second radio group whose options carry a helper: _À date fixe_ (_Loyer, abonnements : retiré du reste à dépenser dès le début du mois._) and _Au fil du mois_ (_Courses, essence : retiré quand tu dépenses._). The stored kinds stay `bill` and `spending`: no line is converted and no figure changes.

**Field order depends on what's being edited** (owner's decision, audit P11). People open an existing line to change its amount or its schedule, so an **existing line** starts with _Montant_ and _Fréquence_ (with the fields that hang off it: _Jour_, _Mois_, the day), then _Nom_, then _Genre_ collapsed to one row, the kind's full name (_Dépense à date fixe_, _Dépense au fil du mois_) and the text button _Changer_, then _Groupe_. _Changer_ expands _Genre_ and _Quand ?_ in place, focused on the selected _Genre_. A **new line** keeps both questions first: _Nom_, _Genre_, _Quand ?_, _Groupe_, then _Montant_ and _Fréquence_, since the kind decides which fields follow. The web detail pane uses the same two orders.

An existing line, Loyer:

```
┌──────────────────────────────────────────┐
│  ✕  Loyer                           ⋮    │ top app bar: close, title, more_vert
│                                          │
│  780 € tous les mois, prélevé le 5,      │ Schedule summary, live, pencil; no past
│  automatique                             │ start month (Phase 7)
│                                          │
│  Montant                                 │
│  ┌──────────────┐                        │
│  │ 780,00     € │                        │ decimal keyboard
│  └──────────────┘                        │
│  Fréquence                               │
│  ┌────────────────────────────────────┐  │
│  │ Tous les mois                   ▾ │  │
│  └────────────────────────────────────┘  │
│  Prélevé le                              │
│  ┌──────┐                                │
│  │  5   │  du mois                       │ day 1 to 31
│  └──────┘                                │
│  Nom                                     │
│  ┌────────────────────────────────────┐  │
│  │ Loyer                              │  │ Pocket text field, label above
│  └────────────────────────────────────┘  │
│  Genre                                   │
│  Dépense à date fixe            Changer  │ one row: bodyLarge, text button; Changer
│                                          │ opens Genre and Quand ? in place
│  Groupe                                  │
│  ┌────────────────────────────────────┐  │
│  │ ⌂ Logement                      ▾ │  │
│  └────────────────────────────────────┘  │
│  Abonnement                       [ ]    │ À date fixe only
│  Payé avec une poche              [ ]    │ À date fixe only (set-asides)
│  Plus d’options                       ⌄  │ text button; expands in place:
│                                          │ À partir de, Jusqu’à, Report,
│                                          │ Compte par défaut, Automatique
│                                          │
│  Montants différents                     │ section, titleMedium
│  Juillet 2027               820 €    ✕   │ override row (illustration only:
│  Changer pour un mois                    │ the example has no override); text button
│                                          │
├──────────────────────────────────────────┤
│  ┌────────────────────────────────────┐  │
│  │            Enregistrer             │  │ primary button, pinned at the bottom
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘
```

A weekly line (_Chaque semaine_) gets one more field under _Fréquence_, the select _Jour_. Courses on Wednesdays:

```
┌──────────────────────────────────────────┐
│  ✕  Courses                         ⋮    │ a weekly spending line with a day
│                                          │
│  35 € chaque mercredi, soit 140 € en     │ Schedule summary: the count says why
│  décembre (4 mercredis)                  │ 140 € and not 155 €
│                                          │
│  Montant                                 │
│  ┌──────────────┐                        │
│  │ 35,00      € │                        │ per week
│  └──────────────┘                        │
│  Fréquence                               │
│  ┌────────────────────────────────────┐  │
│  │ Chaque semaine                  ▾ │  │
│  └────────────────────────────────────┘  │
│  Jour                                    │ select, only for Chaque semaine
│  ┌────────────────────────────────────┐  │
│  │ Mercredi                        ▾ │  │ Pas de jour fixe (default),
│  └────────────────────────────────────┘  │ Lundi … Dimanche
│  ...                                     │ Nom, Genre, Groupe as above
```

### Fields by kind

| Field                             | Revenu         | Dépense, à date fixe | Dépense, au fil du mois     | Épargne                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------- | -------------- | -------------------- | --------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nom                               | yes            | yes                  | yes                         | yes                      | Required: _Donne un nom à cette ligne_                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Genre                             | yes            | yes                  | yes                         | yes                      | _Genre_, then _Quand ?_ for a _Dépense_. A new line starts from its group’s name: _Revenus_ → Revenu, _Épargne_ → Épargne, _Abonnements_ → à date fixe with _Abonnement_ on, _Logement_ → à date fixe, anything else → au fil du mois. Another answer keeps every compatible value; what it can’t hold (the week and its day, _Automatique_, the day typed) comes back with the answer that uses it. Editing an existing line: one row with _Changer_, which opens both radio groups |
| Groupe                            | yes            | yes                  | yes                         | yes                      | Defaults to the group the editor was opened from                                                                                                                                                                                                                                                                                                                                                                                                                                     |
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

_À partir de_ / _Jusqu’à_, _Automatique_, _Report_ and _Compte par défaut_ sit behind _Plus d’options_, which expands them in place ([Required and optional fields](../patterns.md#required-and-optional-fields)); setup's quick line form uses the same split.

The [Schedule summary](../components/pocket-components.md#schedule-summary) at the top restates the schedule in one sentence and updates as fields change: _35 € chaque semaine, soit 155 € en décembre_ (weekly: shows the month conversion for the month selected in Plan), _35 € chaque mercredi, soit 140 € en décembre (4 mercredis)_ (weekly with a day: the count of that day in the month says why it isn't 155 €), _350 € tous les ans en juillet, payé par la provision_, _2 400 € tous les mois, reçu le 5_.

When the month selected in Plan gives the line another amount than its usual one, the sentence names that month's amount and why, after a semicolon, so the editor matches the row it was opened from (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P10): a rollover, _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_; an override, _780 € tous les mois, prélevé le 5 ; 820 € en juillet 2027, montant différent pour ce mois_. When the two amounts are equal, the sentence stays as above.

A start month already past is left out of the sentence (_Phase 7, decided 15 December on the owner's delegation_, audit question 13): Loyer, started in janvier 2026, reads _780 € tous les mois, prélevé le 5, automatique_ in décembre, not _…, à partir de janvier_. _À partir de_ shows only for a start month still to come ([Schedule summary](../components/pocket-components.md#schedule-summary)); the field itself keeps the month.

### Month overrides

_Montants différents_ lists every override (future and past open months), oldest first. _Changer pour un mois_ opens a small sheet: month picker (defaults to the month selected in Plan), amount field showing the usual amount in pencil as a placeholder, _Enregistrer_. For weekly lines the sheet asks for an extra amount for that month, positive or negative, on top of the weekly line's month base (weekly amount × the times its day falls in the month, or × days ÷ 7 with no day) (_+20 € en décembre_, placeholder _0 €_); the weekly amount doesn't change ([spec](../../spec/02-concepts.md#weekly-lines), [patterns.md decision 1](../patterns.md#decisions)). Overrides on closed months are read-only and shown with _Clôturé_.

The sheet ends with a live result sentence in pencil, a [Result strip](../components/pocket-components.md#result-strip) pinned just above _Enregistrer_ ([Computed results](../patterns.md#computed-results); owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P15). It says what the month becomes against what it would have been, for both kinds of line: _Loyer : 820 € en janvier au lieu de 780 €_, _Courses : 175 € en janvier au lieu de 155 €_ (an extra 20 € on the weekly base). _Au lieu de_ compares with what that month plans before the change, carry included, not with the usual amount (_Phase 7, decided 15 December on the owner's delegation_, audit question 9): Cadeaux in décembre plans 150 € (120 € + 30 € carried), so typing 200 € reads _Cadeaux : 230 € en décembre au lieu de 150 €_: the typed amount replaces the usual 120 €, and the carry still comes on top of it, as the plan adds it (`plan-bands`, planned + carried), so the strip says what the month will plan once saved (_Phase 7, settled at the merge of wave 7b_: the true figure, the engine unchanged). With the field empty or equal to what the month plans, it shows that amount alone: _Loyer : 780 € en janvier_, _Cadeaux : 150 € en décembre_.

From anywhere else (Home, Activity, year grid) the action is labelled _Changer pour ce mois seulement_ and opens the same sheet with the month fixed.

### Archive and delete

- _Archiver la ligne_ (`more_vert` menu): no dialog; the line leaves future months, snackbar _Ligne archivée_ with _Annuler_. Archived lines are listed under _Lignes archivées_, each with _Désarchiver_; with none, the list shows the section empty state _Aucune ligne archivée._
- _Supprimer la ligne_ (`more_vert` menu, last): if it has operations, the dialog from [Confirmation dialogs](../09-content.md#confirmation-dialogs): _Supprimer « Courses » ?_, _Ses 46 opérations passeront hors plan. Pour garder l’historique, archive-la plutôt._, buttons _Archiver_, _Supprimer_, _Annuler_. With no operations: deleted directly with undo. See [Confirmations and destructive actions](../patterns.md#confirmations-and-destructive-actions).

## Group editor

A bottom sheet on Android, a dialog on web, titled with its trigger's label: _Nouveau groupe_ or _Modifier le groupe_ ([Bottom sheets](../components/system-components.md#bottom-sheets)). As in every Android sheet, the action is a full-width primary _Enregistrer_ with no _Annuler_ (drag, back or the scrim dismiss it); the web dialog ends with _Annuler_ (text) and the primary _Enregistrer_ ([Bottom sheets](../components/system-components.md#bottom-sheets)). _Archiver le groupe_ is in the group header's overflow menu, not in the sheet.

```
│  Nouveau groupe                          │ headlineSmall: the trigger's label
│                                          │ (Modifier le groupe when editing)
│  Nom                                     │
│  [ Logement                          ]   │
│  Icône                                   │
│  [cottage] [bolt] [water_drop] [wifi] ...│ curated group icons from
│  (grid grouped by theme, 48dp cells)     │ 07-iconography, by theme
│  Couleur                                 │
│  (●Ardoise) (Bleuet) (Lagon) (Menthe)    │ 10 named colour swatches with
│  (Olive) (Mimosa) (Abricot) (Cacao)      │ names as labels, selected
│  (Pivoine) (Lilas)                       │ has a check
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            Enregistrer             │  │ full-width primary button
│  └────────────────────────────────────┘  │
```

- Preview avatar at the top updates live.
- A new group gets the next unused color ([Group colors](../02-color.md#group-colors)). Once all ten are used, colors repeat and the icon tells groups apart: the example's eleventh group, Prêts (`request_quote`), shares Ardoise with Logement (`cottage`).
- Archiving a group with active lines asks: _Archiver « Sorties » et ses 2 lignes ?_ A group can be deleted only when it has no lines.

## Instalment purchase

_Paiement en plusieurs fois_, from the _Ajouter_ menu. A dialog on web, a full screen on Android (`close`, title, primary _Enregistrer_ pinned at the bottom).

The example is the canonical Ordinateur ([Example data](../components/pocket-components.md#example-data)): 1 200 € in 4 payments of 300 €, le 8, from novembre 2026 to février 2027, 2 already paid, group Prêts, Compte courant. It illustrates the instalment components only and is left out of every other figure in this spec (counting it would add 300 € to décembre's _Dépenses prévues_).

```
│  ✕  Paiement en plusieurs fois           │ top app bar: close, title
│  Nom             [ Ordinateur        ]   │
│  Montant total   [ 1 200 €           ]   │
│  (✓ Nombre de mois ) ( Chaque paiement ) │ segmented
│  Nombre de mois  [ 4 ]                   │
│  Premier paiement [ Novembre 2026 ▾ ]    │
│  Prélevé le      [ 8 ]                   │
│  Groupe          [ Prêts ▾ ]             │
│  Compte          [ Compte courant ▾ ]    │
├──────────────────────────────────────────┤
│  4 paiements de 300 €, de novembre 2026  │ Result strip, pinned, live, pencil
│  à février 2027                          │
│  ┌────────────────────────────────────┐  │
│  │            Enregistrer             │  │ primary, pinned at the bottom
│  └────────────────────────────────────┘  │
```

The preview is a [Result strip](../components/pocket-components.md#result-strip) pinned just above _Enregistrer_ (owner's decision, audit P12): it stays in view while the fields scroll under it and changes as each field does, so the form never fills in blind. On the web dialog it sits above the dialog's buttons. On Android from 150 % font, the strip is no longer pinned: it scrolls with the form, as its last item above _Enregistrer_, so the keyboard leaves room for the field being typed in (_Phase 7, decided 15 December on the owner's delegation_, audit question 10).

- _Chaque paiement_ mode lists one amount field per month, for uneven schedules; the total updates from them. A total that doesn't divide evenly gets an uneven last payment, and the preview says so: 899,99 € in 4 reads _4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027_.
- Creates a bill line with start and end months, automatic on ([Instalment purchase](../../spec/02-concepts.md#instalment-purchase)). An uneven last payment needs no override: the schedule plans the last month at the remainder (899,99 € in 4 → 224,99 € in avril). _Chaque paiement_ with payments that differ otherwise writes one override per month whose payment isn't the line's amount.
- In the plan list the line row shows the compact [Instalment progress](../components/pocket-components.md#instalment-progress) as its meta: _2 paiements sur 4_. The line editor shows the full one: _Ordinateur : 2 paiements sur 4_, the four segments (two paid), _Déjà payé 600,00 €_ (ink), _Reste à payer 600 €_ (pencil), _Dernier paiement en février_.

## Set-aside (provision)

_Provision_, from the _Ajouter_ menu or from a yearly bill's editor (_Mettre de côté chaque mois_).

```
│  ✕  Provision                            │ top app bar: close, title
│  Pour quelle dépense ? [ Assurance auto ]│
│  Montant               [ 350 €         ] │
│  Fréquence             [ Tous les ans ▾] │
│  Mois                  [ Juillet ▾     ] │
│  Prélevé le            [ 30 ]            │
│  Poche                 [ Nouvelle poche dans Livret A ▾ ]
│                                          │
│  À mettre de côté      29,17 € par mois  │ proposed: 350 ÷ 12, editable
│  depuis                [ Août 2026 ▾   ] │
│                                          │
│  Pocket crée :                           │ summary, bodyMedium
│  la dépense Assurance auto, 350 € en     │
│  juillet, payée par la poche ;           │
│  la ligne d’épargne Provision assurance  │
│  auto, 29,17 € par mois ;                │
│  la poche Provision assurance auto.      │
├──────────────────────────────────────────┤
│  À mettre de côté      29,17 € par mois  │ Result strip, pinned, live, pencil
│  ┌────────────────────────────────────┐  │
│  │            Enregistrer             │  │ primary, pinned at the bottom
│  └────────────────────────────────────┘  │
```

- _À mettre de côté_ is also a [Result strip](../components/pocket-components.md#result-strip) pinned just above _Enregistrer_ (audit P12): label at the start, the monthly amount at the end in pencil `amount.title`, updating as the bill, its frequency, its month or the field above change. The editable field stays in the form; the strip shows the amount the save will use, the owner's own figure once it's been changed.

- The proposed amount is the bill amount ÷ months between occurrences (12 for yearly, 3 for quarterly), rounded up to the cent so the pot is never short ([Set-aside](../../spec/02-concepts.md#set-aside-sinking-fund)). The example's provision is set up this way: 29,17 € a month from août 2026, twelve payments (350,04 €) ready for the bill on 30 juillet 2027. If the first bill comes sooner than a full cycle, Pocket shows the catch-up figure instead and lets the owner pick: with seven months to go before a bill in juillet, _Pour être prêt en juillet : 50 € par mois pendant 7 mois_ (350 ÷ 7).
- In the plan, the bill and its savings line sit in their own groups; both show a `savings` meta linking them.

## Web layout

Large and up (1200px): list-detail ([List-detail on web](../04-layout.md#list-detail-on-web)). Plan is the web's main planning place, so the list is denser and the detail is an editor. With no line selected, the detail pane shows a quiet empty state, _Choisis une ligne pour la modifier_ with the text button _Nouvelle ligne_, and no figures, so no group total shows twice on the page (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P8).

```
┌────────────┬────────────────────────────────────────────┬────────────────────────────────────┐
│ Sidebar    │ Plan                                                                          ⋮ │
│            │ Décembre  5 déc. → 4 janv.  ( ‹ │ › )                                           │
│            │            Revenus prévus      2 580 €     │                                    │
│            │            Dépenses prévues − 2 027,65 €   │                                    │
│            │            ───────────────────────────     │                                    │
│            │            Marge prévue      552,35 €      │                                    │
│            │                                            │                                    │
│            │ Revenus                        2 580 € ⌃   │  Loyer                     ⋮       │
│            │ ╭────────────────────────────────────────╮ │  780 € tous les mois, prélevé le 5,│
│            │ │   Salaire     Reçu le 5        2 400 € │ │  automatique                       │
│            │ │   ...                                  │ │  Montant                           │
│            │ │                                        │ │  [780,00 €]                        │
│            │ ╰────────────────────────────────────────╯ │  Fréquence                         │
│            │ Dépenses à date fixe          1 188,48 €   │  [Tous les mois               ▾]   │
│            │ ╭────────────────────────────────────────╮ │  Prélevé le                        │
│            │ │ ⌂ Logement                       848 € │ │  [5] du mois                       │
│            │ │▌ Loyer       Prélevé le 5  ↯   780 € ◀ │ │  Nom                               │
│            │ │  Électricité Prélevé le 10 ◷    68 €   │ │  [Loyer                       ]    │
│            │ │  + Ajouter une ligne                   │ │  Genre                             │
│            │ ╰────────────────────────────────────────╯ │  Dépense à date fixe     Changer   │
│            │ ...                                        │  Groupe                            │
│            │ Dépenses au fil du mois            510 €   │  [Logement                   ▾]    │
│            │ ╭────────────────────────────────────────╮ │  ...                               │
│            │ │ ⊕ Courses  35 € par semaine ▥    155 € │ │  Plus d’options               ⌄    │
│            │ │   + Ajouter une ligne                  │ │  Montants différents               │
│            │ ╰────────────────────────────────────────╯ │  Annuler   [Enregistrer]           │
└────────────┴────────────────────────────────────────────┴────────────────────────────────────┘
```

- List pane up to 480px: from large it widens with the window, so at 1 440px it is 480px and names aren't cut (_Phase 7, decided 15 December on the owner's delegation_, audit question 7, P9); each line is one 56px row, the [Line row](../components/pocket-components.md#line-row) _Plan, web_ dense variant: 32px avatar, name, schedule summary, amount, a 48px target. From 600px they are three columns (_wave 7g_, audit P9): the names share one width (208px, 160px in the list pane; a longer name takes two lines), so the schedules start on one edge and never push the amounts; below 600px the schedule goes under the name. Group headers are sticky.
- The summary is the same receipt as on Android, at the top of the list pane and sized to its content, its figures on the list's amount column. The list is banded by kind, groups sit in containers, and a one-line group is one row, as on Android.
- The editor is one column with labels above the fields at every width, as on Android ([Alignment](../04-layout.md#alignment)).
- The page title _Plan_ (`headlineLarge`, no swipe) comes first and the month row (name `titleLarge`, range, capsule) under it; away from the current month the row ends with the text button _Revenir à décembre_ ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#web)).
- The page header ends with the same `more_vert` menu as Android (_Nouvelle ligne_ adds to the selected line's group). No split button ([Not used in v1](../components/system-components.md#not-used-in-v1)).
- Each expanded group ends with the same quiet _Ajouter une ligne_ text button as on Android (`onSurfaceVariant`, icon on the line names' edge); it opens an empty editor in the detail pane with that group pre-selected.
- Drag handles appear on hover to reorder groups and lines.
- Below large (expanded, medium, compact): list only; selecting a line opens the editor as a page with `close`, at the same URL.
- No _Lignes | À venir_ segmented button on web: _À venir_ is its own sidebar item.

The first month, started from the balances: the receipt opens with _Sur tes comptes au 15 décembre_ in ink (real money, the one figure there that isn't planned), counted in the margin. A line whose payment those balances hold already stays in its group; its amount column shows what it would have planned in pencil, _avant Pocket_ under it, and it counts in no total. Spoken: _Loyer, 780 euros prévus, tous les mois, prélevé le 5, avant Pocket._

## Content hierarchy

1. _Marge prévue_ for the chosen month (pencil, `amount.display`): the plan's bottom line, explained by income and expenses above it as a receipt (pencil, `amount.title`).
2. The four bands by kind (_Revenus_, _Dépenses à date fixe_, _Épargne_, _Dépenses au fil du mois_), each with a subtotal that adds up to the receipt.
3. Groups inside each band, in the owner's order, each with its total; a group with one line is one row, so no figure shows twice.
4. Lines with their amount for the month and their schedule in one sentence.

No action is louder than a figure: the _Ajouter une ligne_ buttons are quiet (`onSurfaceVariant`), and the containers, not the buttons, separate the groups.

Everything on Plan is pencil: amounts slanted and `onSurfaceVariant`, avatars normal. Real figures don't appear here; the year grid and Activity hold them.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Segmented buttons](../components/pocket-controls.md#segmented-buttons), [Month switcher](../components/pocket-components.md#month-switcher), [Summary figures](../components/pocket-components.md#summary-figures), [Group header](../components/pocket-components.md#group-header), [Line row](../components/pocket-components.md#line-row), [Schedule summary](../components/pocket-components.md#schedule-summary), [Instalment progress](../components/pocket-components.md#instalment-progress), [Avatars](../components/pocket-components.md#avatars), [Menus and selects](../components/system-components.md#menus-and-selects), [Text fields](../components/pocket-controls.md#text-field-family), [Selection controls](../components/pocket-controls.md#selection-controls), [Date and time pickers](../components/system-components.md#date-and-time-pickers) (month picker), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Snackbars](../components/system-components.md#snackbars), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure                    | Formula                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line amount for the month | schedule amount for that month after overrides ([Plan](../../spec/02-concepts.md#plan)); weekly: the month base `weeklyBase`, weekly amount × the number of times its day falls in the budget month, or with no day weekly amount × days in the budget month ÷ 7, rounded to the cent (Courses: 155 € with no day, 140 € on Wednesdays in décembre) ([Weekly lines](../../spec/02-concepts.md#weekly-lines)); rollover lines add last month's carry |
| _Revenus prévus_          | Σ income lines planned for the month                                                                                                                                                                                                                                                                                                                                                                                                                |
| _Dépenses prévues_        | Σ bills planned (except bills paid from a pot) + Σ savings planned + Σ spending planned                                                                                                                                                                                                                                                                                                                                                             |
| _Marge prévue_            | _Revenus prévus_ − _Dépenses prévues_, same as [Coming months](../../spec/02-concepts.md#coming-months)                                                                                                                                                                                                                                                                                                                                             |
| Band subtotals            | _Revenus_ = _Revenus prévus_; _Dépenses à date fixe_ = Σ bills planned (except bills paid from a pot); _Épargne_ = Σ savings planned; _Dépenses au fil du mois_ = Σ spending planned. The last three add up to _Dépenses prévues_                                                                                                                                                                                                                   |
| Example, décembre         | 2 580 − (1 188,48 + 329,17 + 510) = 552,35 €; _Dépenses à date fixe_ 1 188,48 = Logement 848 + Abonnements 29,48 + Prêts 311                                                                                                                                                                                                                                                                                                                        |

For the current month these are plan figures, not _Reste à dépenser_: Plan never shows real amounts.

## States

| State                             | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading**                       | Summary figures as blocks; two skeleton groups.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **No groups or lines**            | Empty state: `edit_note`, _Ton plan est vide_, one action: _Reprendre les premiers pas_ (tonal) while setup is unfinished, otherwise _Ajouter une ligne_ (tonal), which opens the line editor. Android, while Plan is read-only (until Phase 3): _Ton plan est vide_ with no button.                                                                                                                                                                                                                                                                                                                                     |
| **Setup unfinished**              | Web, until Phase 3 builds Home: whenever setup is unfinished, not only when the plan is empty, a [Section empty state](../components/pocket-components.md#empty-state) with the text button _Reprendre les premiers pas_ sits above the groups, so a setup left after step 4 can always be resumed. Home takes this over in Phase 3.                                                                                                                                                                                                                                                                                     |
| **Group with no lines**           | Under its header: _Aucune ligne dans ce groupe_, then the group's usual _Ajouter une ligne_ text button, both on the group name's edge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Closed month selected**         | Lines show the snapshot's planned amounts; editing a line still edits future months, so the editor opens with a note _Novembre est clôturé : ses montants ne changeront pas._                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Future month**                  | Normal; lines not yet started or already ended that month are hidden, with a footer _2 lignes ne commencent qu’en mars_ (text button reveals them).                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **First month**                   | The receipt’s first row is _Sur tes comptes au 15 décembre_, in ink (real money; the plan’s rows stay pencil), and _Marge prévue_ holds it. A line whose payment was before the start, or that was unticked in setup’s last step, stays in its group in pencil, _780 € · avant Pocket_, in no total, subtotal or band, like a yearly line not due. With a payment that counts as well, it stays listed as an ordinary line, at _0 €_: the month plans nothing more for it. Both stay once the month is closed. Everyday lines plan the share of the month that is left (Courses, 300 € a month: 203 € from 15 décembre). |
| **No line selected (web, large)** | The detail pane: _Choisis une ligne pour la modifier_ (`bodyLarge`, `onSurfaceVariant`) and the text button _Nouvelle ligne_; no figures.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Negative margin**               | _Marge prévue −120 €_ in pencil with the real minus sign; a sentence under the figures: _Le plan dépasse les revenus de 120 €._ No color.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Validation errors**             | Inline under fields (_Donne un nom à cette ligne_, _Donne un nom à ce groupe_); save key `REJECT`; first invalid field focused, and _[n] champs à corriger_ announced when more than one.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Offline (Android)**             | Editors work: every write is saved in the phone's own store and sent later ([Offline and sync](../patterns.md#offline-and-sync)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Save failed**                   | The editor or sheet stays open with its values; the message _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_ at the top of the form ([Saving states](../patterns.md#saving-states)). Fields are read-only while saving.                                                                                                                                                                                                                                                                                                                                                                             |
| **Offline (web)**                 | Editors work: the plan's writes are saved in this browser and sent later ([Offline and sync](../patterns.md#offline-and-sync)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Unsaved changes on leave**      | _Abandonner les modifications ?_ ([Leaving unsaved changes](../patterns.md#leaving-unsaved-changes)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Interactions

| Target                                 | Gesture                                                                            | Result                                                                                                                                                                                                |
| -------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Segmented _Lignes / À venir_ (Android) | Tap                                                                                | Switches the tab content (shared axis X, `SEGMENT_TICK`).                                                                                                                                             |
| Month strip                            | Tap capsule chevrons / the month heading; swipe on the heading                     | Shows amounts for another month (`SEGMENT_TICK`; the heading opens the month list). Range: first month to 12 months ahead.                                                                            |
| Group header                           | Tap                                                                                | Expand / collapse.                                                                                                                                                                                    |
| Group header overflow (web)            | Tap; Android: long press on the header, or on the band standing for its only group | _Modifier le groupe_, _Ajouter une ligne_, _Déplacer_, _Archiver le groupe_.                                                                                                                          |
| Line row                               | Tap                                                                                | Line editor.                                                                                                                                                                                          |
| One-line group row                     | Tap                                                                                | Line editor for its line. Long-press (Android) or right-click (web): the editor's `more_vert` menu, with its _Groupe_ section; no drag starts, since there's nothing to reorder inside the group.     |
| _Changer_ (editor, _Genre_ row)        | Tap                                                                                | Replaces the row with the full _Genre_ radio group, focus on the selected option.                                                                                                                     |
| _Ajouter une ligne_ (end of a group)   | Tap                                                                                | Line editor, empty, with the group pre-selected and _Genre_ pre-set from it.                                                                                                                          |
| Line row                               | Long-press (Android)                                                               | Starts drag to reorder within its group (with _Déplacer_ accessibility actions as the alternative).                                                                                                   |
| Overflow `⋮`                           | Tap                                                                                | Menu: _Nouvelle ligne_, _Paiement en plusieurs fois_, _Provision_, _Nouveau groupe_, then the list items.                                                                                             |
| Subscriptions icon                     | Tap                                                                                | [subscriptions.md](subscriptions.md).                                                                                                                                                                 |
| Editor save                            | Tap                                                                                | Saves, `CONFIRM`, back to the list, the edited row holds a `secondaryContainer` mark that fades ([row you come back to](../06-motion-haptics.md#other-changes)). No snackbar (the change is visible). |

**Web keyboard:** list rows are a roving-focus list (`↑`/`↓`, `Enter` opens in the detail). Group headers toggle with `Enter`/`Space`. In the editor, `Enter` in a single-line field saves; `Escape` cancels (asking once if dirty).

## Motion

Group expand/collapse: height spring and the `expand_more` chevron turning 180° ([Other changes](../06-motion-haptics.md#other-changes), [Group header](../components/pocket-components.md#group-header)). _Lignes ↔ À venir_: shared axis X. Month switch: shared axis X. Editor push: native stack. Reorder: the dragged row lifts to level 2 shadow and other rows make room (spatial.default).

## Accessibility

- Headings: _Plan_ (h1), summary region labelled _Plan de décembre_, band names as h2 (the bands are this screen's sections), group names as h3 ([Group header](../components/pocket-components.md#group-header)).
- Summary label, read as one stop in the receipt's order: _Revenus prévus 2580 euros, dépenses prévues 2027 euros 65, marge prévue 552 euros 35._ Band label: _Dépenses à date fixe, 1188 euros 48 prévus._
- Group header label: _Logement, 2 lignes, 848 euros prévus._ (the expanded state is the control's own, not part of the label). A one-line group is a line row and reads like one, the group first when the names differ: _Santé, Coiffeur, 25 euros prévus, tous les mois._ A line not due this month adds when it falls: _Assurance auto, 350 euros prévus en juillet, pas ce mois-ci._
- Line editor, existing line: the collapsed kind reads _Genre : Dépense à date fixe_, and its button _Changer le genre_.
- Line row label: _Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique._ Weekly: _Courses, 155 euros prévus, 35 euros par semaine._ (with a day: _Courses, 140 euros prévus, 35 euros chaque mercredi._) Rollover: _Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre._ Override: _[ligne], [montant] prévus en [mois], [montant] d’habitude._ Instalment: _Ordinateur, 300 euros prévus, 2 paiements sur 4._ Both apps build these labels, the archived and rollover forms included, with the same function from `@pocket/shared`, so web and Android say the same thing.
- A yearly line not due this month: _Stockage en ligne, 29 euros 99 prévus en mars, pas ce mois-ci._
- A line from before the first month’s start: _Loyer, 780 euros prévus, tous les mois, prélevé le 5, avant Pocket._ The receipt starts _Sur tes comptes au 15 décembre 1200 euros, revenus prévus …_.
- Every planned figure is announced with _prévu(s)_.
- Each group's _Ajouter une ligne_ button is named with its group so the buttons differ in a list of controls: _Ajouter une ligne dans Logement_ (`aria-label` on web, content description on Android). It comes after the group's last line in focus order.
- Reordering has _Monter_ / _Descendre_ accessibility actions.
- The schedule summary is a polite live region in the editor.
- Color swatches have their French names as labels (_Ardoise, sélectionnée_).
- Icon cells in the group editor have their French names as labels (_Maison, sélectionnée_), from [Group icons](../07-iconography.md#group-icons).

## Copy

From [09-content.md](../09-content.md): _Plan_, _Ligne_, _Groupe_, _Revenu_, _Dépense_, _Dépense à date fixe_, _Dépense au fil du mois_, _Épargne_, _Revenus_, _Dépenses à date fixe_, _Dépenses au fil du mois_, _Fréquence_ and its options, _Prélevé le_, _Reçu le_, _À partir de_, _Jusqu’à_, _Montant différent pour [mois]_, _Changer pour ce mois seulement_, _Automatique_, _Enregistré tout seul le jour prévu._, _Abonnement_, _Report_, _Reporter le reste au mois suivant_, _Archivée_, _Archiver_, _Désarchiver_, _Paiement en plusieurs fois_, _Ordinateur : 2 paiements sur 4_, _Provision_, _Compte par défaut_, _Marge prévue_, _Donne un nom à cette ligne_, _Choisis un jour entre 1 et 31_, _La fin doit être après le début_, _Aucune ligne dans ce groupe_, _Ajouter une ligne_, _Ajouter une ligne dans [groupe]_, _Ligne archivée_, _Supprimer « Courses » ?_ dialog.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Lignes_, _À venir_, _Revenus prévus_, _Dépenses prévues_, _[montant] d’habitude_, _dont 30 € reportés de novembre_, _Ajouter_, _Nouvelle ligne_, _Nouveau groupe_, _Lignes archivées_, _Réorganiser les groupes_, _Nom_, _Genre_, _Quand ?_, _À date fixe_ and _Au fil du mois_ with their helpers, _Genre : Dépense à date fixe_, _Changer le genre_, _Montant_, _du mois_, _Sans fin_, _Versé le_, _Vers la poche_, _Payé avec une poche_, _Premier mois_, _Mois_, _Montants différents_, _Changer pour un mois_, _40 € par semaine en décembre_, _Archiver la ligne_, _Supprimer la ligne_, _35 € chaque semaine, soit 155 € en décembre_, _35 € chaque mercredi, soit 140 € en décembre (4 mercredis)_, _35 € chaque mercredi_, _Jour_, _Pas de jour fixe_, _Lundi_ … _Dimanche_, _350 € tous les ans en juillet, payé par la provision_, _Icône_, _Couleur_, _Archiver le groupe_, _Modifier le groupe_, _Déplacer_, _Archiver « Sorties » et ses 2 lignes ?_, _Montant total_, _Nombre de mois_, _Chaque paiement_, _Premier paiement_, _4 paiements de 300 €, de novembre 2026 à février 2027_, _4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027_, _2 paiements sur 4_, _Déjà payé 600,00 €_, _Reste à payer 600 €_, _Dernier paiement en février_, _Pour quelle dépense ?_, _Poche_, _Nouvelle poche dans Livret A_, _À mettre de côté_, _29,17 € par mois_, _depuis_, _Pocket crée :_, _Mettre de côté chaque mois_, _Pour être prêt en juillet : 50 € par mois pendant 7 mois_, _Ton plan est vide_, _Novembre est clôturé : ses montants ne changeront pas._, _2 lignes ne commencent qu’en mars_, _Le plan dépasse les revenus de 120 €._, _Choisis une ligne pour la modifier_, _29,99 € · en mars_, _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_, _montant différent pour ce mois_, _Loyer : 820 € en janvier au lieu de 780 €_, _Courses : 175 € en janvier au lieu de 155 €_, _Plan de décembre_, _Monter_, _Descendre_.
