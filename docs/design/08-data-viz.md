# 8. Charts and data display

[Motion rules and exceptions](06-motion-haptics.md) · [Interaction catalogue](motion/coverage.md)

Pocket has few charts on purpose (spec: _one number first_, _fewer features, finished_). A sentence or a single bar beats a chart; a chart appears only where comparing several values over time or across groups is the point.

## Inventory

| Visual                            | Where                        | Form                                                      | Why this form                                                                                                                               |
| --------------------------------- | ---------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| What is left on a line            | Home                         | [Spending bar](components/pocket-objects.md#spending-bar) | Compares lines at a glance; the amount is one press away                                                                                    |
| Six months of a line              | Home, inside an opened bar   | Six columns with their amounts                            | _Is this month unusual?_                                                                                                                    |
| An account until the month's end  | Home                         | [Account path](components/pocket-objects.md#account-path) | When the money leaves, not only how much                                                                                                    |
| Line progress                     | Plan, Activité, check-in     | Single horizontal bar per line                            | What is spent, part of a dense list row; see [components/pocket-components.md#line-progress](components/pocket-components.md#line-progress) |
| Pot target progress               | Accounts, pot detail         | Single bar                                                | Same reading as line progress                                                                                                               |
| Loan paid progress                | Accounts, loan detail        | Single bar                                                | Same                                                                                                                                        |
| Coming months margin              | À venir                      | One horizontal bar per month in a list                    | Reads as a list on a phone; months are rows, not an x-axis                                                                                  |
| Income, spending, saved per month | (retired from Rapports, D14) | Grouped vertical bars, 12 months                          | Comparing three values month by month                                                                                                       |
| Spending by group                 | (retired, D14)               | Horizontal bars sorted by amount, with a plan mark        | Ranking; names stay readable                                                                                                                |
| Year grid                         | À venir (web)                | Table                                                     | Exact numbers matter more than shape; see [components/pocket-components.md#year-grid](components/pocket-components.md#year-grid)            |

Not used: pie and donut charts (hard to compare, and a ring around the hero would compete with it), line charts of past balances or of several accounts (the [account path](components/pocket-objects.md#account-path) shows one, forward), sparklines in rows (noise next to exact numbers), stacked area, 3D anything.

## Objects that show an amount

Some parts draw an amount without being charts: a [spending bar](components/pocket-objects.md#spending-bar)'s level, a [filled pocket](components/pocket-objects.md#filled-pocket), a [level card](components/pocket-objects.md#level-card), an [account path](components/pocket-objects.md#account-path). They follow three rules instead of the ones below: they are pressable and open the exact figures, their accessible name says the amounts, and they carry no axis, scale or legend. The account path is the one line the app draws: a single account, from today to the end of the month, in steps.

The small columns in an opened bar are a chart: six months from zero, each with its amount, this one outlined, months without data left out.

## Encoding rules

### Pencil and ink in charts

| Value                                      | Mark                                                                                                                                                |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real (actual, closed months, logged)       | **Solid** fill in the series color                                                                                                                  |
| Planned (plan, future months, projections) | **Pencil**: 1.5dp `pocket.pencilLine` outline + the `pencil` hatch ([Hatches](#hatches)), no fill                                                   |
| Current month                              | Solid for the real part, pencil for the planned remainder stacked after it, so the bar reads "done so far + still expected"                         |
| Overspend                                  | The `over` hatch ([Hatches](#hatches)) on `pocket.overTrack`, past a 2dp plan mark ([Line progress](components/pocket-components.md#line-progress)) |

The hatch direction is always bottom-left to top-right. Planned values never use a lighter tint of the series color alone: a pale bar reads as "less", not "planned".

### Hatches

Every hatch is one of these, named in `tokens.json` (`hatch.*`, findings ledger RC7) and read by both apps (`hatch` from `@pocket/tokens`); on web one module, `ui/pocket/chart-marks.ts`, builds every `repeating-linear-gradient` from them (CSS also has `--hatch-<name>-angle`, `-line`, `-period`). The angle is CSS's (0 = up, clockwise); both 135° and −52° draw lines rising from bottom-left to top-right, −52° steeper.

| Name            | Angle | Line / period | Colour                              | Where                                                                                       |
| --------------- | ----- | ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `over`          | 135°  | 2 / 5dp       | `pocket.over` on `pocket.overTrack` | Overspend, past the plan mark (`OVER_HATCH` in `@pocket/shared`, the same values)           |
| `pencil`        | 135°  | 1 / 5dp       | `pocket.pencilHatch`                | Planned values in charts, under a 1.5dp `pocket.pencilLine` outline (Rapports, instalments) |
| `object`        | −52°  | 1.5 / 8dp     | ink at 18 %                         | What's over or missing on a Pocket object (a bar's or a month's hatch, the locks' `.hatch`) |
| `objectOnBrand` | −52°  | 1.5 / 9dp     | `pocket.onBrand` at 19 %            | The same on the brand pocket (a short figure's frame)                                       |
| `objectPencil`  | −52°  | 1.5 / 7dp     | `pocket.pencilLine`                 | A short month in pencil (a dashed level with nothing in it)                                 |

The objects' stroke is `size.strokeObject` (1.5dp; web `--spacing-stroke-object`), never a literal.

### Series colors

| Series                         | Color token             | Light                                       | Dark      |
| ------------------------------ | ----------------------- | ------------------------------------------- | --------- |
| Entrées (income)               | `outlineVariant`        | `#C5C5D6`                                   | `#444654` |
| Dépenses (spending, all kinds) | `secondary`             | `#5E5D67`                                   | `#C7C5D0` |
| Épargné (saved)                | `group.mimosa.*.accent` | `#A08000`                                   | `#D4AC22` |
| A group                        | `group.<color>.accent`  | see [02-color.md](02-color.md#group-colors) |           |

Report 1 asks _did I save money?_, so _Épargné_ is the only colored series; _Entrées_ and _Dépenses_ are neutral (owner's decision on the [visual hierarchy audit](../audits/2026-12-11-visual-hierarchy.md), R1). They stay apart in greyscale and for the common color-vision deficiencies: _Entrées_ is light, _Dépenses_ dark, and _Épargné_, too close to _Dépenses_ in lightness, is banded straight across its bar (4px of accent, 2px of `surface`; never diagonal, which is the plan's hatch and the overspend's); the light _Entrées_ bars carry a 1px `outline` edge so they hold 3:1 against the page. They are also always labelled directly.

### Axes, grid, labels

- Bars start at zero. Always.
- Gridlines: at most 4 horizontal lines, 1px solid `outlineVariant` at 60% opacity. Never dashed (dashed means planned).
- Zero line: 1px `outline`.
- Axis labels: `bodySmall`, `onSurfaceVariant`, amounts rounded to the euro with the `€` in the axis title, not on each tick (_en €_).
- Month labels: short French month (_janv._, _févr._…); the current month label in `onSurface` with the highlighter behind it.
- Direct labels over legends: label the series on the bars or next to the last bar. A legend appears only when three series share a chart (the report), as a row of `labelMedium` items with 12dp swatches above the chart, in the same order as the bars.
- Values on bars: only on the selected bar (tap or hover), never on all bars.

### Negative values

Coming months can have a negative expected margin. The bar extends to the left of (or below) the zero line in the same pencil treatment, and the figure is written with a minus (`−120 €`). No color change. The month row adds the sentence _Le plan dépasse les revenus de 120 €._

## Chart specs

### Coming months (À venir)

A list, one row per future budget month (next 12), each row:

```
Janvier 2027                      Marge prévue  582,35 €
▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨▨            (pencil, scale shared by all rows)
Revenus 2 580 €   Dépenses prévues 1 997,65 €
```

- Bar length = expected margin on a scale shared by all rows (max absolute margin = full width), so months compare at a glance. In the example the largest margin is 787,35 € (septembre and novembre 2027, 30-day months after the Voyage savings end), so janvier's 582,35 € fills about three quarters.
- No track behind the hatched bar: the rest of the row is plain page, so the hatch is the only mark and can't be read as a part filled out of a whole.
- All figures pencil (it's all plan). The year is always shown. The current month is not in this list; it lives on Home.
- Tap a row: that month's plan opens (Home's future-month view, line by line).
- Pot and loan projections appear as labels under the row when something notable happens that month, e.g. _Prêt étudiant terminé_ under décembre 2027. They are 24dp tall with a leading 18dp icon (not an avatar) and do nothing on tap ([Coming month row](components/pocket-components.md#coming-month-row)).

### Income, spending, saved per month (Rapports, web)

**Retired by the Rapports lock (D14, 18 December 2026).** Rapports now reads one month at a time: the pocket's columns of saved months, the reader and four of Home's bars ([reports.md](screens/reports.md)). This chart and its table go with the old screen; the rules below stay only until it is removed.

```
        Entrées   Dépenses   Épargné
 3 000 ┤
       │ █ ▓ ▒     █ ▓ ▒     █ ▓ ▒     █ ▓ ▨
 2 000 ┤ █ ▓ ▒     █ ▓ ▒     █ ▓ ▒     █ ▓ ▨
       │ █ ▓ ▒     █ ▓       █ ▓ ▒     █ ▨ ▨
 1 000 ┤ █ ▓ ▒     █ ▓       █ ▓       █ ▨
       │ █ ▓       █ ▓       █ ▓       █ ▨
     0 ┼──────────────────────────────────────
        sept.     oct.      nov.      déc. (current, highlighted)
```

- Last 12 budget months, closed months solid; the current month shows real-so-far solid with the plan remainder in pencil.
- Each group: three bars 12px wide, 2px apart, 16px between months; bar top corners `corner.extraSmall`.
- Hover or focus a month: a tooltip card (`inverseSurface`, `inverseOnSurface`, `corner.small`) with the three exact figures and _Reste du mois_.
- Below the chart: a plain sentence for the selected month (_En novembre : 2 580,00 € entrés, 2 106,43 € dépensés, 455,57 € épargnés._).

### Spending by group (Rapports web, month close)

**Retired by the Rapports and Clôture locks (D14).** Group totals leave Rapports (four bars, lines under them) and Clôture (one sum, _Novembre en détail_). The rules below stay only until the old screens are removed.

```
Logement      ████████████████████████████|▤   851,20 €   prévu 848 €
Prêts         ██████████|                      311,00 €   prévu 311 €
Courses       █████|                           141,30 €   prévu 150 €
Cadeaux       ███░|                             90,00 €   prévu 120 €
…
Hors plan     █████████████████                512,05 €
```

The sketch is novembre 2026 at its close (Électricité came in 3,20 € over, so Logement shows a sliver of hatch past its tick).

- Sorted by real amount, descending. _Hors plan_ last regardless of amount.
- Fill: group accent. The plan mark: 2dp tick in `onSurface` at the planned amount; unused plan shown as `pocket.overTrack`; overspend as the ink hatch past the tick.
- Real amount in ink (`amount.small`), planned in pencil.
- Tap a row: Activity filtered to that group and month.

## Interaction

| Platform | Inspect a value                                                                                                    | Keyboard                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Android  | Tap a bar or row: it gets a 2dp `onSurface` outline and its values appear above the chart. Tap elsewhere to clear. | n/a                                                                          |
| Web      | Hover or focus shows the tooltip. Click pins it.                                                                   | Chart is one tab stop; arrow keys move between months/rows; `Escape` clears. |

## Accessibility

- Every chart has a text summary right under it (one sentence) and a **Voir en tableau** text button that swaps the chart for a table with the same data (not on Rapports since its lock: its columns are one slider whose value text says each month, D14; _Mois_, _Entrées_, _Dépenses_, _Épargné_; on Rapports' first report _Épargné_ and _Reste du mois_ come first, as in its table; planned values marked _prévu_ in their own column).
- Screen readers get the chart as a list of its values, not as an image: each bar is announced _Novembre : entrées 2580 euros, dépenses 2106 euros 43, épargné 455 euros 57_.
- No information is carried by color alone: series are labelled, planned is hatched as well as grey, overspend has the ink hatch and a sentence.
- Bars and marks meet 3:1 against the page (group accents are 3.6:1 on light, 8.6:1 on dark).

## Building charts

Builder's choice of library, under these constraints: renders the hatch and stripe patterns, respects the tokens above, supports reduced motion, and exposes the accessible list/table. Plain SVG on web and `react-native-svg` on Android are enough for these few shapes; a charting library is not required.

Animation: bars grow from zero on first display only (standard spring, no overshoot, staggered 20ms); on data change they morph to the new length. Reduced motion: no growth animation.
