# Home (Accueil)

**Answers:** how much can I still spend this month?

Home is the screen the owner opens several times a day for a few seconds. It leads with one number, _Reste à dépenser_, then shows where that number comes from. Everything else on the screen is smaller and calmer than the hero.

Routes: Android `/(tabs)/index`, web `/`. Both accept `?month=2026-11` to show another budget month.

The example data used in every wireframe in this folder is listed in [README.md](README.md#example-data).

## Entry points

- App launch (Android) and `/` (web), once set up.
- The dock's _Accueil_ tab (Android, web compact), sidebar or rail _Accueil_ (web).
- After saving an expense from Add opened on Home: Add collapses back into the Add button and the number settles.
- After the quick-add shortcut saves (see [add.md](add.md#entry-points)).
- After finishing setup, the weekly check-in or month close.
- Tapping the app with no notification target.

## Android layout

360dp phone, current month, one pending transfer (so the pending-transfers banner shows; novembre is already closed).

```
┌──────────────────────────────────────────┐
│  Décembre                ( ‹ │ › )  ✻    │ header 66dp (56dp scrolled): month heading
│  5 déc. → 4 janv.                        │ (current month: highlighter swipe behind the
│                                          │ name), range line, month capsule, settings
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
│                      [+20 €] sur 60 €    │ the +20 € tag before the plan
│      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓┃▐////▌        │ taller plan mark, then the ink hatch,
│      ▨ 20 € de plus que prévu            │ bulging past the bar; the sentence in
│      Prendre sur une autre ligne         │ ink, weight 600, after a hatch swatch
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
│                                          │ scroll-edge fade behind the dock and Add
│ ╭─────────────────────────────╮ ▔▔▔▔▔▔   │ navigation dock 64dp: the selected tab is
│ │ (⌂ Accueil)   ▤     ✎     ▣ │ │ +  │   │ the yellow pill with its label; Add, the
│ ╰─────────────────────────────╯ ╲__╱     │ 56dp brand pocket, 8dp after the dock
└──────────────────────────────────────────┘
```

Notes:

- The hero card is the screen's one brand surface ([Hero amount](../components/pocket-components.md#hero-amount)); its content is centered (see [04-layout.md](../04-layout.md#alignment)). The cents `,65 €` are `amount.heroCents`, half size, baseline-aligned, on the swipe in `pocket.onHeroSwipe` like the euros.
- Weekly lines lead with this week's spending against the weekly amount; the month figure sits underneath in `bodySmall`. Monthly lines show the month only.
- Spending lines appear in plan order (group order, then line order in the group), never re-sorted by how full they are. A stable order lets the eye find _Courses_ in the same place every time.
- Group headers are not shown on Home: there are rarely more than ten spending lines, and each row's avatar already carries the group color and icon.
- The [Add button](../components/pocket-controls.md#add-button) is the 56dp brand pocket beside the dock, never extended, and doesn't fold on scroll ([Add beside the dock](../components/system-components.md#add-beside-the-dock)). The list ends with the dock's bottom padding, so the _Hors plan_ row clears the dock by 24dp ([04-layout.md](../04-layout.md#android-compact-window)).
- The month is the page heading, in the top-level header ([Top app bars](../components/system-components.md#top-app-bars)): tap opens the month list, a horizontal swipe on the heading steps the month, the capsule's chevrons step it too. On scroll the header eases from 66dp to 56dp, the name to `titleLarge` and the range hides ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#header-accueil)).
- The sync status is a segment at the end of the range line (_5 déc. → 4 janv. · hors ligne_), only when there is something to say (see [Sync status](../components/pocket-components.md#sync-status)). It never takes an action slot.
- On another month, the [back-to-now accessory](../components/system-components.md#back-to-now-accessory) _Revenir à décembre_ rises 12dp above the dock; the header keeps only `settings`. A closed month shows a filled `task_alt` after its name, a future one its name in pencil ([Back to today](../patterns.md#back-to-today)).
- Tapping _Accueil_ in the dock scrolls to the top; a second tap at the top returns to the current month.

```
┌──────────────────────────────────────────┐
│  Janvier 2027            ( ‹ │ › )  ✻    │ another month: a future name in pencil
│  5 janv. → 4 févr.                       │
├──────────────────────────────────────────┤
│                                          │
│        ( ↶ Revenir à décembre )          │ back-to-now accessory, 12dp above the dock
│ ╭─────────────────────────────╮ ▔▔▔▔▔▔   │
```

## Web layout

Expanded web, drawn at 1440px (large), following [Home on expanded web](../04-layout.md#home-on-expanded-web).

```
┌──────────────┬──────────────────────────────────────────────────────────────────────┐
│ ⌓ pocket     │                                                                      │ sidebar header: mark + wordmark in Encre
│ [+ Ajouter]  │  Décembre                                                ( ‹ │ › )   │ the Add button (wide pocket); page header: month heading (headlineLarge) + capsule
│              │  5 déc. → 4 janv.                                                    │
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
- **Compact (< 600px):** identical to Android: the same header with the `settings` icon, the navigation dock, the 56dp Add button beside it and the back-to-now accessory; Add opens full screen.
- **Medium and up:** the page header is the month heading in `headlineLarge` with the range under it in `bodyMedium` and the month capsule at the end of its row; away from the current month the row ends with the text button _Revenir à décembre_ ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#web)).

## Content hierarchy

1. **Banner** (only when one applies): above the hero because it's time-bound and short, but visually quiet (no highlighter, no color fill beyond `surfaceContainerLow`) so the hero card stays the biggest and brightest thing.
2. **Hero, _Reste à dépenser_.** The only `amount.hero` in the app, on the screen's one brand surface. Its swipe is the screen's one highlight (the dock's indicator and the current month's swipe in the header are states, not highlights). Below zero, its sentence says how much over the plan and names the biggest contributor, with a link to it.
3. **Per day and this week**, two steps smaller (`amount.title`), side by side. They answer "can I afford this today / this week?".
4. **Dépenses courantes**: where the variable money goes. These lines are what the owner can still influence this month, so they come before the fixed items.
5. **À venir ce mois-ci**: bills, income and savings still due. Fixed, mostly automatic, so they come after the lines the owner controls.
6. **Hors plan**: one row with the total. Last because it should be small; it still counts in the hero.

Planned figures (_sur 35 €_, upcoming amounts) are pencil; real figures (_22,00 €_) are ink. Real comes first in every pair.

## Components

| Part               | Component                                                                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header             | [Top app bars](../components/system-components.md#top-app-bars) (the top-level header: the month heading is the page heading)                                                                                           |
| Month switcher     | [Month switcher](../components/pocket-components.md#month-switcher), behavior in [Month navigation](../patterns.md#month-navigation)                                                                                    |
| Banner             | [Home banner](../components/pocket-components.md#home-banner); which one shows is in [Banners](#banners) below                                                                                                          |
| Hero               | [Hero amount](../components/pocket-components.md#hero-amount)                                                                                                                                                           |
| Per day, this week | [Summary figures](../components/pocket-components.md#summary-figures)                                                                                                                                                   |
| Section titles     | `titleMedium`, no component                                                                                                                                                                                             |
| Spending lines     | [Line row](../components/pocket-components.md#line-row) with [Line progress](../components/pocket-components.md#line-progress) and [Avatars](../components/pocket-components.md#avatars)                                |
| Upcoming items     | [Upcoming row](../components/pocket-components.md#upcoming-row)                                                                                                                                                         |
| Hors plan          | [Line row](../components/pocket-components.md#line-row), unplanned variant (dashed unplanned avatar, total in ink, _3 dépenses_, no chevron)                                                                            |
| Add                | [Add button](../components/pocket-controls.md#add-button) (the 56dp brand pocket, [beside the dock](../components/system-components.md#add-beside-the-dock))                                                            |
| Breakdown sheet    | [Bottom sheets](../components/system-components.md#bottom-sheets)                                                                                                                                                       |
| Move money         | [Move money sheet](../components/pocket-components.md#move-money-sheet)                                                                                                                                                 |
| Loading            | [Progress and loading](../components/system-components.md#progress-and-loading)                                                                                                                                         |
| Refresh            | [Pull to refresh](../components/system-components.md#pull-to-refresh)                                                                                                                                                   |
| Navigation         | [Navigation dock](../components/system-components.md#navigation-dock), [Back-to-now accessory](../components/system-components.md#back-to-now-accessory), [Web sidebar](../components/system-components.md#web-sidebar) |

## Data and formulas

All from [02-concepts.md](../../spec/02-concepts.md#left-to-spend-this-month-one-pool), for the budget month shown.

| Figure                  | Formula                                                                                                                                                       | Example                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| _Reste à dépenser_      | expected income + carried entries − committed − spent                                                                                                         | 2 580 + 18 − 1 517,65 − 294,70 = **785,65 €**                          |
| expected income         | Σ income lines: actual if settled, else planned (+ income with no line)                                                                                       | 2 400 + 180 = 2 580 €                                                  |
| carried entries         | rollover carries from the closed previous month + changes made to it after close                                                                              | Cadeaux +30, novembre modifié après clôture −12: +18 €                 |
| committed               | Σ bill lines + Σ savings lines, actual if settled, else planned                                                                                               | 1 188,48 + 329,17 = 1 517,65 € (Électricité still at its planned 68 €) |
| spent                   | Σ expenses − refunds this budget month, on lines and hors plan, excluding pot-paid                                                                            | 64,30 + 80 + 50 + 45 + 12,90 + 42,50 = 294,70 €                        |
| _par jour_              | left to spend ÷ days left in the budget month, today included                                                                                                 | 785,65 ÷ 26 = **30,21 €** (10 déc. → 4 janv.)                          |
| _cette semaine_         | per day × days left in this week (today included, Monday to Sunday), counting only days in this budget month                                                  | 30,2173 × 4 = **120,86 €** (jeudi → dimanche)                          |
| Line progress (monthly) | spent on the line this month vs planned (+ rollover carry if on)                                                                                              | Sorties 80,00 € sur 60 €; Cadeaux 45,00 € sur 150 € (120 + 30)         |
| Weekly line, this week  | spending on the line Monday to Sunday, across budget months, vs weekly amount                                                                                 | Courses 22,00 € sur 35 €                                               |
| Weekly line, month      | the month base: with a day, weekly amount × the number of times that day falls in the budget month; with no day, weekly amount × days in the budget month ÷ 7 | Courses, no day: 35 × 31 ÷ 7 = 155 €; on Wednesdays: 35 × 4 = 140 €    |
| Upcoming                | dated lines not yet settled this month, ordered by due day                                                                                                    | see [Lines on their day](../../spec/02-concepts.md#lines-on-their-day) |
| Hors plan               | Σ expenses − refunds with no line this month                                                                                                                  | 14,00 + 21,10 + 7,40 = 42,50 €, 3 dépenses                             |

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
- Offline on Android is not a banner: queued operations are normal and shown by the sync segment in the header's range line only.
- Offline on web is not a Home banner either: it's the app-level banner from [Offline and sync](../patterns.md#offline-and-sync), shown above every page.
- Banners follow the [Home banner](../components/pocket-components.md#home-banner) anatomy: `surfaceContainerLow`, `corner.large`, a 24dp leading icon in `onSurfaceVariant`, headline and optional supporting line, a trailing text button in `primary` and a `close` icon button. No highlighter, no group color, no error red (even for sync failed, the icon carries it).
- In the example (jeudi 10 décembre) novembre is already closed and it's not Sunday evening, so the banner is the pending transfer: _180 € à reprendre de la poche Voyage_, settled on the banner with _Ignorer_ and _C’est fait_ (below; the wireframes above still draw the earlier `pending` and _Voir_).

### The pending-transfers banner, after Phase 5

Approved in owner round 2 (item 9) and built on both apps once Phase 5 was in `main`; it replaces the row above's look and its _Voir_ for one transfer. The banner takes the [Pending transfer row](../components/pocket-components.md#pending-transfer-row)'s look instead of the neutral container: the 1.5dp dashed `pocket.pencilLine` outline, `corner.large`, the page showing through, so it reads as money still to move, not as an alert. Same place and priority as above; its `close` stays at the headline's end, as on every banner (the sketch leaves it out).

```
One transfer                                   Two or more
╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╮       ╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╮
┊ (⌓) 180 € à reprendre de la poche    ┊       ┊ ◌  2 virements à faire · 306,40 €    ┊
┊     Voyage                           ┊       ┊                                Voir  ┊
┊     Pour Billets de train, payé avec ┊       ╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╯
┊     la poche · depuis le 1er déc.    ┊
┊                 Ignorer  C’est fait  ┊
╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╯
```

- **One transfer:** the source's avatar (dense, 32dp) in place of the icon; the existing sentence as the headline (_180 € à reprendre de la poche Voyage_, also for a `coverFromPot`; for a `leftoverToPot`, _126,40 € à mettre dans la poche Voyage_); the row's why line under it (`bodySmall`, `onSurfaceVariant`); then the row's two actions as **text buttons**, _Ignorer_ (`onSurfaceVariant`) and _C’est fait_ (`primary`), so it is settled without leaving Home. They behave as on the row ([Ignoring a pending transfer](../patterns.md#ignoring-a-pending-transfer)), with the same snackbars.
- **Two or more:** `pending`, _2 virements à faire · 306,40 €_ (the total in pencil), and _Voir_, which opens Comptes on the _Virements à faire_ section.
- Spoken: a region read before the hero. With one transfer it is labelled as its row is (_Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre._); on the web _Ignorer_ and _C’est fait_ are its own buttons, on Android the banner is one stop with the custom actions _C’est fait_, _Ignorer_ and _Fermer_. With several: _2 virements à faire, 306 euros 40 prévus_.
- Offline on Android, _Ignorer_ writes nothing and says _Disponible en ligne_ (the delete is online only); _C’est fait_ is queued as on the row.

## States

| State                              | What changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Loading** (first open, no cache) | Hero area shows the hero card with a skeleton block the size of the figure; three skeleton line rows. After 2s, _Synchronisation…_ under a `LoadingIndicator`. With a cache (normal case on Android), cached numbers show at once and update in place without the settle animation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Empty, before setup**            | Full-page empty state: the 96dp _Encre_ pocket composition ([Empty state](../components/pocket-components.md#empty-state)), _Prépare ton premier mois_, primary button _Commencer_ → [setup.md](setup.md). If setup was started and left: _Reprendre les premiers pas_. No Add button, no month switcher.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **No spending lines**              | _Dépenses courantes_ section is replaced by one sentence _Aucune dépense courante prévue._ with text button _Ajouter une ligne_ → line editor. The hero still works (income − bills − savings − spent).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Nothing left due**               | _À venir ce mois-ci_ shows _Tout est passé ce mois-ci_ in `bodyMedium`, no action.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **No hors plan**                   | The _Hors plan_ row is hidden.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **First month**                    | Same layout. Before-Pocket entries count in the hero and line progress; the breakdown sheet lists them as _Avant Pocket_. Lines that were already paid before setup don't appear in À venir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Overspent line**                 | Row shows the overspend segment past a taller plan mark (the ink hatch, 10dp on the 6dp bar), the tag `+20 €` before _sur 60 €_, _20 € de plus que prévu_ in ink at weight 600 after a hatch swatch, and _Prendre sur une autre ligne_ ([Line row](../components/pocket-components.md#line-row)). Weekly line over its week: `+8 €` before _sur 35 €_ and _8 € de plus cette semaine_. Zero plan: the whole bar is the segment, `+38 €` before _sur 0 €_. No color change on the group avatar, the fill or the amount; no red.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Zero** (_Reste à dépenser_ = 0)  | Hero `0,00 €` in `pocket.onBrand` on the card, no swipe. Under it (`bodyLarge`, `pocket.brandPencil`): _Plus rien à dépenser jusqu’au 4 janvier._ Per day and this week show `0,00 €`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Negative**                       | Hero `−48,00 €` in `pocket.onBrand`, real minus sign, on the hatched swipe that replaces the yellow one (same shape and tilt, `pocket.onBrand` stripes at 38% with a 55% outline, [Hero amount](../components/pocket-components.md#hero-amount)). Under it (`bodyLarge`, weight 600, `pocket.onBrand`): _48 € de plus que le plan ce mois-ci._ The sentence also names the biggest contributor to the overspend and links to it, so the cause is on the hero and not at the bottom of the page (owner's decision, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), M1). With a 900 € expense outside the plan on 10 December: _114,35 € de plus que le plan ce mois-ci, dont 900,00 € hors plan._, the named part a link in the same `pocket.onBrand`, underlined. Then the text button _Prendre sur une autre ligne_ (`pocket.onBrand` label, [Hero amount](../components/pocket-components.md#hero-amount)), which opens the [Move money sheet](../components/pocket-components.md#move-money-sheet) prefilled with the 48 € and offering only this month's unsettled savings lines (moving between spending lines wouldn't change the one pool). Per day and this week are hidden (a negative per-day figure means nothing). |
| **Last day of the month**          | Per day equals the hero; this week is hidden when it would equal per day.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Closed past month**              | Hero label becomes _Reste du mois_, figure is the snapshot leftover in `pocket.onBrand`, no swipe, no per day / this week. A status line under it: _Clôturé, envoyé à la poche Voyage_ (or _gardé pour décembre_). Lines show final real vs planned. À venir is replaced by nothing (all settled). If changed after close: `edit_calendar` _Modifié après clôture : −12 €_. Under the status line, inside the card, the text button _Voir la clôture_ (`pocket.onBrand` label) → month close summary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Past month not closed**          | Same as current month, figures as of its last day, without the swipe (it marks the current month only): the figure in `pocket.onBrand` on the card. In place of per day / this week, inside the card, the text button _Clôturer novembre_ (`pocket.onBrand` label; never a primary pill on the brand card, [Hero amount](../components/pocket-components.md#hero-amount)) → [month-close.md](month-close.md). Negative: the figure with its real minus on the hatched swipe, the sentence _48 € de plus que le plan en novembre._ (weight 600, `pocket.onBrand`) above the button, and only _Clôturer novembre_ (the month close covers the overspend, so one button stays the rule).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Future month**                   | Hero label becomes _Marge prévue_, figure in pencil on the card (slanted, `pocket.brandPencil`), no swipe, no per day / this week. Lines show planned amounts only (_155 € prévus_), no progress bars. À venir lists every dated line of that month in pencil. Inside the card, under the figure, the text button _Voir les mois à venir_ (`pocket.onBrand` label) → [ahead.md](ahead.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Offline (Android)**              | Works fully from the local data; new expenses are queued; the range line ends with `cloud_off` _· hors ligne_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Offline (web)**                  | App-level banner; figures stay visible but stale; Add and Valider are disabled with a tooltip.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Error loading (no cache)**       | Empty state with `cloud_off`, _Le serveur ne répond pas. Réessaie dans un moment._ and _Réessayer_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Interactions

| Target                               | Gesture                                          | Result                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero                                 | Tap                                              | Breakdown bottom sheet _D’où vient ce chiffre_ (web: popover anchored to the hero): _Revenus attendus 2 580 €_, _Reporté de novembre +18 €_, _Charges et épargne −1 517,65 €_, _Déjà dépensé −294,70 €_, _Reste à dépenser 785,65 €_; in the first month an extra line _Dont avant Pocket_. Rows tap through to Plan or Activity (_Reporté de novembre_ to novembre's close summary). |
| Per day / this week                  | Tap                                              | Same breakdown sheet, scrolled to a short line explaining the division: _785,65 € pour 26 jours_ / _4 jours restants cette semaine_.                                                                                                                                                                                                                                                  |
| Month capsule chevrons               | Tap                                              | Previous / next budget month (shared axis X, `SEGMENT_TICK`). Range: first month after setup to 12 months ahead.                                                                                                                                                                                                                                                                      |
| Month heading                        | Tap                                              | The month list (_Choisir un mois_; bottom sheet, popover listbox on web medium and up), with _Clôturé_, _À venir_, _En cours_ in words; _Revenir à ce mois-ci_ at the top when away from the current month.                                                                                                                                                                           |
| Month heading                        | Swipe left or right (at least 40dp)              | Next / previous budget month, `SEGMENT_TICK`. Only on the heading, never on the content.                                                                                                                                                                                                                                                                                              |
| _Revenir à décembre_ (another month) | Tap                                              | Back to the current month, sliding in the right direction (shared axis X). The back-to-now accessory above the dock (Android, web compact); a text button ending the month row on web medium+.                                                                                                                                                                                        |
| Dock tab _Accueil_ (selected)        | Tap                                              | Scrolls to the top; at the top, a second tap returns to the current month.                                                                                                                                                                                                                                                                                                            |
| Line row                             | Tap                                              | Activity filtered to that line for the month, with a header showing its progress and _Modifier la ligne_ ([activity.md](activity.md#filtered-by-a-line)).                                                                                                                                                                                                                             |
| _Prendre sur une autre ligne_        | Tap                                              | [Move money sheet](../components/pocket-components.md#move-money-sheet) with the overspent line as target and the amount prefilled (20 €). See [Overspending and moving money](../patterns.md#overspending-and-moving-money).                                                                                                                                                         |
| Upcoming row                         | Tap                                              | Line editor for that line (Plan).                                                                                                                                                                                                                                                                                                                                                     |
| _Valider_ on a due row               | Tap                                              | Confirm sheet: amount prefilled (68 €, editable with the keypad), account, date today. _Valider_ → row leaves À venir, hero updates (number settles), snackbar _Électricité validée : 71,20 €_ with _Annuler_. See [Due and automatic items](../patterns.md#due-and-automatic-items).                                                                                                 |
| _Hors plan_ row                      | Tap                                              | Activity filtered to _Hors plan_ for the month.                                                                                                                                                                                                                                                                                                                                       |
| Banner action                        | Tap                                              | As in the banner table.                                                                                                                                                                                                                                                                                                                                                               |
| Add button                           | Tap                                              | Add for a new expense, container transform from the Add button ([add.md](add.md)).                                                                                                                                                                                                                                                                                                    |
| Settings icon                        | Tap                                              | [settings.md](settings.md).                                                                                                                                                                                                                                                                                                                                                           |
| Page                                 | Pull down (Android)                              | Sync now; M3 Expressive pull-to-refresh indicator.                                                                                                                                                                                                                                                                                                                                    |
| Upcoming row                         | Long-press (Android), `more_vert` on hover (web) | Menu: _Valider_ (à valider rows), _Pas ce mois-ci_ (skips this occurrence, with undo: [Due and automatic items](../patterns.md#due-and-automatic-items)), _Modifier la ligne_.                                                                                                                                                                                                        |
| Line row                             | Long-press                                       | Nothing in v1 (no menu).                                                                                                                                                                                                                                                                                                                                                              |

**Web keyboard:** the page is a normal tab order (month heading, month capsule, banner action, hero breakdown button, line rows, upcoming rows and their _Valider_ buttons). The sidebar's _+ Ajouter_ is the first focusable element after the skip link. No custom shortcuts (spec: keyboard shortcuts are _Never_).

## Motion

- The number settles after an expense: [the signature moment](../06-motion-haptics.md#the-signature-moment-the-number-settles). On Home it replaces the snackbar.
- Due item confirmed: dashed outline becomes solid, pencil becomes ink, then the row collapses out of À venir ([Other changes](../06-motion-haptics.md#other-changes)).
- Auto-logged items are not highlighted on Home (the hero owns the screen's one highlight); the highlight plays in Activity and the other lists that show the row instead ([patterns.md](../patterns.md#automatic-logs-itself)).
- Month switch: shared axis X. The hero does not roll between months; it cross-fades.
- Reduced motion: [as specified](../06-motion-haptics.md#reduced-motion).

Haptics: `CONFIRM` on _Valider_, `SEGMENT_TICK` on month switch.

## Accessibility

- Heading structure: page title is the month (h1 on web, _Décembre_ announced as heading on Android), then h2 for _Reste à dépenser_ block (visually it's a label), _Dépenses courantes_, _À venir ce mois-ci_, _Hors plan_. Banner is a `region` with its own label, announced before the hero.
- Reading order: the month heading (with the sync segment when there is one), banner, hero, per day, this week, lines, upcoming, hors plan, the back-to-now accessory when shown, the dock, then the Add button.
- Hero TalkBack label: _Reste à dépenser : 785 euros 65, jusqu’au 4 janvier._ Negative: _Reste à dépenser : moins 48 euros. 48 euros de plus que le plan ce mois-ci._ With its biggest contributor named: _… 114 euros 35 de plus que le plan ce mois-ci, dont 900 euros hors plan._, the named part its own focus stop (a link). Future: _Marge prévue pour janvier : 582 euros 35, prévu._
- Hero is a button (_Voir le détail_) for the breakdown.
- Line row labels, as in [Line row](../components/pocket-components.md#line-row): _Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus._ Overspent: _Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu._ Rollover: _Cadeaux, 45 euros dépensés sur 150 prévus, dont 30 reportés de novembre, reste 105 euros._
- Upcoming row: _Électricité, 68 euros prévus, à valider aujourd’hui._ The _Valider_ button is its own target (48dp). Hors plan row: _Hors plan, 42 euros 50, 3 dépenses._
- Progress bars expose value text, not a percentage alone.
- The settle animation is not announced; a polite live region announces the new hero value once after it changes.

## Copy

From [09-content.md](../09-content.md): _Reste à dépenser_, _par jour_, _cette semaine_, _Dépenses courantes_, _À venir ce mois-ci_, _Hors plan_, _Ajouter une dépense_ (Add button's name), _Revenir à [mois]_ (back-to-now accessory), _20 € de plus que prévu_, _8 € de plus cette semaine_, _Plus rien à dépenser jusqu’au 4 janvier._, _48 € de plus que le plan ce mois-ci._, _Prendre sur une autre ligne_, _Tout est dépensé_, _Rien dépensé_, _Tout est passé ce mois-ci_, _Prépare ton premier mois_, _Commencer_, _Valider_, _À valider_, _Électricité validée : 71,20 €_, _Novembre est terminé_, _Clôture-le en 10 secondes._, _Le point de la semaine_, _Faire le point_, _180 € à reprendre de la poche Voyage_, _3 opérations n’ont pas pu être envoyées._, _Réessayer_, _Reste du mois_, _Marge prévue_, _Modifié après clôture : −12 €_, _Le serveur ne répond pas. Réessaie dans un moment._

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Cette semaine_ (row label), _64,30 € sur 155 € ce mois-ci_, _3 dépenses_, _Le 12_, _Clôturer_, _Voir_, _2 virements à faire_, _189 € dépensés cette semaine._, _D’où vient ce chiffre_, _Revenus attendus_, _Reporté de novembre_, _Charges et épargne_, _Déjà dépensé_, _Dont avant Pocket_, _dont 30 € reportés de novembre_, _Le 28, à valider_, _785,65 € pour 26 jours_, _4 jours restants cette semaine_, _Aucune dépense courante prévue._, _Reprendre les premiers pas_, _Clôturé, envoyé à la poche Voyage_, _Clôturé, gardé pour décembre_, _Voir la clôture_, _Voir les mois à venir_, _Revenir à ce mois-ci_, _Modifier la ligne_, _Voir le détail_.
