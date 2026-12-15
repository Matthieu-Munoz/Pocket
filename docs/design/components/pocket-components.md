# Pocket components

The components Pocket builds itself for money and months: Material 3 has no equivalent. The controls you type into or press (buttons, the Add button, fields, chips, segmented buttons, selection controls) are Pocket's too and are specified in [pocket-controls.md](pocket-controls.md); the native containers around them (sheets, dialogs, menus, pickers, snackbars, app bars, navigation) are in [system-components.md](system-components.md). Rule from [01-direction.md](../01-direction.md#visual-principles): a custom component needs a reason, and the reason is written here, one line per component.

How to read a section:

- **Why custom** is the one-line justification. If Material 3 ever ships the thing, the section is deleted and the native component is used.
- **Tokens** use the names from [02-color.md](../02-color.md), [03-typography.md](../03-typography.md), [04-layout.md](../04-layout.md), [05-shape-elevation.md](../05-shape-elevation.md) and [06-motion-haptics.md](../06-motion-haptics.md). No hex values appear in this file; if a component seems to need one, the token is missing and goes into [tokens.json](../tokens.json) first.
- **Screen reader** examples are the exact French a screen reader should hear. The spoken money format is defined once, in [Money](#money), and every other component builds on it.
- French strings come from [09-content.md](../09-content.md). Component-specific strings are under [Component copy](../09-content.md#component-copy). The UI renders the no-break spaces described in [03-typography.md](../03-typography.md#french-typography-details).

Where they're built ([11-platforms.md](../11-platforms.md#what-renders-natively-vs-in-react-native)): on Android every component here is React Native (Reanimated 4 for springs, `react-native-svg` for pocket shapes, hatches and stripes, installed with the rebrand), built from the [Pocket controls](pocket-controls.md) (a `Switch` in a row, the press base under keypad keys) and sitting inside native containers where noted (a `ModalBottomSheet` around a list). On web they are React components styled with Tailwind 4 utilities generated from the tokens. Formatting (money, dates, schedule summaries, spoken labels) lives once in `packages/shared` and is used by both apps, so Android and web say exactly the same thing.

## Example data

All examples use the same data as the screen specs: **Thursday 10 December 2026**, budget month _Décembre_ (5 déc. → 4 janv., 31 days, 26 left including today), week of Monday 7 to Sunday 13 December (4 days left).

| Thing                                                      | Values                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                                                       | _Reste à dépenser_ 785,65 €, 30,21 € par jour, 120,86 € cette semaine: 2 580 (income) + 18 (carried from November: Cadeaux +30, late change −12) − 1 517,65 (bills 1 188,48 + savings 329,17) − 294,70 (spent)                                                                                                                                                                                                                  |
| Groups (color, icon)                                       | Logement (Ardoise, `cottage`), Courses (Menthe, `shopping_cart`), Transport (Bleuet, `directions_car`), Abonnements (Lilas, `subscriptions`), Sorties (Abricot, `local_bar`), Santé (Lagon, `medical_services`), Animaux (Cacao, `pets`), Cadeaux (Pivoine, `redeem`), Épargne (Mimosa, `savings`), Revenus (Olive, `payments`), Prêts (Ardoise shared, an 11th group, `request_quote`). A line's avatar shows its group's icon |
| Courses (group Courses, Menthe)                            | weekly, 35 € a week, no day, so 155 € in December (35 × 31 ÷ 7); 22,00 € this week, 64,30 € this month; default account Carte titres-restaurant                                                                                                                                                                                                                                                                                 |
| Sorties (Sorties, Abricot)                                 | 60 € a month, 80,00 € spent: 20 € over                                                                                                                                                                                                                                                                                                                                                                                          |
| Carburant (Transport, Bleuet)                              | 80 € a month, 50,00 € spent                                                                                                                                                                                                                                                                                                                                                                                                     |
| Cadeaux (Cadeaux, Pivoine)                                 | 120 € a month with rollover, 30 € carried from November, so 150 € in December; 45,00 € spent                                                                                                                                                                                                                                                                                                                                    |
| Animaux (Animaux, Cacao), Coiffeur (Santé, Lagon)          | 40 € (12,90 € spent), 25 € (nothing spent, no rollover)                                                                                                                                                                                                                                                                                                                                                                         |
| Hors plan                                                  | 42,50 € in 3 dépenses (Pharmacie 7,40 € on the 9th, Cordonnerie 14,00 € and Quincaillerie 21,10 € on the 6th)                                                                                                                                                                                                                                                                                                                   |
| Loyer (Logement, Ardoise)                                  | 780 €, prélevé le 5, automatique, paid                                                                                                                                                                                                                                                                                                                                                                                          |
| Électricité (Logement)                                     | 68 € planned, prélevé le 10, à valider; confirmed later that day at 71,20 €                                                                                                                                                                                                                                                                                                                                                     |
| Téléphone, Netflix, Stockage en ligne (Abonnements, Lilas) | 15,99 € le 12, 13,49 € le 15, automatique; Stockage en ligne 29,99 € a year, le 20 mars, automatique                                                                                                                                                                                                                                                                                                                            |
| Salaire, Titres-restaurant (Revenus, Olive)                | 2 400 € reçu le 5, 180 € on the meal-voucher card                                                                                                                                                                                                                                                                                                                                                                               |
| Voyage (pot in Livret A, Épargne, Mimosa, `flight`)        | 1 800 € of 3 000 €, objectif juin, savings line 200 € a month, paid on the 5th; at this pace 2 820 € in June                                                                                                                                                                                                                                                                                                                    |
| Épargne générale (pot in Livret A, Épargne, `savings`)     | 4 080 €, no target, savings line 100 € a month, paid on the 5th                                                                                                                                                                                                                                                                                                                                                                 |
| Provision assurance auto (pot, Épargne, `directions_car`)  | 116,68 € (4 × 29,17 €: started August 2026), 29,17 € a month, versé le 28, à valider; the 350 € _Assurance auto_ bill is prélevé le 30 juillet, paid by the pot                                                                                                                                                                                                                                                                 |
| Prêt auto, Prêt étudiant (Prêts)                           | 216 € le 10 (logged itself today), reste à payer 3 240 € (fin en mars 2028), started April 2024; 95 € le 15, reste à payer 1 235 € (fin en décembre 2027), started January 2025                                                                                                                                                                                                                                                 |
| Ordinateur (Prêts)                                         | paiement en plusieurs fois, 4 × 300 €, prélevé le 8, November 2026 to February 2027, 2 paid. Illustrates the instalment components only: it's left out of every baseline figure (hero, Activity, margins)                                                                                                                                                                                                                       |
| Accounts                                                   | Compte courant (default) 1 482,35 €, Livret A 6 200,00 € (3 pots: Voyage, Épargne générale, Provision; 203,32 € unassigned), Carte titres-restaurant 143,50 €, Espèces 40,00 €                                                                                                                                                                                                                                                  |
| Pending                                                    | 180 € à reprendre de la poche Voyage (train tickets paid with the pot on 1 December), the only pending transfer                                                                                                                                                                                                                                                                                                                 |
| November                                                   | closed on 5 December, leftover 126,40 € sent to Voyage (transfer done on the 7th), then a 12 € hors plan expense dated 3 December was added on the 8th: _Modifié après clôture : −12 €_, carried into December                                                                                                                                                                                                                  |

## Index

| Component                                     | Used on                                                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [Money](#money)                               | Everywhere an amount appears                                                                                                             |
| [Hero amount](#hero-amount)                   | Home                                                                                                                                     |
| [Summary figures](#summary-figures)           | Home                                                                                                                                     |
| [Line progress](#line-progress)               | Home, Activity (line filter header), weekly check-in, Plan (line detail)                                                                 |
| [Line row](#line-row)                         | Home, Plan, weekly check-in                                                                                                              |
| [Group header](#group-header)                 | Plan, weekly check-in, line picker sheet, year grid (as subtotal row)                                                                    |
| [Total row](#total-row)                       | Plan, month close, year grid                                                                                                             |
| [Avatars](#avatars)                           | Every row; line picker chips                                                                                                             |
| [Transaction row](#transaction-row)           | Activity, line and account detail, search results, weekly check-in                                                                       |
| [Day header](#day-header)                     | Activity, account detail                                                                                                                 |
| [Upcoming row](#upcoming-row)                 | Home (À venir ce mois-ci), weekly check-in (next week)                                                                                   |
| [Keypad](#keypad)                             | Add (Android, compact web), _Valider_ sheet, balance correction (Android)                                                                |
| [Amount entry](#amount-entry)                 | Add, _Valider_ sheet, balance correction (the move money sheet uses the [amount field](pocket-controls.md#text-field-family) instead)    |
| [Line picker](#line-picker)                   | Add, transaction edit, weekly check-in (giving a line to hors plan expenses)                                                             |
| [Entry options](#entry-options)               | Add                                                                                                                                      |
| [Pot tile](#pot-tile)                         | Pot picker, month close (pot choice); its bar and lines on Comptes' nested pot rows                                                      |
| [Account row](#account-row)                   | Comptes (pots nested under their account), account picker and form dropdowns, setup                                                      |
| [Loan row](#loan-row)                         | Comptes                                                                                                                                  |
| [Pending transfer row](#pending-transfer-row) | Comptes, pot detail, transaction detail, month close                                                                                     |
| [Month switcher](#month-switcher)             | The top-level header: Home's month heading, Activity's and Plan's month strip (D38); Rapports (web)                                      |
| [Sync status](#sync-status)                   | Android header range line (Home, Activity) and Comptes' subtitle; web sidebar, rail or banner, and the compact range line (offline only) |
| [Home banner](#home-banner)                   | Home                                                                                                                                     |
| [Coming month row](#coming-month-row)         | À venir (Les mois à venir)                                                                                                               |
| [Year grid](#year-grid)                       | À venir, Vue année (web)                                                                                                                 |
| [Close line row](#close-line-row)             | Month close                                                                                                                              |
| [Leftover choice](#leftover-choice)           | Month close                                                                                                                              |
| [Move money sheet](#move-money-sheet)         | Home, line detail, weekly check-in                                                                                                       |
| [Schedule summary](#schedule-summary)         | Plan, line detail, Abonnements, upcoming rows (accessibility label)                                                                      |
| [Subscription totals](#subscription-totals)   | Abonnements                                                                                                                              |
| [Instalment progress](#instalment-progress)   | Plan (line detail), Comptes (in the loans section)                                                                                       |
| [Result strip](#result-strip)                 | Instalment purchase, set-aside, the month override sheet, setup steps 5 and 6                                                            |
| [Setup progress](#setup-progress)             | Premiers pas                                                                                                                             |
| [Empty state](#empty-state)                   | Every list and screen that can be empty                                                                                                  |

---

## Money

**Purpose.** Renders one amount of money, from integer cents, with the right style for what it is (real or planned), the right sign for its context, the right cents rule, and a spoken label. Every other component that shows money uses this one; nothing formats an amount by hand.

**Why custom.** Material has no money text; Pocket's pencil/ink distinction, French formatting and spoken labels must be identical on every screen and platform.

**Anatomy.**

```
 [sign][euros][,cents][nbsp]€
   −    1 234   ,56         €        U+2212, U+202F groups, U+00A0 before €
```

One text run, never wrapped, never truncated. The label next to it gives way instead ([03-typography.md](../03-typography.md#layout-of-text)).

**Inputs** (described, not code): the value in cents; the **kind** (_real_ or _planned_); the **style** (one of the amount styles); the **sign mode**; the **cents mode**.

**Kind.**

| Kind             | Color           | Font (Android static instance)                                                      | Slant      | Weight             |
| ---------------- | --------------- | ----------------------------------------------------------------------------------- | ---------- | ------------------ |
| Real (ink)       | `pocket.ink`    | `PocketNum-Medium` / `PocketNum-SemiBold`                                           | `slnt 0`   | the style's weight |
| Planned (pencil) | `pocket.pencil` | `PocketNum-Pencil` (body sizes) / `PocketNum-PencilLarge` (title and display sizes) | `slnt −10` | style weight −50   |

On web the same axes are set with `font-variation-settings`; `tnum` and `lnum` are always on.

**Styles.** `amount.display`, `amount.title`, `amount.body`, `amount.small`, `amount.caption` from [03-typography.md](../03-typography.md#amount-styles). The two oversized styles have their own components: `amount.hero` ([Hero amount](#hero-amount)) and `amount.entry` ([Amount entry](#amount-entry)). `amount.key` is only used by the [Keypad](#keypad).

**Sign modes.**

| Mode           | Shows                                          | Used in                                 |
| -------------- | ---------------------------------------------- | --------------------------------------- |
| `spending`     | expenses unsigned; income and refunds with `+` | Activity, day totals, line detail lists |
| `ledger`       | always signed, `−` out, `+` in                 | account history, adjustments anywhere   |
| `negativeOnly` | `−` only when below zero                       | margins, leftovers, the hero, balances  |
| `none`         | never signed                                   | plan amounts, targets, _sur 155 €_      |

The minus is U+2212. A zero is never signed. The amount reaches the formatter signed as money moves (negative is money out); the mode only decides which signs show (`formatMoney` and `spokenMoney` in `packages/shared`, the `sign` prop of `MoneyText` on both platforms).

**Cents modes.**

| Mode       | Rule                                                      | Example                   |
| ---------- | --------------------------------------------------------- | ------------------------- |
| `always`   | default for real amounts                                  | `35,00 €`, `0,00 €`       |
| `hideZero` | default for planned amounts                               | `35 €`, `116,67 €`, `0 €` |
| `euro`     | rounded to the euro, no `€` (the column or axis says _€_) | `1 235`                   |

`euro` is only allowed in the [Year grid](#year-grid) and charts, where the exact value is one tap or hover away. In code these are the `centsMode` option of `formatMoney` and `spokenMoney` (default `hideZero`) and the `centsMode` prop of `MoneyText` on both platforms (default by kind); an amount shown in `euro` is spoken as the rounded euros it shows.

**States.**

| State                                   | Rendering                                                                                                                                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default                                 | as above                                                                                                                                                                                                         |
| Pending sync (Android)                  | unchanged: the row says it's pending, the number doesn't                                                                                                                                                         |
| Disabled (inside a disabled control)    | `onSurface` at 38%, slant kept                                                                                                                                                                                   |
| Highlighted (search match on an amount) | `pocket.highlight` behind the matched digits, `pocket.onHighlight` text, weight +100                                                                                                                             |
| Changing                                | after your action the new value cross-fades with a 4dp move in the direction of change; a change you didn't cause only cross-fades; only the hero rolls ([Other changes](../06-motion-haptics.md#other-changes)) |

**Screen reader.** Each amount exposes a spoken label built from the same value, never read from the visible text:

| Visible          | Spoken            |
| ---------------- | ----------------- |
| `1 234,56 €`     | _1234 euros 56_   |
| `35,00 €` (real) | _35 euros_        |
| `35 €` (planned) | _35 euros prévus_ |
| `0,50 €`         | _50 centimes_     |
| `1,00 €`         | _1 euro_          |
| `−48,00 €`       | _moins 48 euros_  |
| `+2 400,00 €`    | _plus 2400 euros_ |

Rules: digits without a group separator (a narrow no-break space makes TalkBack read the groups as separate numbers); _euro_ singular for 1; zero cents are not spoken; _prévus_ follows every planned amount unless the sentence already says it once for a pair (_sur 155 prévus_). Composite components (rows) combine these into one sentence; the amount itself is then not a separate focus stop.

**Platform notes.** Android: one `Text` with `fontVariant: ['tabular-nums']` and the static instance for the kind. Web: a `<span>` with `aria-label` only when it stands alone; inside a row the row's label carries it. Both call the same formatter in `@pocket/shared` (`formatMoney`, `spokenMoney`), which builds the string itself rather than through `Intl`, so Node, the browsers and Hermes give the same characters ([03-typography.md](../03-typography.md#money)).

**Do.** Right-align amounts in lists so the commas line up. Put real before planned in a pair (_64,30 € sur 155 €_).

**Don't.** Color an amount to judge it. Slant a real amount for emphasis. Abbreviate (_1,2 k€_). Pad a planned amount with `,00`. (`hideZero` applies per value, so a planned column can mix `35 €` and `116,67 €`; that's expected.)

---

## Hero amount

**Purpose.** _Reste à dépenser_ on Home: the one number the app exists to answer, in ink on a yellow swipe inside the blue pocket.

**Why custom.** It's the app's signature image, the app icon restated with the number in it (blue pocket, yellow mark, ink figure): a pocket-shaped brand card, oversized variable-axis numerals on a hand-drawn swipe, an odometer roll and shrink-to-fit; no M3 component does any of this.

**Anatomy.**

```
 ╭──────────────────────────────────────────────╮   the hero card: an Encre pocket (pocket.brand),
 │               Reste à dépenser               │   label: labelLarge, pocket.onBrand
 │      ╱▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔╲       │   the swipe: pocket.heroSwipe behind the whole number,
 │     ▕      785,65 €                   ▏      │   tilted about −2°, irregular corners
 │      ╲▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁╱       │   digits: amount.hero + amount.heroCents, pocket.onHeroSwipe
 │      30,21 €            120,86 €             │   summary figures: pocket.onBrand
 │      par jour           cette semaine        │   labels: pocket.brandPencil
  ╲                                            ╱
    ╲________________________________________╱      the pocket's shallow bottom arc
```

Parts, top to bottom, all inside the card: label, figure on its swipe (euros in `amount.hero`, the `,65 €` part in `amount.heroCents`, baseline-aligned, both `pocket.onHeroSwipe`), then [Summary figures](#summary-figures) or the state sentence. Nothing sits in the arc's corners.

**The card.** The _Encre_ pocket (`pocket.brand`), the screen's one brand surface ([../02-color.md](../02-color.md#brand-surfaces)): never a pill, never on a press base, no shadow. Drawn with `pocketPath` in the pocket card proportion ([../05-shape-elevation.md](../05-shape-elevation.md#drawing-it)): `topRadius` `corner.large` (16dp), straight sides, a shallow bottom arc about a quarter of the card's height that leaves room for the three lines of content above it; the exact curve is the builder's, from these rules. Full content width (Android `space.4` margins; web the hero column's width), height from its content: `space.6` inside the top, `space.4` at the sides, and the arc's depth under the last line.

**The swipe, exactly.** A full highlighter block behind the whole number, measured from the rendered digits (not the text box) so it stays right at any size and font scale.

| Property     | Value                                                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extent       | From the left ink edge of the first digit to the right ink edge of `€`, plus `space.3` (12dp) past each side; from the top of the digits (cap height) to the baseline, plus `space.2` (8dp) above and below |
| Rotation     | About **−2°** around its center (the right end rises slightly)                                                                                                                                              |
| Corners      | Slightly irregular, so it reads as drawn by hand: about `corner.small` (8dp) on the start corners and `corner.medium` (12dp) on the end corners, the two ends cut at slightly different angles              |
| Color        | `pocket.heroSwipe` (`tertiaryFixed`): the same _Surligneur_ yellow in light and dark, never the dark scheme's olive `tertiaryContainer`                                                                     |
| Digits on it | `pocket.onHeroSwipe` (`onTertiaryFixed`), 13.3:1; upright, the hero type style                                                                                                                              |
| Rule         | No part of a digit ever sits on the blue: the swipe is always wider and taller than the number, at the largest text size and for the longest amount in the example world                                    |

On a wrapped hero (see shrink-to-fit) the swipe covers both lines as one block.

**High contrast.** The same layout, from the high-contrast fixed roles: an olive swipe with white digits in light (9.0:1), the yellow swipe with black digits in dark (16.3:1). The card falls back to the high-contrast `primary` with `onPrimary` text ([../02-color.md](../02-color.md#the-pocket-layer)).

**Variants (states of the figure).**

| State                  | Figure                                                                                                                  | Swipe                       | Below the figure                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Positive               | `785,65 €` in `pocket.onHeroSwipe`                                                                                      | yes                         | [Summary figures](#summary-figures)                                                                                                                                                                                                                                                                                                                                     |
| Zero                   | `0,00 €` in `pocket.onBrand`, on the card                                                                               | none                        | _Plus rien à dépenser jusqu’au 4 janvier._ then summary figures at `0,00 €`                                                                                                                                                                                                                                                                                             |
| Negative               | `−48,00 €` (real minus) in `pocket.onBrand`, on the hatched swipe                                                       | hatched                     | _48 € de plus que le plan ce mois-ci._ (`pocket.onBrand`, weight 600), naming its biggest contributor as a link (_114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan._, [home.md](../screens/home.md#states)), and the text button _Prendre sur une autre ligne_ (`pocket.onBrand` label) ([Move money sheet](#move-money-sheet)); summary figures hidden |
| Closed past month      | label _Reste du mois_, the snapshot leftover in `pocket.onBrand`                                                        | none                        | status line _Clôturé, envoyé à la poche Voyage_, then the text button _Voir la clôture_ (`pocket.onBrand` label)                                                                                                                                                                                                                                                        |
| Past month, not closed | label _Reste à dépenser_, the figure as of the month's last day in `pocket.onBrand`                                     | none; hatched when negative | the text button _Clôturer novembre_ (`pocket.onBrand` label) in place of the summary figures. Negative: the figure on the hatched swipe, the state sentence _48 € de plus que le plan en novembre._ (`pocket.onBrand`, weight 600) above the button, and no _Prendre sur une autre ligne_ (closing the month is where it gets covered)                                  |
| Future month           | label _Marge prévue_, figure in **pencil** on the card (slanted, `pocket.brandPencil`, weight −50 on the hero instance) | none                        | the text button _Voir les mois à venir_ (`pocket.onBrand` label)                                                                                                                                                                                                                                                                                                        |
| Loading, no cache      | the card, with a skeleton block the size of the figure in `pocket.onBrand` at 12%, `corner.small`                       | none                        | skeleton                                                                                                                                                                                                                                                                                                                                                                |

**The hatched swipe (negative).** Below zero the yellow swipe is replaced by a hatched swipe of the same shape, extent, corners and −2° tilt, measured from the digits the same way: `pocket.onBrand` stripes at 38% opacity, 2.5dp wide every 7dp, 45° (bottom-left to top-right), straight on the blue card, inside a 2dp `pocket.onBrand` outline at 55%. The figure `−48,00 €` sits on it in `pocket.onBrand`. It is the overspend hatch of [Line progress](#line-progress) redrawn for the brand surface, so a negative hero reads as over at arm's length and in greyscale, and the yellow keeps meaning money left. No red, no warm accent, no icon ([../02-color.md](../02-color.md#the-highlighter-where-its-allowed)). Zero keeps no swipe at all: nothing is over. A past month that isn't closed and is negative gets the same hatched swipe; positive, it has none (the yellow marks the current month only). High contrast: the hatch and outline use the high-contrast `onPrimary` at the same opacities.

**Buttons on the card.** The card is a brand surface, so the only button it holds is a text button with its label, icon and state layer in `pocket.onBrand` (6.5:1 light, 7.2:1 dark), the web focus ring in `pocket.onBrand` too ([pocket-controls.md](pocket-controls.md#on-a-brand-surface)): _Prendre sur une autre ligne_, _Voir la clôture_, _Clôturer novembre_, _Voir les mois à venir_. Never a primary, secondary or tonal button: an _Encre_ pill on the _Encre_ card is 1:1 and invisible, and a pill on the brand surface is the "blue everywhere" the rebrand rules out (D24). At most one button on the card, under the figure or the state sentence, aligned like them (centered on Android, start on web).

**Tokens.** Card `pocket.brand`. Label `labelLarge`, `pocket.onBrand`. Figure `amount.hero` (Android 64/68, web 88/92, wght 600, `wdth 110`, `ROND 100`, `opsz 144`, tracking −1.5%), cents `amount.heroCents` (50%, wght 500). Space: `space.10` above the card (measured from the [Home banner](#home-banner)'s bottom when one shows), `space.2` label to swipe, `space.5` swipe to summary figures or to the state sentence. The zero sentence and the closed-month status line: `bodyLarge`, `pocket.brandPencil`; the negative sentences (_48 € de plus que le plan ce mois-ci._, _… en novembre._): `bodyLarge` at weight 600 in `pocket.onBrand`. All centered on Android and on the web under 600px, left aligned on the web from 600px. Android uses `PocketHero-SemiBold` and `PocketHero-Medium`.

**Shrink-to-fit.** Measure at full size. If the figure plus the swipe's overhang is wider than the card's content width, step the size down 2sp at a time to the floor (22sp Android, reached at large text only; 56px web). If it still doesn't fit, the `,cents €` part moves to a second line, right-aligned under the euros, keeping its half size. Never truncate, never ellipsize. Font scaling applies first (nonlinear, the hero is already large), then shrink-to-fit; the card grows taller rather than letting a digit leave the swipe. On Android the figure is measured out of sight before it shows, in another month too; until its size is known it keeps the one of the figure before, on one line, so it changes size once at most and nothing jumps under it.

**Alignment.** Centered on Android (label, swipe and summary figures share the card's center axis). Left aligned on web: the label, the swipe's start and the summary figures share the card's content start edge, like a page title.

**Behavior and motion.**

- **The number settles** after you log, edit, delete or validate something: digit columns roll like an odometer inside the swipe, rightmost first, `stagger-digit` apart, on `spring.spatial.default` (the one number allowed a small overshoot); the swipe follows the number's width with `spring.standard.spatial.fast` (no overshoot) and is never redrawn. A sync that changes the figure cross-fades it instead. Full choreography in [06-motion-haptics.md](../06-motion-haptics.md#the-signature-moment-the-number-settles).
- Crossing to zero: the swipe fades out (`spring.effects.slow`) and the digits turn `pocket.onBrand`; the sentence fades in. Crossing below zero: the yellow swipe cross-fades into the hatched one (`spring.effects.slow`), same shape, nothing redrawn. Crossing back above zero: the yellow swipe draws in left to right.
- Changing month: the figure cross-fades, it does not roll. The swipe appears only on the current month.
- Arrival (opening Home): the swipe draws in left to right once, as a clip growing from its start edge, never a horizontal scale ([Screen arrival](../06-motion-haptics.md#screen-arrival)); the digits don't roll; values refreshed afterwards cross-fade in place.
- Tap: opens the breakdown sheet _D’où vient ce chiffre_ (web: a popover anchored to the figure). The label and figure are a button for that reason, with a 48dp minimum target. The card itself doesn't press down: it is a surface, not a button.
- Reduced motion: the roll becomes a cross-fade, the swipe appears without drawing in.

**Platform notes.** Android: React Native; the card is a `PocketShape` (`tone: "brand"`, `react-native-svg`); the swipe is a `View` or an SVG path positioned from `onTextLayout` metrics, with its rotation; the roll is one Reanimated column per digit. Web: `PocketShape` behind the card's content; the swipe is an absolutely positioned element sized in `cap` units; the roll uses per-digit columns with `translateY` and the web spring approximations.

**Accessibility.**

- One focusable element with role _button_ and the heading level from the screen spec. Label: _Reste à dépenser : 785 euros 65, jusqu’au 4 janvier._ Hint: _Voir le détail_.
- Negative: _Reste à dépenser : moins 48 euros. 48 euros de plus que le plan ce mois-ci._ (with its contributor: _…, dont 942 euros 50 hors plan._, the link its own focus stop) Zero: _Reste à dépenser : 0 euro. Plus rien à dépenser jusqu’au 4 janvier._ Future: _Marge prévue pour janvier : 582 euros 35, prévu._
- A polite live region announces the new value once after a change, not each digit of the roll.
- The card and the swipe, yellow or hatched, are decorative: hidden from accessibility services. The swipe's meaning (positive or over) is also in the number, its minus sign and the overspend sentence.
- Contrast: digits on the swipe 13.3:1 in light and dark; `pocket.onBrand` on the card 6.5:1 / 7.2:1; `pocket.brandPencil` 5.0:1 / 5.5:1 ([../10-accessibility.md](../10-accessibility.md#color-and-contrast)).

**Do.** Keep exactly one hero in the app, and the card the screen's only brand surface. Keep the cents visible even at `,00` so the width doesn't jump as you spend.

**Don't.** Add a ring, chart, or trend arrow around the hero ([08-data-viz.md](../08-data-viz.md#inventory) rules out a ring). Let a digit touch the blue (the hatched swipe follows the same rule). Tint the hatched swipe red or warm. Use the dark olive highlighter for the swipe. Put the card on a base or give it a shadow. Animate the hero when nothing changed.

---

## Summary figures

**Purpose.** _par jour_ and _cette semaine_ under the hero, inside the hero card: "can I afford this today, this week?"

**Why custom.** A pair of derived figures tied to the hero's states and motion; a list item or card would make them heavier than they are.

**Anatomy.**

```
Android (centered, two columns, space.6 between)     Web from 600px (left aligned, one line)

      30,21 €          120,86 €                      30,21 € par jour     120,86 € cette semaine
      par jour         cette semaine
```

**Tokens.** Figures `amount.title` in `pocket.onBrand`, the ink of a brand surface (they're computed from real data, not planned). Labels `bodyMedium`, `pocket.brandPencil`. Android: two equal columns, figure above label, `space.1` between them, `space.6` between columns, no divider. Web under 600px: the same. Web from 600px: inline, label after figure with `space.1`, `space.6` between the two pairs.

**Rules.**

- Computed from unrounded values, displayed **rounded down to the cent**, so they never promise more than the hero holds.
- _cette semaine_ counts only days of the current week that are in this budget month.
- Hidden when the hero is negative (a negative daily figure means nothing). At zero they show `0,00 €`.
- On the last day of the week or the month, when _cette semaine_ would equal _par jour_, only _par jour_ shows.
- Not shown on past or future months.

**Behavior.** Cross-fade to new values (`spring.effects.default`) during the settle; they never roll. Tap opens the same breakdown as the hero, scrolled to the division line (_785,65 € pour 26 jours_, _4 jours restants cette semaine_). No `info` icon: the breakdown sheet is where the division is explained.

**Accessibility.** One focus stop for the pair, read after the hero: _30 euros 21 par jour, 120 euros 86 cette semaine._ Button role, hint _Voir le détail_. Touch target covers both columns, min 48dp tall.

**Don't.** Highlight them (the card's one yellow is the hero swipe), slant them, move them out of the card, or add a third figure.

---

## Line progress

**Purpose.** The bar under a spending line: how much of the plan is used, and by how much it went over.

**Why custom.** M3's linear progress indicator is a loading control (and the Expressive one is wavy); Pocket's bar is data with a plan mark, an overspend hatch, a rollover marker and a changing scale.

**Anatomy.**

```
Under plan        ████████████████░░░░░░░░░░░░░░░░     fill = spent / planned
At plan           ████████████████████████████████
Over plan         ███████████████████████┃▐╱╱╱╱╱╱╱▌    scale = spent; the plan mark (14dp) at the
                                                       plan, then the hatched segment, 10dp tall
                                                       on the 6dp bar (2dp past it above and below)
Rollover          ██████████░░░░░░░░░░░░░╎░░░░░░░░     ╎ = where the carried amount starts
Zero plan, spent  ┃▐╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱▌     everything is over: all segment
Zero plan, none   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░     empty track, sentence says why
```

**Tokens.**

| Part                 | Token                                                                                                                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height               | 6dp (`size.progressBar`), `corner.full`                                                                                                                                                                                                                                                       |
| Track                | `surfaceContainerHigh`                                                                                                                                                                                                                                                                        |
| Fill                 | the line's group `accent`                                                                                                                                                                                                                                                                     |
| Plan mark            | `size.planMark`: 2dp wide, 14dp tall (4dp above and below the bar), `onSurface`, `corner.full`, with a 1.5dp halo in the page colour (`surface`) so it stays visible against the hatch                                                                                                        |
| Overspend segment    | `size.progressOver`: 10dp tall (2dp above and below the bar), centred on the bar; square on its plan-mark side, round (`corner.full`) at its end. The ink hatch: `pocket.over` stripes on `pocket.overTrack`, 45° (bottom-left to top-right; `135deg` as a CSS gradient), 2dp lines every 5dp |
| Rollover marker      | 1dp gap in the track at the carried-amount boundary (planned before carry ÷ track), with a 2dp × 10dp tick in `pocket.pencilLine` centered on the gap                                                                                                                                         |
| Minimum visible fill | 6dp (a 1 € expense on a 500 € line still shows a dot)                                                                                                                                                                                                                                         |

**Variants.**

- **Monthly bar**: spent this budget month against the month's planned amount (after overrides and rollover). Full row width.
- **Weekly bar**: spent Monday to Sunday against the weekly amount, whichever budget months the days fall in. Same geometry; on Home it's the row's main bar (weekly lines lead with the week, see [Line row](#line-row)).
- **Unplanned (hors plan)**: no bar. There's no plan to measure against.

**Rules.**

- **Under or at plan**: the track is the plan; the fill is spent ÷ planned.
- **Over plan (scale rule)**: when spent > planned, the full track becomes the _spent_ amount. The plan mark sits at planned ÷ spent; the fill runs to the mark; the overspend segment runs from the mark to the end, taller than the bar. So the further over, the further left the mark moves, and the bar never grows past its row. The mark never sits closer than 8dp to the start, so a line 10 times over still shows its mark (this minimum applies only when there is a plan; see zero plan below).
- **Rollover**: when a carry raised this month's plan (Cadeaux 120 € + 30 € = 150 €), the track is the whole 150 € and the marker (gap and tick) sits at 120 ÷ 150. A negative carry (overspend carried in) lowers the plan and shows no marker; the row's text says it (_30 € en moins, reportés de novembre_).
- **Zero plan** (an override to 0, or a once line not in this month): spent > 0 draws the whole bar as the overspend segment, round at both ends, with the plan mark at the very start (0dp: there is no plan, so the 8dp minimum doesn't apply), and the row shows the tag `+38 €` before _sur 0 €_ and says _38 € de plus que prévu_; nothing spent draws the empty track, and the row says _Rien de prévu ce mois-ci_.
- Group colors identify, they never rate: the fill color doesn't change when the line is over.

**States.** Default; over (the hatched segment); loading (track only, no fill, no animation); future month (no bar at all: a future month has nothing spent, rows show _155 € prévus_); closed month (final values, no animation).

**Motion.** Length changes use the **standard** spring (`MotionScheme.standard()`, spatial default): a bar must never visibly pass its true value. Going over: the fill reaches the plan, the mark appears, then the hatched segment slides in from the mark. Bars grow from zero with [screen arrival](../06-motion-haptics.md#screen-arrival) (Home included, `stagger-list` per row), never on a sync or a refresh, where they cross-fade to their new length. Reduced motion: instant.

**Platform notes.** Android: `View` track and fill; the overspend hatch as a `react-native-svg` pattern. Web: one element with the fill as a child and the hatch as a repeating linear gradient, or inline SVG. The segment and the mark reach past the 6dp bar; nothing may clip them. High contrast: `pocket.over` is already the high-contrast `onSurface` (black or white); forced colors: the hatch becomes `CanvasText`.

**Accessibility.** The bar is not its own focus stop: the row's label carries the values ([10-accessibility.md](../10-accessibility.md#structure)). It still exposes progress semantics to the row (value and range in euros, never a bare percentage), so TalkBack's progress reading matches the sentence. Overspend never relies on the hatch alone: the taller segment and plan mark, the row's `+20 €` tag, the sentence _20 € de plus que prévu_ and the spoken label all say it.

**Do.** Keep every bar in a list on the same left edge and width so they compare.

**Don't.** Turn the fill red, orange or grey when over, or draw the hatch in a warm color. Show a percentage instead of euros. Put a bar on an income line or an unplanned row. Clip the segment or the mark to the bar's 6dp.

---

## Line row

**Purpose.** One budget line in a list: what it is, how much is spent or due against the plan, and what to do about it.

**Why custom.** M3 list items have no slot for a paired real/planned amount with an overspend tag, a progress bar, an overspend sentence with an action and a weekly reading; composing them in a native list item would fight its fixed layout.

**Anatomy (Android, Home, monthly line).**

```
┌──────────────────────────────────────────────┐
│ (◎)  Sorties                        80,00 €  │  name bodyLarge; real amount amount.body ink
│                            [+20 €] sur 60 €  │  tag: amount.small 600, pocket.over on
│                                              │  surfaceContainerHigh; plan: amount.small, pencil
│      ███████████████████┃▐╱╱╱╱╱╱▌            │  Line progress, with its overspend segment
│      ▨ 20 € de plus que prévu                │  hatch swatch; bodyMedium 600, pocket.over
│      Prendre sur une autre ligne             │  text button, primary
└──────────────────────────────────────────────┘
```

**Anatomy (weekly line on Home: the week leads).**

```
│ (◎)  Courses                        22,00 €  │
│      Cette semaine                  sur 35 €  │
│      ████████████████████████░░░░░░░░░░░░    │  weekly bar
│      64,30 € sur 155 € ce mois-ci             │  bodySmall; 64,30 € ink, 155 € pencil
```

**Anatomy (web, expanded, one row of 48px).**

```
(◎) Courses     ██████████████████░░░░░░░░░░    22,00 € sur 35 €
                64,30 € sur 155 € ce mois-ci
```

Name column 160 to 200px, bar fills the middle (min 120px), amounts right-aligned in a 160px column. The sentence and action sit under the bar. When the main column is narrower than 600px (a 1280px window with the side pane, for example), the bar moves under the name as on Android instead of shrinking below 120px.

**Variants.**

| Variant                       | Where                    | Trailing                                                                                                     | Below the name                                                                                                                                                                                                                                        |
| ----------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spending, monthly             | Home, check-in           | real `amount.body` ink + _sur 60 €_ `amount.small` pencil; over, the `+20 €` tag before _sur 60 €_           | bar, state sentence                                                                                                                                                                                                                                   |
| Spending, weekly              | Home, check-in           | this week's real + _sur 35 €_; over its week, the `+8 €` tag before _sur 35 €_                               | _Cette semaine_, weekly bar, month line                                                                                                                                                                                                               |
| Dated (bill, income, savings) | Plan, line detail        | planned, pencil, until settled; then real, ink                                                               | [Schedule summary](#schedule-summary) or settled date                                                                                                                                                                                                 |
| Plan                          | Plan list                | planned for the month shown, pencil: a weekly line shows its monthly total (_155 €_ for Courses in December) | [Schedule summary](#schedule-summary); a weekly line shows _35 € par semaine_ with `view_week` instead, which carries the frequency; one with a day shows _35 € chaque mercredi_ (and its total, _140 €_ in December)                                 |
| Plan, web                     | Plan list on web (dense) | as Plan: planned for the month shown, pencil                                                                 | nothing: one 56px row of three columns, the 32px avatar and the name (one width for every row, two lines at most), the [Schedule summary](#schedule-summary) in `bodyMedium` pencil, the amount trailing; the whole row is the target (at least 48px) |
| Unplanned                     | Home (_Hors plan_)       | total real, ink                                                                                              | _3 dépenses_                                                                                                                                                                                                                                          |

**States.**

| State                                            | Change                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Under plan                                       | default                                                                                                                                                                                                                                                                                                                                                                                                     |
| Exactly at plan                                  | sentence _Tout est dépensé_ in `bodyMedium`, `onSurfaceVariant`                                                                                                                                                                                                                                                                                                                                             |
| Nothing spent                                    | trailing _Rien dépensé_ in `bodyMedium` pencil color (not slanted: it's words), plan under it; empty track                                                                                                                                                                                                                                                                                                  |
| Over                                             | the overspend segment ([Line progress](#line-progress)); the **tag** `+20 €` before _sur 60 €_; the **sentence** _20 € de plus que prévu_ led by its hatch swatch; the action _Prendre sur une autre ligne_. Weekly line over its week: tag `+8 €` before _sur 35 €_, sentence _8 € de plus cette semaine_. Zero plan: `+38 €` before _sur 0 €_. No color change on the avatar, the fill or the real amount |
| Rollover                                         | `redo` icon 18dp after the planned amount (_sur 150 €_ ⟲); meta _dont 30 € reportés de novembre_                                                                                                                                                                                                                                                                                                            |
| Due (dated, automatic off, due today or overdue) | trailing pencil amount, meta _À valider_ then `schedule`; on Home such lines appear as [Upcoming rows](#upcoming-row) instead                                                                                                                                                                                                                                                                               |
| Settled (dated)                                  | trailing real in ink; meta _Prélevé le 5 déc._ (bill), _Reçu le 5 déc._ (income), _Versé le 5 déc._ (savings)                                                                                                                                                                                                                                                                                               |
| Archived                                         | Only in the _Lignes archivées_ list (Plan overflow menu): name and amounts `onSurfaceVariant`, meta _Archivée_, no bar, a trailing text button _Désarchiver_ (accessible name _Désarchiver [ligne]_)                                                                                                                                                                                                        |
| Pressed / hovered / focused                      | M3 state layer over the whole row (`onSurface` 10% / 8% / 10%), web focus ring inset on the row, `corner.small` ([focus ring](../10-accessibility.md#keyboard-web))                                                                                                                                                                                                                                         |
| Selected (web list-detail)                       | `secondaryContainer` row background, `onSecondaryContainer` text; its inset focus ring is `onSecondaryContainer`                                                                                                                                                                                                                                                                                            |
| Loading                                          | skeleton: 40dp circle and two `surfaceContainerHigh` bars, `corner.small`, static                                                                                                                                                                                                                                                                                                                           |

**Tokens.** Row padding `space.4` horizontal, `space.3` vertical; avatar 40dp, `space.4` to the text; bar starts at the text's left edge; `space.2` between text and bar, `space.2` bar to sentence. Over plan: the tag is `amount.small` at weight 600 in `pocket.over` on `surfaceContainerHigh`, `corner.small`, padding 1dp × 6dp, `space.1half` before _sur 60 €_ on the trailing column's second line; the sentence is `bodyMedium` at weight 600 in `pocket.over`, led by a 12dp hatch swatch (the bar's hatch, 3dp corners) `space.2` before the words, which ties it to the bar. The same tag, led by the swatch (`space.1` between them and before the swatch), is the trailing text of a line over its plan in Add's line choice: _20 € de plus_ ([add.md](../screens/add.md), § Screen 2). Min height 72dp (two-line), 88dp with a bar or an over-plan action (the _Plan, web_ variant is a one-line 56px row with a 32px avatar); these are minimums and the row grows to fit its sentence, action and font scale. Hairline dividers: none on Home (whitespace between rows is `space.2`); 1dp `pocket.divider` inset 72dp in Plan's long lists.

**Behavior.** Tap: Activity filtered to the line for the month (Home), or the line editor (Plan). The action button is its own target. Plan rows on web support drag to reorder with _Monter_ / _Descendre_ menu equivalents ([10-accessibility.md](../10-accessibility.md#touch-and-pointer)). Order is plan order, never by how full a line is, so the eye finds _Courses_ in the same place every time.

**Platform notes.** At 130% font scale and above, the trailing amounts move under the name instead of truncating it ([03-typography.md](../03-typography.md#scaling)). Web: rows are `<li>` inside a list with a heading; the action is a real `<button>`.

**Accessibility.** One focus stop, one sentence:

- _Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu._ Custom action: _Prendre sur une autre ligne_. The `+20 €` tag and the swatch are not spoken separately: the label already says it.
- _Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus._
- _Carburant, 50 euros dépensés sur 80 prévus, reste 30 euros._
- _Coiffeur, rien dépensé sur 25 euros prévus._
- _Cadeaux, 45 euros dépensés sur 150 prévus, dont 30 reportés de novembre, reste 105 euros._
- _Loyer, 780 euros, prélevé le 5 décembre._

**Do.** Keep the action in the row only when the line is over. Keep real before planned.

**Don't.** Reorder rows by usage. Collapse the overspend sentence into an icon, or drop it because the tag is there. Use a card per line.

---

## Group header

**Purpose.** Titles a group of lines in Plan, the weekly check-in and the line picker sheet, with the group's identity and its total.

**Why custom.** M3 has list subheaders but no subheader carrying a group avatar, a real/planned total pair and an expand control.

**Anatomy.**

```
⌃ (◉) Logement                                   848 €
 expand_more (Plan only), 24dp avatar, titleSmall    the total, last
```

**Variants.**

| Variant      | Trailing                                                            | Where                                           |
| ------------ | ------------------------------------------------------------------- | ----------------------------------------------- |
| Plan         | planned total for the month shown, pencil ([Total row](#total-row)) | Plan                                            |
| Progress     | real total ink + _sur_ planned pencil                               | weekly check-in (Plan never shows real amounts) |
| Picker       | none                                                                | line picker sheet                               |
| Subtotal row | real and planned per month                                          | [Year grid](#year-grid)                         |

**Tokens.** Avatar 24dp (`size.avatarChip`, [Avatars](#avatars)), `space.2` to the name. Name `titleSmall`, `onSurface`. Height 48dp; `space.8` above (it starts a section), `space.2` below. No divider, no background.

The progress example reads _780,00 € sur 848 €_: Loyer is paid, Électricité is still _à valider_.

**States.** Collapsed / expanded (Plan): the `expand_more` icon rotates 180° (`spring.spatial.fast`), content height animates (`spring.standard.spatial.default`). In Plan, every expanded group ends with a quiet text button _Ajouter une ligne_ after its last line (leading `add` 18, icon and label in `onSurfaceVariant`, the icon on the line names' edge; spoken _Ajouter une ligne dans Logement_); collapsing hides it with the lines. Each Plan group sits in its own container (`surfaceContainerLow`, `corner.large`), which separates it from the next. One line (Plan): no header at all, the group is a single [Line row](#line-row) with the group's avatar and name and the line's schedule as meta (the line's name first when it differs: _Carburant, tous les mois_), followed by its _Ajouter une ligne_; the header appears from the second line ([plan.md](../screens/plan.md#android-layout-lines)). Empty group: the row stays, with _Aucune ligne dans ce groupe_ and the same button under it, both on the group name's edge. The rule: the button's icon lines up with the text just above it. Hover / pressed / focus: state layer, web focus ring.

**Accessibility.** Heading role, one level below the screen's section headings (h3 on Plan, under its kind bands; h3 in the weekly check-in, under _Cette semaine_). Expandable headers are also buttons whose expanded state is exposed natively (`aria-expanded` on web, the expand/collapse state on Android), so the label doesn't repeat it: _Logement, 2 lignes, 848 euros prévus._

**Don't.** Fill the header with the group color. Use caps or tracking.

---

## Total row

**Purpose.** A total and what it sums, so the eye tells one from the other at a glance (_Phase 7, wave 7g_, [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), X1 and X2). One component per app: Plan's group headers, the month close's kinds and _Hors plan_, the year grid's groups.

**Anatomy.** Label `titleSmall`, `onSurface`; amount `amount.body` at weight 600, ink or pencil as the rows it sums, on their amount column. The amount is always the last thing in the row: an `expand_more` goes before the icon, a menu before the amount (on the web with a mouse, on hover, focus and while open; on touch, always) or on a long press (Android). A band's subtotal in Plan stays one level above (`titleMedium`, `amount.title`).

**Accessibility.** The heading's button covers the row and reads one sentence; the menu is the next stop.

**Don't.** Put a control after an amount. Use a colour to make a total stand out.

---

## Avatars

**Purpose.** The 40dp mark at the start of every row: which group, pot, account, or kind of operation this is.

**Why custom.** M3 has no avatar component; Pocket's avatars carry the group palette (on its strong `fill`), the pocket shape, and the planned (dashed) state.

**Anatomy and variants.**

```
 Group / line     Pot              Account          Unplanned          Transfer / adjustment
   ╭───╮         ┌─────┐            ╭───╮             ╭┄┄┄╮               ╭───╮
   │ ◎ │         │  ◎  │            │ ◎ │             ┊ ⋯ ┊               │ ⇄ │
   ╰───╯          ╰───╯             ╰───╯             ╰┄┄┄╯               ╰───╯
  circle         pocket shape      circle           dashed circle      circle
```

(`◎` stands for the icon; real icons are Material Symbols Rounded.)

| Variant       | Shape                                                           | Container                               | Icon                                                                                                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Group / line  | circle (`corner.full`)                                          | group `fill`                            | the group's icon (lines have no icon of their own), group `onFill`; an operation with a name and its own emoji on a line shows that emoji instead (Fluent image sized like the icon)                                                                        |
| Pot           | the brand pocket proportion of the pocket shape (`pocketPath`)  | the pot's group `fill`                  | pot icon, group `onFill`. Pots only, provisions included where they appear as pots (Comptes, pot picker); a provision's monthly savings line on Home is an [Upcoming row](#upcoming-row) with the group circle (Mimosa, `savings`), like any bill-like line |
| Account       | circle                                                          | `secondaryContainer`                    | account type icon (`account_balance`, `savings`, `restaurant`, `payments`, `request_quote`), `onSecondaryContainer`                                                                                                                                         |
| Unplanned     | circle, 1.5dp dashed `pocket.pencilLine` border (dash 4, gap 3) | `surface` (`pocket.unplannedContainer`) | `more_horiz`, `onSurfaceVariant`; for an expense, refund or income with no line that has its own emoji, that emoji instead (Fluent image) (text sized like the icon, decorative). The border stays dashed, so the row still reads as outside the plan       |
| Transfer      | circle                                                          | `surfaceContainerHigh`                  | `swap_horiz`, `onSurfaceVariant`                                                                                                                                                                                                                            |
| Adjustment    | circle                                                          | `surfaceContainerHigh`                  | `tune`, `onSurfaceVariant`                                                                                                                                                                                                                                  |
| Before Pocket | circle                                                          | `surfaceContainerHigh`                  | `history`, `onSurfaceVariant`; only the before-Pocket day-to-day total, which has no line (a before-Pocket entry on a line uses its group avatar)                                                                                                           |

**Sizes.** 40dp with a 24dp icon (rows, `size.avatar`); 32dp with a 20dp icon (dense web lists, year grid first column, `size.avatarDense`); 24dp with an 18dp icon (chips, group headers, `size.avatarChip`). Pot avatars keep the pocket shape at all three sizes.

**States.**

| State                               | Change                                                                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Due (_à valider_)                   | a 1.5dp dashed `pocket.pencilLine` ring, 2dp outside the avatar; the avatar itself is unchanged. On confirm the ring turns solid, then fades (`spring.effects.default`)                                                                                            |
| Selected (in a picker)              | icon swaps to `check` (FILL 1), container unchanged, so the group color stays visible; the same rule for line chips and the account picker                                                                                                                         |
| On a selected row (web list-detail) | an account avatar's `secondaryContainer` would vanish on the row's `secondaryContainer` fill, so its container becomes `surface` and its icon `onSurface` (`onSecondaryContainer` on `surface` vanishes in high contrast). Group and pot avatars keep their colors |
| Archived                            | unchanged; the row's text carries the state                                                                                                                                                                                                                        |
| Pending sync                        | unchanged; the row's meta carries it                                                                                                                                                                                                                               |

Group colors never change with state: an over line keeps its color.

**Platform notes.** The pocket shape is drawn by `pocketPath` from `@pocket/shared` (Android `react-native-svg`, web inline SVG), the brand pocket proportion at every avatar size ([05-shape-elevation.md](../05-shape-elevation.md#drawing-it)). Group `fill` / `onFill` are the strong group colors added with the rebrand ([../02-color.md](../02-color.md#group-colors)); the lighter `container` stays for tinted backgrounds, not avatars.

**Accessibility.** Avatars are decorative: the row's label names the line, pot or account (or the expense's own name; its emoji isn't spoken). Group color is never the only cue: the icon and the name come with it.

**Don't.** Use a pocket shape for a line or an account. Put a letter or emoji in an avatar; the one exception is the emoji the owner picked for a named operation (in its group's avatar when it has a line, in the unplanned avatar when not). Use `primary` or `pocket.brand` as a container.

---

## Transaction row

**Purpose.** One operation in a list: what it was for, how much, and anything unusual about it (automatic, paid with a pot, counts for another month, not yet sent).

**Why custom.** M3 list items have no slot for Pocket's sign rules, meta icons with meaning, the auto-logged highlight or a pending-sync marker, and the row must share its anatomy with [Line row](#line-row).

**Anatomy.**

```
┌──────────────────────────────────────────────┐
│ (◎)  Sorties                        38,00 €  │  primary bodyLarge; amount.body ink
│      Ciné avec Léa                            │  secondary bodyMedium, onSurfaceVariant
└──────────────────────────────────────────────┘  two lines: Compte courant is the default account
│ (◎)  Prêt auto                     216,00 €  │
│      Compte courant, automatique  ϟ          │  meta icon 18dp after the secondary text
```

- **Primary**: the operation's own name if it has one (_Carrefour_, _Pharmacie_), else the line name, else _Hors plan_; with a name, the secondary text starts with the line, or _Hors plan_ (_Courses, Carte titres-restaurant_); _Virement vers Voyage_ for a transfer; _Ajustement de solde_ for an adjustment.
- **Secondary**: the description if any, else the account. With a description, the account moves to a third line only if it isn't the line's default account (none of the example's rows needs one: a Courses expense with a description paid from the Compte courant, not the meal-voucher card, would). A named expense with no line reads _Hors plan_, then its description after a comma when there is one (_Hors plan, pharmacie de garde_); its account takes the third line only when it isn't the default account. A named expense with a line is that line's row, with its name as the secondary text when there is no description (_Santé_ / _Pharmacie_); the emoji isn't shown.
- **Meta icons** (18dp, `onSurfaceVariant`), the one rule for every row in Pocket: each icon sits right after the words it stands for (_Compte courant, automatique_ then `bolt`; _À valider_ then `schedule`), except the tag icon `sell`, which comes before the tag name because it marks the token (`sell` _Anniversaire Léa_). The words are always shown and spoken; the only icon left without its words is the mode at the end of a [Schedule summary](#schedule-summary) that dropped the mode segment to fit (Plan rows). Meanings: `bolt` automatic, `savings` paid with a pot, `event_repeat` counts for another month, `history` before Pocket, `sell` + the first tag, `edit_calendar` added after close, `sync` waiting to be sent, `sync_problem` not sent.
- **Trailing**: the amount, right-aligned, top-aligned with the primary text. On Android the secondary text wraps to a second line before it is cut (audit V4); from 130 % text the amount goes under the primary text, both whole.

**Types and sign rules** (Activity uses the `spending` sign mode from [Money](#money)).

| Type                     | Avatar                                                      | Primary                                                       | Trailing                                                                                              |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Expense on a line        | group                                                       | line name                                                     | `38,00 €`, ink, unsigned                                                                              |
| Expense hors plan        | unplanned (dashed)                                          | _Hors plan_                                                   | `7,40 €`, ink, unsigned                                                                               |
| Named expense hors plan  | unplanned (dashed), holding its emoji if it has one         | its name (_Pharmacie_), secondary _Hors plan_                 | `7,40 €`, ink, unsigned                                                                               |
| Income                   | group (income line)                                         | _Salaire_                                                     | `+2 400,00 €`, ink                                                                                    |
| Refund                   | group                                                       | line name, secondary starts with _Remboursement_              | `+12,00 €`, ink                                                                                       |
| Transfer                 | transfer                                                    | _Virement vers Voyage_, secondary _Compte courant → Livret A_ | `200,00 €`, `onSurfaceVariant`, unsigned (not spending)                                               |
| Adjustment               | adjustment                                                  | _Ajustement de solde_, secondary the account                  | `−12,40 €` or `+5,00 €`, always signed                                                                |
| Before Pocket            | group (before Pocket for the day-to-day total with no line) | line name, meta _Avant Pocket_ + `history`                    | ink, unsigned; listed under the _Avant Pocket_ header, a day-level header ([Day header](#day-header)) |
| Paid with a pot          | group                                                       | line name, meta _Payée avec la poche Voyage_ + `savings`      | `180,00 €`, ink, unsigned                                                                             |
| Counts for another month | group                                                       | line name, meta _Compte pour décembre_ + `event_repeat`       | unchanged                                                                                             |
| Auto-logged              | group                                                       | line name, meta _automatique_ + `bolt`                        | unchanged                                                                                             |

In account history (account detail), the same rows use the `ledger` sign mode: everything signed.

**States.**

| State                                 | Change                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Just logged automatically             | `pocket.highlight` background behind the whole row, held 2s, then fades (`spring.effects.slow`). Only the first time the row is seen on that device, in any list that shows it (Activity, the line detail, the weekly check-in), never on Home (its one highlight belongs to the hero). Text stays `pocket.onHighlight` while highlighted |
| Waiting to be sent (Android, offline) | meta _Pas encore envoyée_ + `sync` in `onSurfaceVariant`; amount unchanged                                                                                                                                                                                                                                                                |
| Not sent after retries                | meta _Pas envoyée_ + `sync_problem`, icon in `error`; _Réessayer_ in the detail                                                                                                                                                                                                                                                           |
| Search match                          | matched text gets `pocket.highlight` behind it, `pocket.onHighlight`, weight +100 (several per screen allowed in search)                                                                                                                                                                                                                  |
| Pressed / hovered / focused           | state layer over the row; web focus ring inset, `corner.small` ([10-accessibility.md](../10-accessibility.md#keyboard-web))                                                                                                                                                                                                               |
| Selected (web list-detail)            | `secondaryContainer` background                                                                                                                                                                                                                                                                                                           |
| Deleting                              | the row fades, then its height collapses, 150ms in all ([Delete with undo](../06-motion-haptics.md#other-changes)); undo reverses it                                                                                                                                                                                                      |

**Swipe to delete (Android).** End-to-start only. The row follows the finger over a `surfaceContainerHighest` background (the full row, no corner) showing `delete` (24dp, `onSurfaceVariant`) at the trailing edge. Threshold: 40% of the row width. Crossing it: the icon scales 1 → 1.2 (`spring.spatial.fast`), `GESTURE_THRESHOLD_ACTIVATE`; going back under: `GESTURE_THRESHOLD_DEACTIVATE`. Releasing past it deletes immediately, no dialog; snackbar _Dépense supprimée_ with _Annuler_. The background is neutral: no red behind a swipe ([02-color.md](../02-color.md#rules-of-thumb)). Built with `react-native-gesture-handler`'s swipeable. No swipe start-to-end, no swipe on web (web deletes from the detail pane).

**Tokens.** Same metrics as [Line row](#line-row): `space.4` horizontal, `space.3` vertical, avatar 40dp, min 72dp (two lines) or 88dp (three). No dividers within a day.

**Accessibility.** One focus stop: line, amount, description, account, date, then any meta in words. Examples:

- _Sorties, 38 euros, Ciné avec Léa, compte courant, hier._
- _Prêt auto, 216 euros, compte courant, aujourd’hui, enregistrée automatiquement._
- _Salaire, plus 2400 euros, compte courant, samedi 5 décembre._
- _Virement vers Voyage, 200 euros, du compte courant vers le Livret A, samedi 5 décembre._
- _Hors plan, 180 euros, Billets de train, compte courant, payée avec la poche Voyage, mardi 1er décembre._
- _Pharmacie, 7 euros 40, hors plan, hier._ (a named expense with no line: its name, the amount, then _hors plan_; the emoji isn't spoken)

Custom action _Supprimer_ on every row, so delete never depends on the swipe.

**Don't.** Color income green or adjustments red. Show the account on every row when it's the default. Put a divider between rows of the same day.

---

## Day header

**Purpose.** Separates days in Activity and account history and gives the day's spending total.

**Why custom.** It's a sticky subheader with a computed total and French relative dates; M3 subheaders don't stick or carry a trailing amount.

**Anatomy.**

```
Aujourd’hui                                 228,90 €
Hier                                         95,40 €
Mardi 8 décembre                             64,00 €
Samedi 5 décembre                           780,00 €   ← at 360dp the income goes on a second line
                                    2 580,00 € entrés       (one line when it fits, e.g. web)
Avant Pocket                                 [total]      ← first month only: a day-level header
```

**Content.**

- Label: _Aujourd’hui_, _Hier_, then weekday + day + month (_Mardi 8 décembre_), with the year when it isn't the current one. There is no _Avant-hier_.
- Total: the day's spending, expenses − refunds on any line, **bills included** (they really left that day), excluding transfers, adjustments, income and pot-paid expenses. This differs on purpose from _spent_ in the hero, where bills count in _committed_ ([02-concepts.md](../../spec/02-concepts.md#left-to-spend-this-month-one-pool)). A day with income adds it after the total, _2 580,00 € entrés_; when the label, the total and the income don't fit one line, the income moves to a second line, right-aligned, and the header grows to 56dp. On the web a middle dot separates the two figures, _780,00 € · 2 580,00 € entrés_, so they never read as one (Phase 7, G-21); when the income wraps to its own line the dot goes, it never ends a line. A day with only income shows _… entrés_ alone. A day with only transfers or adjustments, or nothing, shows no total.
- _Avant Pocket_ (first month only): a day-level header, same style, height, heading level and total rule as a day header, with the label _Avant Pocket_ in place of a date, at the bottom of the month; the before-Pocket entries sit under it.
- Month headers when search spans several months (_Décembre_, _Novembre_), one level above day headers: `titleMedium`, `onSurface`, 48dp, sticky like day headers.

**Tokens.** Label `titleSmall`, `onSurface`. Total `amount.small`, ink. Height 40dp (`size.dayHeader`), 56dp when the income wraps; `space.6` above (it separates days), `space.1` below. Background `surface`; when pinned, `surfaceContainer` (M3 scroll behavior, [04-layout.md](../04-layout.md#layers)). No highlighter on _Aujourd’hui_: the word is the marker, and Activity is where auto-logged rows and search matches use the highlight.

**Behavior.** Sticky at the top of the list while its day scrolls; the next header pushes it up. Not tappable.

**Accessibility.** Heading role (level 3, _Avant Pocket_ included; month headers level 2), read as _Aujourd’hui, 228 euros 90 dépensés._ / _Samedi 5 décembre, 780 euros dépensés, 2580 euros entrés._ Headings let TalkBack users jump day by day.

**Don't.** Add a date to _Aujourd’hui_. Show a running balance.

---

## Upcoming row

**Purpose.** A bill, income or savings line still due this month: when, how much, and whether it will log itself or needs a tap.

**Why custom.** It combines a planned (pencil) amount, a pending (dashed) state, a status icon and an inline action that turns pencil into ink; no M3 list item expresses that transition.

**Anatomy.**

```
┊◎┊  Électricité                       68 €     ← dashed ring: à valider; pencil amount
     À valider ◷, aujourd’hui        Valider    ← schedule icon after its words; text button
(◎)  Téléphone                     15,99 €
     Le 12, automatique ϟ                       ← ϟ = bolt icon after its word (row 72dp)
┊◎┊  Provision assurance auto      29,17 €
     Le 28, à valider                Valider      under the amount, on the meta line (row 72dp)
```

**Variants.**

| Variant                        | Avatar                 | Meta                                                                 | Trailing                              |
| ------------------------------ | ---------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| Automatic                      | group, plain           | relative date (_Demain_, _Le 12_), then _automatique_ and `bolt`     | pencil amount                         |
| À valider, not yet due         | group with dashed ring | _Le 28, à valider_                                                   | pencil amount + text button _Valider_ |
| À valider, due today           | group with dashed ring | _À valider_ + `schedule`, _aujourd’hui_                              | pencil amount + _Valider_             |
| Due date passed, still waiting | group with dashed ring | _Prévu le 10, à valider_ (Électricité, if still waiting on the 11th) | pencil amount + _Valider_             |

A passed due date isn't late in Pocket's voice: no warning icon, no color. The item keeps counting at its planned amount in _Reste à dépenser_ until confirmed (spec: [Lines on their day](../../spec/02-concepts.md#lines-on-their-day)). Rows are ordered: waiting items with a passed or current date first, then by due day.

**Tokens.** Name `bodyLarge`; meta `bodyMedium`, `onSurfaceVariant`; amount `amount.body` pencil (`hideZero` cents). Dashed ring per [Avatars](#avatars). _Valider_ is an M3 text button (`primary`, 40dp tall, 48dp target), right-aligned under the amount, at the meta line's height (its 40dp pill and 48dp target reaching past it), so a row with it is as tall as the others, 72dp (audit M2). From 130 % text it takes its own line under them. Row padding as [Line row](#line-row).

**Behavior.**

- _Valider_ opens the confirm sheet: [Amount entry](#amount-entry) prefilled with the planned amount in pencil, the [Keypad](#keypad), the line's default account and today's date; its button is _Valider_. Saving: `CONFIRM`, the ring turns solid, the amount's slant goes from −10 to 0 (web, variable font) or cross-fades (Android), pencil becomes ink, then the row collapses out of the list ([Pencil → ink](../06-motion-haptics.md#other-changes)) and the hero settles. Snackbar _Électricité validée : 71,20 €_ with _Annuler_.
- Row tap: the line editor (Plan).
- Automatic items leave the list on their day when they log themselves; if Home is open at that moment, the row collapses and the hero settles.

**Accessibility.** _Électricité, 68 euros prévus, à valider aujourd’hui._ _Téléphone, 15 euros 99 prévus, le 12 décembre, automatique._ _Provision assurance auto, 29 euros 17 prévus, le 28 décembre, à valider._ _Valider_ is a separate focus stop (web) and a custom action (TalkBack), named _Valider Électricité_ (label first, then the line), never only reachable through the row.

**Don't.** Show a confirmed item here. Use the highlighter for "due today". Turn a passed date red.

---

## Keypad

**Purpose.** The numeric keypad on Add: the fastest path from "I paid" to "saved".

**Why custom.** The system keyboard animates in, changes with the phone and the language, hides the comma on some layouts and has small keys; Pocket needs a fixed French layout with 64dp keys, a save key in thumb reach and keys that press down onto a base ([01-direction.md](../01-direction.md#design-decisions-log), D8, D29).

**Anatomy (360dp phone).**

```
╭────────────────────────────────────────────╮  panel: surfaceContainerLow,
│                                            │  top corners corner.extraLarge
│   [ 1 ]     [ 2 ]     [ 3 ]     [ ⌫ ]      │  white keys, corner.large (16dp),
│   ▔▔▔▔▔     ▔▔▔▔▔     ▔▔▔▔▔     ╭─────╮    │  each on its 3dp base
│   [ 4 ]     [ 5 ]     [ 6 ]     │     │    │
│                                 │  ✓  │    │  save key spans three rows, Encre
│   [ 7 ]     [ 8 ]     [ 9 ]     │     │    │
│                                 │     │    │
│   [ , ]     [ 0 ]     [ 00 ]    ╰─────╯    │
│                                            │
╰────────────────────────────────────────────╯
```

Four columns, four rows. Digits 1 to 9 in phone order (1 at the top left), then comma, 0 and _00_. Backspace top right; save key below it, spanning rows 2 to 4, in the bottom-right thumb zone ([04-layout.md](../04-layout.md#android-compact-window)).

**Sizes.**

- Panel padding `space.4`, gaps `space.2` between keys.
- Columns share the width equally: (360 − 32 − 24) ÷ 4 = 76dp on a 360dp phone, 66dp on a 320dp phone.
- Rows: 64dp minimum (`size.keypadKeyMinHeight`), growing to 72dp (`size.keypadKeyHeight`) when the window is at least 800dp tall. Each key's 3dp base (`size.pressDepth`) sits inside the `space.2` gap under it, so the grid doesn't grow. Total height on a 360 × 800 phone: 4 × 72 + 3 × 8 + 2 × 16 = 344dp plus the bottom inset.
- Each key fills its cell, which is its touch target. No gaps in the touch area: a press between keys goes to the nearest key.

**Key colors.**

| Key                 | Key (`pressLook` variant) | Container      | Content                                       | Base                      |
| ------------------- | ------------------------- | -------------- | --------------------------------------------- | ------------------------- |
| Digits, comma, _00_ | `key`                     | `pocket.field` | `onSurface`, `amount.key` (28/32, `ROND 100`) | `pocket.pressBaseKey`     |
| Backspace           | `key`                     | `pocket.field` | `backspace` 24dp, `onSurfaceVariant`          | `pocket.pressBaseKey`     |
| Save                | `keySave`                 | `primary`      | `check` 24dp, `onPrimary`                     | `pocket.pressBasePrimary` |
| Save, while saving  | `keySave`                 | `primary`      | `check` with FILL 1, key held down            | `pocket.pressBasePrimary` |

**Shape and press.** Every key is a `corner.large` (16dp) rounded square or rectangle filling its cell; the save key too. Keys never morph. On press a key moves down 3dp onto its base and springs back on release with `spring.standard.spatial.fast` (no overshoot), the [Press base](pocket-controls.md#press-base) behaviour, plus a 10% state layer of the key's content color (`onSurface` on digits, `onSurfaceVariant` on backspace, `onPrimary` on save). Reduced motion: the pressed position shows at once, no travel ([06-motion-haptics.md](../06-motion-haptics.md#reduced-motion)).

**Input rules.**

- The amount builds left to right in integer cents: euros, then the comma, then at most **2 decimals**.
- A first key of _0_ or _00_ does nothing (`REJECT`); _0_ then a digit replaces the 0. The comma as first key gives `0,`.
- A second comma, a third decimal, or a digit that would exceed **99 999,99 €** is refused: `REJECT`, nothing changes, and the first time in a session for the maximum, the helper _Montant maximum : 99 999,99 €_ shows under the amount for 3 seconds.
- _00_ appends as many zeros as still fit (after `12,5` it adds one).
- Backspace removes the last character (a trailing comma counts). **Long-press backspace** (system long-press timeout) clears the whole amount: `LONG_PRESS`, all digits leave upward together.
- Save with no amount: `REJECT`, the key doesn't move (no shake on error, [principles](../06-motion-haptics.md#principles)), and [Amount entry](#amount-entry) shows _Indique un montant_. Amount zero: _Le montant doit être supérieur à 0_. The save key is never shown disabled: a stable target is faster than a greyed one, and the error explains itself.

**Haptics.** Digits, comma, _00_, backspace: `KEYBOARD_TAP`. Long-press clear: `LONG_PRESS`. Save: `CONFIRM`. Refused key or empty save: `REJECT`. Haptics fire on press (feedback), input is committed on release, and a press cancelled by sliding off the key does nothing ([10-accessibility.md](../10-accessibility.md#touch-and-pointer)).

**Save motion.** The key presses down and its icon fills, then the Add screen collapses back into the [Add button](pocket-controls.md#add-button) (container transform, `spring.spatial.slow`) and Home's number settles.

**Variants.**

| Variant                      | Difference                                                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Add                          | as above                                                                                                                                                                                                           |
| _Valider_ sheet              | the save key's content description is _Valider_; same icon                                                                                                                                                         |
| Balance correction (Android) | same layout; the save key's content description is _Corriger le solde_. An overdrawn balance is entered with the _Solde négatif_ switch above the keypad; a loan's _reste à payer_ is entered as a positive amount |
| Edit                         | save content description _Enregistrer les modifications_                                                                                                                                                           |

**Platform notes.** Android: keys are `PressBase` (`variant: "key"` / `"keySave"`) inside a fixed panel; Reanimated drives the 3dp travel. The system keyboard never opens with it; when a text field (description, tag, an expense's name) takes focus, the panel slides down and comes back when the keyboard closes. Web compact on a touch device (`pointer: coarse`): the same keypad. Web with a physical keyboard: no keypad; the amount is a real input ([Amount entry](#amount-entry)).

**Accessibility.** Keys are buttons labelled _1_ to _9_, _0_, _Virgule_, _Double zéro_, _Effacer_ (custom action _Tout effacer_ for the long-press), _Enregistrer_. Focus order: digits row by row, then backspace and save. Keys are at least 64dp tall. The panel isn't a live region; [Amount entry](#amount-entry) announces the value.

**Do.** Keep the layout identical everywhere the keypad appears. Keep the comma: French amounts need it.

**Don't.** Add a currency or operator key. Animate keys other than the one pressed. Disable the save key. Round the keys into circles or morph them on press.

---

## Amount entry

**Purpose.** The large amount above the keypad, showing what's typed, live, in French format.

**Why custom.** A cursorless, centered, oversized display fed by Pocket's keypad, with pencil prefill and digit-level motion; an M3 text field has a caret, a label and a box.

**Anatomy.**

```
                 42,50 €                    ← amount.entry, centered, ink
            Indique un montant              ← only in error: bodyMedium, error, with error icon 18dp
```

**Rendering rules.**

- Format live with French grouping: `1 250,5 €` while typing, normalized to `1 250,50 €` on save. The typed value is shown as typed: no trailing zeros are invented while typing.
- Empty: `0 €` in pencil (slanted, `pocket.pencil`).
- Prefilled planned amount (a due line chosen in the [Line picker](#line-picker), an income line, the _Valider_ sheet): the planned amount in pencil (`68 €`). The first key **replaces** it; backspace clears it to empty; save with no key pressed confirms the planned amount.
- Typed: ink, upright. `€` in `onSurfaceVariant`, same size.
- Never red: in an error the message is red, the digits stay ink ([02-color.md](../02-color.md#rules-of-thumb)).

**Tokens.** `amount.entry` (56/60, wght 600, `wdth 110`, `ROND 100`), `PocketHero-SemiBold` on Android. Shrink-to-fit in 2sp steps down to 40sp if `99 999,99 €` doesn't fit the width. Space: `space.8` above and below inside its area; error `space.2` under the figure.

**States.** Empty, prefilled (pencil), typing, error (_Indique un montant_, _Le montant doit être supérieur à 0_), maximum reached (helper in `onSurfaceVariant`), disabled (web offline: `onSurface` 38%).

**Motion.** A new digit enters from 8dp below with a fade (`spring.spatial.fast`); backspace sends the last digit upward. Grouping changes (`1 250`) shift digits with `spring.standard.spatial.fast`, no overshoot on the comma. Reduced motion: digits appear and disappear without movement.

**Behavior.** Long-press pastes a copied amount (Android clipboard), parsed in French or dot-decimal format; an unparseable paste does nothing with `REJECT`. On web (medium and up) it is a real `<input inputmode="decimal">` centered in the same style with a visible caret, focused on open, accepting `,` and `.` as the decimal separator, formatting on input.

**Accessibility.** Focusable text with the label _Montant : 42 euros 50_ (empty: _Montant : aucun_; prefilled: _Montant : 68 euros prévus_). Polite live region: after typing pauses for 600ms, the full amount is announced once. Errors are an assertive announcement. Web: `aria-describedby` points at the error.

**Don't.** Show a caret on Android. Show a currency picker. Pad `42,5` to `42,50` while the user is still typing.

---

## Line picker

**Purpose.** Pick the line for an operation: on Add, as rows of _C’était quoi ?_ mixed with remembered names; everywhere, the sheet _Toutes les lignes_.

**On Add (quick add, 10 December).** Add no longer shows line chips. Screen 2 lists the mode's lines and the names used before, ranked together by use ([patterns § What was it](../patterns.md#what-was-it-names-and-lines)); each line row shows its group avatar and what's left on it, and a tap saves. Due bills are not suggested but the search finds them. Transfer mode keeps one chip, for the destination pot's open savings line, pre-selected ([add.md](../screens/add.md#virement)).

| Mode                      | Lines offered                                        |
| ------------------------- | ---------------------------------------------------- |
| Dépense                   | spending lines; bill lines that are due, by search   |
| Dépense + _Remboursement_ | spending lines                                       |
| Revenu                    | income lines, due first                              |
| Virement                  | the destination pot's open savings line, as one chip |

Never: archived lines, lines not active this month, lines of another mode.

**The sheet (_Toutes les lignes_).** Opened from _Toutes les lignes_ and _Ligne…_ on Add's screen 2, and from move money. M3 modal bottom sheet titled _Toutes les lignes_, opened at half height, draggable to full:

```
Toutes les lignes
[ ⌕ Rechercher une ligne             ]     search field, the 52dp Pocket pill
┊⋯┊ Hors plan
(◉) Logement                                Group header, picker variant; plan order
    (◎) Électricité              sur 68 €   due bill (expense mode offers due bills)
(◉) Courses
    (◎) Courses                 sur 155 €
(◉) Transport
    (◎) Carburant                sur 80 €
(◉) Sorties
    (◎) Sorties                  sur 60 €
(◉) Santé
    (◎) Coiffeur                 sur 25 €
(◉) Animaux
    (◎) Animaux                  sur 40 €
(◉) Cadeaux
    (◎) Cadeaux                 sur 150 €
```

The search field is always there, whatever the number of lines: the Pocket search field ([Text field family](pocket-controls.md#text-field-family): a 52dp pill, `pocket.field`, 1.5dp `pocket.fieldBorder`), `space.4` side margins, placeholder _Rechercher une ligne_. Lines are grouped under [Group headers](#group-header) in plan order, each row showing its planned amount for the month in pencil. Typing filters across groups, matches highlighted. Selecting closes the sheet and puts that line's chip in place of the fifth chip, selected, so the choice is visible. Empty search: _Aucune ligne pour « pharmacie »_. Web: the same list in a popover combobox anchored to _Autre ligne…_.

**Accessibility.** The chips form a single-select group labelled _Ligne_. Chip labels include state and plan: _Courses, sélectionnée_; _Électricité, à valider aujourd’hui, 68 euros prévus_. The caption is read after the group. In the sheet, search results count is announced (_3 lignes_).

**Don't.** Scroll chips horizontally (hidden chips are slow chips). Reorder chips while the screen is open. Pre-select a line the user didn't choose, except the transfer case above.

---

## Entry options

**Purpose.** Everything about an operation besides amount and line, pre-filled so it's rarely touched: account, date, description, tags, plus pot payment, refund and _compte pour_. Also covers how the type switch relates to them.

**Why custom.** It's a composition rule (one compact row, nothing set silently, a sheet for the rest) rather than a single component; the parts are Pocket controls (segmented buttons, chips, switches, fields: [pocket-controls.md](pocket-controls.md), D28), with a native sheet for the rest.

**Anatomy (Android).**

```
Type switch, top of the screen (Pocket segmented buttons):
┌──────────┬────────┬──────────┐
│✓ Dépense │ Revenu │ Virement │
└──────────┴────────┴──────────┘

Options row, at the bottom of Add's screen 2 (Pocket chips; wraps to a second row at large font, never cut):
[⊟ Titres-resto] [◷ Aujourd’hui] [≡ Note] [⌗]                ← Note (the description) and Étiquettes
[↶ Remboursement] [⌓ Poche Voyage] [⟲ Compte pour déc.]       icon-only until set; set extras after them;
                                                               Remboursement is a toggle chip (Dépense only)
```

**The type switch.** Pocket segmented buttons with three segments: _Dépense_, _Revenu_, _Virement_ ([pocket-controls.md](pocket-controls.md#segmented-buttons)). _Remboursement_ is not a fourth segment: four labels don't fit a 328dp row at `labelLarge` without truncating _Remboursement_, and a refund is an expense in reverse on the same line, so it is a switch inside the expense's options. Switching mode keeps the amount and clears the line.

**The row.**

| Chip        | Icon                     | Default                                                      | Opens                                                                                                                                  |
| ----------- | ------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Compte      | `account_balance_wallet` | the selected line's default account, else the global default | account picker: bottom sheet (Android, web compact) or popover listbox (medium+), [Account row](#account-row) picker variant           |
| Date        | `calendar_today`         | _Aujourd’hui_                                                | quick choices _Aujourd’hui_, _Hier_, _Autre date…_ (sheet on Android/compact, popover medium+); _Autre date…_ opens the M3 date picker |
| Description | `notes`                  | empty; icon-only chip, content description _Description_     | the _Plus d’options_ sheet, description field focused                                                                                  |
| Étiquettes  | `sell`                   | none; icon-only chip, content description _Étiquettes_       | the _Plus d’options_ sheet, tags field focused                                                                                         |

Chip labels show the value once set: the account's short name, _Hier_ or _8 déc._, the description's first words (one line, ellipsis), the first tag and a count (_Anniv. +1_). Unset _Description_ and _Étiquettes_ chips are icon-only (32dp square, the label as content description) to keep the row short; they gain their label once set. The row is one horizontally scrolling row of Pocket chips ([pocket-controls.md](pocket-controls.md#chips); a horizontal `ScrollView` on Android), like Activity's filter chips: a labelled chip in `labelLarge` measures about 128dp (_Compte courant_ about 162dp), so even the four always-there chips don't fit 328dp at 360dp. It opens scrolled to the start; a chip cut by the edge shows there's more. Chip padding: start `space.2` with leading content, else `space.4`; end `space.4`, or `space.2` with a trailing icon.

**Nothing set silently.** Any option that differs from its default and isn't one of the four always-there chips appears as an extra chip in the row: _Compte pour décembre_ (`event_repeat`), _Remboursement_ (`undo`), _Poche Voyage_ (pocket glyph or `savings`). Set extras sit right after _Date_, before the icon-only chips, so a set option is never the one scrolled furthest away.

**The _Plus d’options_ sheet** (M3 modal bottom sheet; the keypad panel slides away while the keyboard is up):

| Field                 | Kind                                                                           | Shown                                         |
| --------------------- | ------------------------------------------------------------------------------ | --------------------------------------------- |
| Description           | text field, placeholder _Ajouter une description_                              | always                                        |
| Étiquettes            | input chips + text field, recent tags as suggestion chips, type to create      | always                                        |
| _Payé avec la poche…_ | switch, then a pot select listing [Pot tiles](#pot-tile) in their compact form | expense mode, at least one pot exists         |
| _Remboursement_       | switch                                                                         | expense mode                                  |
| _Compte pour_         | month select                                                                   | always in the sheet; in the row only when set |

With a pot chosen and the pot short of the amount, an information line (not an error, `bodyMedium`, `onSurfaceVariant`, `info` icon) appears above the row: _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._ (a 150 € expense paid with the provision)

_Compte pour_ is set automatically when the operation is on a dated line and falls within 7 days before that line's due date in the next budget month (salary paid on Friday 4 December counts for décembre). It then appears as a chip, and the chip's appearance is the only notice; it doesn't ask.

**Web.** Medium and up: labelled rows (_Compte_, _Date_, _Description_, _Étiquettes_, _Plus d’options_ disclosure) instead of chips, as in [add.md](../screens/add.md#web-layout). Same defaults and rules.

**Tokens.** Chips per [pocket-controls.md](pocket-controls.md#chips) (`size.chip`); row `space.2` gaps, `space.4` page margin, `space.3` above the keypad panel. Information line `bodyMedium`.

**Accessibility.** Each chip's label is field + value: _Compte : carte titres-restaurant_, _Date : aujourd’hui_, _Compte pour décembre_; an unset icon-only chip is announced by its label alone (_Description_, _Étiquettes_). A change caused by selecting a line (account switched) is announced politely: _Compte : carte titres-restaurant_.

**Don't.** Ask for a date, account or description before saving. Hide an option that is set. Use a dropdown for the type.

---

## Pot tile

**Purpose.** A savings pot as an object: what's in it, the target, whether the plan gets there, and money owed back.

**Why custom.** Pots are the one place Pocket uses a card (they're objects you act on as a whole), and the card is itself a pocket, holding the pocket-shaped avatar, target progress and a pending part; an M3 card has none of that structure.

**Anatomy.**

```
╭────────────────────────────────────────────────╮  a white pocket card (pocket.object),
│ ⌓  Voyage                           1 800,00 € │  topRadius 16dp, shallow bottom arc
│    Livret A                                     │
│    ███████████████▒▒░░░░░░░░░░░░░░░░            │  ▒ = owed back (dashed segment)
│    1 800,00 € sur 3 000 € (objectif juin)       │
│    200 € par mois, à ce rythme 2 820 € en juin  │  pencil
│    ◌ 180 € à reprendre                          │  pending icon; plain text, no chevron
 ╲                                              ╱
   ╲__________________________________________╱
```

**Parts.** Pocket avatar 40dp on the group `fill` ([Avatars](#avatars)); name `titleMedium`; account `bodySmall`, `onSurfaceVariant`; balance `amount.title`, ink; target bar (the [Line progress](#line-progress) geometry, group accent fill, no plan mark: the end of the track is the target); target line `bodyMedium`; projection line `bodyMedium` in pencil color with pencil amounts; pending line with `pending` icon, plain text (no chevron: rows and tiles never get one). Text lines may wrap to two lines and the tile grows; money is never ellipsized.

**Variants.**

| Variant                  | Target line                                        | Projection line                                                                                                                  |
| ------------------------ | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Pot with target and date | _1 800,00 € sur 3 000 € (objectif juin)_           | _200 € par mois, à ce rythme 2 820 € en juin_ (the 180 € owed back is taken out first; _… objectif atteint en avril_ when ahead) |
| Pot with target, no date | _1 800,00 € sur 3 000 €_                           | _200 € par mois_                                                                                                                 |
| Pot without target       | none, no bar                                       | _200 € par mois_ if a savings line feeds it                                                                                      |
| Provision (set-aside)    | _116,68 € sur 350 € (objectif juillet)_            | _29,17 € par mois_                                                                                                               |
| Target reached           | _3 000,00 € sur 3 000 € (objectif juin)_, full bar | _Objectif atteint_                                                                                                               |
| Compact (pickers)        | one line: avatar, name, balance; no bar            | none                                                                                                                             |

A pot's target reads _objectif_ on every screen, the provision's included; _prélevé_ is for bills. Its avatar is the pot's own icon on its group fill on Comptes, in setup and in pickers alike (_Phase 7, decided 15 December on the owner's delegation_, audit question 6).

The projection uses the pot's savings line(s) as planned, month by month to the target month (the same computation as [Coming month row](#coming-month-row) projections). It describes, it doesn't judge: no "on track" badge, no warning when behind.

**Owed back (_à reprendre_).** When a pending transfer pot → account exists (an expense paid with the pot), the balance stays what is in the pot at the bank (1 800,00 €), the bar's fill ends at the available part, and the owed part is drawn as a dashed `pocket.pencilLine` segment after it (dashed = pending). The dashed treatment is this bar segment only; the pending line _180 € à reprendre_ is plain text, not a link or a nested button. The transfer is reached through actions, never through the line itself: the tile's TalkBack custom action _Voir le virement à faire_, which opens the [Pending transfer row](#pending-transfer-row) in Comptes; on web the pot detail lists that pending row itself (accounts.md § Pot detail; audit A2), with no separate link.

**States.** Default; pressed / hovered / focused (state layer clipped to the pocket; web focus ring follows the pocket; no press base: a tile opens, it doesn't press down); empty (no pots: [Empty state](#empty-state) _Pas encore de poche_); archived account (its pots disappear with it); loading (skeleton tile).

**Tokens.** Container `pocket.object` (light `surfaceContainerLowest`, dark `surfaceContainer`), drawn with `pocketPath` in the pocket card proportion (`topRadius` 16dp, `depth` about a quarter of the tile's height; [../05-shape-elevation.md](../05-shape-elevation.md#drawing-it)); padding `space.4`, plus the arc's depth under the last line; `space.2` between lines; tiles stacked in one column with `space.3` between them on every width, web Comptes included (no grid of cards). The web list-detail left pane (expanded and up) shows pots nested under their account, as Comptes does on Android ([Account row](#account-row), Nested pots; audit A1), not as tiles. No shadow, no border: the white pocket on the tinted page separates the tile.

**Behavior.** Tap: pot detail (balance in `amount.display`, history, _Payer avec cette poche_). Bar changes use the standard spring.

**Accessibility.** One focus stop: _Poche Voyage, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre._ The pending line is also a custom action _Voir le virement à faire_.

**Don't.** Show a percentage alone. Put two tiles side by side, on any width. Add a judgement (_En bonne voie_, a warning when behind). Celebrate a reached target beyond the words _Objectif atteint_.

---

## Account row

**Purpose.** An account in the Comptes list and in account pickers: name, type, balance, default status.

**Why custom.** Needs the account avatar, the _par défaut_ meta, ink balance rules and the archived treatment consistently across the list, pickers and setup.

**Anatomy.**

```
(◎)  Compte courant                         1 482,35 €
     par défaut
(◎)  Livret A                               6 200,00 €
     Compte épargne, 3 poches
(◎)  Carte titres-restaurant                  143,50 €
```

**Parts.** Account avatar ([Avatars](#avatars)); name `bodyLarge`; meta `bodyMedium`, `onSurfaceVariant`: the account type, plus _par défaut_ for the default account (_Compte courant, par défaut_; no badge: a badge after the name doesn't fit a 360dp row with a long name and the balance) and the pot count for savings accounts; balance `amount.title` in the list variant (the account outweighs its nested pots, _Phase 7, decided 15 December on the owner's delegation_, audit question 12), ink, `negativeOnly` sign (an overdrawn current account shows `−32,10 €`, no color). **The type is left out when it is the name** (_Phase 7, decided 15 December on the owner's delegation_, audit S8): _Compte courant_ named _Compte courant_ reads _par défaut_ alone, _Carte titres-restaurant_ and _Espèces_ named after their type have no meta line. The spoken label keeps the type.

**Variants.** List (two lines, 72dp); picker (56dp at least, padding `space.2` vertical: avatar, name, which wraps ([no drawer cuts its text](system-components.md#bottom-sheets)), balance `amount.body`; no _par défaut_; selected = the avatar's icon becomes `check` (FILL 1), the row itself is not filled, since a `secondaryContainer` row would swallow the `secondaryContainer` avatar), used in the account picker (bottom sheet on Android and web compact, popover listbox on web medium+) and as the items of the exposed dropdowns in forms (line editor _Compte par défaut_, transfer _De_ / _Vers_); setup (the balance as usual, followed by a trailing `edit` icon button, _Modifier le solde de Compte courant_, that opens the balance field in a sheet, as in [setup.md](../screens/setup.md#step-2-accounts)). Loans are not account rows: see [Loan row](#loan-row).

**Nested pots (Comptes, setup step 3).** A savings account's pots are listed right under its row, as parts of it (owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), A1): each pot row indented to the account name's edge, with its pocket avatar on the group fill, its name `bodyLarge` and its balance in `amount.body` ink (one step under the account's `amount.title`), on the same amount column; under the name, smaller (`bodySmall`), the [Pot tile](#pot-tile)'s target bar, target line, projection line (pencil) and _à reprendre_ line, the ones that apply. The list ends with _Non attribué_ (no avatar, ink) when the account holds money outside its pots, so the rows add up to the account's balance. When the pots hold more than the account, the last row is not a negative figure but the sentence _Les poches dépassent le solde de 20 €._ (`bodyMedium`, ink, the excess unsigned, nothing on the amount column; _Phase 7, decided 15 December on the owner's delegation_, audit item 14). No card: the account is the total, the pots are its parts. Spoken: _Poche Voyage, dans Livret A, 1800 euros, …_ (the pot tile's label with the account), then _Non attribué, 203 euros 32._

**States.** Default; selected (picker); selected in the web list-detail pane (`secondaryContainer` row fill; the avatar's container becomes `surface` so it doesn't vanish into the fill, its icon `onSurface`, see [Avatars](#avatars)); archived: hidden from Comptes and reached from _Comptes archivés_ in the overflow menu, where rows are read-only with name and balance `onSurfaceVariant`, meta _Archivé_ and a trailing text button _Désarchiver_ (accessible name _Désarchiver [compte]_); pressed / hovered / focused (state layer, web focus ring).

**Correct the balance.** The entry point is the account detail's first action, _Corriger le solde_ (tonal button), opening a sheet with [Amount entry](#amount-entry) and the field label _Solde affiché par ta banque_. On web the row also has an overflow menu (`more_vert`) with _Corriger le solde_ and _Archiver_. It sits before the balance, never after it (audit X2): on hover or focus with a mouse, always on touch; under 600px, where the balance is under the name, it ends the row. Result: snackbar _Solde corrigé : ajustement de −12,40 €_ with _Annuler_.

**Accessibility.** _Compte courant, compte par défaut, solde 1482 euros 35._ _Livret A, compte épargne, 3 poches, solde 6200 euros._ Archived: _… archivé._ Overflow menu labelled _Plus d’actions pour Compte courant_.

**Don't.** Color a negative balance. Mark more than one account _par défaut_. Fill the selected picker row.

---

## Loan row

**Purpose.** A loan in Comptes: what's left to pay, the monthly payment, when it ends, how far along it is.

**Why custom.** A loan reads differently from an account (remaining is a debt, progress counts payments), and M3 has no row with a progress reading.

**Anatomy.**

```
(◎)  Prêt auto                         Reste à payer
     216 € par mois                        3 240,00 €
     ██████████████████████████████░░░░░░░░░░░░
     Encore 15 paiements, jusqu’en mars 2028
```

**Parts.** Account avatar (`request_quote`); name `bodyLarge`; meta `bodyMedium`: monthly payment in pencil (_216 € par mois_; the end month is the count line's since A4, _Phase 7, decided 15 December on the owner's delegation_), wrapping to a second line when it doesn't fit next to the amount (the row grows; money is never ellipsized); trailing label _Reste à payer_ (`bodySmall`, `onSurfaceVariant`) above the amount (`amount.body`, ink, unsigned: it's what you owe, not a negative balance); progress bar ([Line progress](#line-progress) geometry, fill = the loan's bill-line group accent); count line `bodySmall`, what's left: _Encore 15 paiements, jusqu’en mars 2028_, the framing of _Reste à payer_ and of the detail's _Restants_ (_Phase 7, decided 15 December on the owner's delegation_, audit A4).

**Progress** counts payments from the bill line's schedule: payments made since its start month ÷ total payments from start to end month. It doesn't need the original loan amount (which Pocket never asks for), and it includes months before Pocket when the line's start month is set in the past. If the start month is unknown, the bar is hidden and only the count line shows (_Encore 15 paiements, jusqu’en mars 2028_): the line starts in the first budget month (where setup starts its lines) or in the budget month Pocket learnt of the loan, its starting date's (_+ Ajouter > Prêt_ after setup can only start its line in the current month, since an earlier start would plan and log payments in the open months before it). A start month set in the past from Plan's line editor is known.

**Variants.** Two loans in the example: _Prêt auto, 216 € par mois, reste à payer 3 240,00 €, encore 15 paiements, jusqu’en mars 2028_; _Prêt étudiant, 95 € par mois, reste à payer 1 235,00 €, encore 13 paiements, jusqu’en décembre 2027_. Instalment purchases are listed with loans but use [Instalment progress](#instalment-progress).

**States.** Default; selected in the web list-detail pane (`secondaryContainer` row fill; the avatar's container and the bar's track become `surface`: the usual track is the fill's own grey; a selected nested pot's track too; Phase 7, G-23); last payment month (the meta reads _216 € par mois, dernier paiement en mars_); paid off (_Remboursé_, full bar; moves to _Comptes archivés_ by itself after the next month close, with no archive button); pressed / focused.

**Accessibility.** _Prêt auto, reste à payer 3240 euros, 216 euros par mois, encore 15 paiements, jusqu’en mars 2028._

**Don't.** Show the remaining as `−3 240,00 €`. Model interest or show a rate.

---

## Pending transfer row

**Purpose.** A _virement à faire_: a move of money Pocket knows about but that still has to be done at the bank. It says where the money goes and why, and settles in one tap: _C’est fait_ when it was made, _Ignorer_ when it won't be.

**Why custom.** It's the clearest instance of "pending" in the app (dashed outline, pencil amount, turning to ink on confirm); no M3 component carries that state.

**Anatomy.**

```
┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  1.5dp dashed pocket.pencilLine,
┊ (⌓) → (⊟)                              180 € ┊  corner.medium; source, arrow, destination;
┊                                              ┊  amount.title, pencil
┊ Poche Voyage vers Compte courant             ┊  the direction, bodyLarge
┊ Pour Billets de train, payé avec la poche ·  ┊  why, then since when: bodySmall,
┊ depuis le 1er déc.                           ┊  onSurfaceVariant
┊                  Ignorer   [ ✓ C’est fait ]  ┊  text button; tonal button
└┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘
```

**Parts.**

1. **Line 1:** the source's avatar (dense, 32dp: the pot's or the account's), `arrow_forward` 18dp in `onSurfaceVariant`, the destination's avatar (dense, 32dp); the amount trailing in `amount.title`, in **pencil** (it hasn't happened).
2. **Line 2, the title:** the direction, `bodyLarge` `onSurface`: _Poche Voyage vers Compte courant_ (pattern _Poche [poche] vers [compte]_) or _Compte courant vers Poche Voyage_ (_[compte] vers Poche [poche]_). It replaces the _Virement à faire_ title every row used to repeat under a heading that already says it.
3. **Line 3, why and since when:** `bodySmall`, `onSurfaceVariant`: the reason for its kind (Variants), then _ · depuis le 1er déc._ (the age, lower case after the dot). Wraps; never truncated.
4. **Line 4, end-aligned:** _Ignorer_, a text button in `onSurfaceVariant`, then _C’est fait_, a **tonal** button with `check` ([Buttons](pocket-controls.md#buttons)).

**Variants (the why line, per kind).**

| Kind            | Created by                            | Title (direction)                  | Why line                                                                                                                             |
| --------------- | ------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `potRepay`      | an expense paid with a pot            | _Poche Voyage vers Compte courant_ | _Pour Billets de train, payé avec la poche_ (_Pour [dépense], payé avec la poche_; `[dépense]` is the expense's row name, `rowName`) |
| `leftoverToPot` | month close, _Mettre dans une poche_  | _Compte courant vers Poche Voyage_ | _Reste de novembre, mis de côté à la clôture_ (_Reste de [mois], mis de côté à la clôture_)                                          |
| `coverFromPot`  | month close, _Couvrir avec une poche_ | _Poche Voyage vers Compte courant_ | _Pour couvrir novembre_ (_Pour couvrir [mois]_)                                                                                      |

The pot tile says the same transfer as _180 € à reprendre_ ([Pot tile](#pot-tile)).

**Section.** In Comptes the rows sit under the heading _Virements à faire_, with the count at the heading's end (`bodySmall`, `onSurfaceVariant`, a plain number: _3_), `space.2` between rows ([../screens/accounts.md](../screens/accounts.md#pending-transfers)).

**Behavior.**

- _C’est fait_: `CONFIRM`, the dashed outline turns solid and the amount goes from pencil to ink (as for a due item), then the row collapses ([Pencil → ink](../06-motion-haptics.md#other-changes)); the transfer is recorded on today's date; snackbar _Virement noté_ with _Annuler_.
- _Ignorer_: the transfer won't be made. It is the pending transfer's existing delete, with its undo ([Pots and pending transfers](../patterns.md#pots-and-pending-transfers)): the row fades and collapses ([Delete with undo](../06-motion-haptics.md#other-changes)), with the delete's own haptic, and a snackbar says what that means for its kind, with _Annuler_ (which restores it exactly):

  | Kind            | Snackbar                                                                                                                |
  | --------------- | ----------------------------------------------------------------------------------------------------------------------- |
  | `potRepay`      | _Virement ignoré. Billets de train compte dans décembre._ (_Virement ignoré. [dépense] compte dans [mois]._)            |
  | `leftoverToPot` | _Virement ignoré. Les 126,40 € restent sur le compte courant._ (_Virement ignoré. Les [montant] restent sur [compte]._) |
  | `coverFromPot`  | _Virement ignoré. La poche Voyage garde ses 150 €._ (_Virement ignoré. La poche [poche] garde ses [montant]._)          |

  Offline, on both apps, it is saved on the device like the delete it is, and _Annuler_ restores the transfer.

- **Swipe (Android only).** A swipe from the end edge towards the start does the same as _Ignorer_. It is Activity's swipe row, with the same threshold and haptics as its delete ([Deleting](../patterns.md#deleting)); behind the row, `surfaceContainerHigh` with `do_not_disturb_on` and _Ignorer_ in `onSurface` at the trailing edge. Neutral, never red. The web has no swipe: the button is there.
- Row tap (outside the buttons) opens the transfer detail, where the date and amount can be changed before confirming (the bank transfer may have been for a different amount).

**Tokens.** Padding `space.3` vertical, `space.4` horizontal; inset `space.4` from the page edges; `space.2` between pending rows. Background: none (the page shows through the dashed outline). Dense avatars 32dp, `space.1` either side of the arrow. `space.1half` between line 1 and the title; the buttons row `space.1half` under line 3.

**Accessibility.** One focus stop for the row, with its label: _Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre._ (pattern in [../09-content.md](../09-content.md#pots-accounts-loans-transfers)). Android: custom actions _C’est fait_ and _Ignorer_, so the swipe is never needed; both buttons are also their own focus stops. Web: the two buttons in the tab order. The avatars and the arrow are decorative.

**Don't.** Use a dashed outline for anything that isn't planned or pending. Confirm automatically. Use red, `error` or a `delete` icon for _Ignorer_: it's a choice, not a failure. Hide _Ignorer_ behind the swipe only.

---

## Month switcher

**Purpose.** Shows which budget month a screen is about, its dates and whether it's current, closed or ahead; moves to the previous or next month.

**Why custom.** Budget months have custom start days, an open/closed state and a post-close note; a top app bar title or a date picker carries none of that. Since D38 it is the header's own content: the header says _when_ ([Top app bars](system-components.md#top-app-bars), [bars spec](../../superpowers/specs/2026-12-09-bars-design.md#anatomy)).

**Anatomy.** Three parts: the **month heading** (a button: the name with the range line under it), the **month strip** that holds it on Activité and Plan, and the **month keys** (the two chevrons; until owner round 2 they were one outlined capsule, and the code and some older text still call them the capsule, `MonthCapsule`).

```
 Accueil
 ┌──────────────────────────────────────────────┐
 │ Décembre                   [‹] [›]   ⚙      │  month heading + keys, 66dp at rest, 56dp scrolled
 │ 5 déc. → 4 janv.                            │
 └──────────────────────────────────────────────┘
 Activité, Plan
 ┌──────────────────────────────────────────────┐
 │ Activité                           🔍  ⋮    │  title row, 56dp, collapses on scroll
 │ Décembre                    [‹] [›]         │  month strip, sticky, 54dp min
 │ 5 déc. → 4 janv.                            │
 └──────────────────────────────────────────────┘
  ✎ Modifié après clôture : −12 €                 ← first line of the content, only when it applies
```

- Month heading: a button that fills its row. The name is `headlineSmall` on Accueil (`titleLarge` once the header compresses), `titleMedium` in the strip, and on web medium+ `headlineLarge` (Accueil's page header) or `titleLarge` (the month row under Activité's and Plan's titles); the year is added when it isn't the current year (_Janvier 2027_). The range line is `bodySmall`, `onSurfaceVariant`, under the name, with the arrow glyph ([03-typography.md](../03-typography.md#dates-and-time)); it ends with the sync segment when there is one ([Sync status](#sync-status)). Both lines are one line with an ellipsis.
- Month strip (Activité, Plan): sticky under the collapsing title row, at least `size.monthStrip` (54dp), `space.4` start, `space.2` end, `space.1half` bottom, `space.2` gap. The heading grows and the keys sit at the end of the row; they wrap under the name only when the name and range don't fit (200% text, long month names).
- Month keys: two separate keys, `chevron_left` and `chevron_right`, each `size.monthCapsuleButtonWidth` × `size.monthCapsuleButtonHeight` (44 × 38dp), `space.1half` (6dp) apart, `corner.medium` (12dp), container `pocket.field` (`pocket.fieldRaised` once content scrolls under the header, whose bar then turns `surfaceContainer`, the same as `pocket.field` in dark), chevron 24dp `onSurface`, each on its own [press base](pocket-controls.md#press-base) `pocket.pressBaseKey` 3dp below (`pressLook` variant `key`, like the keypad's keys). With the base the keys' box is 41dp tall; the 48dp target keeps its hit slop. No border and no divider: each key is its own object (D40). `size.monthCapsule` no longer sizes them; it stays for the back-to-now accessory.

**Month states.** The mark is on the name; the words are in the month list and the spoken label. There is no status dot (D38).

| Month            | Name                                                                                                                                                                     | Spoken (heading button)                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Current          | `onSurface`, with the highlighter swipe under it: `pocket.highlight`, from 44% of the line height to 98%, 3dp overhang each side, skewed −10°, rotated −1.2°, radius 3dp | _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._   |
| Closed           | `onSurface`, then `task_alt` filled, 18dp, `pocket.ink`, `space.1half` after the name                                                                                    | _Octobre, du 5 octobre au 4 novembre, clôturé. Choisir un mois._     |
| Past, not closed | `onSurface`, no mark                                                                                                                                                     | _Novembre, du 5 novembre au 4 décembre. Choisir un mois._            |
| Future           | In pencil: `pocket.pencil`, oblique −10° ([03-typography.md](../03-typography.md))                                                                                       | _Janvier 2027, du 5 janvier au 4 février, à venir. Choisir un mois._ |

The current month's swipe is a state, not an arrival: it doesn't draw in, and it moves with the month change. It is the hand-drawn swipe because the heading's `headlineSmall` and `titleMedium` lines have room for its overhang and tilt; the month list's small rows keep the text-box fill ([../02-color.md](../02-color.md#the-highlighter-where-its-allowed), D21). Closing a month brings `task_alt` in after the name (`spring.spatial.default`): the only celebration month close gets.

**Modifié après clôture.** For a closed month that received operations after closing: `edit_calendar` 18dp + _Modifié après clôture : −12 €_ in `labelSmall`, `onSurfaceVariant`. On Android it is not in the header: it's the first line of the content under it, `space.4` side margins. On web medium+ it sits under the dates in the page header.

**Mois à venir.** A future month gets the same treatment: `labelSmall`, `onSurfaceVariant`, _Mois à venir : seulement le plan._ as the first line of the content (Android) or under the dates (web); no icon. The header itself never shows a _Clôturé_ or _Mois à venir_ line: `task_alt` and the pencil carry the state, the content line carries future.

**Variants.** Accueil: the month heading is the page heading, with the keys in the same row (Android and web compact). Activité and Plan: the month strip under the title row (Android and web compact). Web medium+: Accueil's page header holds the heading in `headlineLarge` (range `bodyMedium`) with the keys at the end of its row, before the actions; on Activité, Plan and Rapports the month row (name `titleLarge`, range, keys) sits under the page title. Static (no keys, no list) inside the month close flow.

**Behavior.**

- Keys: previous / next budget month, shared axis X (content slides 30dp in the direction of time and fades), `SEGMENT_TICK`. Range: the first month after setup to 12 months ahead (Rapports: to the current month).
- Pressed: the key moves down 3dp onto its base under a 10% `onSurface` state layer, and the month changes on release ([Press base](pocket-controls.md#press-base)); Android keeps the month switch's `SEGMENT_TICK` rather than a press-in haptic. Hover (web) 8%. Web focus: the 2px `primary` ring, 2px out, around the key; `Enter` and `Space` press it down like a click.
- Disabled (the first month, 12 months ahead, Rapports' current month): the key goes flat, with no base and no travel, container `onSurface` at 6%, chevron `onSurface` at 38%. The other key keeps its base.
- Swipe on the heading: a horizontal swipe of at least 40dp on the month heading steps the month (right: previous, left: next), with the same slide and `SEGMENT_TICK`. Only the heading takes it.
- No horizontal swipe on the content to change month: it would collide with swipe-to-delete in Activity and with predictive back.
- Heading tap: the month list, a listbox ([Date and time pickers](system-components.md#date-and-time-pickers)): bottom sheet titled _Choisir un mois_ on Android (a Compose modal bottom sheet, built with the bars) and web compact, popover listbox on web medium+; not an M3 menu. Newest first, opened scrolled to the selected month. Each row shows the month name (year when not the current year, pencil for a future month), its dates under it on every row as in the heading, and _Clôturé_, _À venir_ or _En cours_ at the end; the current month's name carries the highlighter as a text-box fill; _Revenir à ce mois-ci_ sits at the top when away from the current month. Months that can't be chosen are shown disabled, not hidden. The same list serves _À partir de_, _Jusqu’à_, _Compte pour_, overrides and pot targets.
- Away from the current month, a way back appears: on Android and web compact, the [back-to-now accessory](system-components.md#back-to-now-accessory) _Revenir à décembre_ above the dock (Accueil, Activité, Plan); on web medium+, the text button _Revenir à décembre_ at the end of the month row. A second tap on Accueil's dock tab, once at the top, also returns ([Back to today](../patterns.md#back-to-today)).

**Accessibility.** The heading is the page's heading on Accueil (`header` role on Android, `<h1>` on web). Keys: _Mois précédent_, _Mois suivant_ (buttons; disabled ones say so). Heading button: as in the states table; closed with a change: _Novembre, du 5 novembre au 4 décembre, clôturé, modifié après clôture : moins 12 euros. Choisir un mois._ The sync segment joins the label (_…, hors ligne. Choisir un mois._). The marks are not the only signal: the spoken label and the month list say _clôturé_, _à venir_ and _en cours_. The swipe always has the keys as its single-tap alternative.

**Don't.** Show calendar dates for a month that starts on the 1st (_Décembre_ alone is enough, dates appear only when they differ from the calendar month). Use color alone for the state. Highlight a month that isn't the current one. Bring back the status dot, or add a swipe under a page title. Join the keys back into one bordered capsule, or keep a disabled key's base.

---

## Sync status

**Purpose.** Tells the owner, only when it matters, that operations are waiting to be sent, being sent, or failed, or that the device is offline (both apps, with Cloud Sync on).

**Why custom.** It's a small state machine shown in different places on each platform (a segment of the header's range line on Android, a sidebar item or rail icon on web); M3 banners are a part.

**States.**

| State                    | Android (range-line segment, after `·`)                                                                                                     | Web                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Online, nothing pending  | nothing                                                                                                                                     | nothing                                                                                                                                                                                                                                                                                                                                             |
| Offline, queue empty     | `cloud_off` _hors ligne_                                                                                                                    | app-level banner _Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard._; expanded: sidebar item _Synchronisation_ with `cloud_off`, accessible name _Synchronisation, pas de connexion_; medium: the rail's status icon, same name; compact: the banner, and _· hors ligne_ in the header's range line |
| Offline, queue not empty | `cloud_off` _hors ligne · 2 en attente_                                                                                                     | as above; the item's accessible name adds the queue, _Synchronisation, pas de connexion, 2 opérations pas encore envoyées_ (no visible count)                                                                                                                                                                                                       |
| Sending (over 300ms)     | `sync` _envoi…_, the icon turning slowly (one turn per second, linear; a progress indicator, the only icon allowed to move)                 | sidebar item and rail icon `sync`, turning the same way, accessible name _Synchronisation…_                                                                                                                                                                                                                                                         |
| Failed after retries     | `sync_problem` _3 non envoyées_ (_1 non envoyée_), icon in `error`; Home banner _3 opérations n’ont pas pu être envoyées._ with _Réessayer_ | sidebar item and rail icon `sync_problem` in `error`, accessible name _Synchronisation, 3 opérations n’ont pas pu être envoyées._ (_Synchronisation, en échec_ when nothing is left to count)                                                                                                                                                       |

Web offline includes the API not answering for more than 10 s. The web item never shows a count: its visible label stays _Synchronisation_. With Cloud Sync off, or once the session is gone, neither app shows it: the data-home screen and the sign-in say what matters. (Before local-first the web had no queue, and offline was its only state.)

**Where.** Android: a segment at the end of the header's range line, after `·`, with a 14dp icon in `onSurfaceVariant` (`error` when failed): Accueil's month heading, Activité's month strip and Comptes' subtitle (_Soldes au 10 déc. · hors ligne_). On a month tab it's on the heading's second line (on a third one when it doesn't fit beside the range), so it never takes an action slot ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md#sync-status-in-the-range-line), D38). Web expanded: a sidebar item _Synchronisation_ (its state's icon, `onSurfaceVariant`, `error` when failed, no count) directly above _App Android_, which sits above _Réglages_ ([04-layout.md](../04-layout.md#sidebar-expanded-web)); web medium: an icon-only status at the bottom of the rail, above _App Android_ (no label: it's a status, not a destination; plain tooltip and accessible name); web compact: the app-level banner, plus _· hors ligne_ in the range line (offline only). All present only while there is something to say.

**Behavior.** Tapping the segment, when operations are queued or failed, opens a sheet titled _Pas encore envoyées_ listing them as [Transaction rows](#transaction-row), with _Réessayer_ when any failed. Offline with nothing queued, or while sending, there is nothing to list and the segment is text. Saving offline shows the snackbar _Enregistrée sur le téléphone. Envoi dès que possible._ Coming back online sends the queue silently; the segment disappears when it's empty. A refetch failure (pull to refresh) is a snackbar, not a sync state: the segment only reflects the queue. Changes cross-fade in place. Reduced motion: `sync` doesn't turn.

**Accessibility.** On Android the segment is part of the heading's spoken label (_…, hors ligne. Choisir un mois._) or of Comptes' subtitle. A polite announcement when the state changes (offline, back online with the queue sent, failure), not while sending, with the strings in [09-content.md](../09-content.md#offline-and-sync): _Pas de connexion_; _Pas de connexion, 2 opérations pas encore envoyées_; _3 opérations n’ont pas pu être envoyées._ Web sidebar item and rail status: the accessible names in the States table.

**Don't.** Show a persistent "online" indicator. Put the status back in the bar as an icon. Treat offline logging on Android as an error. Use red except for the failed icon. Put a count on the web item.

---

## Home banner

**Purpose.** One short, time-bound prompt above the hero on Home: something needs doing (a sync failure, a month to close, the weekly check-in, pending transfers). Which banner wins and its copy are in [../screens/home.md](../screens/home.md#banners).

**Why custom.** Material 3 has no banner component in Compose or Expo UI. It's a quiet list row on a tinted page: a [list row](system-components.md#lists) with a leading icon, two lines of text, a [text button](pocket-controls.md#buttons) and a close button, set on `surfaceContainerLow`.

**Anatomy.**

```
Android (360dp)                                       Web (content width)
╭──────────────────────────────────────╮              ╭──────────────────────────────────────────────────────╮
│ ⌘   Novembre est terminé           ✕ │              │ ⌘   Novembre est terminé  Clôture-le en…  Clôturer  ✕│
│     Clôture-le en 10 secondes.       │              ╰──────────────────────────────────────────────────────╯
│                           Clôturer   │   surfaceContainerLow, corner.large
╰──────────────────────────────────────╯
```

**Parts.** Leading icon 24dp `onSurfaceVariant` (`sync_problem`, `event_available`, `checklist` or `pending`, [../07-iconography.md](../07-iconography.md#states-and-actions)); headline `bodyLarge` `onSurface`, no final period (like the notification title); supporting line `bodyMedium` `onSurfaceVariant` (optional); `close` icon button 40dp, `onSurfaceVariant`, trailing on the headline's first line; the action, a text button in `primary`. The action sits on the same line, before `close`; on Android and under 600px on the web the headline takes two lines at most and the supporting line is left to screen readers (audit M4). On Android a headline that needs more than two lines beside its action isn't cut: the action goes under it, end-aligned, as in an M3 banner, and the headline takes the lines it needs. From 130 % text that is always so, with the supporting line shown.

**Tokens.** Container `surfaceContainerLow`, `corner.large`, padding `space.4` start, `space.2` end, `space.3` top and bottom; margin `space.4` from the screen edges and `space.2` below the header; the hero's `space.10` top spacing is measured from the banner's bottom ([Hero amount](#hero-amount)). Minimum height 72dp (two lines). No highlighter, no group color, no error red: even a sync failure keeps the neutral container and the icon carries the meaning ([../02-color.md](../02-color.md#rules-of-thumb)).

**States.** Shown; pressed (the action button's own states; the row itself isn't a target); dismissed (removed). Only one at a time.

**Motion.** Arrives with Home; when it opens on screen its height grows and pushes the hero down while it fades in; closing (its button or a swipe, which follows the finger) collapses it within 150ms ([Home banner](../06-motion-haptics.md#containers)). Reduced motion: fade only.

**Behavior.** Dismiss with a horizontal swipe or `close`; it stays hidden until the next app start (month close, check-in) or until its state changes (sync, transfers). Dismissing never hides the item elsewhere. When one banner is resolved, the next in priority appears on the following visit to Home, not immediately.

**Platform notes.** Android: React Native row inside Home's scroll content (not a fixed overlay). Web: the same row, full content width above the hero; the `close` button replaces the swipe.

**Accessibility.** A `region` labelled by its headline, read before the hero. The action button names the whole action (_Clôturer novembre_, _Faire le point_). Swipe-to-dismiss has the `close` button as its alternative ([../10-accessibility.md](../10-accessibility.md)).

**Don't.** Stack banners. Use a banner for offline (the range line's sync segment and the web app-level banner cover it). Use it for marketing or tips.

---

## Coming month row

**Purpose.** One future budget month in _Les mois à venir_: what should be left, and anything notable about pots and loans that month.

**Why custom.** A list row carrying a pencil bar on a scale shared across rows, a negative case and projection chips; it's the phone-friendly form of a chart ([08-data-viz.md](../08-data-viz.md#coming-months-à-venir)).

**Anatomy.**

```
Janvier 2027                              Marge prévue   582,35 €
▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨                pencil bar, shared scale, no track
Revenus 2 580 €      Dépenses prévues 1 997,65 €

Février 2027                              Marge prévue   597,35 €
                                                            +15 €     its difference from the month above
▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨
Dépenses prévues 1 982,65 €
 …
Décembre 2027                             Marge prévue   782,35 €
▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨
Dépenses prévues 1 797,65 €
┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐
┊ ▤ Prêt étudiant terminé ┊                                           projection chip, 24dp, request_quote icon
└┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘
```

**Parts.** Month name `titleMedium` (year always shown); label _Marge prévue_ `bodyMedium`, `onSurfaceVariant`, and the margin `amount.title`, **pencil**, end-aligned on the month's line (when they don't fit beside the month name, they wrap together to a second line, still end-aligned), under it on Android its difference from the month above (_+195 €_, `amount.small`, pencil; audit H2); bar; income and planned outgoings line (_Revenus_, on Android only on the first row and where it changes, and _Dépenses prévues_: dépenses à date fixe, épargne and dépenses au fil du mois), `bodySmall`, with pencil amounts, the two pairs separated by `space.6`; projection chips.

**The bar.** Follows [08-data-viz.md](../08-data-viz.md#coming-months-à-venir): length = the month's expected margin on a scale shared by all rows (the largest absolute margin is the full width). Drawn in pencil: 1.5dp `pocket.pencilLine` outline, `pocket.pencilHatch` 45° hatch, no fill, 6dp tall, `corner.full`, with no track behind it (an empty track would read as a target). Everything in this list is planned, so nothing is solid. The current month is not in the list (it lives on Home).

**Negative margin.** The zero point moves right to make room; the bar extends left of a 1px `outline` zero line, same pencil treatment, figure `−120 €`, and the sentence _Le plan dépasse les revenus de 120 €._ under the bar (`bodyMedium`, `onSurfaceVariant`). No color change.

**Projection chips.** Only when something notable happens that month, computed from the savings and bill lines: _[pot] atteint [montant]_ when a pot reaches its target, _[nom] terminé_ in a loan's last month (_Prêt étudiant terminé_ in décembre 2027; in the example Voyage stops at 2 820 € in June, so no _Voyage atteint 3 000 €_ chip appears). They are labels, not chips (they do nothing on tap): 24dp tall, `labelMedium`, `onSurfaceVariant`, 1.5dp dashed `pocket.pencilLine` outline (a projection is planned), `corner.small`, leading 18dp icon (the pot's or loan's own icon, not an avatar). At most three per row; more becomes _+2_.

**States.** Default; pressed / hovered / focused (state layer, web focus ring); first-run with no plan (whole list replaced by an [Empty state](#empty-state)).

**Behavior.** Tap: that month's plan, line by line (Home's future-month view). Bars grow from zero on first display (standard spring, staggered 20ms) and morph on plan changes; reduced motion: none.

**Accessibility.** One focus stop: _Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65._ With chips: _Décembre 2027, marge prévue 782 euros 35, revenus 2580 euros prévus, dépenses prévues 1797 euros 65, prêt étudiant terminé._ The parts are joined with commas, so the row reads as one sentence. The list has a _Voir en tableau_ alternative on web ([08-data-viz.md](../08-data-viz.md#accessibility)).

**Don't.** Show the current month in this list. Draw any part solid. Add a line chart of the margins.

---

## Year grid

**Purpose.** The web _Vue année_: every line down, every budget month across, real and planned side by side and never in the same style. The owner's old Notion table, done right.

**Why custom.** A dense, sticky, two-value-per-cell data table with pencil/ink cells, overrides, closed-month markers and keyboard grid navigation; no M3 component covers data tables at this density.

**Anatomy.**

```
Montants en €, arrondis à l’euro

                     │ 2026                                       │ 2027
 Ligne               │ sept. ● │ oct. ●  │ nov. ● ✎ │ déc. ○    │ janv. ○ │ févr. ○ │ …
                     │         │         │          │ ▀▀▀▀▀     │         │         │     ← highlighter behind « déc. »
─────────────────────┼─────────┼─────────┼──────────┼───────────┼─────────┼─────────┼──
(◉) Revenus          │   2 580 │   2 580 │    2 580 │     2 580 │   2 580 │   2 580 │
                     │   2 580 │   2 580 │    2 580 │     2 580 │         │         │
    (◎) Salaire      │   2 400 │   2 400 │    2 400 │     2 400 │   2 400 │   2 400 │
                     │   2 400 │   2 400 │    2 400 │     2 400 │         │         │
(◎) Sorties          │      52 │      55 │       49 │        80 │      60 │      60 │
                     │      60 │      60 │       60 │        60 │         │         │
 …
 Hors plan           │      37 │      41 │    524 ✎ │        43 │         │         │
─────────────────────┼─────────┼─────────┼──────────┼───────────┼─────────┼─────────┼──
 Fin du mois         │      95 │     231 │      126 │       786 │     582 │     597 │
                     │     587 │     582 │      587 │       552 │         │         │
```

(Two-figure cells: real above in ink, planned below in pencil. Future months show one pencil figure, vertically centered. `●` closed, `○` open, `✎` changed after close: on the month header and on the cell that changed (novembre's _Hors plan_, which received the late 12 € expense). Novembre's _Fin du mois_ is 126: the 126,40 € leftover of the close day; the 12 € were carried into décembre. Déc. is the fourth visible column. The example has no month override; its `◤` marker is described under Markers.)

**Structure.**

- **Columns**: a sticky first column _Ligne_ (240px, `size.yearGridLabelColumn`: 32px avatar, name `bodyMedium`, truncating with an ellipsis, full name in a tooltip), then one column per budget month (min 96px, `size.yearGridColumn`, amounts right-aligned) from Pocket's first month to 12 months ahead. A year row above the month headers spans each year's months (_2026_, _2027_); budget months belong to the year they start in. There's no yearly restart (spec principle 6), so there's no year switcher and no per-year total column: the grid is one continuous timeline. On open it's scrolled so the current month is the fourth visible column.
- **Rows**: plan order. A group subtotal row per group ([Group header](#group-header), subtotal variant, the [Total row](#total-row)'s look: `titleSmall`, the main figure `amount.body` at weight 600, the planned one under it still `amount.caption`) followed by its lines (a group with a single line of the same name shows only the line); _Hors plan_ after the groups (real only); a sticky totals row at the bottom, _Fin du mois_ (one row, three figures, so it doesn't borrow a glossary term; its tooltip names the figure; label `titleMedium`, figures as a [Total row](#total-row)'s, a 1px `outline` rule above it and an opaque `surface` fill, so no row shows through while it sticks: audit Y1): closed months show the leftover of the close day (ink; changes after close are carried into the open month) above the planned margin (pencil); the current month shows _Reste à dépenser_ now (ink) above its planned margin; future months show the expected margin (pencil).

**Cells.**

| Month                       | Content                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Closed                      | current real (`amount.small`, ink), changes after close included, above the snapshot's planned (`amount.caption`, pencil) |
| Current                     | same; header highlighted                                                                                                  |
| Future                      | planned only (`amount.small`, pencil), vertically centered                                                                |
| Before Pocket's first month | not shown (the timeline starts there)                                                                                     |
| Line not active that month  | empty                                                                                                                     |

All figures use the `euro` cents mode (rounded, no `€`); the caption above the grid says _Montants en €, arrondis à l’euro_. Exact values are in the tooltip. A real figure above its planned one makes the comparison without any color: the eye reads `141` over `150`. A cell whose real is over its plan adds the overspend mark (Markers, below).

**Markers.**

| Marker                                          | Look                                                                                                                                                                                                        | Meaning                                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Month header status dot                         | 8px, outline `pocket.pencilLine` (open) or filled `pocket.ink` (closed); the grid keeps it, while the [Month switcher](#month-switcher) and the month list dropped theirs with D38                          | open / closed                                                                     |
| `edit_calendar` 18px after the dot              | `onSurfaceVariant`                                                                                                                                                                                          | changed after close (tooltip: _Modifié après clôture : −12 €_)                    |
| `edit_calendar` 18px after a cell's real figure | `onSurfaceVariant`                                                                                                                                                                                          | that cell's figure changed after close (its tooltip adds _Modifié après clôture_) |
| Current month header                            | the month label with the highlighter behind it: the [Hero amount](#hero-amount) geometry scaled to `labelLarge` (4px overhang, `corner.extraSmall` start, full end, −1°)                                    | today's month; the grid's one highlight                                           |
| Override                                        | 6px right triangle in the cell's top-right corner, `pocket.pencilLine`                                                                                                                                      | _Montant différent pour février_                                                  |
| Over plan                                       | a 4px band of the overspend hatch (`pocket.over` on `pocket.overTrack`, 2px lines every 5px) under the cell's figures, and the real figure at weight 600 (a subtotal already is). Drawn in its bottom space | real over planned (the tooltip and the accessible name say _… de plus que prévu_) |

**Tokens.** Rows 48px (`size.yearGridRow`: two-line cells, `amount.small` over `amount.caption` plus padding don't fit 40px), cell padding `space.1` vertical and `space.2` horizontal. 1px `outlineVariant` between month columns, none between rows; rows alternate `surfaceContainerLowest` / `surface` only above 20 rows ([05-shape-elevation.md](../05-shape-elevation.md#borders-and-dividers)). Sticky first column `pocket.object` (light `surfaceContainerLowest`, dark `surfaceContainer`); header and totals rows `surface`, turning `surfaceContainer` when content scrolls under them. Page width: the wide page (max 1440px); the grid scrolls horizontally inside its own container, never the page.

**Interaction.**

- Hover a cell: 8% state layer; after 500ms, a tooltip (`inverseSurface`, `inverseOnSurface`, `corner.extraSmall`, `bodySmall`, elevation level 2): _Courses, novembre_, _Réel 141,30 €_, _Prévu 150 €_, _8,70 € de moins que prévu_, and _Montant différent pour novembre_ when overridden. On the _Fin du mois_ row the tooltip names the figure: _Reste du mois 126,40 €_ (closed), _Reste à dépenser 785,65 €_ (current), _Marge prévue 582,35 €_ (future), each over its planned margin.
- Click a past or current cell: Activity filtered to that line and month. Click a future cell: the line editor at that month, with _Changer pour ce mois seulement_. The grid itself is read-only in v1.
- Subtotal rows collapse their group (chevron, `spring.spatial.fast`).

**Keyboard and screen reader.** A real `<table>` with a `<caption>` (_Vue année_), the year row as `<th scope="colgroup">`, `<th scope="col">` month headers, `<th scope="row">` line names, `<th scope="rowgroup">` for group subtotal rows. The grid is one tab stop; arrow keys move between cells (roving tabindex), `Home` / `End` go to the row's first and last cell, `Enter` opens the cell, `Escape` closes a tooltip. The focused cell shows the focus ring and its tooltip. Each cell's accessible name uses exact values: _Réel 141 euros 30, prévu 150 euros, 8 euros 70 de moins que prévu_; future: _155 euros prévus_; override: _… montant différent pour ce mois_. Month headers: _Novembre, clôturé, modifié après clôture : moins 12 euros_; _Décembre, mois en cours_.

**States.** Loading: header and first column render, cells are static `surfaceContainerHigh` blocks. Empty year (before setup): [Empty state](#empty-state). Narrow window (compact, medium): same grid, horizontal scroll with the sticky column; no card fallback.

**Do.** Keep real above planned in every cell that has both.

**Don't.** Put a planned and a real figure in the same style, ever. Color cells by over/under (the over mark is the ink hatch and the weight, never a color). Make cells editable inline in v1.

---

## Close line row

**Purpose.** In month close, one line's planned vs real for the month, with the difference said in words.

**Why custom.** A three-value row (real, planned, difference in words) with rollover wording; it's the month-close version of [Line row](#line-row) and must not reuse progress bars (the month is over, a sentence reads faster).

**Anatomy.**

```
Android
(◎)  Courses                              141,30 €
     prévu 150 €          8,70 € de moins que prévu
(◎)  Cadeaux                               90,00 €
     prévu 120 €          ⟲ 30 € reportés sur décembre
(◎)  Électricité                           71,20 €
     prévu 68 € [+3,20 €]  3,20 € de plus que prévu

Web (columns)
 Ligne        Réel        Prévu       Différence
 Courses      141,30 €    150 €       8,70 € de moins que prévu
 Carburant    72,00 €     80 €        8 € de moins que prévu
 Sorties      48,50 €     60 €        11,50 € de moins que prévu
 Coiffeur     –           25 €        Rien dépensé
```

**Web compact.** One amount column, the real amount; the planned amount goes under the line's name as on Android (_prévu 150 €_, then the tag when over), and the difference under it (_Phase 7, decided 15 December on the owner's delegation_, audit question 3).

**Android layout.** The difference sits end-aligned beside _prévu_ on the second line when both fit; otherwise it wraps to a third line, start-aligned under _prévu_ (at 360dp, _prévu 150 €_ with _8,70 € de moins que prévu_ wraps; _prévu 80 €_ with _8 € de moins que prévu_ fits). The row grows to fit (min 72dp).

**Difference wording.**

| Case                             | Words                                                           |
| -------------------------------- | --------------------------------------------------------------- |
| Real > planned                   | _2,30 € de plus que prévu_, and the `+2,30 €` tag after _prévu_ |
| Real < planned                   | _8,70 € de moins que prévu_                                     |
| Equal                            | _Comme prévu_                                                   |
| Nothing spent on a spending line | _Rien dépensé_                                                  |
| Rollover line, unspent           | `redo` _30 € reportés sur décembre_                             |
| Rollover line, overspent         | `redo` _10 € en moins sur décembre_                             |
| Hors plan                        | no planned, no difference: _Hors plan_ row with its real total  |

Income uses the same words (_12 € de plus que prévu_ on a salary is good news, said the same calm way). The difference is computed exactly and shown with cents when it has them.

**Tokens.** Real `amount.body` ink; _prévu 150 €_ `bodyMedium` with the amount in pencil; difference `bodyMedium`, `onSurfaceVariant`, and overspend wording in `pocket.over` (ink: a tone step, never a color). A line over its plan adds the [Line row](#line-row)'s `+3,20 €` tag (same tokens) `space.1half` after the planned amount (web: under the line's name, hidden from screen readers, so the _Prévu_ column keeps one aligned figure per row; _Phase 7, decided 15 December on the owner's delegation_, audit question 4). Not on income: more than planned there isn't overspending. Rows grouped under [Group headers](#group-header) (progress variant, real and planned group totals). Row min 72dp.

**States.** Default; changed after close (a line whose real figure moved after closing shows `edit_calendar` and the old figure in the tooltip/detail); pressed / focused.

**Behavior.** Tap: Activity filtered to that line and month. Rows slide in with the step (shared axis X); no bar animation.

**Accessibility.** _Courses, 141 euros 30 dépensés, 150 prévus, 8 euros 70 de moins que prévu._ _Cadeaux, 90 euros dépensés, 120 prévus, 30 euros reportés sur décembre._ The tag is not spoken on its own: the difference already says it.

**Don't.** Show a percentage. Use a hatch or bars here (the tag is the one overspend mark). Sort by the size of the difference (plan order keeps the review predictable).

---

## Leftover choice

**Purpose.** At month close, the one decision: what happens to the month's leftover.

**Why custom.** Each option needs a consequence sentence and, for pots, a nested pot choice; Pocket radio buttons are the control ([pocket-controls.md](pocket-controls.md#selection-controls)), the card around them is Pocket's.

**Anatomy (positive leftover).**

```
Reste du mois                                    labelLarge, onSurfaceVariant
126,40 €                                         amount.display (both platforms), ink

Que faire des 126,40 € ?                         titleMedium
┌────────────────────────────────────────────┐
│ ◉  Mettre dans une poche                    │  selected: secondaryContainer
│    Un virement à faire du compte courant    │
│    vers la poche.                           │
│    [⌓ Voyage                           ▾]   │  pot select, only when selected
└────────────────────────────────────────────┘
┌────────────────────────────────────────────┐
│ ○  Garder pour décembre                     │  pocket.object, 1dp outlineVariant
│    126,40 € de plus à dépenser en décembre. │
└────────────────────────────────────────────┘

                          [ Clôturer novembre ]   primary button (Android: Medium, full width)
```

**Options.**

| Leftover | Option                                  | Consequence line                                          |
| -------- | --------------------------------------- | --------------------------------------------------------- |
| Positive | _Mettre dans une poche_ (+ pot select)  | _Un virement à faire du compte courant vers la poche._    |
| Positive | _Garder pour décembre_                  | _126,40 € de plus à dépenser en décembre._                |
| Negative | _Garder pour décembre_                  | _150,00 € de moins à dépenser en décembre._               |
| Negative | _Couvrir avec une poche_ (+ pot select) | _Un virement à faire de la poche vers le compte courant._ |
| Zero     | no choice; the close button alone       |                                                           |

The title is _Que faire des [montant] ?_ for a positive leftover and _Comment couvrir ces [montant] ?_ for a negative one (_Comment couvrir ces 150 € ?_). If the chosen pot holds less than a negative leftover, an information line (`info` icon, `bodyMedium`, `onSurfaceVariant`) appears in the card: with −150 € covered by the provision, _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants seront gardés pour décembre._ The month name follows the month after the one being closed.

**Tokens.** Label _Reste du mois_ `labelLarge`, `onSurfaceVariant`. Figure `amount.display` on Android and web. Card: `pocket.object` (light `surfaceContainerLowest`, dark `surfaceContainer`), 1dp `outlineVariant`, `corner.large`, padding `space.4`, `space.3` between cards. Selected: `secondaryContainer` fill, `onSecondaryContainer` text, the radio checked, no border. Title `bodyLarge` weight 500; consequence `bodyMedium`.

**States.** Nothing selected (default: Pocket asks each time, so nothing is pre-selected; _Clôturer novembre_ stays enabled and, tapped without a choice, shows the error _Choisis quoi faire du reste_ under the title and moves focus to the first card); selected; pot select open; pressed / focused (state layer over the card, focus ring following `corner.large`).

**Behavior.** The whole card is the target. Selecting: fill changes (`spring.effects.fast`), `SEGMENT_TICK`, the pot select expands inside the card (`spring.standard.spatial.default`). _Clôturer novembre_: `CONFIRM`, `task_alt` appears after the month's name in the header, snackbar _Novembre clôturé_, or _Novembre clôturé. Virement à faire : 126,40 €._ when the leftover goes to a pot. A pot choice creates a [Pending transfer row](#pending-transfer-row).

**Accessibility.** Radio group labelled by the title (_Que faire des 126 euros 40 ?_). Each card: _Mettre dans une poche. Un virement à faire du compte courant vers la poche. Sélectionné, 1 sur 2._ The error _Choisis quoi faire du reste_ is announced (assertive) when the close button is tapped without a choice.

**Don't.** Pre-select an option. Suggest an option with the highlighter or a "recommended" badge. Phrase the negative case as a debt.

---

## Move money sheet

**Purpose.** Cover an overspend by taking planned money from another line this month: _Prendre sur une autre ligne_.

**Why custom.** It's the "way to fix it" that makes overspending calm (spec principle 8): a list of lines with room, an amount, and a clear statement of what it changes. No native component expresses sources with remaining room and their effect.

**Anatomy.**

```
Prendre sur une autre ligne                         headlineSmall
Sorties : 20 € de plus que prévu.                   bodyMedium (from a negative hero: 48 € de plus que le plan ce mois-ci.)

Montant          [ 20 €                    ]        text field, amount variant, decimal keyboard

Dépenses au fil du mois                              titleSmall
Ne change pas le reste à dépenser.                  bodySmall, onSurfaceVariant
 ◉ (◎) Cadeaux                    105 € disponibles
 ○ (◎) Courses                  90,70 € disponibles
 ○ (◎) Carburant                   30 € disponibles
 ○ (◎) Animaux                  27,10 € disponibles
 ○ (◎) Coiffeur                    25 € disponibles

Épargne pas encore versée                            titleSmall
Augmente le reste à dépenser d’autant.              bodySmall
 ○ (◎) Provision assurance auto  29,17 € prévus      savings line: group circle

                       [ Prendre 20 € sur Cadeaux ]  primary button, full width
```

**Content rules.**

- Opened from an over line, the amount is prefilled with the overspend (20 €) and the subtitle names it (_Sorties : 20 € de plus que prévu._). Opened from a negative hero, it's prefilled with the shortfall (48 €) and the subtitle is the hero's sentence (_48 € de plus que le plan ce mois-ci._).
- **Dépenses au fil du mois**: spending lines with room this month (planned − spent > 0), sorted by room, largest first. Room is shown in pencil (it's what's left of a plan). Weekly lines are offered: their room is this month's plan (the month base, weekly × the times its day falls in the month, or × days ÷ 7 with no day, plus any extra) minus spent, and a move writes an extra amount for this month, shown on the current week's bar.
- **Épargne pas encore versée**: savings lines due this month and not yet settled. Taking from them lowers this month's savings, which raises _Reste à dépenser_.
- From a negative hero, only the savings section is shown (moving between spending lines doesn't change the one pool). If there's no unsettled savings line: _Aucune épargne à décaler ce mois-ci. Tu choisiras quoi faire du reste à la clôture._
- If the chosen source has less room than the amount, the amount field shows the capped amount, its helper says why (_25 € au maximum sur Coiffeur_) and the button names it (30 € asked, Coiffeur chosen: _Prendre 25 € sur Coiffeur_).
- The button label stays within 40 characters ([09-content.md](../09-content.md#writing-checklist)). When _sur [ligne]_ would pass it, the button names the source by its shortest form: a provision's savings line is _la provision_ (48 € asked from a negative hero, capped: _Prendre 29,17 € sur la provision_, helper _29,17 € au maximum sur Provision assurance auto_).

**Result.** One tap creates two month overrides for this budget month: the over line's plan goes up by the amount (Sorties 60 € → 80 €), the source's goes down (Cadeaux 150 € → 130 €). Nothing else changes: no transaction, no account. Snackbar _20 € pris sur Cadeaux pour Sorties_ with _Annuler_. The Sorties row then reads _Tout est dépensé_; its stripes slide back into the plan mark (standard spring).

**Tokens.** M3 modal bottom sheet ([system-components.md](system-components.md#bottom-sheets)); rows are one-line list rows (56dp, padding `space.2` vertical) with a Pocket radio ([Selection controls](pocket-controls.md#selection-controls)), the 40dp avatar and the room right-aligned in `amount.small` pencil. Sections `space.6` apart. Button pinned at the bottom of the sheet, above the inset.

**States.** Default (first source pre-selected: the one with the most room); no sources at all (_Aucune ligne n’a de reste ce mois-ci._ and only the savings section or the closing sentence); amount invalid (field error _Indique un montant_); offline web (button disabled).

**Platform notes.** Android: Expo UI modal bottom sheet hosting React Native rows. Web compact: bottom sheet; medium and up: a centered dialog (560px).

**Accessibility.** Sheet title announced on open. Sources are a radio group per section, each labelled _Cadeaux, 105 euros disponibles, ne change pas le reste à dépenser_ / _Provision assurance auto, 29 euros 17 prévus, augmente le reste à dépenser_. The button label carries the full action.

**Don't.** Offer bill lines (their amount is fixed by someone else). Move money silently or automatically. Use the words _dette_, _déficit_ or _rattraper_.

---

## Schedule summary

**Purpose.** One line of French describing a line's schedule: _Tous les mois, prélevé le 5, automatique_.

**Why custom.** It's a formatter, not a widget: the same sentence must come out identically in Plan, line detail, Abonnements and spoken labels, so it's specified once and lives in `packages/shared`.

**Grammar.** Segments joined with `, `; the first capitalised, the rest lowercase; no final period.

| Segment         | Rule                         | Text                                                                                                                                                                                                                                                                                                                                      |
| --------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Frequency    | always; the glossary option  | _Tous les mois_, _Chaque semaine_, _Tous les 2 mois_, _Tous les 3 mois_, _Tous les 6 mois_, _Tous les ans_, _Une seule fois_; a weekly line with a day names it: _Chaque mercredi_ (_Chaque lundi_ … _Chaque dimanche_)                                                                                                                   |
| 2. Which months | yearly, once, every N months | _en juillet_, _en septembre 2027_ (once, other year), _en janvier, avril, juillet et octobre_                                                                                                                                                                                                                                             |
| 3. Day          | dated lines only             | bill _prélevé le 5_; income _reçu le 5_; savings _versé le 28_; _le 1er_ for day 1                                                                                                                                                                                                                                                        |
| 4. Mode         | dated lines only             | _automatique_ or _à valider_                                                                                                                                                                                                                                                                                                              |
| 5. Bounds       | when set                     | _à partir de janvier_, _jusqu’à mars 2028_, both: _de novembre 2026 à février 2027_ (year shown when it isn't the current year). A start month already past is left out: _à partir de_ only for a start still to come (_Phase 7, decided 15 December on the owner's delegation_, audit question 13); the both-bounds form keeps its start |

Amounts, subscription and rollover flags are not in the summary: the amount is the row's trailing figure, the flags are icons (`autorenew`, `redo`) with their own spoken words.

**Examples.**

| Line                     | Summary                                                                     |
| ------------------------ | --------------------------------------------------------------------------- |
| Loyer                    | _Tous les mois, prélevé le 5, automatique_                                  |
| Électricité              | _Tous les mois, prélevé le 10, à valider_                                   |
| Salaire                  | _Tous les mois, reçu le 5, à valider_                                       |
| Courses                  | _Chaque semaine_                                                            |
| Courses on Wednesdays    | _Chaque mercredi_                                                           |
| Sorties                  | _Tous les mois_                                                             |
| Assurance auto           | _Tous les ans, en juillet, prélevé le 30, automatique_                      |
| Stockage en ligne        | _Tous les ans, en mars, prélevé le 20, automatique_                         |
| Provision assurance auto | _Tous les mois, versé le 28, à valider_                                     |
| Prêt auto                | _Tous les mois, prélevé le 10, automatique, jusqu’à mars 2028_              |
| Ordinateur               | _Tous les mois, prélevé le 8, automatique, de novembre 2026 à février 2027_ |
| Impôts                   | _Une seule fois, en septembre 2027, prélevé le 15, à valider_               |

**Tokens.** `bodyMedium`, `onSurfaceVariant` in rows; `bodyLarge`, `onSurface` in the line detail header. One line in rows; when it doesn't fit, whole segments drop one at a time, as the width requires, in this order: bounds, then mode, then day, then months; the frequency never drops, nothing is cut mid-segment and there's no ellipsis. The full text stays in the detail and the spoken label. It wraps freely in the detail.

**Accessibility.** Read as written; _le 5_ is spoken _le 5 du mois_ when the segment is alone, so it isn't mistaken for a date.

**Don't.** Join segments with a middle dot or a slash. Invent a new frequency word outside the glossary.

---

## Subscription totals

**Purpose.** The head of the _Abonnements_ screen: what all subscriptions cost per month and per year.

**Why custom.** A two-figure summary computed with monthly equivalents of non-monthly subscriptions, in pencil; no M3 component holds it, and a card would turn it into a dashboard tile.

**Anatomy.**

```
31,98 € par mois                     amount.display, pencil (planned)
383,75 € par an                      amount.title, pencil
3 abonnements                        bodyMedium, onSurfaceVariant

(◎) Téléphone                                         15,99 €
    Tous les mois, prélevé le 12, automatique        par mois
(◎) Netflix                                           13,49 €
    Tous les mois, prélevé le 15, automatique        par mois
(◎) Stockage en ligne                                  2,50 €
    29,99 € par an, en mars, prélevé le 20           par mois   ← mode dropped to fit, no ellipsis
```

**Rules.**

- Yearly total = Σ what each subscription costs over the next 12 months (amount × its occurrences in those months). Monthly total = the yearly total ÷ 12, rounded to the cent: what the next 12 months really cost per month, not the sum of rounded monthly equivalents. In the example: 15,99 × 12 + 13,49 × 12 + 29,99 = 383,75 € par an; 383,75 ÷ 12 = 31,98 € par mois.
- Both figures are planned: pencil, `hideZero` cents.
- Only active, non-archived bill lines with the _Abonnement_ flag. A subscription that ends within the next 12 months shows _jusqu’à_ in its summary; both totals count it only for its remaining months, and the line _Calculé sur les 12 prochains mois_ sits under the yearly figure. At phone width, where the bounds segment is the first to drop from the row, that note keeps each end: _Calculé sur les 12 prochains mois (Netflix jusqu’à mars 2027)_.
- Rows are [Line rows](#line-row) (plan variant), sorted by monthly equivalent, largest first; every amount is per month, so the column compares; a non-monthly one shows its monthly equivalent and its meta leads with what is paid (_29,99 € par an_). The schedule summary follows the [Schedule summary](#schedule-summary) drop order when it doesn't fit; it's never ellipsized.

**Tokens.** Left aligned on both platforms (it's a page head, not the hero); `space.1` between the two figures; `space.8` to the list. No highlighter (the screen's highlight budget stays unused).

**Accessibility.** One focus stop for the head, heading role: _Abonnements : 31 euros 98 prévus par mois, 383 euros 75 par an, 3 abonnements._

**Don't.** Show the figures in ink (nothing here has happened yet). Add a chart.

---

## Instalment progress

**Purpose.** For a _paiement en plusieurs fois_: how many payments are done, how much is paid and how much is still to come.

**Why custom.** A segmented bar where each segment is a payment, with paid in ink and to-come in pencil; M3 progress indicators can't segment or mix the two.

**Anatomy.**

```
Ordinateur : 2 paiements sur 4                    bodyLarge
████████████████ ████████████████ ░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░    one segment per payment
Déjà payé 600,00 €           Reste à payer 600 €   ink / pencil
Dernier paiement en février                        bodySmall
```

**Rules.**

- One segment per payment up to 12 payments, 2dp gaps; above 12, a continuous bar (the [Line progress](#line-progress) geometry).
- Paid segments: the line's group accent, solid. Payments to come: `surfaceContainerHigh` with the `pocket.pencilHatch` hatch (planned). The next payment's segment gets a 1.5dp dashed `pocket.pencilLine` outline when it's due this month and not yet settled.
- _Déjà payé_ is real (ink, cents always); _Reste à payer_ is the sum of the planned payments to come (pencil). This differs from a [Loan row](#loan-row), whose _reste à payer_ is a real account balance in ink.
- Unequal payments (entered one by one) give segments of equal width; the amounts are in the detail list under the bar.

**Variants.** Full (line detail in Plan, the loans section of Comptes); compact (Plan row meta: _2 paiements sur 4_, no bar); finished (_4 paiements sur 4_, all solid, _Terminé en février_, archived with the line at the next close).

**Tokens.** Bar 6dp, `corner.full` per segment; text as in the anatomy; `space.2` between bar and text.

**Motion.** When a payment is logged, its segment fills from left to right (standard spring). Reduced motion: instant.

**Accessibility.** _Ordinateur, 2 paiements sur 4, déjà payé 600 euros, reste à payer 600 euros prévus, dernier paiement en février._ The segments are not separate stops.

**Don't.** Show interest or a total cost line. Color the last segment.

---

## Result strip

**Purpose.** What a form will create, in view while it's being filled in: the instalment's payments, the set-aside's monthly amount, a month override's result, setup's margin and _Reste à dépenser_.

**Why custom.** M3 has no pinned live summary above a form's button; a bottom app bar holds actions, not figures.

**Anatomy.**

```
├──────────────────────────────────────────┤  pinned, above the primary button
│  À mettre de côté      29,17 € par mois  │  label at the start, figure at the end
│  ┌────────────────────────────────────┐  │
│  │            Enregistrer             │  │
│  └────────────────────────────────────┘  │

├──────────────────────────────────────────┤
│  4 paiements de 300 €, de novembre 2026  │  or one sentence, when the result is a
│  à février 2027                          │  schedule
```

**Parts.** Label `bodyMedium`, `onSurfaceVariant`; figure in the style of what it previews: pencil `amount.title` for a plan figure (slanted, `onSurfaceVariant`), ink for a real one. Setup's step 6 is the one large strip: _Reste à dépenser aujourd’hui_ above its figure in `amount.display` ink, the size of the money it previews (it's what the Home hero will show). A sentence result is `bodyMedium` in pencil with pencil amounts. Up to two lines; money is never ellipsized.

**Tokens.** It shares the pinned bottom area with the primary button ([Buttons](pocket-controls.md#buttons)), on the same background, with the button's `space.4` margins start and end, `space.3` above and `space.2` to the button. The web dialog puts it above its buttons, inside the dialog.

**Rules.**

- Pinned just above the form's primary button; the form's fields scroll under it ([Computed results](../patterns.md#computed-results); owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P12, X9).
- One exception: the instalment form on Android from 150 % font, where strip, button and keyboard left only a sliver for the fields. There the strip scrolls with the form as its last item; the button stays pinned (_Phase 7, decided 15 December on the owner's delegation_, audit question 10; [plan.md](../screens/plan.md#instalment-purchase)).
- Updates on every change of a field it depends on.
- Never an action, never an error, no highlighter. A result that can't be computed yet shows the label alone.

**Behavior.** The figure cross-fades to its new value (`spring.effects.default`); it never rolls. Rides above the keyboard with the button (`imePadding`).

**Accessibility.** A polite live region, announced once typing pauses: _À mettre de côté : 29 euros 17 par mois prévus._ Planned figures say _prévu(s)_.

**Don't.** Put an editable field in it, add a second figure, or let it scroll away with the form (except the instalment form's large-font case above).

---

## Setup progress

**Purpose.** Where the owner is in _Premiers pas_ and how much is left, so ten minutes feel like ten minutes.

**Why custom.** M3 has no stepper; the steps also use the highlighter for the current step (one of its allowed uses, the "now" mark) and pencil for skipped ones.

**Anatomy.**

```
Étape 3 sur 6                                         labelMedium, onSurfaceVariant
████████  ████████  ▓▓▓▓▓▓▓▓  ░░░░░░░░  ░░░░░░░░  ░░░░░░░░
Tes poches                                            headlineMedium (step title)
```

**Steps** (order from [04-v1-scope.md](../../spec/04-v1-scope.md#screens); names from [09-content.md](../09-content.md#schedules-subscriptions-setup)): _Début du mois_, _Comptes_, _Poches_, _Groupes_, _Lignes_, _Avant Pocket_. Each screen keeps its own title (_Tes poches_, _Ce qui s’est déjà passé ce mois-ci_). The spoken progress uses the screen title (_Étape 3 sur 6, Tes poches._); the skip announcement uses the step name (_Étape passée : Poches._).

**Segments.** Six equal segments, one per step; five when setup runs on the first day of the budget month, since step 6 (_Avant Pocket_) has nothing to record and drops (the label reads _Étape 3 sur 5_). 6dp tall, `corner.full`, `space.1` gaps, full content width.

| Segment            | Look                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| Done               | `pocket.ink` fill                                                                                  |
| Current            | `pocket.highlight` fill (the "now" mark)                                                           |
| Skipped (_Passer_) | `surfaceContainerHigh` with a 1.5dp dashed `pocket.pencilLine` outline: it can still be done later |
| To come            | `surfaceContainerHigh`                                                                             |

**Behavior.** Moving to the next step: the current segment turns ink and the highlight slides to the next one (`spring.spatial.default`), the title changes with shared axis X. Segments aren't tappable; the back button goes to the previous step. Leaving setup keeps the position; Home offers _Reprendre les premiers pas_.

**Platform notes.** The same component on both platforms (label above the bar; no vertical step list on web). Android: under the top app bar, above the step title. Web: at the top of the 720px reading page.

**Accessibility.** Not a separate focus stop: the step title is the screen's heading and its label carries the progress: _Étape 3 sur 6, Tes poches._ Skipped steps are announced on the last step: _Étape passée : Poches._

**Don't.** Show a percentage or a time estimate. Use a brand surface on setup steps (the steps are form screens).

---

## Empty state

**Purpose.** What a screen or list shows when there's nothing to show: a pocket with one icon, one sentence, at most one action.

**Why custom.** M3 has no empty-state component; Pocket's rule (no illustrations, a pocket with one symbol, one sentence, one action) needs one shared implementation, `EmptyState` in each app's `ui/pocket`.

**Anatomy.**

```
                     ╭─────────╮                      the pocket composition: a 96dp brand pocket
                     │   ◎     │                      (size.pocketOutline) in the context's color,
                      ╲_______╱                       one 40dp symbol inside (size.emptyStateIcon)
                                                      space.4
        Rien ce mois-ci pour l’instant                headlineSmall, onSurface, centered
                                                      space.2
   Une poche met de l’argent de côté pour un projet.  bodyMedium, onSurfaceVariant (optional)
                                                      space.6
               [ Ajouter une dépense ]                one button (tonal, or text button)
```

**The pocket composition.** The brand pocket proportion of the pocket shape (`pocketPath`, [../05-shape-elevation.md](../05-shape-elevation.md#drawing-it)), 96dp, filled with the context's color, with one Material Symbol (40dp, `FILL 1`) centered in its upper part, above the arc:

| Context                                                                    | Pocket fill      | Symbol           |
| -------------------------------------------------------------------------- | ---------------- | ---------------- |
| A group's or pot's list (e.g. Comptes, no pots: Épargne)                   | the group `fill` | group `onFill`   |
| Anything else (Activity, Abonnements, Rapports, Home before setup, search) | `pocket.brand`   | `pocket.onBrand` |

The composition is not a brand surface (it's an illustration-sized mark, not a surface with content) and it never has a base or a shadow. In high contrast it takes the high-contrast mappings of its tokens.

**Variants.**

| Variant           | Look                                                                                           | Used for                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Screen            | top padding `space.12`, centered, max width 320dp; the pocket composition                      | an empty screen or list                                                                                                       |
| Home before setup | the composition in `pocket.brand` with `add`; primary button                                   | _Prépare ton premier mois_, _Commencer_ (or _Reprendre les premiers pas_)                                                     |
| Section (inline)  | sentence only, `bodyMedium`, `onSurfaceVariant`, left aligned, no pocket; optional text button | _Tout est passé ce mois-ci_, _Aucune dépense au fil du mois prévue._, _Aucune ligne dans ce groupe_, _Aucune ligne archivée._ |
| Error             | the composition in `pocket.brand` with `cloud_off`, error sentence, _Réessayer_                | _Le serveur ne répond pas. Réessaie dans un moment._                                                                          |

**Content** (all from [09-content.md](../09-content.md#empty-states)):

| Where                                                                                          | Pocket and symbol                                 | Headline                                                   | Body / action                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity, nothing this month                                                                   | `pocket.brand`, `receipt_long`                    | _Rien ce mois-ci pour l’instant_                           | _Ajouter une dépense_                                                                                                                                                                     |
| Activity, search                                                                               | `pocket.brand`, `search`                          | _Aucune opération pour « vétérinaire »_                    | text button _Effacer la recherche_                                                                                                                                                        |
| Comptes, no pots                                                                               | Épargne `fill`, `savings`                         | _Pas encore de poche_                                      | _Une poche met de l’argent de côté pour un projet._ + _Créer une poche_                                                                                                                   |
| Abonnements                                                                                    | `pocket.brand`, `autorenew`                       | _Aucun abonnement_                                         | _Coche « Abonnement » sur une dépense à date fixe pour la voir ici._                                                                                                                      |
| Rapports, first month                                                                          | `pocket.brand`, `bar_chart`                       | _Les rapports apparaissent après ton premier mois clôturé_ | none                                                                                                                                                                                      |
| Plan, no lines yet                                                                             | `pocket.brand`, `edit_note`                       | _Ton plan est vide_                                        | one button: _Reprendre les premiers pas_ while setup is unfinished, else _Ajouter une ligne_; none on Android while Plan is read-only ([plan.md](../screens/plan.md#states))              |
| A destination not built yet (placeholder: Android Activité, Comptes; web sidebar destinations) | `pocket.brand`, the destination's navigation icon | _Cet écran arrive bientôt._                                | none. The header keeps the destination's title; the headline is the sentence, never the title again. Android Home's placeholder has no title (Home's header holds the month, not a title) |
| Web, page not found (`not-found`)                                                              | `pocket.brand`, `search_off`                      | _Cette page n’existe pas._                                 | _Aller au plan_                                                                                                                                                                           |
| Web, unexpected error (`error`)                                                                | error variant, `cloud_off`                        | _Le serveur ne répond pas. Réessaie dans un moment._       | _Réessayer_                                                                                                                                                                               |

On Home, the empty state replaces the hero card, so the composition is the screen's only blue; on screens with no brand surface it is the only blue mark too.

**Behavior.** No animation on appear beyond the screen's own transition. The action is the one obvious next step; when there isn't one, there's no button.

**Accessibility.** Headline is a heading; the pocket and its symbol are decorative; the body is read after the headline; the button is a normal focus stop. Color is never the only cue: the headline says what's empty.

**Don't.** Add an illustration, a mascot, a joke or a second button. Use the highlighter. Put a lone icon without its pocket. Show an empty state for a section that can simply be hidden (_Hors plan_ with nothing in it disappears instead).

---

## Strings

Every string this file uses is in [../09-content.md](../09-content.md#copy-library), most of them under [Component copy](../09-content.md#component-copy).

## Decisions

Resolved while reconciling the docs:

- Keypad width: 04-layout says a quarter of the keypad (4 columns).
- Year grid rows: 48px (`size.yearGridRow`), real over planned: `amount.small` over `amount.caption` plus padding doesn't fit 40px. One continuous timeline, no year switcher; the current month opens as the fourth visible column.
- The "progress ring" phrase is gone from 02-color.
- Coming months: the bar follows 08 (length = margin); the label is _Dépenses prévues_ in both files.
- ~~Hero digits stay `pocket.ink`; the exception is written into 02-color.~~ Superseded by the rebrand: the digits are `pocket.onHeroSwipe` on the full swipe inside the brand card.
- Loan start months: the month picker allows a past _À partir de_ on bill lines with an end month ([../patterns.md](../patterns.md#pickers)).
- Home banner: specified above ([Home banner](#home-banner)); headline without a final period, `space.2` below the header, the hero's `space.10` measured from the banner's bottom. The action stays inline, before `close`; on Android it goes under the text, end-aligned, when the headline doesn't fit two lines beside it, and from 130 % text.
- Month picking: one month list everywhere (bottom sheet on Android and web compact, popover listbox on web medium+), not an M3 menu or a 3×4 grid: it carries each month's dates, its pencil or highlighter, and _Clôturé_, _À venir_ or _En cours_ (no status dot since D38), which a menu item can't hold. Used by the month heading and every month field.
- Month switcher (Android): _Modifié après clôture_ is the first line of the content under the header, not a third line inside it.
- Account picking: from Add's account chip and transaction edit, a bottom sheet (Android, web compact) or popover listbox (medium+) of [Account row](#account-row) picker rows; in forms (line editor, transfer _De_ / _Vers_), the Pocket select trigger opening a menu with the same rows. The selected picker row is marked by `check` in the avatar, not a filled row (a `secondaryContainer` row would swallow the `secondaryContainer` avatar).
- Default account: _par défaut_ is part of the meta line (_Compte courant, par défaut_), not a badge; a badge after the name doesn't fit a 360dp row.
- Pot tiles: one column on every width, `space.3` apart, container `pocket.object`; no grid of cards on web. Pot tiles are the only cards. On Comptes and setup step 3, pots are rows nested under their account since the visual hierarchy audit (A1), so the tile remains where a pot is chosen on its own.
- Entry options: one horizontally scrolling chip row on Android (labelled chips are about 128dp, _Compte courant_ about 162dp, so no fixed set fits 328dp); unset _Description_ and _Étiquettes_ chips are icon-only to keep it short; date quick choices are _Aujourd’hui_, _Hier_, _Autre date…_ (no _Avant-hier_).
- ~~Sync status on web: offline is the only state (web has no queue, so no count, sending or failed state); sidebar item _Synchronisation_ above _App Android_ at expanded, icon-only rail status at medium, banner only at compact.~~ Superseded by local-first (patterns.md D14): the sidebar item and the rail's icon take the range line's offline, sending and failed states, still without a count.
- Coming month row: no track behind the hatched bar; projection chips are 24dp labels with an 18dp icon, not avatars.
- Ordinateur (4 × 300 €) illustrates the instalment components only and is left out of every baseline figure; counting it would lower December's hero by 300 € ([Decisions](../screens/README.md#decisions), 17).
- Leftover choice: _Clôturer [mois]_ stays enabled with no choice made; tapping it shows _Choisis quoi faire du reste_ on the group, like every save button ([../patterns.md](../patterns.md#decisions), 17).
- ~~Month switcher: _Ce mois-ci_ sits at the end of the switcher's row; on Android Home, where the switcher is the title, it becomes the icon button `today` (_Revenir à ce mois-ci_), since a text button doesn't fit at 360dp.~~ Superseded by D38: the back-to-now accessory _Revenir à décembre_ above the dock (Android, web compact) and the text button _Revenir à décembre_ at the end of the month row (web medium+). The status dot went too: `task_alt` marks a closed month, pencil a future one, the highlighter swipe the current one.
- Group header: the progress variant is for the weekly check-in only; Plan never shows real amounts.
- Pot tile: the _180 € à reprendre_ line is plain text with no chevron and no nested control; it is reached through the tile's own actions (TalkBack custom action, web action list). The dashed `pocket.pencilLine` treatment is for the owed bar segment.
- ~~Pots on web: tiles in one column on Comptes; the list-detail left pane lists pots as 72dp rows.~~ Superseded by the visual hierarchy audit (A1): pots are nested rows under their account on every width, 72dp two-line rows in the list-detail pane.
- Provision on Home: an upcoming row with a Mimosa `savings` circle avatar, like any bill-like line; the pocket shape is for pots only.
- Account row: archived accounts are hidden from Comptes and reached from _Comptes archivés_ in the overflow; the setup variant puts a trailing `edit` after the balance; a selected web row turns the avatar container `surface`.
- Move money: the capped button stays within 40 characters (_Prendre 29,17 € sur la provision_); the amount field shows the capped amount and its helper says why.
- Weekly line in Plan: the monthly total is the figure (_155 €_), _35 € par semaine_ is the meta, as plan.md shows. With a day, the meta names it: _140 €_ over _35 € chaque mercredi_.
- Rows with _Valider_ or an over-plan action: 88dp is a minimum; rows grow to fit.
- Meta icons follow their words; `sell` precedes the tag name; `schedule` follows _À valider_.
- Transaction row example: two lines, as in activity.md; a third line appears only for a non-default account, which no example row needs.
- Day header: one line when it fits (it does at 360dp with the income); the income wraps to a second line only when it doesn't. _Avant Pocket_ entries get a day-level header.
- Group header spoken label: no _développé_; the expanded state says it.
- Reste du mois in the leftover choice: `labelLarge`, `onSurfaceVariant`. Android close buttons in the flow: Medium, full width.
- Close line row: the difference sits end-aligned beside _prévu_ when it fits, else wraps to a third line.
- Year grid: the component's figures are the example (Sorties sept./oct. 52/55, Hors plan 37/41); closed months show current figures with `edit_calendar` on the header and on the changed cell (novembre's _Hors plan_), while novembre's _Fin du mois_ keeps the close day's 126,40 € (shown 126), as the month close and Reports do. A cell click goes straight to Activity or the line editor, with no popover.
- Coming month row: _Marge prévue_ and the figure sit end-aligned on the month's line, wrapping together when needed; spoken parts are joined with commas.
- Subscription totals: _par mois_ = _par an_ ÷ 12; at phone width the yearly-total note keeps each ending subscription's end. Web stacks the two figures `space.1` apart, like Android.
- Schedule summary: segments drop one at a time as the width requires: bounds, mode, day, months.
- Setup progress: six segments, five when setup runs on the first day of the budget month; spoken progress uses screen titles, the skip announcement step names.

Settled by the owner, December 2026:

1. **Weekly lines in move money** are offered as sources and targets; a move writes an extra amount for this month ([../../spec/02-concepts.md](../../spec/02-concepts.md#weekly-lines)).
2. **From a negative hero**, the move money sheet offers only unsettled savings lines, the only sources that raise _Reste à dépenser_.
3. **A pot shows the bank's figure** (Voyage 1 800 €) with _180 € à reprendre_ under it; the bar fills to the available part and projections use it (_à ce rythme 2 820 € en juin_).
4. **Day header totals** count spending only, bills included; income is added as _… entrés_.

Settled with the rebrand, December 2026 ([spec](../../superpowers/specs/2026-12-08-rebrand-design.md)):

5. **The hero is an _Encre_ pocket card** with the digits in ink on a full yellow swipe, the same in light and dark (owner's choice); summary figures sit inside the card in `pocket.onBrand`. Supersedes the lower-half stroke geometry.
6. **Keypad keys are `corner.large` squares on a base**, white with `pocket.pressBaseKey`, the save key _Encre_ on `pocket.pressBasePrimary`; no morph.
7. **Pot tiles are white pocket cards** and avatars sit on the group `fill` (`onFill` icon).
8. **Empty states show a pocket** in the context's color with one symbol; the Home-before-setup outline pocket is gone.
9. **The month switcher highlights the current month's name** (text-box fill), as the month list already did.
