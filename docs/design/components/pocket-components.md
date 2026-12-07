# Pocket components

The components Pocket builds itself because Material 3 has no equivalent. Everything else (buttons, chips, fields, sheets, dialogs, snackbars, navigation) is native Material 3 Expressive, themed, and specified in [system-components.md](system-components.md). Rule from [01-direction.md](../01-direction.md#visual-principles): a custom component needs a reason, and the reason is written here, one line per component.

How to read a section:

- **Why custom** is the one-line justification. If Material 3 ever ships the thing, the section is deleted and the native component is used.
- **Tokens** use the names from [02-color.md](../02-color.md), [03-typography.md](../03-typography.md), [04-layout.md](../04-layout.md), [05-shape-elevation.md](../05-shape-elevation.md) and [06-motion-haptics.md](../06-motion-haptics.md). No hex values appear in this file; if a component seems to need one, the token is missing and goes into [tokens.json](../tokens.json) first.
- **Screen reader** examples are the exact French a screen reader should hear. The spoken money format is defined once, in [Money](#money), and every other component builds on it.
- French strings come from [09-content.md](../09-content.md). Component-specific strings are under [Component copy](../09-content.md#component-copy). Strings are written with a straight apostrophe here for readability; the UI renders `’` and the no-break spaces described in [03-typography.md](../03-typography.md#french-typography-details).

Where they're built ([11-platforms.md](../11-platforms.md#what-renders-natively-vs-in-react-native)): on Android every component here is React Native (Reanimated 4 for springs, `react-native-svg` for hatches and stripes, to be added with `npx expo install`), hosting native Expo UI children where noted (a `Switch` in a row, a `ModalBottomSheet` around a list). On web they are React components styled with Tailwind 4 utilities generated from the tokens. Formatting (money, dates, schedule summaries, spoken labels) lives once in `packages/shared` and is used by both apps, so Android and web say exactly the same thing.

## Example data

All examples use the same data as the screen specs: **Thursday 10 December 2026**, budget month *Décembre* (5 déc. → 4 janv., 31 days, 26 left including today), week of Monday 7 to Sunday 13 December (4 days left).

| Thing | Values |
|---|---|
| Home | *Reste à dépenser* 785,65 €, 30,21 € par jour, 120,86 € cette semaine |
| Courses (group Courses, Menthe) | weekly, 35 € a week, so 155 € in December (35 × 31 ÷ 7); 22,00 € this week, 64,30 € this month; default account Carte titres-restaurant |
| Sorties (Sorties, Abricot) | 60 € a month, 80,00 € spent: 20 € over |
| Carburant (Transport, Bleuet) | 80 € a month, 50,00 € spent |
| Cadeaux (Cadeaux, Pivoine) | 120 € a month with rollover, 30 € carried from November, so 150 € in December; 45,00 € spent |
| Animaux (Animaux, Cacao), Coiffeur (Santé, Lagon) | 40 € (12,90 € spent), 25 € (nothing spent) |
| Loyer (Logement, Ardoise) | 780 €, prélevé le 5, automatique, paid |
| Électricité (Logement) | 68 € planned, prélevé le 10, à valider; confirmed later at 71,20 € |
| Téléphone, Netflix (Abonnements, Lilas) | 15,99 € le 12, 13,49 € le 15, automatique |
| Salaire, Titres-restaurant (Revenus, Olive) | 2 400 € reçu le 5, 180 € on the meal-voucher card |
| Voyage (pot in Livret A, Épargne, Mimosa) | 1 800 € of 3 000 €, objectif juin, savings line 200 € a month, paid on the 5th |
| Provision assurance auto (pot) | 29,17 € a month, prélevé le 28, à valider; the 350 € bill lands in July |
| Prêt auto | 216 € le 10, reste à payer 3 240 € (fin en mars 2028), started April 2024 |
| Prêt étudiant | 95 € le 15, reste à payer 1 235 € (fin en décembre 2027), started January 2025 |
| Ordinateur | paiement en plusieurs fois, 4 × 300 €, 2 paid |
| Accounts | Compte courant (default) 1 482,35 €, Livret A 6 200,00 €, Carte titres-restaurant 143,50 €, Espèces 40,00 € |
| Pending | 180 € à reprendre de la poche Voyage (train tickets paid with the pot) |
| November | closed, leftover 126,40 € sent to Voyage, then *Modifié après clôture : −12 €* |

## Index

| Component | Used on |
|---|---|
| [Money](#money) | Everywhere an amount appears |
| [Hero amount](#hero-amount) | Home |
| [Summary figures](#summary-figures) | Home |
| [Line progress](#line-progress) | Home, Activity (line filter header), weekly check-in, Plan (line detail) |
| [Line row](#line-row) | Home, Plan, weekly check-in |
| [Group header](#group-header) | Plan, weekly check-in, line picker sheet, year grid (as subtotal row) |
| [Avatars](#avatars) | Every row; line picker chips |
| [Transaction row](#transaction-row) | Activity, line and account detail, search results, weekly check-in |
| [Day header](#day-header) | Activity, account detail |
| [Upcoming row](#upcoming-row) | Home (À venir ce mois-ci), weekly check-in (next week) |
| [Keypad](#keypad) | Add (Android, compact web), *Valider* sheet, balance correction (Android) |
| [Amount entry](#amount-entry) | Add, *Valider* sheet, balance correction, move money sheet |
| [Line picker](#line-picker) | Add, transaction edit, weekly check-in (giving a line to hors plan expenses) |
| [Entry options](#entry-options) | Add |
| [Pot tile](#pot-tile) | Comptes, pot picker, month close (pot choice) |
| [Account row](#account-row) | Comptes, account picker, setup |
| [Loan row](#loan-row) | Comptes |
| [Pending transfer row](#pending-transfer-row) | Comptes, pot detail, transaction detail, month close |
| [Month switcher](#month-switcher) | Home, Activity, Plan, Rapports (web) |
| [Sync status](#sync-status) | Android top app bars (Home, Activity); web sidebar |
| [Home banner](#home-banner) | Home |
| [Coming month row](#coming-month-row) | À venir (Les mois à venir) |
| [Year grid](#year-grid) | À venir, Vue année (web) |
| [Close line row](#close-line-row) | Month close |
| [Leftover choice](#leftover-choice) | Month close |
| [Move money sheet](#move-money-sheet) | Home, line detail, weekly check-in |
| [Schedule summary](#schedule-summary) | Plan, line detail, Abonnements, upcoming rows (accessibility label) |
| [Subscription totals](#subscription-totals) | Abonnements |
| [Instalment progress](#instalment-progress) | Plan (line detail), Comptes (in the loans section) |
| [Setup progress](#setup-progress) | Premiers pas |
| [Empty state](#empty-state) | Every list and screen that can be empty |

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

**Inputs** (described, not code): the value in cents; the **kind** (*real* or *planned*); the **style** (one of the amount styles); the **sign mode**; the **cents mode**.

**Kind.**

| Kind | Color | Font (Android static instance) | Slant | Weight |
|---|---|---|---|---|
| Real (ink) | `pocket.ink` | `PocketNum-Medium` / `PocketNum-SemiBold` | `slnt 0` | the style's weight |
| Planned (pencil) | `pocket.pencil` | `PocketNum-Pencil` (body sizes) / `PocketNum-PencilLarge` (title and display sizes) | `slnt −10` | style weight −50 |

On web the same axes are set with `font-variation-settings`; `tnum` and `lnum` are always on.

**Styles.** `amount.display`, `amount.title`, `amount.body`, `amount.small`, `amount.caption` from [03-typography.md](../03-typography.md#amount-styles). The two oversized styles have their own components: `amount.hero` ([Hero amount](#hero-amount)) and `amount.entry` ([Amount entry](#amount-entry)). `amount.key` is only used by the [Keypad](#keypad).

**Sign modes.**

| Mode | Shows | Used in |
|---|---|---|
| `spending` | expenses unsigned; income and refunds with `+` | Activity, day totals, line detail lists |
| `ledger` | always signed, `−` out, `+` in | account history, adjustments anywhere |
| `negativeOnly` | `−` only when below zero | margins, leftovers, the hero, balances |
| `none` | never signed | plan amounts, targets, *sur 155 €* |

The minus is U+2212. A zero is never signed.

**Cents modes.**

| Mode | Rule | Example |
|---|---|---|
| `always` | default for real amounts | `35,00 €`, `0,00 €` |
| `hideZero` | default for planned amounts | `35 €`, `116,67 €`, `0 €` |
| `euro` | rounded to the euro, no `€` (the column or axis says *€*) | `1 235` |

`euro` is only allowed in the [Year grid](#year-grid) and charts, where the exact value is one tap or hover away.

**States.**

| State | Rendering |
|---|---|
| Default | as above |
| Pending sync (Android) | unchanged: the row says it's pending, the number doesn't |
| Disabled (inside a disabled control) | `onSurface` at 38%, slant kept |
| Highlighted (search match on an amount) | `pocket.highlight` behind the matched digits, `pocket.onHighlight` text, weight +100 |
| Changing | the new value cross-fades (`spring.effects.default`); only the hero rolls ([06-motion-haptics.md](../06-motion-haptics.md#the-signature-moment-the-number-settles)) |

**Screen reader.** Each amount exposes a spoken label built from the same value, never read from the visible text:

| Visible | Spoken |
|---|---|
| `1 234,56 €` | *1234 euros 56* |
| `35,00 €` (real) | *35 euros* |
| `35 €` (planned) | *35 euros prévus* |
| `0,50 €` | *50 centimes* |
| `1,00 €` | *1 euro* |
| `−48,00 €` | *moins 48 euros* |
| `+2 400,00 €` | *plus 2400 euros* |

Rules: digits without a group separator (a narrow no-break space makes TalkBack read the groups as separate numbers); *euro* singular for 1; zero cents are not spoken; *prévus* follows every planned amount unless the sentence already says it once for a pair (*sur 155 prévus*). Composite components (rows) combine these into one sentence; the amount itself is then not a separate focus stop.

**Platform notes.** Android: one `Text` with `fontVariant: ['tabular-nums']` and the static instance for the kind. Web: a `<span>` with `aria-label` only when it stands alone; inside a row the row's label carries it. Both call the same formatter in `packages/shared` (`Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })` plus Pocket's rules).

**Do.** Right-align amounts in lists so the commas line up. Put real before planned in a pair (*64,30 € sur 155 €*).

**Don't.** Color an amount to judge it. Slant a real amount for emphasis. Abbreviate (*1,2 k€*). Pad a planned amount with `,00`. (`hideZero` applies per value, so a planned column can mix `35 €` and `116,67 €`; that's expected.)

---

## Hero amount

**Purpose.** *Reste à dépenser* on Home: the one number the app exists to answer, with the highlighter swipe behind it.

**Why custom.** It's the app's signature image: oversized variable-axis numerals, a drawn highlight with exact geometry, an odometer roll and shrink-to-fit; no M3 component does any of this.

**Anatomy.**

```
                 Reste à dépenser                 ← label, labelLarge, onSurfaceVariant
           ┌──────────────────────────────┐
           │  785,65 €                    │       ← amount.hero (euros) + amount.heroCents (,65 €)
      ╭────┴──────────────────────────────┴──╮
      │░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│   ← highlight: behind the lower half of the digits
      ╰──────────────────────────────────────╯
           ↑ baseline
```

Parts, top to bottom: label, figure (euros in `amount.hero`, the `,65 €` part in `amount.heroCents`, baseline-aligned, `onSurfaceVariant`), highlight (behind the figure), then [Summary figures](#summary-figures) or the state sentence.

**The highlight, exactly.** Measured from the rendered digits, not from the text box, so it stays right at any size and font scale. `H` is the cap height of the hero digits (lining figures share the cap height): at 64sp on Android, about 46dp; at 88px on web, about 63px. Read the real value from the font at build time (Android `onTextLayout` line metrics; web the CSS `cap` unit).

| Property | Value | At 64sp (Android) | At 88px (web) |
|---|---|---|---|
| Height | 0.45 H, rounded to 2dp | 20dp | 28px |
| Vertical position | bottom edge 0.08 H below the baseline; top edge 0.37 H above it, so it sits on the lower half of the digits | bottom 4dp under the baseline | bottom 5px under the baseline |
| Horizontal extent | from the left ink edge of the first digit to the right ink edge of `€`, plus **6dp past each side** | figure width + 12dp | figure width + 12px |
| Start (left) end | `corner.extraSmall` (4dp) on both corners | 4dp | 4px |
| Finish (right) end | `corner.medium` (12dp), clamped to half the height | 10dp | 12px |
| Rotation | **−1°** around its center (the right end rises slightly) | | |
| Skew | horizontal skew of −6°, so both ends lean like the chisel tip of a highlighter | | |
| Color | `pocket.highlight` | | |
| Layer | behind the figure; the digits keep `pocket.ink` (they're only half on the highlight, and ink passes contrast on both the page and the highlight in both themes) | | |

On a wrapped hero (see shrink-to-fit) the highlight covers the euros line only.

**Variants (states of the figure).**

| State | Figure | Highlight | Below the figure |
|---|---|---|---|
| Positive | ink, `785,65 €` | yes | [Summary figures](#summary-figures) |
| Zero | ink, `0,00 €` | none | *Plus rien à dépenser jusqu'au 4 janvier.* then summary figures at `0,00 €` |
| Negative | ink, `−48,00 €` (real minus) | none | *48 € de plus que le plan ce mois-ci.* and the text button *Prendre sur une autre ligne* ([Move money sheet](#move-money-sheet)); summary figures hidden |
| Closed past month | label *Reste du mois*, the snapshot leftover in ink | none | status line *Clôturé, envoyé à la poche Voyage* |
| Future month | label *Marge prévue*, figure in **pencil** (slanted, `pocket.pencil`, weight −50 on the hero instance) | none | nothing |
| Loading, no cache | a `surfaceContainerHigh` block the size of the figure, `corner.small` | none | skeleton |

Removing the highlight is the whole overspend signal on the hero. No stripes, no color, no icon ([02-color.md](../02-color.md#the-highlighter-where-its-allowed)).

**Tokens.** Label `labelLarge`, `onSurfaceVariant`. Figure `amount.hero` (Android 64/68, web 88/92, wght 600, `wdth 110`, `ROND 100`, `opsz 144`, tracking −1.5%), cents `amount.heroCents` (50%, wght 500). Space: `space.10` above the block, `space.2` label to figure, `space.5` figure to summary figures. Android uses `PocketHero-SemiBold` and `PocketHero-Medium`.

**Shrink-to-fit.** Measure at full size. If the figure plus the 12dp of highlight overhang is wider than the available width, step the size down 2sp at a time to the floor (44sp Android, 56px web). If it still doesn't fit, the `,cents €` part moves to a second line, right-aligned under the euros, keeping its half size. Never truncate, never ellipsize. Font scaling applies first (nonlinear, the hero is already large), then shrink-to-fit.

**Alignment.** Centered on Android (label, figure and summary figures share the center axis). Left aligned on web: the label, the figure's left ink edge and the summary figures share the page's left edge; the highlight's 6px overhang goes into the margin, like a real highlighter stroke starting just before the word.

**Behavior and motion.**

- **The number settles** after an expense or any change while Home is visible: digit columns roll like an odometer, rightmost first, staggered 30ms, `spring.spatial.default`; the highlight redraws left to right in 280ms (`spring.effects.default`) starting when the digits are 70% through. Full choreography in [06-motion-haptics.md](../06-motion-haptics.md#the-signature-moment-the-number-settles). The redraw is a clip that grows from the left edge, never a horizontal scale (scaling would squash the rounded ends).
- Crossing to zero or below: the highlight fades out (`spring.effects.slow`) instead of redrawing; the sentence fades in. Crossing back above zero: the highlight draws in.
- Changing month: the figure cross-fades, it does not roll. The highlight appears only on the current month.
- Opening Home with cached data: no animation; numbers update in place.
- Tap: opens the breakdown sheet *D'où vient ce chiffre* (web: a popover anchored to the figure). The hero is a button for that reason, with a 48dp minimum target covering label and figure.
- Reduced motion: the roll becomes a cross-fade, the highlight appears without the swipe.

**Platform notes.** Android: React Native. The highlight is a `View` positioned from `onTextLayout` metrics, per-corner radii, transforms for rotation and skew; the roll is one Reanimated column per digit. Web: the highlight is an absolutely positioned element sized in `cap` units; the roll uses per-digit columns with `translateY` and the web spring approximations.

**Accessibility.**

- One focusable element with role *button* and the heading level from the screen spec. Label: *Reste à dépenser : 785 euros 65, jusqu'au 4 janvier.* Hint: *Voir le détail*.
- Negative: *Reste à dépenser : moins 48 euros. 48 euros de plus que le plan ce mois-ci.* Zero: *Reste à dépenser : 0 euro. Plus rien à dépenser jusqu'au 4 janvier.* Future: *Marge prévue pour janvier : 702 euros 35, prévu.*
- A polite live region announces the new value once after a change, not each digit of the roll.
- The highlight is decorative: hidden from accessibility services. Its meaning (positive) is also in the number and the absence of the overspend sentence.
- Contrast: ink digits on the page 16.3:1 / 14.3:1; on the highlight 13.2:1 light, 7.2:1 dark.

**Do.** Keep exactly one hero in the app. Keep the cents visible even at `,00` so the width doesn't jump as you spend.

**Don't.** Add a ring, chart, or trend arrow around the hero ([08-data-viz.md](../08-data-viz.md#inventory) rules out a ring). Use the highlighter anywhere else on Home. Animate the hero when nothing changed.

---

## Summary figures

**Purpose.** *par jour* and *cette semaine* under the hero: "can I afford this today, this week?"

**Why custom.** A pair of derived figures tied to the hero's states and motion; a list item or card would make them heavier than they are.

**Anatomy.**

```
Android (centered, two columns, space.6 between)     Web (left aligned, one line)

      30,21 €          120,86 €                      30,21 € par jour     120,86 € cette semaine
      par jour         cette semaine
```

**Tokens.** Figures `amount.title`, ink (they're computed from real data, not planned). Labels `bodyMedium`, `onSurfaceVariant`. Android: two equal columns, figure above label, `space.1` between them, `space.6` between columns, no divider. Web: inline, label after figure with `space.1`, `space.6` between the two pairs.

**Rules.**

- Computed from unrounded values, displayed **rounded down to the cent**, so they never promise more than the hero holds.
- *cette semaine* counts only days of the current week that are in this budget month.
- Hidden when the hero is negative (a negative daily figure means nothing). At zero they show `0,00 €`.
- On the last day of the week or the month, when *cette semaine* would equal *par jour*, only *par jour* shows.
- Not shown on past or future months.

**Behavior.** Cross-fade to new values (`spring.effects.default`) during the settle; they never roll. Tap opens the same breakdown as the hero, scrolled to the division line (*785,65 € pour 26 jours*, *4 jours restants cette semaine*).

**Accessibility.** One focus stop for the pair, read after the hero: *30 euros 21 par jour, 120 euros 86 cette semaine.* Button role, hint *Voir le détail*. Touch target covers both columns, min 48dp tall.

**Don't.** Highlight them, slant them, or add a third figure.

---

## Line progress

**Purpose.** The bar under a spending line: how much of the plan is used, and by how much it went over.

**Why custom.** M3's linear progress indicator is a loading control (and the Expressive one is wavy); Pocket's bar is data with a plan mark, overspend stripes, a rollover marker and a changing scale.

**Anatomy.**

```
Under plan        ████████████████░░░░░░░░░░░░░░░░     fill = spent / planned
At plan           ████████████████████████████████
Over plan         ███████████████████████│╱╱╱╱╱╱╱╱     scale = spent; tick at the plan
Rollover          ██████████░░░░░░░░░░░░░╎░░░░░░░░     ╎ = where the carried amount starts
Zero plan, spent  │╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱╱     everything is over
Zero plan, none   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░     empty track, sentence says why
```

**Tokens.**

| Part | Token |
|---|---|
| Height | 6dp (`size.progressBar`), `corner.full` |
| Track | `surfaceContainerHigh` |
| Fill | the line's group `accent` |
| Plan mark | 2dp wide, 10dp tall (2dp above and below the bar), `onSurface`, `corner.full` |
| Overspend segment | `pocket.over` stripes on `pocket.overTrack`: 45° (bottom-left to top-right), 1.5dp lines, 4dp spacing |
| Rollover marker | 1dp gap in the track plus a 2dp × 10dp tick in `pocket.pencilLine` |
| Minimum visible fill | 6dp (a 1 € expense on a 500 € line still shows a dot) |

**Variants.**

- **Monthly bar**: spent this budget month against the month's planned amount (after overrides and rollover). Full row width.
- **Weekly bar**: spent Monday to Sunday against the weekly amount, whichever budget months the days fall in. Same geometry; on Home it's the row's main bar (weekly lines lead with the week, see [Line row](#line-row)).
- **Unplanned (hors plan)**: no bar. There's no plan to measure against.

**Rules.**

- **Under or at plan**: the track is the plan; the fill is spent ÷ planned.
- **Over plan (scale rule)**: when spent > planned, the full track becomes the *spent* amount. The plan mark sits at planned ÷ spent; the fill runs to the mark; stripes run from the mark to the end. So the further over, the further left the mark moves, and the bar never grows past its row. The mark never sits closer than 8dp to the start, so a line 10 times over still shows its mark.
- **Rollover**: when a carry raised this month's plan (Cadeaux 120 € + 30 € = 150 €), the track is the whole 150 € and the marker sits at 120 ÷ 150. A negative carry (overspend carried in) lowers the plan and shows no marker; the row's text says it (*30 € en moins, reportés de novembre*).
- **Zero plan** (an override to 0, or a once line not in this month): spent > 0 draws the whole bar as stripes with the plan mark at the start; nothing spent draws the empty track, and the row says *Rien de prévu ce mois-ci*.
- Group colors identify, they never rate: the fill color doesn't change when the line is over.

**States.** Default; over (stripes); loading (track only, no fill, no animation); future month (no bar at all: a future month has nothing spent, rows show *155 € prévus*); closed month (final values, no animation).

**Motion.** Length changes use the **standard** spring (`MotionScheme.standard()`, spatial default): a bar must never visibly pass its true value. Going over: the fill reaches the plan, the mark appears, then the stripes slide in from the mark. First display: no grow-in on Home (cached numbers appear in place); grow from zero on first display elsewhere, staggered 20ms per row, as in [08-data-viz.md](../08-data-viz.md#building-charts). Reduced motion: instant.

**Platform notes.** Android: `View` track and fill; stripes and hatch as a `react-native-svg` pattern. Web: one element with the fill as a child and the stripes as a repeating linear gradient, or inline SVG. High contrast: stripes use `outline`; forced colors: stripes become `CanvasText`.

**Accessibility.** The bar is not its own focus stop: the row's label carries the values ([10-accessibility.md](../10-accessibility.md#structure)). It still exposes progress semantics to the row (value and range in euros, never a bare percentage), so TalkBack's progress reading matches the sentence. Overspend never relies on the stripes alone: the plan mark, the sentence *20 € de plus que prévu* and the spoken label all say it.

**Do.** Keep every bar in a list on the same left edge and width so they compare.

**Don't.** Turn the fill red, orange or grey when over. Show a percentage instead of euros. Put a bar on an income line or an unplanned row.

---

## Line row

**Purpose.** One budget line in a list: what it is, how much is spent or due against the plan, and what to do about it.

**Why custom.** M3 list items have no slot for a paired real/planned amount, a progress bar, an overspend sentence with an action and a weekly reading; composing them in a native list item would fight its fixed layout.

**Anatomy (Android, Home, monthly line).**

```
┌──────────────────────────────────────────────┐
│ (◎)  Sorties                        80,00 €  │  name bodyLarge; real amount amount.body ink
│                                     sur 60 €  │  plan: amount.small, pencil
│      ████████████████████│╱╱╱╱╱╱╱            │  Line progress
│      20 € de plus que prévu                   │  bodyMedium, pocket.over
│      Prendre sur une autre ligne              │  text button, primary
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

Name column 160 to 200px, bar fills the middle (min 120px), amounts right-aligned in a 160px column. The sentence and action sit under the bar.

**Variants.**

| Variant | Where | Trailing | Below the name |
|---|---|---|---|
| Spending, monthly | Home, check-in | real `amount.body` ink + *sur 60 €* `amount.small` pencil | bar, state sentence |
| Spending, weekly | Home, check-in | this week's real + *sur 35 €* | *Cette semaine*, weekly bar, month line |
| Dated (bill, income, savings) | Plan, line detail | planned, pencil, until settled; then real, ink | [Schedule summary](#schedule-summary) or settled date |
| Plan | Plan list | planned per its frequency, pencil (*35 €* for a weekly line, the unit is in the summary) | [Schedule summary](#schedule-summary) |
| Unplanned | Home (*Hors plan*) | total real, ink | *3 dépenses* |

**States.**

| State | Change |
|---|---|
| Under plan | default |
| Exactly at plan | sentence *Tout est dépensé* in `bodyMedium`, `onSurfaceVariant` |
| Nothing spent | trailing *Rien dépensé* in `bodyMedium` pencil color (not slanted: it's words), plan under it; empty track |
| Over | stripes, sentence *20 € de plus que prévu* (`pocket.over`), action *Prendre sur une autre ligne*. Weekly line over its week: *8 € de plus cette semaine* |
| Rollover | `redo` icon 18dp after the planned amount (*sur 150 €* ⟲); meta *dont 30 € reportés de novembre* |
| Due (dated, automatic off, due today or overdue) | trailing pencil amount, meta `schedule` *À valider*; on Home such lines appear as [Upcoming rows](#upcoming-row) instead |
| Settled (dated) | trailing real in ink; meta *Prélevé le 5 déc.* (bill), *Reçu le 5 déc.* (income), *Versé le 5 déc.* (savings) |
| Archived | Plan only, in a collapsed *Archivées* section at the end of the group: name and amounts `onSurfaceVariant`, meta *Archivée*, no bar |
| Pressed / hovered / focused | M3 state layer over the whole row (`onSurface` 10% / 8% / 10%), web focus ring around the row, `corner.small` |
| Selected (web list-detail) | `secondaryContainer` row background, `onSecondaryContainer` text |
| Loading | skeleton: 40dp circle and two `surfaceContainerHigh` bars, static |

**Tokens.** Row padding `space.4` horizontal, `space.3` vertical; avatar 40dp, `space.4` to the text; bar starts at the text's left edge; `space.2` between text and bar, `space.2` bar to sentence. Min height 72dp (two-line), 88dp with a bar. Hairline dividers: none on Home (whitespace between rows is `space.2`); 1dp `pocket.divider` inset 72dp in Plan's long lists.

**Behavior.** Tap: Activity filtered to the line for the month (Home), or the line editor (Plan). The action button is its own target. Plan rows on web support drag to reorder with *Monter* / *Descendre* menu equivalents ([10-accessibility.md](../10-accessibility.md#touch-and-pointer)). Order is plan order, never by how full a line is, so the eye finds *Courses* in the same place every time.

**Platform notes.** At 130% font scale and above, the trailing amounts move under the name instead of truncating it ([03-typography.md](../03-typography.md#scaling)). Web: rows are `<li>` inside a list with a heading; the action is a real `<button>`.

**Accessibility.** One focus stop, one sentence:

- *Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu.* Custom action: *Prendre sur une autre ligne*.
- *Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus.*
- *Carburant, 50 euros dépensés sur 80 prévus, reste 30 euros.*
- *Coiffeur, rien dépensé sur 25 euros prévus.*
- *Cadeaux, 45 euros dépensés sur 150 prévus, dont 30 reportés de novembre, reste 105 euros.*
- *Loyer, 780 euros, prélevé le 5 décembre.*

**Do.** Keep the action in the row only when the line is over. Keep real before planned.

**Don't.** Reorder rows by usage. Collapse the overspend sentence into an icon. Use a card per line.

---

## Group header

**Purpose.** Titles a group of lines in Plan, the weekly check-in and the line picker sheet, with the group's identity and its total.

**Why custom.** M3 has list subheaders but no subheader carrying a group avatar, a real/planned total pair and an expand control.

**Anatomy.**

```
(◉) Logement                     848,00 € sur 848 €    ⌄
 24dp avatar, titleSmall          amount.small pairs   expand (Plan only)
```

**Variants.**

| Variant | Trailing | Where |
|---|---|---|
| Plan | planned total for the month shown, pencil; chevron | Plan |
| Progress | real total ink + *sur* planned pencil | weekly check-in, Plan's current month on web |
| Picker | none | line picker sheet |
| Subtotal row | real and planned per month | [Year grid](#year-grid) |

**Tokens.** Avatar 24dp ([Avatars](#avatars)), `space.2` to the name. Name `titleSmall`, `onSurface`. Height 48dp; `space.8` above (it starts a section), `space.2` below. No divider, no background.

**States.** Collapsed / expanded (Plan): chevron rotates 180° (`spring.spatial.fast`), content height animates (`spring.spatial.default`). Empty group: the row stays, with *Aucune ligne dans ce groupe* and *Ajouter une ligne* under it. Hover / pressed / focus: state layer, web focus ring.

**Accessibility.** Heading role (level 3 under the screen's section headings). Expandable headers are also buttons with *développé* / *réduit* state: *Logement, 3 lignes, 848 euros prévus, développé.*

**Don't.** Fill the header with the group color. Use caps or tracking.

---

## Avatars

**Purpose.** The 40dp mark at the start of every row: which group, pot, account, or kind of operation this is.

**Why custom.** M3 has no avatar component; Pocket's avatars carry the group palette, the pocket shape, and the planned (dashed) state.

**Anatomy and variants.**

```
 Group / line     Pot              Account          Unplanned          Transfer / adjustment
   ╭───╮         ┌─────┐            ╭───╮             ╭┄┄┄╮               ╭───╮
   │ ◎ │         │  ◎  │            │ ◎ │             ┊ ⋯ ┊               │ ⇄ │
   ╰───╯          ╰───╯             ╰───╯             ╰┄┄┄╯               ╰───╯
  circle         pocket shape      circle           dashed circle      circle
```

(`◎` stands for the icon; real icons are Material Symbols Rounded.)

| Variant | Shape | Container | Icon |
|---|---|---|---|
| Group / line | circle (`corner.full`) | group `container` | group icon, group `onContainer` |
| Pot (and provision) | pocket shape (M3 Expressive *Arch* rotated 180°) | the pot's group `container` | pot icon, group `onContainer` |
| Account | circle | `secondaryContainer` | account type icon (`account_balance`, `savings`, `restaurant`, `payments`, `request_quote`), `onSecondaryContainer` |
| Unplanned | circle, 1.5dp dashed `pocket.pencilLine` border (dash 4, gap 3) | `surface` | `more_horiz`, `onSurfaceVariant` |
| Transfer | circle | `surfaceContainerHigh` | `swap_horiz`, `onSurfaceVariant` |
| Adjustment | circle | `surfaceContainerHigh` | `tune`, `onSurfaceVariant` |
| Before Pocket | circle | `surfaceContainerHigh` | `history`, `onSurfaceVariant` |

**Sizes.** 40dp with a 24dp icon (rows); 32dp with a 20dp icon (dense web lists, year grid first column); 24dp with an 18dp icon (chips, group headers). Pot avatars keep the pocket shape at all three sizes.

**States.**

| State | Change |
|---|---|
| Due (*à valider*) | a 1.5dp dashed `pocket.pencilLine` ring, 2dp outside the avatar; the avatar itself is unchanged. On confirm the ring turns solid, then fades (`spring.effects.default`) |
| Selected (in a picker) | icon swaps to `check` (FILL 1), container unchanged, so the group color stays visible |
| Archived | unchanged; the row's text carries the state |
| Pending sync | unchanged; the row's meta carries it |

Group colors never change with state: an over line keeps its color.

**Platform notes.** The pocket shape is drawn once as a vector path and shared (Android `react-native-svg`, web inline SVG or CSS `clip-path` with the same path). It appears in exactly three places ([05-shape-elevation.md](../05-shape-elevation.md#the-pocket-shape)); this component is one of them.

**Accessibility.** Avatars are decorative: the row's label names the line, pot or account. Group color is never the only cue: the icon and the name come with it.

**Don't.** Use a pocket shape for a line or an account. Put a letter or emoji in an avatar. Use Encre blue as a container.

---

## Transaction row

**Purpose.** One operation in a list: what it was for, how much, and anything unusual about it (automatic, paid with a pot, counts for another month, not yet sent).

**Why custom.** M3 list items have no slot for Pocket's sign rules, meta icons with meaning, the auto-logged highlight or a pending-sync marker, and the row must share its anatomy with [Line row](#line-row).

**Anatomy.**

```
┌──────────────────────────────────────────────┐
│ (◎)  Sorties                        38,00 €  │  primary bodyLarge; amount.body ink
│      Ciné avec Léa                            │  secondary bodyMedium, onSurfaceVariant
│      Compte courant                           │  third line only when not the line's default account
└──────────────────────────────────────────────┘
│ (◎)  Prêt auto                     216,00 €  │
│      Compte courant, automatique  ϟ          │  meta icon 18dp after the secondary text
```

- **Primary**: the line name; *Hors plan* when there's no line; *Virement vers Voyage* for a transfer; *Ajustement de solde* for an adjustment.
- **Secondary**: the description if any, else the account. With a description, the account moves to a third line only if it isn't the line's default account.
- **Meta icons** (18dp, `onSurfaceVariant`, after the secondary text, each with its words in the spoken label): `bolt` automatic, `savings` paid with a pot, `event_repeat` counts for another month, `history` before Pocket, `sell` + the first tag, `edit_calendar` added after close, `sync` waiting to be sent, `sync_problem` not sent.
- **Trailing**: the amount, right-aligned, top-aligned with the primary text.

**Types and sign rules** (Activity uses the `spending` sign mode from [Money](#money)).

| Type | Avatar | Primary | Trailing |
|---|---|---|---|
| Expense on a line | group | line name | `38,00 €`, ink, unsigned |
| Expense hors plan | unplanned (dashed) | *Hors plan* | `7,40 €`, ink, unsigned |
| Income | group (income line) | *Salaire* | `+2 400,00 €`, ink |
| Refund | group | line name, secondary starts with *Remboursement* | `+12,00 €`, ink |
| Transfer | transfer | *Virement vers Voyage*, secondary *Compte courant → Livret A* | `200,00 €`, `onSurfaceVariant`, unsigned (not spending) |
| Adjustment | adjustment | *Ajustement de solde*, secondary the account | `−12,40 €` or `+5,00 €`, always signed |
| Before Pocket | before Pocket | line name, meta `history` *Avant Pocket* | ink, unsigned; listed under an *Avant Pocket* pseudo day header |
| Paid with a pot | group | line name, meta `savings` *Payée avec la poche Voyage* | `180,00 €`, ink, unsigned |
| Counts for another month | group | line name, meta `event_repeat` *Compte pour décembre* | unchanged |
| Auto-logged | group | line name, meta `bolt` *automatique* | unchanged |

In account history (account detail), the same rows use the `ledger` sign mode: everything signed.

**States.**

| State | Change |
|---|---|
| Just logged automatically | `pocket.highlight` background behind the whole row, held 2s, then fades (`spring.effects.slow`). Only the first time the row is seen, only in Activity (Home's one highlight belongs to the hero). Text stays `pocket.onHighlight` while highlighted |
| Waiting to be sent (Android, offline) | meta `sync` *Pas encore envoyée* in `onSurfaceVariant`; amount unchanged |
| Not sent after retries | meta `sync_problem` *Pas envoyée*, icon in `error`; *Réessayer* in the detail |
| Search match | matched text gets `pocket.highlight` behind it, `pocket.onHighlight`, weight +100 (several per screen allowed in search) |
| Pressed / hovered / focused | state layer over the row; web focus ring, `corner.small` |
| Selected (web list-detail) | `secondaryContainer` background |
| Deleting | row height collapses (`spring.spatial.default`) while fading (`spring.effects.fast`); undo reverses it |

**Swipe to delete (Android).** End-to-start only. The row follows the finger over a `surfaceContainerHighest` background showing `delete` (24dp, `onSurfaceVariant`) at the trailing edge. Threshold: 40% of the row width. Crossing it: the icon scales 1 → 1.2 (`spring.spatial.fast`), `GESTURE_THRESHOLD_ACTIVATE`; going back under: `GESTURE_THRESHOLD_DEACTIVATE`. Releasing past it deletes immediately, no dialog; snackbar *Dépense supprimée* with *Annuler*. The background is neutral: no red behind a swipe ([02-color.md](../02-color.md#rules-of-thumb)). Built with `react-native-gesture-handler`'s swipeable. No swipe start-to-end, no swipe on web (web deletes from the detail pane).

**Tokens.** Same metrics as [Line row](#line-row): `space.4` horizontal, `space.3` vertical, avatar 40dp, min 72dp (two lines) or 88dp (three). No dividers within a day.

**Accessibility.** One focus stop: line, amount, description, account, date, then any meta in words. Examples:

- *Sorties, 38 euros, Ciné avec Léa, compte courant, mercredi 9 décembre.*
- *Prêt auto, 216 euros, compte courant, aujourd'hui, enregistrée toute seule.*
- *Salaire, plus 2400 euros, compte courant, samedi 5 décembre.*
- *Virement vers Voyage, 200 euros, du compte courant vers le Livret A, samedi 5 décembre.*
- *Hors plan, 180 euros, Billets de train, compte courant, payée avec la poche Voyage, mardi 1er décembre.*

Custom action *Supprimer* on every row, so delete never depends on the swipe.

**Don't.** Color income green or adjustments red. Show the account on every row when it's the default. Put a divider between rows of the same day.

---

## Day header

**Purpose.** Separates days in Activity and account history and gives the day's spending total.

**Why custom.** It's a sticky subheader with a computed total and French relative dates; M3 subheaders don't stick or carry a trailing amount.

**Anatomy.**

```
Aujourd'hui                                  42,50 €
Mercredi 9 décembre                          95,40 €
Samedi 5 décembre                         +2 580,00 €     ← a day with only income
```

**Content.**

- Label: *Aujourd'hui*, *Hier*, then weekday + day + month (*Mercredi 9 décembre*), with the year when it isn't the current one.
- Total: the day's spending, expenses − refunds on any line, **bills included** (they really left that day), excluding transfers, adjustments, income and pot-paid expenses. This differs on purpose from *spent* in the hero, where bills count in *committed* ([02-concepts.md](../../spec/02-concepts.md#left-to-spend-this-month-one-pool)). A day with income adds it after the total, *1 850,00 € entrés*; a day with only income shows that alone. A day with no spending and no income shows no total.
- Pseudo headers: *Avant Pocket* (first month), month names when search spans several months (*Décembre*, *Novembre*) one level above day headers.

**Tokens.** Label `titleSmall`, `onSurface`. Total `amount.small`, ink. Height 40dp; `space.6` above (it separates days), `space.1` below. Background `surface`; when pinned, `surfaceContainer` (M3 scroll behavior, [04-layout.md](../04-layout.md#layers)). No highlighter on *Aujourd'hui*: the word is the marker, and Activity is where auto-logged rows and search matches use the highlight.

**Behavior.** Sticky at the top of the list while its day scrolls; the next header pushes it up. Not tappable.

**Accessibility.** Heading role (level 3), read as *Aujourd'hui, 42 euros 50 dépensés.* / *Samedi 5 décembre, plus 2580 euros.* Headings let TalkBack users jump day by day.

**Don't.** Add a date to *Aujourd'hui*. Show a running balance.

---

## Upcoming row

**Purpose.** A bill, income or savings line still due this month: when, how much, and whether it will log itself or needs a tap.

**Why custom.** It combines a planned (pencil) amount, a pending (dashed) state, a status icon and an inline action that turns pencil into ink; no M3 list item expresses that transition.

**Anatomy.**

```
┊◎┊  Électricité                       68 €     ← dashed ring: à valider; pencil amount
     À valider, aujourd'hui          Valider    ← schedule icon + text; text button
(◎)  Téléphone                     15,99 €
     Le 12                               ϟ      ← ϟ = bolt icon: automatique
(◎)  Provision assurance auto      29,17 €
     Le 28, à valider                Valider
```

**Variants.**

| Variant | Avatar | Meta | Trailing |
|---|---|---|---|
| Automatic | group, plain | relative date (*Demain*, *Dans 3 jours*, *Le 12*) | pencil amount + `bolt` 18dp under it |
| À valider, not yet due | group with dashed ring | *Le 28, à valider* | pencil amount + text button *Valider* |
| À valider, due today | group with dashed ring | `schedule` *À valider, aujourd'hui* | pencil amount + *Valider* |
| Due date passed, still waiting | group with dashed ring | *Prévu le 2, à valider* | pencil amount + *Valider* |

A passed due date isn't late in Pocket's voice: no warning icon, no color. The item keeps counting at its planned amount in *Reste à dépenser* until confirmed (spec: [Lines on their day](../../spec/02-concepts.md#lines-on-their-day)). Rows are ordered: waiting items with a passed or current date first, then by due day.

**Tokens.** Name `bodyLarge`; meta `bodyMedium`, `onSurfaceVariant`; amount `amount.body` pencil (`hideZero` cents). Dashed ring per [Avatars](#avatars). *Valider* is an M3 text button (`primary`, 48dp target). Row metrics as [Line row](#line-row).

**Behavior.**

- *Valider* opens the confirm sheet: [Amount entry](#amount-entry) prefilled with the planned amount in pencil, the [Keypad](#keypad), the line's default account and today's date; its button is *Valider*. Saving: `CONFIRM`, the ring turns solid, the amount's slant goes from −10 to 0 (web, variable font) or cross-fades (Android), pencil becomes ink, then the row collapses out of the list (`spring.spatial.default`) and the hero settles. Snackbar *Électricité validée : 71,20 €* with *Annuler*.
- Row tap: the line editor (Plan).
- Automatic items leave the list on their day when they log themselves; if Home is open at that moment, the row collapses and the hero settles.

**Accessibility.** *Électricité, 68 euros prévus, à valider aujourd'hui.* *Téléphone, 15 euros 99 prévus, le 12 décembre, automatique.* *Valider* is a separate focus stop (web) and a custom action (TalkBack), never only reachable through the row.

**Don't.** Show a confirmed item here. Use the highlighter for "due today". Turn a passed date red.

---

## Keypad

**Purpose.** The numeric keypad on Add: the fastest path from "I paid" to "saved".

**Why custom.** The system keyboard animates in, changes with the phone and the language, hides the comma on some layouts and has small keys; Pocket needs a fixed French layout with 64dp keys, a save key in thumb reach and Expressive shape morphing ([01-direction.md](../01-direction.md#design-decisions-log), D8).

**Anatomy (360dp phone).**

```
╭────────────────────────────────────────────╮  panel: surfaceContainerLow,
│                                            │  top corners corner.extraLarge
│   ( 1 )     ( 2 )     ( 3 )     ( ⌫ )      │
│                                 ╭─────╮    │
│   ( 4 )     ( 5 )     ( 6 )     │     │    │
│                                 │  ✓  │    │  save key spans three rows
│   ( 7 )     ( 8 )     ( 9 )     │     │    │
│                                 │     │    │
│   ( , )     ( 0 )     ( 00 )    ╰─────╯    │
│                                            │
╰────────────────────────────────────────────╯
```

Four columns, four rows. Digits 1 to 9 in phone order (1 at the top left), then comma, 0 and *00*. Backspace top right; save key below it, spanning rows 2 to 4, in the bottom-right thumb zone ([04-layout.md](../04-layout.md#android-compact-window)).

**Sizes.**

- Panel padding `space.4`, gaps `space.2` between keys.
- Columns share the width equally: (360 − 32 − 24) ÷ 4 = 76dp on a 360dp phone, 66dp on a 320dp phone.
- Rows: 64dp minimum (`size.keypadKeyMinHeight`), growing to 72dp when the window is at least 800dp tall. Total height on a 360 × 800 phone: 4 × 72 + 3 × 8 + 2 × 16 = 344dp plus the bottom inset.
- Each key fills its cell, which is its touch target. No gaps in the touch area: a press between keys goes to the nearest key.

**Key colors.**

| Key | Container | Content |
|---|---|---|
| Digits, comma, *00* | `surfaceContainerHigh`; pressed `surfaceContainerHighest` | `onSurface`, `amount.key` (28/32, `ROND 100`) |
| Backspace | `secondaryContainer` | `backspace` 24dp, `onSecondaryContainer` |
| Save | `primary` | `check` 24dp, `onPrimary` |
| Save, while saving | `primary` | `check` with FILL 1, key morphed |

**Shape morph.** At rest every key has `corner.full` (a circle when the cell is square, a stadium when wider). While pressed it morphs to `corner.medium` (12dp); the save key, being large, morphs to `corner.largeIncreased` (20dp). Spring `spring.spatial.fast` both ways; the press state layer is 10% `onSurface`. Reduced motion keeps the morph without overshoot ([06-motion-haptics.md](../06-motion-haptics.md#reduced-motion)).

**Input rules.**

- The amount builds left to right in integer cents: euros, then the comma, then at most **2 decimals**.
- A first key of *0* or *00* does nothing (`REJECT`); *0* then a digit replaces the 0. The comma as first key gives `0,`.
- A second comma, a third decimal, or a digit that would exceed **99 999,99 €** is refused: `REJECT`, nothing changes, and the first time in a session for the maximum, the helper *Montant maximum : 99 999,99 €* shows under the amount for 3 seconds.
- *00* appends as many zeros as still fit (after `12,5` it adds one).
- Backspace removes the last character (a trailing comma counts). **Long-press backspace** (system long-press timeout) clears the whole amount: `LONG_PRESS`, all digits leave upward together.
- Save with no amount: the save key shakes horizontally 4dp (`spring.spatial.fast`), `REJECT`, and [Amount entry](#amount-entry) shows *Indique un montant*. Amount zero: *Le montant doit être supérieur à 0*. The save key is never shown disabled: a stable target is faster than a greyed one, and the error explains itself.

**Haptics.** Digits, comma, *00*, backspace: `KEYBOARD_TAP`. Long-press clear: `LONG_PRESS`. Save: `CONFIRM`. Refused key or empty save: `REJECT`. Haptics fire on press (feedback), input is committed on release, and a press cancelled by sliding off the key does nothing ([10-accessibility.md](../10-accessibility.md#touch-and-pointer)).

**Save motion.** The key morphs, its icon fills, then the Add screen collapses back into the FAB (container transform, `spring.spatial.slow`) and Home's number settles.

**Variants.**

| Variant | Difference |
|---|---|
| Add | as above |
| *Valider* sheet | the save key's content description is *Valider*; same icon |
| Balance correction (Android) | same layout; the save key's content description is *Corriger le solde*. An overdrawn balance is entered with the *Solde négatif* switch above the keypad; a loan's *reste à payer* is entered as a positive amount |
| Edit | save content description *Enregistrer les modifications* |

**Platform notes.** Android: React Native `Pressable` keys inside a fixed panel; Reanimated drives the corner radius. The system keyboard never opens with it; when a text field (description, tag) takes focus, the panel slides down and comes back when the keyboard closes. Web compact on a touch device (`pointer: coarse`): the same keypad. Web with a physical keyboard: no keypad; the amount is a real input ([Amount entry](#amount-entry)).

**Accessibility.** Keys are buttons labelled *1* to *9*, *0*, *virgule*, *double zéro*, *effacer* (custom action *tout effacer* for the long-press), *Enregistrer*. Focus order: digits row by row, then backspace and save. Keys are at least 64dp tall. The panel isn't a live region; [Amount entry](#amount-entry) announces the value.

**Do.** Keep the layout identical everywhere the keypad appears. Keep the comma: French amounts need it.

**Don't.** Add a currency or operator key. Animate keys other than the one pressed. Disable the save key.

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
- Prefilled planned amount (a due line chosen in the [Line picker](#line-picker), an income line, the *Valider* sheet): the planned amount in pencil (`68 €`). The first key **replaces** it; backspace clears it to empty; save with no key pressed confirms the planned amount.
- Typed: ink, upright. `€` in `onSurfaceVariant`, same size.
- Never red: in an error the message is red, the digits stay ink ([02-color.md](../02-color.md#rules-of-thumb)).

**Tokens.** `amount.entry` (56/60, wght 600, `wdth 110`, `ROND 100`), `PocketHero-SemiBold` on Android. Shrink-to-fit in 2sp steps down to 40sp if `99 999,99 €` doesn't fit the width. Space: `space.8` above and below inside its area; error `space.2` under the figure.

**States.** Empty, prefilled (pencil), typing, error (*Indique un montant*, *Le montant doit être supérieur à 0*), maximum reached (helper in `onSurfaceVariant`), disabled (web offline: `onSurface` 38%).

**Motion.** A new digit enters from 8dp below with a fade (`spring.spatial.fast`); backspace sends the last digit upward. Grouping changes (`1 250`) shift digits with `spring.spatial.fast`, no overshoot on the comma. Reduced motion: digits appear and disappear without movement.

**Behavior.** Long-press pastes a copied amount (Android clipboard), parsed in French or dot-decimal format; an unparseable paste does nothing with `REJECT`. On web (medium and up) it is a real `<input inputmode="decimal">` centered in the same style with a visible caret, focused on open, accepting `,` and `.` as the decimal separator, formatting on input.

**Accessibility.** Focusable text with the label *Montant : 42 euros 50* (empty: *Montant : aucun*; prefilled: *Montant : 68 euros prévus*). Polite live region: after typing pauses for 600ms, the full amount is announced once. Errors are an assertive announcement. Web: `aria-describedby` points at the error.

**Don't.** Show a caret on Android. Show a currency picker. Pad `42,5` to `42,50` while the user is still typing.

---

## Line picker

**Purpose.** Pick the line for an operation in one tap: likely lines as chips, everything else one tap away.

**Why custom.** M3 filter chips are the parts (and are used, natively); the ranking, the group avatars inside chips, the two-row limit, the *Hors plan* rule and the search sheet behind *Autre…* are Pocket's.

**Anatomy.**

```
┌──────────┐ ┌─────────┐ ┌───────────┐
│(◎)Courses│ │(◎)Sorties│ │(◎)Carburant│        up to five line chips, max two rows
└──────────┘ └─────────┘ └───────────┘
┌──────────────────┐ ┌────────┐
│(◎)Électricité 68 €│ │ Autre…▾│                 due chip shows its planned amount in pencil
└──────────────────┘ └────────┘
Hors plan si aucune ligne n'est choisie          caption, bodySmall, pencil color
```

**Chips.** Native M3 filter chips ([system-components.md](system-components.md#chips)), 32dp tall rendered, 48dp touch target. Leading: the line's group avatar at 24dp ([Avatars](#avatars)). Label `labelLarge`. A due chip adds its planned amount after the name in pencil (`amount.small` slant). Selected: `secondaryContainer` fill, the avatar's icon becomes `check`, `SEGMENT_TICK`. Single choice; tapping the selected chip deselects it. The last chip is *Autre…* (web: *Autre ligne…*) with `expand_more`.

**Which lines, in which order.** Computed once when the screen opens and frozen while it's open (chips never jump under a thumb).

1. **Due lines** of the current mode, automatic off, due today or earlier in this budget month and not settled, by due date (*Électricité* on the 10th).
2. **Most used** lines of the current mode, by a recency-weighted count over the last 30 days: each operation counts `1 ÷ (1 + days ago ÷ 7)`, so yesterday's expense weighs about 0.9 and one from four weeks ago about 0.2. Ties: plan order.
3. If fewer than five, the remaining lines of the mode in plan order.

Never: archived lines, lines not active this month (start or end month), lines of another mode. Five chips at most; if five don't fit in two rows at the current width and font scale, chips drop from the end (*Autre…* always stays).

| Mode | Lines offered |
|---|---|
| Dépense | spending lines, plus bill lines that are due (step 1) |
| Dépense + *Remboursement* | spending lines |
| Revenu | income lines, due first |
| Virement | no chips; one chip for the destination pot's savings line when it's due, pre-selected ([add.md](../screens/add.md#virement-mode)) |

**Hors plan.** No chip selected means *Hors plan*, and the caption says so until a chip is selected. A *Hors plan* chip (unplanned avatar) appears as the first chip only when editing an operation that has a line, to remove it. The sheet always lists *Hors plan* first.

**Side effects of selecting.** A line with its own default account switches the account in [Entry options](#entry-options) (cross-fade, `spring.effects.default`); deselecting restores the previous account. A due line with an empty amount prefills its planned amount in pencil ([Amount entry](#amount-entry)).

**The sheet (*Autre…*).** M3 modal bottom sheet titled *Toutes les lignes*, opened at half height, draggable to full:

```
Toutes les lignes
[ ⌕ Rechercher une ligne             ]     search field (system component)
┊⋯┊ Hors plan
(◉) Courses                                 Group header, picker variant
    (◎) Courses                 sur 155 €
(◉) Sorties
    (◎) Sorties                  sur 60 €
    (◎) Restaurants              sur 40 €
```

Lines are grouped under [Group headers](#group-header) in plan order, each row showing its planned amount for the month in pencil. Typing filters across groups, matches highlighted. Selecting closes the sheet and puts that line's chip in place of the fifth chip, selected, so the choice is visible. Empty search: *Aucune ligne pour « pharmacie »*. Web: the same list in a popover combobox anchored to *Autre ligne…*.

**Accessibility.** The chips form a single-select group labelled *Ligne*. Chip labels include state and plan: *Courses, sélectionnée*; *Électricité, à valider aujourd'hui, 68 euros prévus*. The caption is read after the group. In the sheet, search results count is announced (*3 lignes*).

**Don't.** Scroll chips horizontally (hidden chips are slow chips). Reorder chips while the screen is open. Pre-select a line the user didn't choose, except the transfer case above.

---

## Entry options

**Purpose.** Everything about an operation besides amount and line, pre-filled so it's rarely touched: account, date, description, tags, plus pot payment, refund and *compte pour*. Also covers how the type switch relates to them.

**Why custom.** It's a composition rule (one compact row, nothing set silently, a sheet for the rest) rather than a single component; the parts are native chips, switches, fields and sheets.

**Anatomy (Android).**

```
Type switch, top of the screen (native segmented button):
┌──────────┬────────┬──────────┐
│✓ Dépense │ Revenu │ Virement │
└──────────┴────────┴──────────┘

Options row, between the line picker and the keypad (native assist chips):
[⊟ Titres-resto] [◷ Aujourd'hui] [≡ Description] [⌗ Étiquettes]
[⟲ Compte pour décembre] [↶ Remboursement] [⌓ Poche Voyage]      ← only when set, never hidden
```

**The type switch.** A native M3 segmented button with three segments: *Dépense*, *Revenu*, *Virement* ([system-components.md](system-components.md#segmented-buttons)). *Remboursement* is not a fourth segment: four labels don't fit a 328dp row at `labelLarge` without truncating *Remboursement*, and a refund is an expense in reverse on the same line, so it is a switch inside the expense's options. Switching mode keeps the amount and clears the line.

**The row.**

| Chip | Icon | Default | Opens |
|---|---|---|---|
| Compte | `account_balance_wallet` | the selected line's default account, else the global default | account picker sheet ([Account rows](#account-row), compact) |
| Date | `calendar_today` | *Aujourd'hui* | date picker with *Hier* and *Avant-hier* quick chips |
| Description | `notes` | empty; label *Description* | the *Plus d'options* sheet, description field focused |
| Étiquettes | `sell` | none | the *Plus d'options* sheet, tags field focused |

Chip labels show the value once set: the account's short name, *Hier* or *8 déc.*, the description's first words (one line, ellipsis), the first tag and a count (*Anniv. +1*).

**Nothing set silently.** Any option that differs from its default and isn't one of the four always-there chips appears as an extra chip in the row: *Compte pour décembre* (`event_repeat`), *Remboursement* (`undo`), *Poche Voyage* (pocket glyph or `savings`). The row wraps to a second line if needed; it never scrolls.

**The *Plus d'options* sheet** (M3 modal bottom sheet; the keypad panel slides away while the keyboard is up):

| Field | Kind | Shown |
|---|---|---|
| Description | text field, placeholder *Ajouter une description* | always |
| Étiquettes | input chips + text field, recent tags as suggestion chips, type to create | always |
| *Payé avec la poche…* | switch, then a pot select listing [Pot tiles](#pot-tile) in their compact form | expense mode, at least one pot exists |
| *Remboursement* | switch | expense mode |
| *Compte pour* | month select | always in the sheet; in the row only when set |

With a pot chosen and the pot short of the amount, an information line (not an error, `bodyMedium`, `onSurfaceVariant`, `info` icon) appears above the row: *La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois.*

*Compte pour* is set automatically when the operation is on a dated line and falls within 7 days before that line's due date in the next budget month (salary paid on Friday 4 December counts for décembre). It then appears as a chip, and the chip's appearance is the only notice; it doesn't ask.

**Web.** Medium and up: labelled rows (*Compte*, *Date*, *Description*, *Étiquettes*, *Plus d'options* disclosure) instead of chips, as in [add.md](../screens/add.md#web-layout). Same defaults and rules.

**Tokens.** Chips per the system spec; row `space.2` gaps, `space.4` page margin, `space.3` above the keypad panel. Information line `bodyMedium`.

**Accessibility.** Each chip's label is field + value: *Compte : carte titres-restaurant*, *Date : aujourd'hui*, *Compte pour décembre*. A change caused by selecting a line (account switched) is announced politely: *Compte : carte titres-restaurant*.

**Don't.** Ask for a date, account or description before saving. Hide an option that is set. Use a dropdown for the type.

---

## Pot tile

**Purpose.** A savings pot as an object: what's in it, the target, whether the plan gets there, and money owed back.

**Why custom.** Pots are the one place Pocket uses a container (they're objects you act on as a whole), with the pocket-shaped avatar, target progress and a pending part; an M3 card has none of that structure.

**Anatomy.**

```
┌────────────────────────────────────────────────┐  surfaceContainerLowest (light) /
│ ⌓  Voyage                           1 800,00 € │  surfaceContainer (dark), corner.large
│    Livret A                                     │
│    ███████████████▒▒░░░░░░░░░░░░░░░░            │  ▒ = owed back (dashed segment)
│    1 800,00 € sur 3 000 € (objectif juin)       │
│    200 € par mois, à ce rythme 2 820 € en juin  │  pencil
│    ◌ 180 € à reprendre                    ›    │  pending icon, links to the transfer
└────────────────────────────────────────────────┘
```

**Parts.** Pocket avatar 40dp ([Avatars](#avatars)); name `titleMedium`; account `bodySmall`, `onSurfaceVariant`; balance `amount.title`, ink; target bar (the [Line progress](#line-progress) geometry, group accent fill, no plan mark: the end of the track is the target); target line `bodyMedium`; projection line `bodyMedium` in pencil color with pencil amounts; pending line with `pending` icon.

**Variants.**

| Variant | Target line | Projection line |
|---|---|---|
| Pot with target and date | *1 800,00 € sur 3 000 € (objectif juin)* | *200 € par mois, à ce rythme 2 820 € en juin* (the 180 € owed back is taken out first; *… objectif atteint en avril* when ahead) |
| Pot with target, no date | *1 800,00 € sur 3 000 €* | *200 € par mois* |
| Pot without target | none, no bar | *200 € par mois* if a savings line feeds it |
| Provision (set-aside) | *116,68 € sur 350 € (prélevé en juillet)* | *29,17 € par mois* |
| Target reached | *3 000,00 € sur 3 000 € (objectif juin)*, full bar | *Objectif atteint* |
| Compact (pickers) | one line: avatar, name, balance; no bar | none |

The projection uses the pot's savings line(s) as planned, month by month to the target month (the same computation as [Coming month row](#coming-month-row) projections). It describes, it doesn't judge: no "on track" badge, no warning when behind.

**Owed back (*à reprendre*).** When a pending transfer pot → account exists (an expense paid with the pot), the balance stays what is in the pot at the bank (1 800,00 €), the bar's fill ends at the available part, and the owed part is drawn as a dashed `pocket.pencilLine` segment after it (dashed = pending). The pending line reads *180 € à reprendre* and opens the [Pending transfer row](#pending-transfer-row).

**States.** Default; pressed / hovered / focused (state layer over the tile, `corner.large`; web focus ring follows the corner); empty (no pots: [Empty state](#empty-state) *Pas encore de poche*); archived account (its pots disappear with it); loading (skeleton tile).

**Tokens.** Padding `space.4`; `space.2` between lines; tiles stacked in one column with `space.3` between them (no grid of cards on any width; web list-detail shows them as a list in the left pane). No shadow, no border in light theme (the surface step separates it); dark theme uses the `surfaceContainer` step.

**Behavior.** Tap: pot detail (balance in `amount.display`, history, *Payer avec cette poche*). Bar changes use the standard spring.

**Accessibility.** One focus stop: *Poche Voyage, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre.* The pending line is also a custom action *Voir le virement à faire*.

**Don't.** Show a percentage alone. Put two tiles side by side on a phone. Celebrate a reached target beyond the words *Objectif atteint*.

---

## Account row

**Purpose.** An account in the Comptes list and in account pickers: name, type, balance, default status.

**Why custom.** Needs the account avatar, a *Par défaut* badge, ink balance rules and the archived treatment consistently across the list, pickers and setup.

**Anatomy.**

```
(◎)  Compte courant   [Par défaut]          1 482,35 €
     Compte courant
(◎)  Livret A                               6 200,00 €
     Compte épargne, 2 poches
(◎)  Carte titres-restaurant                  143,50 €
     Carte titres-restaurant
```

**Parts.** Account avatar ([Avatars](#avatars)); name `bodyLarge`; badge *Par défaut* (`labelMedium`, `onSecondaryContainer` on `secondaryContainer`, `corner.small`, 20dp tall, `space.2` after the name); meta `bodyMedium`, `onSurfaceVariant`: the account type, plus the pot count for savings accounts; balance `amount.body`, ink, `negativeOnly` sign (an overdrawn current account shows `−32,10 €`, no color).

**Variants.** List (two lines, 72dp); picker (one line, 56dp, radio-style selection: `check` on the avatar and `secondaryContainer` row); setup (balance is an editable field in place of the amount). Loans are not account rows: see [Loan row](#loan-row).

**States.** Default; selected (picker); archived: shown only under a collapsed *Archivés* section at the end of the list, name and balance `onSurfaceVariant`, meta *Archivé*; pressed / hovered / focused (state layer, web focus ring).

**Correct the balance.** The entry point is the account detail's first action, *Corriger le solde* (tonal button), opening a sheet with [Amount entry](#amount-entry) and the field label *Solde affiché par ta banque*. On web the row also has an overflow menu (`more_vert`) with *Corriger le solde* and *Archiver*. Result: snackbar *Solde corrigé : ajustement de −12,40 €* with *Annuler*.

**Accessibility.** *Compte courant, compte par défaut, solde 1482 euros 35.* *Livret A, compte épargne, 2 poches, solde 6200 euros.* Archived: *… archivé.* Overflow menu labelled *Plus d'actions pour Compte courant*.

**Don't.** Color a negative balance. Show the badge on more than one account.

---

## Loan row

**Purpose.** A loan in Comptes: what's left to pay, the monthly payment, when it ends, how far along it is.

**Why custom.** A loan reads differently from an account (remaining is a debt, progress counts payments), and M3 has no row with a progress reading.

**Anatomy.**

```
(◎)  Prêt auto                         Reste à payer
     216 € par mois, fin en mars 2028      3 240,00 €
     ██████████████████████████████░░░░░░░░░░░░
     33 paiements sur 48
```

**Parts.** Account avatar (`request_quote`); name `bodyLarge`; meta `bodyMedium`: monthly payment in pencil + end month (*fin en mars 2028*); trailing label *Reste à payer* (`bodySmall`, `onSurfaceVariant`) above the amount (`amount.body`, ink, unsigned: it's what you owe, not a negative balance); progress bar ([Line progress](#line-progress) geometry, fill = the loan's bill-line group accent); count line `bodySmall`.

**Progress** counts payments from the bill line's schedule: payments made since its start month ÷ total payments from start to end month. It doesn't need the original loan amount (which Pocket never asks for), and it includes months before Pocket when the line's start month is set in the past. If the start month is unknown (equal to the setup month), the bar is hidden and only *15 paiements restants* shows.

**Variants.** Two loans in the example: *Prêt auto, 216 € par mois, fin en mars 2028, reste à payer 3 240,00 €, 33 paiements sur 48*; *Prêt étudiant, 95 € par mois, fin en décembre 2027, reste à payer 1 235,00 €, 23 paiements sur 36*. Instalment purchases are listed with loans but use [Instalment progress](#instalment-progress).

**States.** Default; last payment month (*Dernier paiement en mars*); paid off (*Remboursé*, full bar, moves to *Archivés* after the month closes); pressed / focused.

**Accessibility.** *Prêt auto, reste à payer 3240 euros, 216 euros par mois, fin en mars 2028, 33 paiements sur 48.*

**Don't.** Show the remaining as `−3 240,00 €`. Model interest or show a rate.

---

## Pending transfer row

**Purpose.** A *virement à faire*: a move of money Pocket knows about but that still has to be done at the bank, with the one-tap *C'est fait*.

**Why custom.** It's the clearest instance of "pending" in the app (dashed outline, pencil amount, turning to ink on confirm); no M3 component carries that state.

**Anatomy.**

```
┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐  1.5dp dashed pocket.pencilLine,
┊ ⌓  Virement à faire                     180 €  ┊  corner.medium
┊    De la poche Voyage vers le compte courant   ┊
┊    Depuis le 1er déc.              C'est fait  ┊
└┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘
```

**Parts.** Avatar of the source (pot or account); title *Virement à faire* `bodyLarge`; direction `bodyMedium`; age `bodySmall`, `onSurfaceVariant`; amount `amount.body` in **pencil** (it hasn't happened); *C'est fait* text button, `primary`.

**Variants.**

| Origin | Direction line |
|---|---|
| Expense paid with a pot | *De la poche Voyage vers le compte courant* (the pot tile says *180 € à reprendre*) |
| Leftover sent to a pot at month close | *Du compte courant vers la poche Voyage* |
| Negative leftover covered by a pot | *De la poche Voyage vers le compte courant* |

**Behavior.** *C'est fait*: `CONFIRM`, the dashed outline turns solid and the amount goes from pencil to ink (as for a due item), then the row collapses (`spring.spatial.default`); the transfer is recorded on today's date; snackbar *Virement noté* with *Annuler*. Row tap opens the transfer detail, where the date and amount can be changed before confirming (the bank transfer may have been for a different amount).

**Tokens.** Padding `space.3` vertical, `space.4` horizontal; inset `space.4` from the page edges; `space.2` between pending rows. Background: none (the page shows through the dashed outline).

**Accessibility.** *Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, depuis le 1er décembre.* *C'est fait* is its own focus stop and a custom action.

**Don't.** Use a dashed outline for anything that isn't planned or pending. Confirm automatically.

---

## Month switcher

**Purpose.** Shows which budget month a screen is about, its dates and whether it's closed; moves to the previous or next month.

**Why custom.** Budget months have custom start days, an open/closed state and a post-close note; a top app bar title or a date picker carries none of that.

**Anatomy (Android, as the top app bar title).**

```
  ‹    Décembre ○ ▾    ›
       5 déc. → 4 janv.
       ✎ Modifié après clôture : −12 €          ← only when it applies, labelSmall
```

- Chevron icon buttons `chevron_left` / `chevron_right` (48dp targets).
- Title button: month name `titleLarge` (Android small top app bar) or `headlineLarge` context on web page headers; year added when it isn't the current year (*Janvier 2027*); status dot; `expand_more`.
- Dates `bodySmall`, `onSurfaceVariant`, as a range with the arrow glyph ([03-typography.md](../03-typography.md#dates-and-time)).

**The status dot.** 8dp, 6dp after the name, vertically centered on the x-height.

| Month | Dot |
|---|---|
| Open (current, future, or past not yet closed) | outline only, 1.5dp `pocket.pencilLine` |
| Closed | filled `pocket.ink` |

Closing a month fills the dot (`spring.spatial.default`): the only celebration month close gets.

**Modifié après clôture.** For a closed month that received operations after closing: `edit_calendar` 18dp + *Modifié après clôture : −12 €* in `labelSmall`, `onSurfaceVariant`, under the dates.

**Variants.** Android top app bar title (Home, Activity, Plan); web page header (inline: `‹ Décembre ›  5 déc. → 4 janv.`, left aligned); static (no chevrons, no menu) inside the month close flow.

**Behavior.**

- Chevrons: previous / next budget month, shared axis X (content slides 30dp in the direction of time and fades), `SEGMENT_TICK`. Range: the first month after setup to 12 months ahead; at either end the chevron is disabled (38%).
- Title tap: an M3 menu of months, newest first, each with its dot and *Clôturé* when closed, plus *Revenir à ce mois-ci* at the top when away from the current month.
- No horizontal swipe on the content to change month: it would collide with swipe-to-delete in Activity and with predictive back.

**Accessibility.** Chevrons: *Mois précédent*, *Mois suivant*. Title button: *Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois.* Closed: *Novembre, du 5 novembre au 4 décembre, clôturé, modifié après clôture : moins 12 euros. Choisir un mois.* The dot is not the only signal: the menu and the spoken label say *clôturé*.

**Don't.** Show calendar dates for a month that starts on the 1st (*Décembre* alone is enough, dates appear only when they differ from the calendar month). Use color for the state.

---

## Sync status

**Purpose.** Tells the owner, only when it matters, that operations are waiting to be sent, being sent, or failed.

**Why custom.** It's a small state machine shown in different places on each platform (an app bar icon with a count on Android, a sidebar item on web); M3 badges and banners are the parts.

**States.**

| State | Android | Web |
|---|---|---|
| Online, nothing pending | nothing | nothing |
| Offline, queue empty | `cloud_off` icon | app-level banner *Pas de connexion. Les modifications ne sont pas enregistrées.*; sidebar item *Statut de synchro* with `cloud_off` |
| Offline, queue not empty | `cloud_off` with an M3 badge showing the count | (web has no queue) |
| Sending (over 300ms) | `sync`, turning slowly (one turn per 1.2s; a progress indicator, the only icon allowed to move) | sidebar item with `sync` |
| Failed after retries | `sync_problem` in `error`; Home banner *3 opérations n'ont pas pu être envoyées.* with *Réessayer* | sidebar item with `sync_problem` |

**Where.** Android: an icon button in the top app bar of Home and Activity, to the left of `settings`, present only in the states above. Web: the bottom of the sidebar (above *Réglages*), present only when offline or failing ([04-layout.md](../04-layout.md#sidebar-expanded-web)); compact web shows the app-level banner only.

**Behavior.** Tapping the Android icon opens a sheet titled *Pas encore envoyées* listing the queued or failed operations as [Transaction rows](#transaction-row), with *Réessayer* when any failed. Saving offline shows the snackbar *Enregistrée sur le téléphone. Envoi dès que possible.* Coming back online sends the queue silently; the icon disappears when it's empty. Reduced motion: `sync` doesn't turn.

**Accessibility.** Icon button labels: *Pas de connexion, 2 opérations pas encore envoyées*; *Synchronisation…*; *3 opérations n'ont pas pu être envoyées*. A polite announcement when the state changes (offline, back online with the queue sent, failure), not while sending.

**Don't.** Show a persistent "online" indicator. Treat offline logging on Android as an error. Use red except for the failed icon.

---

## Home banner

**Purpose.** One short, time-bound prompt above the hero on Home: something needs doing (a sync failure, a month to close, the weekly check-in, pending transfers). Which banner wins and its copy are in [../screens/home.md](../screens/home.md#banners).

**Why custom.** Material 3 has no banner component in Compose or Expo UI. It's a quiet list row on a tinted page: an M3 [list item](system-components.md#lists) with a leading icon, two lines of text and a trailing [text button](system-components.md#buttons), set on `surfaceContainerLow`.

**Anatomy.**

```
╭──────────────────────────────────────────────╮
│ ⌘   Novembre est terminé.         Clôturer  ✕│   surfaceContainerLow, corner.large
│     Clôture-le en 10 secondes.               │
╰──────────────────────────────────────────────╯
```

**Parts.** Leading icon 24dp `onSurfaceVariant` (`sync_problem`, `event_available`, `checklist` or `pending`, [../07-iconography.md](../07-iconography.md#states-and-actions)); headline `bodyLarge` `onSurface`; supporting line `bodyMedium` `onSurfaceVariant` (optional); trailing text button in `primary`; `close` icon button 40dp, `onSurfaceVariant`.

**Tokens.** Container `surfaceContainerLow`, `corner.large`, padding `space.4` start, `space.2` end, `space.3` top and bottom; margin `space.4` from the screen edges, `space.2` above the hero. Minimum height 72dp (two lines). No highlighter, no group color, no error red: even a sync failure keeps the neutral container and the icon carries the meaning ([../02-color.md](../02-color.md#rules-of-thumb)).

**States.** Shown; pressed (the action button's own states; the row itself isn't a target); dismissed (removed). Only one at a time.

**Motion.** Enters by expanding its height and fading in (`spring.spatial.default`), pushing the hero down; leaves the same way in reverse. Swipe to dismiss follows the finger and settles with `spring.spatial.fast`. Reduced motion: fade only.

**Behavior.** Dismiss with a horizontal swipe or `close`; it stays hidden until the next app start (month close, check-in) or until its state changes (sync, transfers). Dismissing never hides the item elsewhere. When one banner is resolved, the next in priority appears on the following visit to Home, not immediately.

**Platform notes.** Android: React Native row inside Home's scroll content (not a fixed overlay). Web: the same row, full content width above the hero; the `close` button replaces the swipe.

**Accessibility.** A `region` labelled by its headline, read before the hero. The action button names the whole action (*Clôturer novembre*, *Faire le point*). Swipe-to-dismiss has the `close` button as its alternative ([../10-accessibility.md](../10-accessibility.md)).

**Don't.** Stack banners. Use a banner for offline (the sync status icon and the web app-level banner cover it). Use it for marketing or tips.

---

## Coming month row

**Purpose.** One future budget month in *Les mois à venir*: what should be left, and anything notable about pots and loans that month.

**Why custom.** A list row carrying a pencil bar on a scale shared across rows, a negative case and projection chips; it's the phone-friendly form of a chart ([08-data-viz.md](../08-data-viz.md#coming-months-à-venir)).

**Anatomy.**

```
Janvier 2027                              Marge prévue   702,35 €
▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░             pencil bar, shared scale
Revenus 2 580 €      Sorties prévues 1 877,65 €

Février 2027                              Marge prévue   702,35 €
▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░
Revenus 2 580 €      Sorties prévues 1 877,65 €
┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐
┊ Ordinateur terminé ┊                                                projection chip
└┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘
```

**Parts.** Month name `titleMedium` (year shown); label *Marge prévue* `bodyMedium`, `onSurfaceVariant`; margin `amount.title`, **pencil**; bar; income and planned outgoings line (*Revenus*, *Sorties prévues*: charges, épargne and dépenses courantes), `bodySmall`, with pencil amounts, the two pairs separated by `space.6`; projection chips.

**The bar.** Follows [08-data-viz.md](../08-data-viz.md#coming-months-à-venir): length = the month's expected margin on a scale shared by all rows (the largest absolute margin is the full width). Drawn in pencil: 1.5dp `pocket.pencilLine` outline, `pocket.pencilHatch` 45° hatch, no fill, 6dp tall, `corner.full`. Everything in this list is planned, so nothing is solid. The current month is not in the list (it lives on Home).

**Negative margin.** The zero point moves right to make room; the bar extends left of a 1px `outline` zero line, same pencil treatment, figure `−120 €`, and the sentence *Le plan dépasse les revenus de 120 €.* under the bar. No color change.

**Projection chips.** Only when something notable happens that month, computed from the savings and bill lines: *Voyage atteint 3 000 €*, *Prêt auto terminé*, *Ordinateur terminé*. They are labels, not M3 chips (they do nothing on tap): `labelMedium`, `onSurfaceVariant`, 1.5dp dashed `pocket.pencilLine` outline (a projection is planned), `corner.small`, leading 18dp avatar or icon. At most three per row; more becomes *+2*.

**States.** Default; pressed / hovered / focused (state layer, web focus ring); first-run with no plan (whole list replaced by an [Empty state](#empty-state)).

**Behavior.** Tap: that month's plan, line by line (Home's future-month view). Bars grow from zero on first display (standard spring, staggered 20ms) and morph on plan changes; reduced motion: none.

**Accessibility.** One focus stop: *Janvier 2027, marge prévue 702 euros 35. Revenus prévus 2580 euros, sorties prévues 1877 euros 65.* With chips: *… Ordinateur terminé.* The list has a *Voir en tableau* alternative on web ([08-data-viz.md](../08-data-viz.md#accessibility)).

**Don't.** Show the current month in this list. Draw any part solid. Add a line chart of the margins.

---

## Year grid

**Purpose.** The web *Vue année*: every line down, every budget month across, real and planned side by side and never in the same style. The owner's old Notion table, done right.

**Why custom.** A dense, sticky, two-value-per-cell data table with pencil/ink cells, overrides, closed-month markers and keyboard grid navigation; no M3 component covers data tables at this density.

**Anatomy.**

```
Montants en €, arrondis à l'euro

                     │ 2026                            │ 2027
 Ligne               │ oct. ●  │ nov. ● ✎ │ déc. ○    │ janv. ○ │ févr. ○ │ …
                     │         │          │ ▀▀▀▀▀     │         │         │     ← highlighter behind « déc. »
─────────────────────┼─────────┼──────────┼───────────┼─────────┼─────────┼──
(◉) Revenus          │   2 580 │    2 592 │     2 580 │   2 580 │   2 580 │
                     │   2 580 │    2 580 │     2 580 │         │         │
    (◎) Salaire      │   2 400 │    2 412 │     2 400 │   2 400 │   2 400 │
                     │   2 400 │    2 400 │     2 400 │         │         │
(◉) Sorties          │      55 │       38 │        80 │     90◤ │      60 │
                     │      60 │       60 │        60 │         │         │
 …
 Hors plan           │      41 │       48 │        24 │         │         │
─────────────────────┼─────────┼──────────┼───────────┼─────────┼─────────┼──
 Reste du mois       │     210 │      126 │       786 │     702 │     702 │
                     │     180 │      140 │       690 │         │         │
```

(Two-figure cells: real above in ink, planned below in pencil. Future months show one pencil figure, vertically centered. `◤` month override, `●` closed, `○` open, `✎` changed after close.)

**Structure.**

- **Columns**: a sticky first column *Ligne* (240px: 32px avatar, name `bodyMedium`, truncating with an ellipsis, full name in a tooltip), then one column per budget month (min 96px, amounts right-aligned) from Pocket's first month to 12 months ahead. A year row above the month headers spans each year's months (*2026*, *2027*); budget months belong to the year they start in. There's no yearly restart (spec principle 6), so there's no year switcher and no per-year total column: the grid is one continuous timeline. On open it's scrolled so the current month is the fourth visible column.
- **Rows**: plan order. A group subtotal row per group ([Group header](#group-header), subtotal variant: `titleSmall`, figures at weight 600) followed by its lines (a group with a single line of the same name shows only the line); *Hors plan* after the groups (real only); a sticky totals row at the bottom, *Reste du mois*: closed months show the snapshot leftover (ink) above the planned margin (pencil); the current month shows *Reste à dépenser* now (ink) above its planned margin; future months show the expected margin (pencil).

**Cells.**

| Month | Content |
|---|---|
| Closed | real (`amount.small`, ink) above planned (`amount.caption`, pencil) |
| Current | same; header highlighted |
| Future | planned only (`amount.small`, pencil), vertically centered |
| Before Pocket's first month | not shown (the timeline starts there) |
| Line not active that month | empty |

All figures use the `euro` cents mode (rounded, no `€`); the caption above the grid says *Montants en €, arrondis à l'euro*. Exact values are in the tooltip. A real figure above its planned one makes the comparison without any color: the eye reads `152` over `150`.

**Markers.**

| Marker | Look | Meaning |
|---|---|---|
| Month header status dot | 8px, outline `pocket.pencilLine` (open) or filled `pocket.ink` (closed), as in [Month switcher](#month-switcher) | open / closed |
| `edit_calendar` 18px after the dot | `onSurfaceVariant` | changed after close (tooltip: *Modifié après clôture : −12 €*) |
| Current month header | the month label with the highlighter behind it: the [Hero amount](#hero-amount) geometry scaled to `labelLarge` (4px overhang, `corner.extraSmall` start, full end, −1°) | today's month; the grid's one highlight |
| Override | 6px right triangle in the cell's top-right corner, `pocket.pencilLine` | *Montant différent pour février* |

**Tokens.** Rows 40px (two-line cells), cell padding `space.1` vertical and `space.2` horizontal. 1px `outlineVariant` between month columns, none between rows; rows alternate `surfaceContainerLowest` / `surface` only above 20 rows ([05-shape-elevation.md](../05-shape-elevation.md#borders-and-dividers)). Sticky first column `surfaceContainerLowest` (light) / `surfaceContainer` (dark); header and totals rows `surface`, turning `surfaceContainer` when content scrolls under them. Page width: the wide page (max 1440px); the grid scrolls horizontally inside its own container, never the page.

**Interaction.**

- Hover a cell: 8% state layer; after 500ms, a tooltip (`inverseSurface`, `inverseOnSurface`, `corner.extraSmall`, `bodySmall`, elevation level 2): *Courses, novembre*, *Réel 152,30 €*, *Prévu 150 €*, *2,30 € de plus que prévu*, and *Montant différent pour novembre* when overridden.
- Click a past or current cell: Activity filtered to that line and month. Click a future cell: the line editor at that month, with *Changer pour ce mois seulement*. The grid itself is read-only in v1.
- Subtotal rows collapse their group (chevron, `spring.spatial.fast`).

**Keyboard and screen reader.** A real `<table>` with a `<caption>` (*Vue année*), the year row as `<th scope="colgroup">`, `<th scope="col">` month headers, `<th scope="row">` line names, `<th scope="rowgroup">` for group subtotal rows. The grid is one tab stop; arrow keys move between cells (roving tabindex), `Home` / `End` go to the row's first and last cell, `Enter` opens the cell, `Escape` closes a tooltip. The focused cell shows the focus ring and its tooltip. Each cell's accessible name uses exact values: *Réel 152 euros 30, prévu 150 euros, 2 euros 30 de plus que prévu*; future: *155 euros prévus*; override: *… montant différent pour ce mois*. Month headers: *Novembre, clôturé, modifié après clôture : moins 12 euros*; *Décembre, mois en cours*.

**States.** Loading: header and first column render, cells are static `surfaceContainerHigh` blocks. Empty year (before setup): [Empty state](#empty-state). Narrow window (compact, medium): same grid, horizontal scroll with the sticky column; no card fallback.

**Do.** Keep real above planned in every cell that has both.

**Don't.** Put a planned and a real figure in the same style, ever. Color cells by over/under. Make cells editable inline in v1.

---

## Close line row

**Purpose.** In month close, one line's planned vs real for the month, with the difference said in words.

**Why custom.** A three-value row (real, planned, difference in words) with rollover wording; it's the month-close version of [Line row](#line-row) and must not reuse progress bars (the month is over, a sentence reads faster).

**Anatomy.**

```
Android
(◎)  Courses                              152,30 €
     prévu 150 €          2,30 € de plus que prévu
(◎)  Cadeaux                               90,00 €
     prévu 120 €          ⟲ 30 € reportés en décembre

Web (columns)
 Ligne        Réel        Prévu       Différence
 Courses      152,30 €    150 €       2,30 € de plus que prévu
 Sorties      38,50 €     60 €        21,50 € de moins que prévu
 Carburant    80,00 €     80 €        Comme prévu
 Coiffeur     –           25 €        Rien dépensé
```

**Difference wording.**

| Case | Words |
|---|---|
| Real > planned | *2,30 € de plus que prévu* |
| Real < planned | *21,50 € de moins que prévu* |
| Equal | *Comme prévu* |
| Nothing spent on a spending line | *Rien dépensé* |
| Rollover line, unspent | `redo` *30 € reportés en décembre* |
| Rollover line, overspent | `redo` *10 € en moins en décembre* |
| Hors plan | no planned, no difference: *Hors plan* row with its real total |

Income uses the same words (*12 € de plus que prévu* on a salary is good news, said the same calm way). The difference is computed exactly and shown with cents when it has them.

**Tokens.** Real `amount.body` ink; *prévu 150 €* `bodyMedium` with the amount in pencil; difference `bodyMedium`, `onSurfaceVariant` (overspend wording in `pocket.over`, which is the same tone: no emphasis by color). Rows grouped under [Group headers](#group-header) (progress variant, real and planned group totals). Row min 72dp.

**States.** Default; changed after close (a line whose real figure moved after closing shows `edit_calendar` and the old figure in the tooltip/detail); pressed / focused.

**Behavior.** Tap: Activity filtered to that line and month. Rows slide in with the step (shared axis X); no bar animation.

**Accessibility.** *Courses, 152 euros 30 dépensés, 150 prévus, 2 euros 30 de plus que prévu.* *Cadeaux, 90 euros dépensés, 120 prévus, 30 euros reportés en décembre.*

**Don't.** Show a percentage. Use stripes or bars here. Sort by the size of the difference (plan order keeps the review predictable).

---

## Leftover choice

**Purpose.** At month close, the one decision: what happens to the month's leftover.

**Why custom.** Each option needs a consequence sentence and, for pots, a nested pot choice; M3 radio buttons are the control, the card around them is Pocket's.

**Anatomy (positive leftover).**

```
Reste du mois
126,40 €                                         amount.display (Android) / displayMedium (web), ink

Que faire des 126,40 € ?                         titleMedium
┌────────────────────────────────────────────┐
│ ◉  Mettre dans une poche                    │  selected: secondaryContainer
│    Un virement à faire du compte courant    │
│    vers la poche.                           │
│    [⌓ Voyage                           ▾]   │  pot select, only when selected
└────────────────────────────────────────────┘
┌────────────────────────────────────────────┐
│ ○  Garder pour décembre                     │  surfaceContainerLowest, 1dp outlineVariant
│    126,40 € de plus à dépenser en décembre. │
└────────────────────────────────────────────┘

                          [ Clôturer novembre ]   filled button
```

**Options.**

| Leftover | Option | Consequence line |
|---|---|---|
| Positive | *Mettre dans une poche* (+ pot select) | *Un virement à faire du compte courant vers la poche.* |
| Positive | *Garder pour décembre* | *126,40 € de plus à dépenser en décembre.* |
| Negative | *Garder pour décembre* | *48 € de moins à dépenser en décembre.* |
| Negative | *Couvrir avec une poche* (+ pot select) | *Un virement à faire de la poche vers le compte courant.* |
| Zero | no choice; the close button alone | |

If the chosen pot holds less than a negative leftover, an information line appears in the card: *La poche Voyage contient 30 €. Les 18 € restants seront gardés pour décembre.* The month name follows the month after the one being closed.

**Tokens.** Card: `surfaceContainerLowest` (light) / `surfaceContainer` (dark), 1dp `outlineVariant`, `corner.large`, padding `space.4`, `space.3` between cards. Selected: `secondaryContainer` fill, `onSecondaryContainer` text, the native radio checked, no border. Title `bodyLarge` weight 500; consequence `bodyMedium`.

**States.** Nothing selected (default: Pocket asks each time, so nothing is pre-selected and *Clôturer novembre* is disabled until a choice is made); selected; pot select open; pressed / focused (state layer over the card, focus ring following `corner.large`).

**Behavior.** The whole card is the target. Selecting: fill changes (`spring.effects.fast`), `SEGMENT_TICK`, the pot select expands inside the card (`spring.spatial.default`). *Clôturer novembre*: `CONFIRM`, the month switcher's dot fills, snackbar *Novembre clôturé*. A pot choice creates a [Pending transfer row](#pending-transfer-row).

**Accessibility.** Radio group labelled by the title (*Que faire des 126 euros 40 ?*). Each card: *Mettre dans une poche. Un virement à faire du compte courant vers la poche. Sélectionné, 1 sur 2.* The disabled close button has the hint *Choisis d'abord quoi faire du reste*.

**Don't.** Pre-select an option. Suggest an option with the highlighter or a "recommended" badge. Phrase the negative case as a debt.

---

## Move money sheet

**Purpose.** Cover an overspend by taking planned money from another line this month: *Prendre sur une autre ligne*.

**Why custom.** It's the "way to fix it" that makes overspending calm (spec principle 8): a list of lines with room, an amount, and a clear statement of what it changes. No native component expresses sources with remaining room and their effect.

**Anatomy.**

```
Prendre sur une autre ligne                         headlineSmall
Sorties : 20 € de plus que prévu.                   bodyMedium

Montant          [ 20 €                    ]        text field, decimal keyboard

Dépenses courantes                                   titleSmall
Ne change pas le reste à dépenser.                  bodySmall, onSurfaceVariant
 ◉ (◎) Cadeaux                    105 € disponibles
 ○ (◎) Carburant                   30 € disponibles
 ○ (◎) Animaux                  27,10 € disponibles
 ○ (◎) Coiffeur                    25 € disponibles

Épargne pas encore versée                            titleSmall
Augmente le reste à dépenser d'autant.              bodySmall
 ○ ⌓   Provision assurance auto  29,17 € prévus

                       [ Prendre 20 € sur Cadeaux ]  filled button, full width
```

**Content rules.**

- Opened from an over line, the amount is prefilled with the overspend (20 €). Opened from a negative hero, it's prefilled with the shortfall (48 €).
- **Dépenses courantes**: spending lines with room this month (planned − spent > 0), sorted by room, largest first. Room is shown in pencil (it's what's left of a plan). Weekly lines are offered: their room is this month's plan (weekly × days ÷ 7, plus any extra) minus spent, and a move writes an extra amount for this month, shown on the current week's bar.
- **Épargne pas encore versée**: savings lines due this month and not yet settled. Taking from them lowers this month's savings, which raises *Reste à dépenser*.
- From a negative hero, only the savings section is shown (moving between spending lines doesn't change the one pool). If there's no unsettled savings line: *Aucune épargne à décaler ce mois-ci. Tu choisiras quoi faire du reste à la clôture.*
- If the chosen source has less room than the amount, the amount is capped to that room and the button says so (*Prendre 15 € sur Coiffeur*).

**Result.** One tap creates two month overrides for this budget month: the over line's plan goes up by the amount (Sorties 60 € → 80 €), the source's goes down (Cadeaux 150 € → 130 €). Nothing else changes: no transaction, no account. Snackbar *20 € pris sur Cadeaux pour Sorties* with *Annuler*. The Sorties row then reads *Tout est dépensé*; its stripes slide back into the plan mark (standard spring).

**Tokens.** M3 modal bottom sheet ([system-components.md](system-components.md#bottom-sheets)); rows are one-line list rows (56dp) with a native radio, the 40dp avatar and the room right-aligned in `amount.small` pencil. Sections `space.6` apart. Button pinned at the bottom of the sheet, above the inset.

**States.** Default (first source pre-selected: the one with the most room); no sources at all (*Aucune ligne n'a de reste ce mois-ci.* and only the savings section or the closing sentence); amount invalid (field error *Indique un montant*); offline web (button disabled).

**Platform notes.** Android: Expo UI modal bottom sheet hosting React Native rows. Web compact: bottom sheet; medium and up: a centered dialog (560px).

**Accessibility.** Sheet title announced on open. Sources are a radio group per section, each labelled *Cadeaux, 105 euros disponibles, ne change pas le reste à dépenser* / *Provision assurance auto, 29 euros 17 prévus, augmente le reste à dépenser*. The button label carries the full action.

**Don't.** Offer bill lines (their amount is fixed by someone else). Move money silently or automatically. Use the words *dette*, *déficit* or *rattraper*.

---

## Schedule summary

**Purpose.** One line of French describing a line's schedule: *Tous les mois, prélevé le 5, automatique*.

**Why custom.** It's a formatter, not a widget: the same sentence must come out identically in Plan, line detail, Abonnements and spoken labels, so it's specified once and lives in `packages/shared`.

**Grammar.** Segments joined with `, `; the first capitalised, the rest lowercase; no final period.

| Segment | Rule | Text |
|---|---|---|
| 1. Frequency | always; the glossary option | *Tous les mois*, *Chaque semaine*, *Tous les 2 mois*, *Tous les 3 mois*, *Tous les 6 mois*, *Tous les ans*, *Une seule fois* |
| 2. Which months | yearly, once, every N months | *en juillet*, *en septembre 2027* (once, other year), *en janvier, avril, juillet et octobre* |
| 3. Day | dated lines only | bill *prélevé le 5*; income *reçu le 5*; savings *versé le 28*; *le 1er* for day 1 |
| 4. Mode | dated lines only | *automatique* or *à valider* |
| 5. Bounds | when set | *à partir de janvier*, *jusqu'à mars 2028*, both: *de novembre 2026 à février 2027* (year shown when it isn't the current year) |

Amounts, subscription and rollover flags are not in the summary: the amount is the row's trailing figure, the flags are icons (`autorenew`, `redo`) with their own spoken words.

**Examples.**

| Line | Summary |
|---|---|
| Loyer | *Tous les mois, prélevé le 5, automatique* |
| Électricité | *Tous les mois, prélevé le 10, à valider* |
| Salaire | *Tous les mois, reçu le 5, à valider* |
| Courses | *Chaque semaine* |
| Sorties | *Tous les mois* |
| Assurance auto | *Tous les ans, en juillet, prélevé le 12, automatique* |
| Provision assurance auto | *Tous les mois, versé le 28, à valider* |
| Prêt auto | *Tous les mois, prélevé le 10, automatique, jusqu'à mars 2028* |
| Ordinateur | *Tous les mois, prélevé le 8, automatique, de novembre 2026 à février 2027* |
| Impôts | *Une seule fois, en septembre 2027, prélevé le 15, à valider* |

**Tokens.** `bodyMedium`, `onSurfaceVariant` in rows; `bodyLarge`, `onSurface` in the line detail header. One line in rows; when it doesn't fit, segments drop from the end (bounds first, then mode), never from the middle, and the full text stays in the detail and the spoken label. It wraps freely in the detail.

**Accessibility.** Read as written; *le 5* is spoken *le 5 du mois* when the segment is alone, so it isn't mistaken for a date.

**Don't.** Join segments with a middle dot or a slash. Invent a new frequency word outside the glossary.

---

## Subscription totals

**Purpose.** The head of the *Abonnements* screen: what all subscriptions cost per month and per year.

**Why custom.** A two-figure summary computed with monthly equivalents of non-monthly subscriptions, in pencil; no M3 component holds it, and a card would turn it into a dashboard tile.

**Anatomy.**

```
46,46 € par mois                     amount.display, pencil (planned)
557,52 € par an                      amount.title, pencil
5 abonnements                        bodyMedium, onSurfaceVariant

(◎) Téléphone                        15,99 €
    Tous les mois, prélevé le 12, automatique        par mois
(◎) Assurance téléphone                 36 €
    Tous les ans, en mars, prélevé le 2…   par an (3 € par mois)
```

**Rules.**

- Monthly total = Σ each subscription's planned amount converted to a month (yearly ÷ 12, every N months ÷ N), rounded to the cent. Yearly = Σ amounts converted to a year. In the example: 15,99 + 13,49 + 10,99 + 2,99 + 36 ÷ 12 = 46,46 € par mois; 557,52 € par an.
- Both figures are planned: pencil, `hideZero` cents.
- Only active, non-archived bill lines with the *Abonnement* flag. A subscription that ends within the next 12 months shows *jusqu'à* in its summary; the yearly total counts it only for its remaining months, and the line *Calculé sur les 12 prochains mois* sits under the yearly figure.
- Rows are [Line rows](#line-row) (plan variant), sorted by monthly equivalent, largest first; non-monthly ones show their own unit and the monthly equivalent in parentheses.

**Tokens.** Left aligned on both platforms (it's a page head, not the hero); `space.1` between the two figures; `space.8` to the list. No highlighter (the screen's highlight budget stays unused).

**Accessibility.** One focus stop for the head, heading role: *Abonnements : 46 euros 46 prévus par mois, 557 euros 52 par an, 5 abonnements.*

**Don't.** Show the figures in ink (nothing here has happened yet). Add a chart.

---

## Instalment progress

**Purpose.** For a *paiement en plusieurs fois*: how many payments are done, how much is paid and how much is still to come.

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
- *Déjà payé* is real (ink, cents always); *Reste à payer* is the sum of the planned payments to come (pencil). This differs from a [Loan row](#loan-row), whose *reste à payer* is a real account balance in ink.
- Unequal payments (entered one by one) give segments of equal width; the amounts are in the detail list under the bar.

**Variants.** Full (line detail in Plan, the loans section of Comptes); compact (Plan row meta: *2 paiements sur 4*, no bar); finished (*4 paiements sur 4*, all solid, *Terminé en février*, archived with the line at the next close).

**Tokens.** Bar 6dp, `corner.full` per segment; text as in the anatomy; `space.2` between bar and text.

**Motion.** When a payment is logged, its segment fills from left to right (standard spring). Reduced motion: instant.

**Accessibility.** *Ordinateur, 2 paiements sur 4, déjà payé 600 euros, reste à payer 600 euros prévus, dernier paiement en février.* The segments are not separate stops.

**Don't.** Show interest or a total cost line. Color the last segment.

---

## Setup progress

**Purpose.** Where the owner is in *Premiers pas* and how much is left, so ten minutes feel like ten minutes.

**Why custom.** M3 has no stepper; the steps also use the highlighter for the current step (one of its allowed uses) and pencil for skipped ones.

**Anatomy.**

```
Étape 3 sur 6                                         labelMedium, onSurfaceVariant
████████  ████████  ▓▓▓▓▓▓▓▓  ░░░░░░░░  ░░░░░░░░  ░░░░░░░░
Poches                                                headlineMedium (step title)
```

**Steps** (order from [04-v1-scope.md](../../spec/04-v1-scope.md#screens)): *Début du mois*, *Comptes*, *Poches*, *Groupes*, *Lignes*, *Ce qui s'est déjà passé ce mois-ci*.

**Segments.** Six equal segments, 6dp tall, `corner.full`, `space.1` gaps, full content width.

| Segment | Look |
|---|---|
| Done | `pocket.ink` fill |
| Current | `pocket.highlight` fill (the screen's one highlight) |
| Skipped (*Passer*) | `surfaceContainerHigh` with a 1.5dp dashed `pocket.pencilLine` outline: it can still be done later |
| To come | `surfaceContainerHigh` |

**Behavior.** Moving to the next step: the current segment turns ink and the highlight slides to the next one (`spring.spatial.default`), the title changes with shared axis X. Segments aren't tappable; the back button goes to the previous step. Leaving setup keeps the position; Home offers *Reprendre les premiers pas*.

**Platform notes.** Android: under the top app bar, above the step title. Web: at the top of the 720px reading page.

**Accessibility.** Not a separate focus stop: the step title is the screen's heading and its label carries the progress: *Étape 3 sur 6, Poches.* Skipped steps are announced on the last step: *Étape passée : Poches.*

**Don't.** Show a percentage or a time estimate. Use the highlighter elsewhere on setup screens.

---

## Empty state

**Purpose.** What a screen or list shows when there's nothing to show: one icon, one sentence, at most one action.

**Why custom.** M3 has no empty-state component; Pocket's rule (no illustrations, one sentence, one action, the pocket shape only on Home) needs one shared implementation.

**Anatomy.**

```
                    ( icon 40dp )                     onSurfaceVariant
                                                      space.4
        Rien ce mois-ci pour l'instant                headlineSmall, onSurface, centered
                                                      space.2
   Une poche met de l'argent de côté pour un projet.  bodyMedium, onSurfaceVariant (optional)
                                                      space.6
               [ Ajouter une dépense ]                one button (filled tonal, or text button)
```

**Variants.**

| Variant | Look | Used for |
|---|---|---|
| Screen | top padding `space.12`, centered, max width 320dp | an empty screen or list |
| Home before setup | the pocket shape at 96dp, 2dp `outline` stroke, no fill, instead of the icon; filled button | *Prépare ton premier mois*, *Commencer* (or *Reprendre les premiers pas*) |
| Section (inline) | sentence only, `bodyMedium`, `onSurfaceVariant`, left aligned, no icon; optional text button | *Tout est passé ce mois-ci*, *Aucune dépense courante prévue.*, *Aucune ligne dans ce groupe* |
| Error | `cloud_off` icon, error sentence, *Réessayer* | *Le serveur ne répond pas. Réessaie dans un moment.* |

**Content** (all from [09-content.md](../09-content.md#empty-states)):

| Where | Icon | Headline | Body / action |
|---|---|---|---|
| Activity, nothing this month | `receipt_long` | *Rien ce mois-ci pour l'instant* | *Ajouter une dépense* |
| Activity, search | `search` | *Aucune opération pour « vétérinaire »* | text button *Effacer la recherche* |
| Comptes, no pots | `savings` | *Pas encore de poche* | *Une poche met de l'argent de côté pour un projet.* + *Créer une poche* |
| Abonnements | `autorenew` | *Aucun abonnement* | *Coche « Abonnement » sur une charge pour la voir ici.* |
| Rapports, first month | `bar_chart` | *Les rapports apparaissent après ton premier mois clôturé* | none |

**Behavior.** No animation on appear beyond the screen's own transition. The action is the one obvious next step; when there isn't one, there's no button.

**Accessibility.** Headline is a heading; icon and pocket shape are decorative; the body is read after the headline; the button is a normal focus stop.

**Don't.** Add an illustration, a mascot, a joke or a second button. Use the highlighter. Show an empty state for a section that can simply be hidden (*Hors plan* with nothing in it disappears instead).

---

## Strings

Every string this file uses is in [../09-content.md](../09-content.md#copy-library), most of them under [Component copy](../09-content.md#component-copy).

## Decisions

Resolved while reconciling the docs:

- Keypad width: 04-layout says a quarter of the keypad (4 columns).
- Year grid rows: 40px, real over planned; 04-layout updated. One continuous timeline, no year switcher.
- The "progress ring" phrase is gone from 02-color.
- Coming months: the bar follows 08 (length = margin); the label is *Sorties prévues* in both files.
- Hero digits stay `pocket.ink`; the exception is written into 02-color.
- Loan start months: the month picker allows a past *À partir de* on bill lines with an end month ([../patterns.md](../patterns.md#pickers)).
- Home banner: specified above ([Home banner](#home-banner)).

Settled by the owner, December 2026:

1. **Weekly lines in move money** are offered as sources and targets; a move writes an extra amount for this month ([../../spec/02-concepts.md](../../spec/02-concepts.md#weekly-lines)).
2. **From a negative hero**, the move money sheet offers only unsettled savings lines, the only sources that raise *Reste à dépenser*.
3. **A pot shows the bank's figure** (Voyage 1 800 €) with *180 € à reprendre* under it; the bar fills to the available part and projections use it (*à ce rythme 2 820 € en juin*).
4. **Day header totals** count spending only, bills included; income is added as *… entrés*.
