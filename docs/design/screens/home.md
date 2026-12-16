# Home (Accueil)

**Answers:** how much can I still spend this month?

Home answers two questions at a glance. What will remain if I follow my plan, and how much can I spend today or through the end of this week? The budget stays in place while the accounts below it scroll.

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
│  5 déc. → 4 janv.                        │ (no highlighter: the hero has it), range
│                                          │ line, month capsule, settings
├──────────────────────────────────────────┤
│ ┌──────────────────────────────────────┐ │
│ │ ◌  180 € à reprendre de    Voir   ✕  │ │ Home banner (one at a time): pending
│ │    la poche Voyage                   │ │ transfers, priority 7; two lines at most,
│ │                                      │ │ the text button beside close
│ └──────────────────────────────────────┘ │
│                                          │
│ ╭──────────────────────────────────────╮ │ hero card: Encre pocket
│ │       Reste prévu au 4 janvier      │ │ labelLarge, onBrand
│ │      ╱▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔╲      │ │ yellow swipe (pocket.heroSwipe),
│ │      ▕       507,85 €          ▏     │ │ tilted −2°, digits in ink
│ │      ╲▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁╱      │ │ (pocket.onHeroSwipe), amount.hero
│ │           Si tu suis ton plan        │ │
│ │      785,65 € à répartir sur 26 jours│ │
│ │      dont 277,80 € encore prévus     │ │
│ │    30,21 €            120,86 €       │ │ amount.title, onBrand
│ │    par jour           jusqu’à dimanche│ │ bodyMedium, brandPencil
│  ╲                                    ╱  │ the pocket's shallow arc
│    ╲________________________________╱    │
│  Compte courant                       ›  │ account strip
│  Solde                Prévu au 4 janvier │
│  1 482,35 €                   1 253,60 € │
│          Voir tous les comptes           │
│                                          │
│  Dépenses au fil du mois                 │ titleMedium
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
│  ┊…┊ Hors plan               42,50 €     │ unplanned line row, ink, no chevron: the
│      3 dépenses                          │ section's last row
│                                          │
│  À venir ce mois-ci                      │ titleMedium
│                                          │
│  ┊◎┊ Électricité              68 €       │ dashed ring on the avatar, pencil amount
│      À valider ◷, aujourd’hui  Valider   │ text button at the end of the meta line
│  (◎) Téléphone             15,99 €       │
│      Le 12, automatique ↯                │ bolt after its word
│  (◎) Netflix               13,49 €       │
│      Le 15, automatique ↯                │
│  (◎) Prêt étudiant            95 €       │
│      Le 15, automatique ↯                │
│  ┊◎┊ Provision assurance auto 29,17 €    │ à valider, not yet due
│      Le 28, à valider          Valider   │
│                                          │
│                                          │ scroll-edge fade behind the dock and Add
│ ╭─────────────────────────────╮ ▔▔▔▔▔▔   │ navigation dock 64dp: the selected tab is
│ │ (⌂ Accueil)   ▤     ✎     ▣ │ │ +  │   │ the yellow pill with its label; Add, the
│ ╰─────────────────────────────╯ ╲__╱     │ 56dp brand pocket, 8dp after the dock
└──────────────────────────────────────────┘
```

Notes:

- The hero card is the screen's one brand surface ([Hero amount](../components/pocket-components.md#hero-amount)); its content is centered (see [04-layout.md](../04-layout.md#alignment)). The cents `,85 €` are `amount.heroCents`, half size, baseline-aligned, on the swipe in `pocket.onHeroSwipe` like the euros.
- Weekly lines lead with this week's spending against the weekly amount; the month figure sits underneath in `bodySmall`. Monthly lines show the month only.
- A line whose account is in another month than the one shown (its own _Début du mois_, [accounts.md](accounts.md#account-form)) shows that month: its figures, its tap and its move are that month’s, and its meta names it, after the week when there is one (_Cette semaine · janvier_, _Janvier_; wide web drops the week, never the month). A due item of another month ends its meta with it (_Prévu le 2, à valider · janvier_), and one of the month before still to validate stays. The hero, its days and its figures stay the budget month’s. With no account setting nothing names a month. The meta wraps, never cut.
- Spending lines appear in plan order (group order, then line order in the group), never re-sorted by how full they are. A stable order lets the eye find _Courses_ in the same place every time.
- Group headers are not shown on Home: there are rarely more than ten spending lines, and each row's avatar already carries the group color and icon.
- The [Add button](../components/pocket-controls.md#add-button) is the 56dp brand pocket beside the dock, never extended, and doesn't fold on scroll ([Add beside the dock](../components/system-components.md#add-beside-the-dock)). The list ends with the dock's bottom padding, so the last row clears the dock by 24dp ([04-layout.md](../04-layout.md#android-compact-window)).
- The month is the page heading, in the top-level header ([Top app bars](../components/system-components.md#top-app-bars)): tap opens the month list, a horizontal swipe on the heading steps the month, the capsule's chevrons step it too. On scroll the header eases from 66dp to 56dp, the name to `titleLarge` and the range hides ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#header-accueil)).
- The sync status is a segment at the end of the range line (_5 déc. → 4 janv. · hors ligne_), only when there is something to say (see [Sync status](../components/pocket-components.md#sync-status)). When the two don’t fit side by side (_hors ligne · 3 en attente_ beside the capsule), and always from 130 % text, the segment takes its own line under the range, without the `·`, both whole. It never takes an action slot.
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
│ ↻ Abonnements│  ││ Reste prévu au 4 janvier              ││   │                    │ │
│              │  ││ ▕▔▔ 507,85 € ▔▔▏        (hero 88px)  ││   │ Électricité   68 € │ │
│              │  ││ 785,65 € à répartir sur 26 jours      ││   │                    │ │
│              │  ││ dont 277,80 € encore prévus           ││   │                    │ │
│              │  ││ 30,21 € / jour · 120,86 € à dimanche ││   │ À valider   Valider│ │
│              │  │ ╲____________________________________╱ │   │ Téléphone  15,99 € │ │
│              │  │ Compte courant                       ›  │   │ Le 12, automatique↯│ │
│              │  │ Solde 1 482,35 €    Prévu 1 253,60 €    │   │ Netflix    13,49 € │ │
│              │  │ Dépenses au fil du mois                │   │ Le 15, automatique↯│ │
│              │  │ Courses  ▓▓▓▓▓▓▓░░░░  22,00 € sur 35 € │   │ Prêt étudiant 95 € │ │
│              │  │          64,30 € sur 155 € ce mois-ci  │   │ Le 15, automatique↯│ │
│              │  │ Sorties  ▓▓▓▓▓▓▓▓▓│// 80,00 € sur 60 € │   │ Provision  29,17 € │ │
│              │  │          20 € de plus que prévu        │   │ Le 28       Valider│ │
│              │  │          Prendre sur une autre ligne   │   └────────────────────┘ │
│              │  │ Carburant ▓▓▓▓▓░░░░░  50,00 € sur 80 € │                          │
│              │  │ Cadeaux  ▓▓░░░░░░░ 45,00 € sur 150 € ⟲ │                          │
│              │  │ Animaux  ▓▓▓░░░░░░░  12,90 € sur 40 €  │                          │
│              │  │ Coiffeur ░░░░░░░░░░  Rien dépensé      │                          │
│              │  │ Hors plan, 3 dépenses          42,50 € │                          │
│              │  └────────────────────────────────────────┘                          │
│ ✻ Réglages   │                                                                      │
└──────────────┴──────────────────────────────────────────────────────────────────────┘
```

- The hero card's content starts at the left from 600px, like a page title; under 600px it is centered, as on Android. Per day and this week sit on one line under the figure, inside the card.
- Line rows on web put the progress bar inline between the name and the amounts (one row per line, 48px), because the width allows it.
- The pane boxes in the wireframe are layout regions, not cards: no border, no shadow, no fill.
- **Side pane width:** 400px from 1200px (large, as drawn), 360px from 1100 to 1199px.
- **Bar placement:** the inline bar needs a main column of 600px or more, so a window of about 1344px with the 400px side pane. At 1280px the main column is 536px (1280 − 248 sidebar − 2 × 32 padding − 32 gap − 400), so line rows put the bar under the name.
- **Below 1100px:** the side pane (_À venir ce mois-ci_) moves under the main column.
- **_Hors plan_** is the last row of _Dépenses au fil du mois_, at every width: it is spending and it counts in the hero, so it isn't in the side pane.
- **The month's name** has no highlighter swipe on Home: the hero's is the screen's one swipe. Activité and Plan keep it on the month strip.
- **_Valider_** sits under the amount on the meta line, at that line's height, so every _À venir_ row has the same rhythm. Its target stays 48px.
- **Banner under 600px:** two lines at most. The action sits beside `close`; with one transfer, _Ignorer_ and _C’est fait_ sit between its sentence and `close`, the sentence in `bodyMedium` and without the avatar (it names the pot), and they go under it when the sentence wouldn't fit in two lines beside them (a longer pot name or amount, a narrow window, large text), so the pot's name isn't cut to make room. The supporting line (the transfer's _Pour …_, the check-in's figures) shows from 600px and is still read out, except the transfer's reason, which is in the region's label.
- **Medium (600 to 839px):** navigation rail, one column max 640px, Android order. The rail's Add button opens Add as a dialog.
- **Compact (< 600px):** identical to Android: the same header with the `settings` icon, the navigation dock, the 56dp Add button beside it and the back-to-now accessory; Add opens full screen.
- **Medium and up:** the page header is the month heading in `headlineLarge` with the range under it in `bodyMedium` and the month capsule at the end of its row; away from the current month the row ends with the text button _Revenir à décembre_ ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#web)).

In the first month, started from the balances, the popover _D’où vient ce chiffre_ opens with _Sur tes comptes au 15 décembre_, which leads to Plan; _Revenus attendus_ is there only when not 0.

The restart's offer (_Repartir de tes soldes d’aujourd’hui ?_) takes the banner's place before the month to close, the check-in and the transfers: `event_repeat`, its title and its sentence, then _Plus tard_ and _Repartir_ as text buttons at the end, under the words. _Repartir_ opens `/setup/already`; _Plus tard_ is kept in this browser (`localStorage`), and the other banners show again. Confirmed, Home shows the snackbar _Ton mois part d’aujourd’hui_ with _Annuler_.

## Content hierarchy

1. **Banner** (only when one applies): above the hero because it's time-bound and short, but visually quiet (no highlighter, no color fill beyond `surfaceContainerLow`) so the hero card stays the biggest and brightest thing.
2. **Reste prévu au [date]** is the only highlighted amount. It tells the owner what remains after planned spending. A shortfall names the gap and offers the relevant action.
3. **Spending pace and accounts.** Show the available pool, the part still planned and the daily and weekly pace. A smaller section below holds each account's balance and projection.
4. **Dépenses au fil du mois**: where the variable money goes. These lines are what the owner can still influence this month, so they come before the fixed items.
5. **À venir ce mois-ci**: bills, income and savings still due. Fixed, mostly automatic, so they come after the lines the owner controls.
6. **Hors plan**: one row with the total. Small, but it still counts in the hero; it closes _Dépenses au fil du mois_, so it reads as spending (audit M3).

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

## Account pages

The current budget stays visible above the account strip. Neither the spending pace nor the lists below change when the user swipes.

- Main account first, then starred accounts in list order. Without a main account, start with the first everyday account or the first active non-loan account. With one page, omit paging controls. With no eligible accounts, keep the budget alone.
- Show the name, _Solde_ and _Prévu au [date]_ for each account, including savings. Tap the account to open its [calculation](../../spec/02-concepts.md#left-on-an-account). Tap _Solde_ there to open the account.
- _Voir tous les comptes_ opens a separate recap of everyday accounts and savings on Home. Each row opens the account. There is no total.
- Swipe or use dots. The web also supports arrows and keyboard navigation. Only the visible account is reachable. Android exposes one adjustable paging control. Preserve the selected account by id through reordering.
- Past and future months keep their own summary without the account strip.

## Data and formulas

All from [02-concepts.md](../../spec/02-concepts.md#left-to-spend-this-month-one-pool), for the budget month shown.

| Figure                     | Formula                                                                                                                                                       | Example                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| _Reste prévu au 4 janvier_ | available pool less the positive remainder of each flexible line, including overrides and rollover                                                            | 785,65 − 277,80 = **507,85 €**                                         |
| _Reste à dépenser_         | expected income + carried entries − committed − spent                                                                                                         | 2 580 + 18 − 1 517,65 − 294,70 = **785,65 €**                          |
| expected income            | Σ income lines: actual if settled, else planned (+ income with no line)                                                                                       | 2 400 + 180 = 2 580 €                                                  |
| carried entries            | rollover carries from the closed previous month + changes made to it after close                                                                              | Cadeaux +30, novembre modifié après clôture −12: +18 €                 |
| committed                  | Σ bill lines + Σ savings lines, actual if settled, else planned                                                                                               | 1 188,48 + 329,17 = 1 517,65 € (Électricité still at its planned 68 €) |
| spent                      | Σ expenses − refunds this budget month, on lines and hors plan, excluding pot-paid                                                                            | 64,30 + 80 + 50 + 45 + 12,90 + 42,50 = 294,70 €                        |
| _par jour_                 | left to spend ÷ days left in the budget month, today included                                                                                                 | 785,65 ÷ 26 = **30,21 €** (10 déc. → 4 janv.)                          |
| _cette semaine_            | per day × days left in this week (today included, Monday to Sunday), counting only days in this budget month                                                  | 30,2173 × 4 = **120,86 €** (jeudi → dimanche)                          |
| Line progress (monthly)    | spent on the line this month vs planned (+ rollover carry if on)                                                                                              | Sorties 80,00 € sur 60 €; Cadeaux 45,00 € sur 150 € (120 + 30)         |
| Weekly line, this week     | spending on the line Monday to Sunday, across budget months, vs weekly amount                                                                                 | Courses 22,00 € sur 35 €                                               |
| Weekly line, month         | the month base: with a day, weekly amount × the number of times that day falls in the budget month; with no day, weekly amount × days in the budget month ÷ 7 | Courses, no day: 35 × 31 ÷ 7 = 155 €; on Wednesdays: 35 × 4 = 140 €    |
| Upcoming                   | dated lines not yet settled this month, ordered by due day                                                                                                    | see [Lines on their day](../../spec/02-concepts.md#lines-on-their-day) |
| Hors plan                  | Σ expenses − refunds with no line this month                                                                                                                  | 14,00 + 21,10 + 7,40 = 42,50 €, 3 dépenses                             |

Round the daily and weekly pace down independently from the full available amount, with a floor of zero. Include today and stop at the earlier of Sunday and the budget end date. Show only the daily figure when one day remains in that interval.

Rollover lines show their carried amount in the plan figure (_sur 150 €_ for Cadeaux: 30 € carried from novembre onto its 120 €) with a `redo` icon after it and the meta _dont 30 € reportés de novembre_; the breakdown is in the line's Activity header.

## Banners

At most one banner at a time, above the hero. When several apply, the highest in this list wins; the others wait (and are reachable from their own screens).

| Priority | Banner            | Shows when                                                                                                         | Copy                                                                                        | Action →                                                                                       |
| -------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1        | The 12 words      | Sync on, until _C’est noté_ or the kit is printed ([recovery-phrase.md](recovery-phrase.md))                       | `key` _Note tes 12 mots de récupération_ / _Ils ouvrent ton budget sur un nouvel appareil._ | _Les noter_ → the 12 words                                                                     |
| 2        | Sync failed       | Operations still unsent after automatic retries (Android; both apps with local-first)                              | `sync_problem` _3 opérations n’ont pas pu être envoyées._                                   | _Réessayer_ (retries in place)                                                                 |
| 3        | Session expired   | Sync on, the session expired: the app keeps working, only sending waits                                            | `login` _Reconnecte-toi pour synchroniser_                                                  | _Se reconnecter_ → [sign-in.md](sign-in.md)                                                    |
| 4        | Restart offer     | First month only, while it can start again from today’s balances (below), until _Plus tard_ on this device         | `event_repeat` _Repartir de tes soldes d’aujourd’hui ?_                                     | _Repartir_ → [setup’s last step](setup.md#step-6-what-is-still-to-come); _Plus tard_ closes it |
| 5        | Month to close    | A past budget month is not closed                                                                                  | `event_available` _Novembre est terminé_ / _Clôture-le en 10 secondes._                     | _Clôturer_ → [month-close.md](month-close.md)                                                  |
| 6        | Check-in due      | From the check-in reminder time (default Sunday 19:00) until the end of Monday, if this week's check-in isn't done | `checklist` _Le point de la semaine_ / _189 € dépensés cette semaine._                      | _Faire le point_ → [weekly-check-in.md](weekly-check-in.md)                                    |
| 7        | Pending transfers | At least one _virement à faire_ exists                                                                             | `pending` _180 € à reprendre de la poche Voyage_ (one) or _2 virements à faire_ (several)   | _Voir_ → Comptes, pending section ([accounts.md](accounts.md#pending-transfers))               |

Why this order: the 12 words come first because without them a lost phone loses the budget for good, and saving them never blocks setup, so Home is where they're asked for ([design § 6.3](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#63-the-first-device)). A sync failure means the numbers on other devices may be wrong, and an expired session stops sending altogether, so they come next. An unclosed month blocks the leftover from reaching its pot and skews nothing else, but it's the habit the app depends on. The check-in is time-limited, so it beats pending transfers, which persist and are also listed in Comptes.

Rules:

- The banner can be dismissed with a swipe or its `close` icon until the next app start (month close and check-in) or until the state changes (sync, session, transfers). Dismissing never hides the underlying item elsewhere. The 12 words' banner is the exception: no `close` and no swipe; it stays until the words are noted.
- Offline is not a banner: queued operations are normal and shown by the sync segment in the header's range line only. The web works offline as Android does ([Offline and sync](../patterns.md#offline-and-sync)).
- With sync off there is no sync banner and no 12 words' banner (the words come with the first backup, [backup.md](backup.md)).
- Banners follow the [Home banner](../components/pocket-components.md#home-banner) anatomy: `surfaceContainerLow`, `corner.large`, a 24dp leading icon in `onSurfaceVariant`, headline and optional supporting line, a trailing text button in `primary` and a `close` icon button (none on the 12 words' banner). No highlighter, no group color, no error red (even for sync failed, the icon carries it).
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
- Offline, _Ignorer_ and _C’est fait_ work as on the row, on both apps: saved on the device and sent later (local-first).

### Starting again from today's balances

Owner round 4, [design § 1.5](../../superpowers/specs/2026-12-15-owner-round-4-design.md). A budget set up before setup ended on [what is still to come](setup.md#step-6-what-is-still-to-come) can start its first month again, once, until that month's last day or its close.

```
╭──────────────────────────────────────╮
│ ↻  Repartir de tes soldes            │ bodyLarge
│    d’aujourd’hui ?                   │
│    Ton mois part de ce que tu as sur │ bodyMedium, onSurfaceVariant
│    tes comptes. Ton plan et tes      │
│    opérations restent.               │
│                Plus tard   Repartir  │ text buttons, the way out first
╰──────────────────────────────────────╯
```

- The neutral banner container (`surfaceContainerLow`, `corner.large`), its sentence always in view (it says what is kept), and no `close`: _Plus tard_ is the way out.
- _Repartir_ opens setup's last step on the current balances, with _Repartir d’aujourd’hui_ for its button. Confirmed, Home shows the step's figure and the snackbar _Ton mois part d’aujourd’hui_ with _Annuler_, which gives the old figure back.
- _Plus tard_ closes the offer on this device only, for good; its row in [Réglages](settings.md#starting-again-from-todays-balances) stays until the month's last day.
- A restart synced from another device removes the offer and the row, and an open step goes back to Home with the new figure.

## States

| State                              | What changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Loading** (first open, no cache) | Hero area shows the hero card with a skeleton block the size of the figure; three skeleton line rows. After 2s, _Synchronisation…_ under a `LoadingIndicator`. With a cache (normal case on Android), cached numbers show at once and update in place without the settle animation.                                                                                                                                                                                                                                                                                                                                                                                            |
| **Empty, before setup**            | Full-page empty state: the 96dp _Encre_ pocket composition ([Empty state](../components/pocket-components.md#empty-state)), _Prépare ton premier mois_, primary button _Commencer_ → [setup.md](setup.md). If setup was started and left: _Reprendre les premiers pas_. No Add button, no month switcher.                                                                                                                                                                                                                                                                                                                                                                      |
| **No spending lines**              | _Dépenses au fil du mois_ section is replaced by one sentence _Aucune dépense au fil du mois prévue._ with text button _Ajouter une ligne_ → line editor. The hero still works (income − bills − savings − spent).                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Nothing left due**               | _À venir ce mois-ci_ shows _Tout est passé ce mois-ci_ in `bodyMedium`, no action.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **No hors plan**                   | Hide only if both count and amount are zero. A refund alone still appears.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **First month**                    | Same layout. It starts from the balances of setup’s last step ([setup.md § Step 6](setup.md#step-6-what-is-still-to-come)): the breakdown sheet’s first row is _Sur tes comptes au 15 décembre_, where a usual month has _Revenus attendus_ (which then shows only when not 0): 1 200 € − 116 € = 1 084 €. A line from before the start is nowhere: not in À venir, not in the breakdown. A first month set up before that step existed keeps _Revenus attendus_ first and its before-Pocket entries under _Dont avant Pocket_.                                                                                                                                                |
| **Overspent line**                 | Row shows the overspend segment past a taller plan mark (the ink hatch, 10dp on the 6dp bar), the tag `+20 €` before _sur 60 €_, _20 € de plus que prévu_ in ink at weight 600 after a hatch swatch, and _Prendre sur une autre ligne_ ([Line row](../components/pocket-components.md#line-row)). Weekly line over its week: `+8 €` before _sur 35 €_ and _8 € de plus cette semaine_. Zero plan: the whole bar is the segment, `+38 €` before _sur 0 €_. No color change on the group avatar, the fill or the amount; no red.                                                                                                                                                 |
| **Zero forecast**                  | _Ton plan utilise tout le budget._ The pace still uses any money left to spend.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Negative forecast**              | Show a signed, hatched amount and _Il manque 92,15 € pour tenir le plan._ Offer _Ajuster le plan_ for editable remaining lines. If the pool itself is negative, explain its separate shortfall, show zero pace and offer a move only when savings are available. Cap the move at the smaller of the pool deficit and the savings line’s room.                                                                                                                                                                                                                                                                                                                                  |
| **Last day of the month**          | _Aujourd’hui_ shows the entire nonnegative pool. Omit the weekly duplicate.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Closed past month**              | Hero label becomes _Reste du mois_, figure is the snapshot leftover in `pocket.onBrand`, no swipe, no per day / this week. A status line under it: _Clôturé, envoyé à la poche Voyage_ (or _gardé pour décembre_). Lines show final real vs planned. À venir is replaced by nothing (all settled). If changed after close: `edit_calendar` _Modifié après clôture : −12 €_. Under the status line, inside the card, the text button _Voir la clôture_ (`pocket.onBrand` label) → month close summary.                                                                                                                                                                          |
| **Past month not closed**          | Show _Reste à dépenser_ as of its last day, without the swipe (it marks the current month only): the figure in `pocket.onBrand` on the card. In place of per day / this week, inside the card, the text button _Clôturer novembre_ (`pocket.onBrand` label; never a primary pill on the brand card, [Hero amount](../components/pocket-components.md#hero-amount)) → [month-close.md](month-close.md). Negative: the figure with its real minus on the hatched swipe, the sentence _48 € de plus que le plan en novembre._ (weight 600, `pocket.onBrand`) above the button, and only _Clôturer novembre_ (the month close covers the overspend, so one button stays the rule). |
| **Future month**                   | Hero label becomes _Marge prévue_, figure in pencil on the card (slanted, `pocket.brandPencil`), no swipe, no per day / this week. Lines show planned amounts only (_155 € prévus_), no progress bars. À venir lists every dated line of that month in pencil. Inside the card, under the figure, the text button _Voir les mois à venir_ (`pocket.onBrand` label) → [ahead.md](ahead.md).                                                                                                                                                                                                                                                                                     |
| **Offline (Android)**              | Works fully from the local data; new expenses are queued; the range line ends with `cloud_off` _· hors ligne_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Offline (web)**                  | As Android: figures from the browser's store; Add and _Valider_ save in this browser and send later.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Error loading (no cache)**       | Empty state with `cloud_off`, _Le serveur ne répond pas. Réessaie dans un moment._ and _Réessayer_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Interactions

| Target                                | Gesture                                          | Result                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero                                  | Tap                                              | _D’où vient ce chiffre_ reconciles the opening, income, carries, commitments, actual spending, available subtotal, remaining plan and forecast. Expand to see dates, amounts and accounts. Carry entries open the close of their own source month. _Ajuster le plan_ starts with remaining lines expanded. An editable line opens a change for that month only, committed on save. |
| Hero sentence's named part (negative) | Tap                                              | Activity filtered on that line, or on hors plan, for the month (the same filter as the line row's or the _Hors plan_ row's tap).                                                                                                                                                                                                                                                   |
| Per day / this week                   | Tap                                              | Open _Ton rythme de dépense_ with the available total, days counted and why the pace includes planned spending.                                                                                                                                                                                                                                                                    |
| Month capsule chevrons                | Tap                                              | Previous / next budget month (shared axis X, `SEGMENT_TICK`). Range: first month after setup to 12 months ahead.                                                                                                                                                                                                                                                                   |
| Month heading                         | Tap                                              | The month list (_Choisir un mois_; bottom sheet, popover listbox on web medium and up), with _Clôturé_, _À venir_, _En cours_ in words; _Revenir à ce mois-ci_ at the top when away from the current month.                                                                                                                                                                        |
| Month heading                         | Swipe left or right (at least 40dp)              | Next / previous budget month, `SEGMENT_TICK`. Only on the heading, never on the content.                                                                                                                                                                                                                                                                                           |
| _Revenir à décembre_ (another month)  | Tap                                              | Back to the current month, sliding in the right direction (shared axis X). The back-to-now accessory above the dock (Android, web compact); a text button ending the month row on web medium+.                                                                                                                                                                                     |
| Dock tab _Accueil_ (selected)         | Tap                                              | Scrolls to the top; at the top, a second tap returns to the current month.                                                                                                                                                                                                                                                                                                         |
| Line row                              | Tap                                              | Activity filtered to that line for the month, with a header showing its progress and _Modifier la ligne_ ([activity.md](activity.md#filtered-by-a-line)).                                                                                                                                                                                                                          |
| _Prendre sur une autre ligne_         | Tap                                              | [Move money sheet](../components/pocket-components.md#move-money-sheet) with the overspent line as target and the amount prefilled (20 €). See [Overspending and moving money](../patterns.md#overspending-and-moving-money).                                                                                                                                                      |
| Upcoming row                          | Tap                                              | Line editor for that line (Plan).                                                                                                                                                                                                                                                                                                                                                  |
| _Valider_ on a due row                | Tap                                              | Confirm sheet: amount prefilled (68 €, editable with the keypad), account, date today. _Valider_ → row leaves À venir, hero updates (number settles), snackbar _Électricité validée : 71,20 €_ with _Annuler_. See [Due and automatic items](../patterns.md#due-and-automatic-items).                                                                                              |
| _Hors plan_ row                       | Tap                                              | Activity filtered to _Hors plan_ for the month.                                                                                                                                                                                                                                                                                                                                    |
| Banner action                         | Tap                                              | As in the banner table.                                                                                                                                                                                                                                                                                                                                                            |
| Add button                            | Tap                                              | Add for a new expense, container transform from the Add button ([add.md](add.md)).                                                                                                                                                                                                                                                                                                 |
| Settings icon                         | Tap                                              | [settings.md](settings.md).                                                                                                                                                                                                                                                                                                                                                        |
| Page                                  | Pull down (Android)                              | Sync now; M3 Expressive pull-to-refresh indicator.                                                                                                                                                                                                                                                                                                                                 |
| Upcoming row                          | Long-press (Android), `more_vert` on hover (web) | Menu: _Valider_ (à valider rows), _Pas ce mois-ci_ (skips this occurrence, with undo: [Due and automatic items](../patterns.md#due-and-automatic-items)), _Modifier la ligne_.                                                                                                                                                                                                     |
| Line row                              | Long-press                                       | Nothing in v1 (no menu).                                                                                                                                                                                                                                                                                                                                                           |

**Web keyboard:** the page is a normal tab order (month heading, month capsule, banner action, hero breakdown button, line rows, upcoming rows and their _Valider_ buttons). The sidebar's _+ Ajouter_ is the first focusable element after the skip link. No custom shortcuts (spec: keyboard shortcuts are _Never_).

## Motion

- The number settles after an expense: [the signature moment](../06-motion-haptics.md#the-signature-moment-the-number-settles). On Home it replaces the snackbar.
- Due item confirmed: dashed outline becomes solid, pencil becomes ink, then the row collapses out of À venir ([Other changes](../06-motion-haptics.md#other-changes)).
- Auto-logged items are not highlighted on Home (the hero owns the screen's one highlight); the highlight plays in Activity and the other lists that show the row instead ([patterns.md](../patterns.md#automatic-logs-itself)).
- Month switch: shared axis X. The hero does not roll between months; it cross-fades.
- Reduced motion: [as specified](../06-motion-haptics.md#reduced-motion).

Haptics: `CONFIRM` on _Valider_, `SEGMENT_TICK` on month switch.

## Accessibility

- Heading structure: page title is the month (h1 on web, _Décembre_ announced as heading on Android), then h2 for _Reste prévu au [date]_ block (visually it's a label), _Dépenses au fil du mois_ (_Hors plan_ is its last row) and _À venir ce mois-ci_. Banner is a `region` with its own label, announced before the hero.
- Reading order: the month heading (with the sync segment when there is one), banner, hero, per day, this week, account strip, lines, hors plan, upcoming, the back-to-now accessory when shown, the dock, then the Add button.
- Announce the forecast with its date, signed amount and condition or shortfall. Read the available pool, remaining plan and pace together. Each account names its own balance and dated forecast.
- Hero is a button (_Voir le détail_) for the breakdown.
- Line row labels, as in [Line row](../components/pocket-components.md#line-row): _Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus._ Overspent: _Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu._ Rollover: _Cadeaux, 45 euros dépensés sur 150 prévus, dont 30 reportés de novembre, reste 105 euros._
- A line or a due item in another month says it after its name: _Courses, janvier, cette semaine 20 euros dépensés sur 35 prévus, …_, _Titres-restaurant, janvier, 180 euros prévus, …_.
- Upcoming row: _Électricité, 68 euros prévus, à valider aujourd’hui._ The _Valider_ button is its own target (48dp). Hors plan row: _Hors plan, 42 euros 50, 3 dépenses._
- Progress bars expose value text, not a percentage alone.
- The settle animation is not announced; a polite live region announces the new hero value once after it changes.

## Copy

From [09-content.md](../09-content.md): _Reste prévu au [date]_, _Reste à dépenser_, _par jour_, _jusqu’à dimanche_, _Dépenses au fil du mois_, _À venir ce mois-ci_, _Hors plan_, _Ajouter une dépense_ (Add button's name), _Revenir à [mois]_ (back-to-now accessory), _20 € de plus que prévu_, _8 € de plus cette semaine_, _Plus rien à dépenser jusqu’au 4 janvier._, _48 € de plus que le plan ce mois-ci._, _Prendre sur une autre ligne_, _Tout est dépensé_, _Rien dépensé_, _Tout est passé ce mois-ci_, _Prépare ton premier mois_, _Commencer_, _Valider_, _À valider_, _Électricité validée : 71,20 €_, _Novembre est terminé_, _Clôture-le en 10 secondes._, _Le point de la semaine_, _Faire le point_, _180 € à reprendre de la poche Voyage_, _3 opérations n’ont pas pu être envoyées._, _Réessayer_, _Note tes 12 mots de récupération_, _Ils ouvrent ton budget sur un nouvel appareil._, _Les noter_, _Reconnecte-toi pour synchroniser_, _Se reconnecter_, _Reste du mois_, _Marge prévue_, _Modifié après clôture : −12 €_, _Le serveur ne répond pas. Réessaie dans un moment._

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Cette semaine_ (row label), _64,30 € sur 155 € ce mois-ci_, _3 dépenses_, _Le 12_, _Clôturer_, _Voir_, _2 virements à faire_, _189 € dépensés cette semaine._, _D’où vient ce chiffre_, _Revenus attendus_, _Reporté de novembre_, _Dépenses à date fixe et épargne_, _Déjà dépensé_, _Dont avant Pocket_, _dont 30 € reportés de novembre_, _Le 28, à valider_, _785,65 € pour 26 jours_, _4 jours restants cette semaine_, _Aucune dépense au fil du mois prévue._, _Reprendre les premiers pas_, _Clôturé, envoyé à la poche Voyage_, _Clôturé, gardé pour décembre_, _Voir la clôture_, _Voir les mois à venir_, _Revenir à ce mois-ci_, _Modifier la ligne_, _Voir le détail_.
