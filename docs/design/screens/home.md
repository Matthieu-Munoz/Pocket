# Home (Accueil)

**Answers:** how much can I still spend this month?

Home is the screen the owner opens several times a day for a few seconds. It leads with one number, _Reste à dépenser_, then shows where that number comes from. Everything else on the screen is smaller and calmer than the hero.

Routes: Android `/(tabs)/index`, web `/`. Both accept `?month=2026-11` to show another budget month.

The example data used in every wireframe in this folder is listed in [README.md](README.md#example-data).

## Entry points

- App launch (Android) and `/` (web), once logged in and set up.
- Navigation bar _Accueil_ (Android), sidebar _Accueil_ (web).
- After saving an expense from Add opened on Home: Add collapses back into the Add button and the number settles.
- After the quick-add shortcut saves (see [add.md](add.md#entry-points)).
- After finishing setup, the weekly check-in or month close.
- Tapping the app with no notification target.

## Android layout

360dp phone, current month, one pending transfer (so the pending-transfers banner shows; novembre is already closed).

```
┌──────────────────────────────────────────┐
│  ‹   Décembre ○ ▾   ›              ✻     │ top app bar 64dp
│      5 déc. → 4 janv.                    │ month switcher (open: outline dot; the current
│                                          │ month's name highlighted) + settings
├──────────────────────────────────────────┤
│ ┌──────────────────────────────────────┐ │
│ │ ◌  180 € à reprendre de la poche  ✕  │ │ Home banner (one at a time): pending
│ │    Voyage                            │ │ transfers, priority 4; close on the first
│ │                              Voir    │ │ line, the text button under the text
│ └──────────────────────────────────────┘ │
│                                          │
│ ╭──────────────────────────────────────╮ │ hero card: Encre pocket
│ │           Reste à dépenser           │ │ (pocket.brand); labelLarge, onBrand
│ │      ╱▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔╲      │ │ yellow swipe (pocket.heroSwipe),
│ │      ▕       785,65 €          ▏     │ │ tilted −2°, digits in ink
│ │      ╲▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁╱      │ │ (pocket.onHeroSwipe), amount.hero
│ │    30,21 €            120,86 €       │ │ amount.title, onBrand
│ │    par jour           cette semaine  │ │ bodyMedium, brandPencil
│  ╲                                    ╱  │ the pocket's shallow arc
│    ╲________________________________╱    │
│                                          │
│  Dépenses courantes                      │ titleMedium
│                                          │
│  (◎) Courses                 22,00 €     │ weekly line: this week first
│      Cette semaine           sur 35 €    │
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░               │
│      64,30 € sur 155 € ce mois-ci        │ bodySmall, pencil for 155 €
│                                          │
│  (◎) Sorties                 80,00 €     │
│                              sur 60 €    │
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│////         │ stripes past the plan mark
│      20 € de plus que prévu              │
│      Prendre sur une autre ligne         │ text button
│                                          │
│  (◎) Carburant               50,00 €     │
│                              sur 80 €    │
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░             │
│                                          │
│  (◎) Cadeaux                 45,00 €     │
│                           sur 150 € ⟲    │ rollover: redo icon after the plan
│      dont 30 € reportés de novembre      │
│  (◎) Animaux                 12,90 €     │
│                              sur 40 €    │
│  (◎) Coiffeur          Rien dépensé      │
│                              sur 25 €    │
│                                          │
│  À venir ce mois-ci                      │ titleMedium
│                                          │
│  ┊◎┊ Électricité              68 €       │ dashed ring on the avatar, pencil amount
│      À valider ◷, aujourd’hui            │ trailing text button under the amount
│                             Valider      │
│  (◎) Téléphone             15,99 €       │
│      Le 12, automatique ↯                │ bolt after its word
│  (◎) Netflix               13,49 €       │
│      Le 15, automatique ↯                │
│  (◎) Prêt étudiant            95 €       │
│      Le 15, automatique ↯                │
│  ┊◎┊ Provision assurance auto 29,17 €    │ à valider, not yet due
│      Le 28, à valider                    │
│                             Valider      │
│                                          │
│  ┊…┊ Hors plan               42,50 €     │ unplanned line row, ink, no chevron
│      3 dépenses                          │
│                                          │
│                        ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔  │ the Add button: wide Encre pocket,
│                        │ +  Dépense   │  │ yellow bar on top, on its base
│                         ╲____________╱   │
├──────────────────────────────────────────┤
│  ⌂ Accueil  ▤ Activité  ✎ Plan  ▣ Comptes│ navigation bar
└──────────────────────────────────────────┘
```

Notes:

- The hero card is the screen's one brand surface ([Hero amount](../components/pocket-components.md#hero-amount)); its content is centered (see [04-layout.md](../04-layout.md#alignment)). The cents `,65 €` are `amount.heroCents`, half size, baseline-aligned, on the swipe in `pocket.onHeroSwipe` like the euros.
- Weekly lines lead with this week's spending against the weekly amount; the month figure sits underneath in `bodySmall`. Monthly lines show the month only.
- Spending lines appear in plan order (group order, then line order in the group), never re-sorted by how full they are. A stable order lets the eye find _Courses_ in the same place every time.
- Group headers are not shown on Home: there are rarely more than ten spending lines, and each row's avatar already carries the group color and icon.
- The extended [Add button](../components/pocket-controls.md#add-button) collapses to the 56dp brand pocket on scroll down and extends again on scroll up. The list ends with `space.20` bottom padding so it never covers the _Hors plan_ row.
- The sync status icon (`cloud_off`, `sync` or `sync_problem`) appears in the top app bar to the left of `settings` only when there is something to say (see [Sync status](../components/pocket-components.md#sync-status)).
- On another month, the top app bar gains the standard icon button `today` after `settings` (accessible name and tooltip _Revenir à ce mois-ci_). A text button _Ce mois-ci_ would need about 412dp next to the chevrons, the title and `settings`. The web page header keeps the text button ([Back to today](../patterns.md#back-to-today)).

```
┌──────────────────────────────────────────┐
│  ‹   Janvier 2027 ○ ▾   ›        ✻   ▢   │ another month: ▢ = `today`, after settings
│      5 janv. → 4 févr.                   │
├──────────────────────────────────────────┤
```

## Web layout

Expanded web, drawn at 1440px (large), following [Home on expanded web](../04-layout.md#home-on-expanded-web).

```
┌──────────────┬──────────────────────────────────────────────────────────────────────┐
│ ⌓ pocket     │                                                                      │ sidebar header: mark + wordmark in Encre
│ [+ Ajouter]  │  ‹  Décembre ○ ▾  ›   5 déc. → 4 janv.                               │ the Add button (wide pocket); page header
│              │                                                                      │
│ ⌂ Accueil    │  ┌────────────────────────────────────────────────────────────────┐  │
│ ▤ Activité   │  │ ◌  180 € à reprendre de la poche Voyage            Voir    ✕   │  │ banner, full width: pending transfers
│ ✎ Plan       │  └────────────────────────────────────────────────────────────────┘  │
│ ▦ À venir    │                                                                      │
│ ▣ Comptes    │  ┌──── main, max 640 ─────────────────────┐   ┌──── side 400 ──────┐ │
│ ▥ Rapports   │  │╭──────────────────────────────────────╮│   │ À venir ce mois-ci │ │
│ ↻ Abonnements│  ││ Reste à dépenser       (hero card)   ││   │                    │ │
│              │  ││ ▕▔▔ 785,65 € ▔▔▏        (hero 88px)  ││   │ Électricité   68 € │ │
│              │  ││ 30,21 € par jour  120,86 € cette s.  ││   │ À valider [Valider]│ │
│              │  │ ╲____________________________________╱ │   │ Téléphone  15,99 € │ │
│              │  │                                        │   │ Le 12, automatique↯│ │
│              │  │                                        │   │ Netflix    13,49 € │ │
│              │  │ Dépenses courantes                     │   │ Le 15, automatique↯│ │
│              │  │ Courses  ▓▓▓▓▓▓▓░░░░  22,00 € sur 35 € │   │ Prêt étudiant 95 € │ │
│              │  │          64,30 € sur 155 € ce mois-ci  │   │ Le 15, automatique↯│ │
│              │  │ Sorties  ▓▓▓▓▓▓▓▓▓│// 80,00 € sur 60 € │   │ Provision  29,17 € │ │
│              │  │          20 € de plus que prévu        │   │ Le 28    [Valider] │ │
│              │  │          Prendre sur une autre ligne   │   │                    │ │
│              │  │ Carburant ▓▓▓▓▓░░░░░  50,00 € sur 80 € │   │ Hors plan  42,50 € │ │
│              │  │ Cadeaux  ▓▓░░░░░░░ 45,00 € sur 150 € ⟲ │   │ 3 dépenses         │ │
│              │  │ Animaux  ▓▓▓░░░░░░░  12,90 € sur 40 €  │   └────────────────────┘ │
│              │  │ Coiffeur ░░░░░░░░░░  Rien dépensé      │                          │
│              │  └────────────────────────────────────────┘                          │
│ ✻ Réglages   │                                                                      │
└──────────────┴──────────────────────────────────────────────────────────────────────┘
```

- The hero card's content is left aligned on web, like a page title. Per day and this week sit on one line under the figure, inside the card.
- Line rows on web put the progress bar inline between the name and the amounts (one row per line, 48px), because the width allows it.
- The pane boxes in the wireframe are layout regions, not cards: no border, no shadow, no fill.
- **Side pane width:** 400px from 1200px (large, as drawn), 360px from 1100 to 1199px.
- **Bar placement:** the inline bar needs a main column of 600px or more, so a window of about 1344px with the 400px side pane. At 1280px the main column is 536px (1280 − 248 sidebar − 2 × 32 padding − 32 gap − 400), so line rows put the bar under the name.
- **Below 1100px:** the side pane moves under the main column (À venir, then Hors plan), matching the Android order.
- **Medium (600 to 839px):** navigation rail, one column max 640px, Android order. The rail's Add button opens Add as a dialog.
- **Compact (< 600px):** identical to Android, with the bottom navigation bar and the extended Add button, and the `settings` icon in the top app bar; Add opens full screen.

## Content hierarchy

1. **Banner** (only when one applies): above the hero because it's time-bound and short, but visually quiet (no highlighter, no color fill beyond `surfaceContainerLow`) so the hero card stays the biggest and brightest thing.
2. **Hero, _Reste à dépenser_.** The only `amount.hero` in the app, on the screen's one brand surface. Its swipe is the screen's one highlight (the navigation indicator is a state, not a highlight).
3. **Per day and this week**, two steps smaller (`amount.title`), side by side. They answer "can I afford this today / this week?".
4. **Dépenses courantes**: where the variable money goes. These lines are what the owner can still influence this month, so they come before the fixed items.
5. **À venir ce mois-ci**: bills, income and savings still due. Fixed, mostly automatic, so they come after the lines the owner controls.
6. **Hors plan**: one row with the total. Last because it should be small; it still counts in the hero.

Planned figures (_sur 35 €_, upcoming amounts) are pencil; real figures (_22,00 €_) are ink. Real comes first in every pair.

## Components

| Part                  | Component                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top app bar (Android) | [Top app bars](../components/system-components.md#top-app-bars) (small, with the month switcher as title)                                                                                |
| Month switcher        | [Month switcher](../components/pocket-components.md#month-switcher), behavior in [Month navigation](../patterns.md#month-navigation)                                                     |
| Banner                | [Home banner](../components/pocket-components.md#home-banner); which one shows is in [Banners](#banners) below                                                                           |
| Hero                  | [Hero amount](../components/pocket-components.md#hero-amount)                                                                                                                            |
| Per day, this week    | [Summary figures](../components/pocket-components.md#summary-figures)                                                                                                                    |
| Section titles        | `titleMedium`, no component                                                                                                                                                              |
| Spending lines        | [Line row](../components/pocket-components.md#line-row) with [Line progress](../components/pocket-components.md#line-progress) and [Avatars](../components/pocket-components.md#avatars) |
| Upcoming items        | [Upcoming row](../components/pocket-components.md#upcoming-row)                                                                                                                          |
| Hors plan             | [Line row](../components/pocket-components.md#line-row), unplanned variant (dashed unplanned avatar, total in ink, _3 dépenses_, no chevron)                                             |
| Add                   | [Add button](../components/pocket-controls.md#add-button) (extended, _Dépense_)                                                                                                          |
| Breakdown sheet       | [Bottom sheets](../components/system-components.md#bottom-sheets)                                                                                                                        |
| Move money            | [Move money sheet](../components/pocket-components.md#move-money-sheet)                                                                                                                  |
| Loading               | [Progress and loading](../components/system-components.md#progress-and-loading)                                                                                                          |
| Refresh               | [Pull to refresh](../components/system-components.md#pull-to-refresh)                                                                                                                    |
| Navigation            | [Navigation bar](../components/system-components.md#navigation-bar), [Web sidebar](../components/system-components.md#web-sidebar)                                                       |

## Data and formulas

All from [02-concepts.md](../../spec/02-concepts.md#left-to-spend-this-month-one-pool), for the budget month shown.

| Figure                  | Formula                                                                                                      | Example                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| _Reste à dépenser_      | expected income + carried entries − committed − spent                                                        | 2 580 + 18 − 1 517,65 − 294,70 = **785,65 €**                          |
| expected income         | Σ income lines: actual if settled, else planned (+ income with no line)                                      | 2 400 + 180 = 2 580 €                                                  |
| carried entries         | rollover carries from the closed previous month + changes made to it after close                             | Cadeaux +30, novembre modifié après clôture −12: +18 €                 |
| committed               | Σ bill lines + Σ savings lines, actual if settled, else planned                                              | 1 188,48 + 329,17 = 1 517,65 € (Électricité still at its planned 68 €) |
| spent                   | Σ expenses − refunds this budget month, on lines and hors plan, excluding pot-paid                           | 64,30 + 80 + 50 + 45 + 12,90 + 42,50 = 294,70 €                        |
| _par jour_              | left to spend ÷ days left in the budget month, today included                                                | 785,65 ÷ 26 = **30,21 €** (10 déc. → 4 janv.)                          |
| _cette semaine_         | per day × days left in this week (today included, Monday to Sunday), counting only days in this budget month | 30,2173 × 4 = **120,86 €** (jeudi → dimanche)                          |
| Line progress (monthly) | spent on the line this month vs planned (+ rollover carry if on)                                             | Sorties 80,00 € sur 60 €; Cadeaux 45,00 € sur 150 € (120 + 30)         |
| Weekly line, this week  | spending on the line Monday to Sunday, across budget months, vs weekly amount                                | Courses 22,00 € sur 35 €                                               |
| Weekly line, month      | weekly amount × days in the budget month ÷ 7                                                                 | 35 × 31 ÷ 7 = 155 €                                                    |
| Upcoming                | dated lines not yet settled this month, ordered by due day                                                   | see [Lines on their day](../../spec/02-concepts.md#lines-on-their-day) |
| Hors plan               | Σ expenses − refunds with no line this month                                                                 | 14,00 + 21,10 + 7,40 = 42,50 €, 3 dépenses                             |

Rounding: _par jour_ and _cette semaine_ are computed from unrounded values and rounded down to the cent for display, so the two figures never promise more than the hero holds.

Rollover lines show their carried amount in the plan figure (_sur 150 €_ for Cadeaux: 30 € carried from novembre onto its 120 €) with a `redo` icon after it and the meta _dont 30 € reportés de novembre_; the breakdown is in the line's Activity header.

## Banners

At most one banner at a time, above the hero. When several apply, the highest in this list wins; the others wait (and are reachable from their own screens).

| Priority | Banner            | Shows when                                                                                                         | Copy                                                                                      | Action →                                                                         |
| -------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1        | Sync failed       | Android: operations still unsent after automatic retries                                                           | `sync_problem` _3 opérations n’ont pas pu être envoyées._                                 | _Réessayer_ (retries in place)                                                   |
| 2        | Month to close    | A past budget month is not closed                                                                                  | `event_available` _Novembre est terminé_ / _Clôture-le en 10 secondes._                   | _Clôturer_ → [month-close.md](month-close.md)                                    |
| 3        | Check-in due      | From the check-in reminder time (default Sunday 19:00) until the end of Monday, if this week's check-in isn't done | `checklist` _Le point de la semaine_ / _189 € dépensés cette semaine._                    | _Faire le point_ → [weekly-check-in.md](weekly-check-in.md)                      |
| 4        | Pending transfers | At least one _virement à faire_ exists                                                                             | `pending` _180 € à reprendre de la poche Voyage_ (one) or _2 virements à faire_ (several) | _Voir_ → Comptes, pending section ([accounts.md](accounts.md#pending-transfers)) |

Why this order: a sync failure means the numbers on screen may be wrong, so it comes first. An unclosed month blocks the leftover from reaching its pot and skews nothing else, but it's the habit the app depends on. The check-in is time-limited, so it beats pending transfers, which persist and are also listed in Comptes.

Rules:

- The banner can be dismissed with a swipe or its `close` icon until the next app start (month close and check-in) or until the state changes (sync, transfers). Dismissing never hides the underlying item elsewhere.
- Offline on Android is not a banner: queued operations are normal and shown by the sync status icon only.
- Offline on web is not a Home banner either: it's the app-level banner from [Offline and sync](../patterns.md#offline-and-sync), shown above every page.
- Banners follow the [Home banner](../components/pocket-components.md#home-banner) anatomy: `surfaceContainerLow`, `corner.large`, a 24dp leading icon in `onSurfaceVariant`, headline and optional supporting line, a trailing text button in `primary` and a `close` icon button. No highlighter, no group color, no error red (even for sync failed, the icon carries it).
- In the example (jeudi 10 décembre) novembre is already closed and it's not Sunday evening, so the banner is the pending transfer: `pending` _180 € à reprendre de la poche Voyage_, _Voir_.

## States

| State                              | What changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** (first open, no cache) | Hero area shows the hero card with a skeleton block the size of the figure; three skeleton line rows. After 2s, _Synchronisation…_ under a `LoadingIndicator`. With a cache (normal case on Android), cached numbers show at once and update in place without the settle animation.                                                                                                                                                                                                                                                                                                                                               |
| **Empty, before setup**            | Full-page empty state: the 96dp _Encre_ pocket composition ([Empty state](../components/pocket-components.md#empty-state)), _Prépare ton premier mois_, primary button _Commencer_ → [setup.md](setup.md). If setup was started and left: _Reprendre les premiers pas_. No Add button, no month switcher.                                                                                                                                                                                                                                                                                                                         |
| **No spending lines**              | _Dépenses courantes_ section is replaced by one sentence _Aucune dépense courante prévue._ with text button _Ajouter une ligne_ → line editor. The hero still works (income − bills − savings − spent).                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Nothing left due**               | _À venir ce mois-ci_ shows _Tout est passé ce mois-ci_ in `bodyMedium`, no action.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **No hors plan**                   | The _Hors plan_ row is hidden.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **First month**                    | Same layout. Before-Pocket entries count in the hero and line progress; the breakdown sheet lists them as _Avant Pocket_. Lines that were already paid before setup don't appear in À venir.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Overspent line**                 | Row shows stripes past the plan mark, _20 € de plus que prévu_, and _Prendre sur une autre ligne_. Weekly line over its week: _8 € de plus cette semaine_. No color change on the group avatar or the amount.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Zero** (_Reste à dépenser_ = 0)  | Hero `0,00 €` in `pocket.onBrand` on the card, no swipe. Under it (`bodyLarge`, `pocket.brandPencil`): _Plus rien à dépenser jusqu’au 4 janvier._ Per day and this week show `0,00 €`.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Negative**                       | Hero `−48,00 €` in `pocket.onBrand` on the card, no swipe, real minus sign. Under it (`bodyLarge`, `pocket.brandPencil`): _48 € de plus que le plan ce mois-ci._ and the text button _Prendre sur une autre ligne_ (`pocket.onBrand` label, [Hero amount](../components/pocket-components.md#hero-amount)), which opens the [Move money sheet](../components/pocket-components.md#move-money-sheet) prefilled with the 48 € and offering only this month's unsettled savings lines (moving between spending lines wouldn't change the one pool). Per day and this week are hidden (a negative per-day figure means nothing).      |
| **Last day of the month**          | Per day equals the hero; this week is hidden when it would equal per day.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Closed past month**              | Hero label becomes _Reste du mois_, figure is the snapshot leftover in `pocket.onBrand`, no swipe, no per day / this week. A status line under it: _Clôturé, envoyé à la poche Voyage_ (or _gardé pour décembre_). Lines show final real vs planned. À venir is replaced by nothing (all settled). If changed after close: `edit_calendar` _Modifié après clôture : −12 €_. Under the status line, inside the card, the text button _Voir la clôture_ (`pocket.onBrand` label) → month close summary.                                                                                                                             |
| **Past month not closed**          | Same as current month, figures as of its last day, without the swipe (it marks the current month only): the figure in `pocket.onBrand` on the card. In place of per day / this week, inside the card, the text button _Clôturer novembre_ (`pocket.onBrand` label; never a primary pill on the brand card, [Hero amount](../components/pocket-components.md#hero-amount)) → [month-close.md](month-close.md). Negative: the figure with its real minus, the sentence _48 € de plus que le plan en novembre._ above the button, and only _Clôturer novembre_ (the month close covers the overspend, so one button stays the rule). |
| **Future month**                   | Hero label becomes _Marge prévue_, figure in pencil on the card (slanted, `pocket.brandPencil`), no swipe, no per day / this week. Lines show planned amounts only (_155 € prévus_), no progress bars. À venir lists every dated line of that month in pencil. Inside the card, under the figure, the text button _Voir les mois à venir_ (`pocket.onBrand` label) → [ahead.md](ahead.md).                                                                                                                                                                                                                                        |
| **Offline (Android)**              | Works fully from the local data; new expenses are queued; sync status icon `cloud_off`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Offline (web)**                  | App-level banner; figures stay visible but stale; Add and Valider are disabled with a tooltip.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Error loading (no cache)**       | Empty state with `cloud_off`, _Le serveur ne répond pas. Réessaie dans un moment._ and _Réessayer_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## Interactions

| Target                           | Gesture                                          | Result                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero                             | Tap                                              | Breakdown bottom sheet _D’où vient ce chiffre_ (web: popover anchored to the hero): _Revenus attendus 2 580 €_, _Reporté de novembre +18 €_, _Charges et épargne −1 517,65 €_, _Déjà dépensé −294,70 €_, _Reste à dépenser 785,65 €_; in the first month an extra line _Dont avant Pocket_. Rows tap through to Plan or Activity (_Reporté de novembre_ to novembre's close summary). |
| Per day / this week              | Tap                                              | Same breakdown sheet, scrolled to a short line explaining the division: _785,65 € pour 26 jours_ / _4 jours restants cette semaine_.                                                                                                                                                                                                                                                  |
| Month switcher chevrons          | Tap                                              | Previous / next budget month (shared axis X). Range: first month after setup to 12 months ahead.                                                                                                                                                                                                                                                                                      |
| Month switcher title             | Tap                                              | The month list (bottom sheet; popover listbox on web medium and up), closed months marked _Clôturé_; _Revenir à ce mois-ci_ at the top when away from the current month.                                                                                                                                                                                                              |
| `today` (Android, another month) | Tap                                              | Back to the current month, sliding in the right direction (shared axis X). Web: the text button _Ce mois-ci_ in the page header.                                                                                                                                                                                                                                                      |
| Line row                         | Tap                                              | Activity filtered to that line for the month, with a header showing its progress and _Modifier la ligne_ ([activity.md](activity.md#filtered-by-a-line)).                                                                                                                                                                                                                             |
| _Prendre sur une autre ligne_    | Tap                                              | [Move money sheet](../components/pocket-components.md#move-money-sheet) with the overspent line as target and the amount prefilled (20 €). See [Overspending and moving money](../patterns.md#overspending-and-moving-money).                                                                                                                                                         |
| Upcoming row                     | Tap                                              | Line editor for that line (Plan).                                                                                                                                                                                                                                                                                                                                                     |
| _Valider_ on a due row           | Tap                                              | Confirm sheet: amount prefilled (68 €, editable with the keypad), account, date today. _Valider_ → row leaves À venir, hero updates (number settles), snackbar _Électricité validée : 71,20 €_ with _Annuler_. See [Due and automatic items](../patterns.md#due-and-automatic-items).                                                                                                 |
| _Hors plan_ row                  | Tap                                              | Activity filtered to _Hors plan_ for the month.                                                                                                                                                                                                                                                                                                                                       |
| Banner action                    | Tap                                              | As in the banner table.                                                                                                                                                                                                                                                                                                                                                               |
| Add button _Dépense_             | Tap                                              | Add, container transform from the Add button ([add.md](add.md)).                                                                                                                                                                                                                                                                                                                      |
| Settings icon                    | Tap                                              | [settings.md](settings.md).                                                                                                                                                                                                                                                                                                                                                           |
| Page                             | Pull down (Android)                              | Sync now; M3 Expressive pull-to-refresh indicator.                                                                                                                                                                                                                                                                                                                                    |
| Upcoming row                     | Long-press (Android), `more_vert` on hover (web) | Menu: _Valider_ (à valider rows), _Pas ce mois-ci_ (skips this occurrence, with undo: [Due and automatic items](../patterns.md#due-and-automatic-items)), _Modifier la ligne_.                                                                                                                                                                                                        |
| Line row                         | Long-press                                       | Nothing in v1 (no menu).                                                                                                                                                                                                                                                                                                                                                              |

**Web keyboard:** the page is a normal tab order (banner action, month switcher, hero breakdown button, line rows, upcoming rows and their _Valider_ buttons). The sidebar's _+ Ajouter_ is the first focusable element after the skip link. No custom shortcuts (spec: keyboard shortcuts are _Never_).

## Motion

- The number settles after an expense: [the signature moment](../06-motion-haptics.md#the-signature-moment-the-number-settles). On Home it replaces the snackbar.
- Due item confirmed: dashed outline becomes solid, pencil becomes ink, then the row collapses out of À venir ([Other changes](../06-motion-haptics.md#other-changes)).
- Auto-logged items are not highlighted on Home (the hero owns the screen's one highlight); the highlight plays in Activity and the other lists that show the row instead ([patterns.md](../patterns.md#automatic-logs-itself)).
- Month switch: shared axis X. The hero does not roll between months; it cross-fades.
- Reduced motion: [as specified](../06-motion-haptics.md#reduced-motion).

Haptics: `CONFIRM` on _Valider_, `SEGMENT_TICK` on month switch.

## Accessibility

- Heading structure: page title is the month (h1 on web, _Décembre_ announced as heading on Android), then h2 for _Reste à dépenser_ block (visually it's a label), _Dépenses courantes_, _À venir ce mois-ci_, _Hors plan_. Banner is a `region` with its own label, announced before the hero.
- Reading order: banner, hero, per day, this week, lines, upcoming, hors plan, Add button.
- Hero TalkBack label: _Reste à dépenser : 785 euros 65, jusqu’au 4 janvier._ Negative: _Reste à dépenser : moins 48 euros. 48 euros de plus que le plan ce mois-ci._ Future: _Marge prévue pour janvier : 582 euros 35, prévu._
- Hero is a button (_Voir le détail_) for the breakdown.
- Line row labels, as in [Line row](../components/pocket-components.md#line-row): _Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus._ Overspent: _Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu._ Rollover: _Cadeaux, 45 euros dépensés sur 150 prévus, dont 30 reportés de novembre, reste 105 euros._
- Upcoming row: _Électricité, 68 euros prévus, à valider aujourd’hui._ The _Valider_ button is its own target (48dp). Hors plan row: _Hors plan, 42 euros 50, 3 dépenses._
- Progress bars expose value text, not a percentage alone.
- The settle animation is not announced; a polite live region announces the new hero value once after it changes.

## Copy

From [09-content.md](../09-content.md): _Reste à dépenser_, _par jour_, _cette semaine_, _Dépenses courantes_, _À venir ce mois-ci_, _Hors plan_, _Dépense_ (Add button), _20 € de plus que prévu_, _8 € de plus cette semaine_, _Plus rien à dépenser jusqu’au 4 janvier._, _48 € de plus que le plan ce mois-ci._, _Prendre sur une autre ligne_, _Tout est dépensé_, _Rien dépensé_, _Tout est passé ce mois-ci_, _Prépare ton premier mois_, _Commencer_, _Valider_, _À valider_, _Électricité validée : 71,20 €_, _Novembre est terminé_, _Clôture-le en 10 secondes._, _Le point de la semaine_, _Faire le point_, _180 € à reprendre de la poche Voyage_, _3 opérations n’ont pas pu être envoyées._, _Réessayer_, _Reste du mois_, _Marge prévue_, _Modifié après clôture : −12 €_, _Le serveur ne répond pas. Réessaie dans un moment._

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Cette semaine_ (row label), _64,30 € sur 155 € ce mois-ci_, _3 dépenses_, _Le 12_, _Clôturer_, _Voir_, _2 virements à faire_, _189 € dépensés cette semaine._, _D’où vient ce chiffre_, _Revenus attendus_, _Reporté de novembre_, _Charges et épargne_, _Déjà dépensé_, _Dont avant Pocket_, _dont 30 € reportés de novembre_, _Le 28, à valider_, _785,65 € pour 26 jours_, _4 jours restants cette semaine_, _Aucune dépense courante prévue._, _Reprendre les premiers pas_, _Clôturé, envoyé à la poche Voyage_, _Clôturé, gardé pour décembre_, _Voir la clôture_, _Voir les mois à venir_, _Revenir à ce mois-ci_, _Modifier la ligne_, _Voir le détail_.
