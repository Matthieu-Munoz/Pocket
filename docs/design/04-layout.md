# 4. Layout and spacing

How space is measured, how screens adapt from a phone to a wide browser, and the fixed sizes every screen respects.

## Units

- Android: `dp` for space and size, `sp` for type.
- Web: `px` in specs, `rem` in CSS (1rem = 16px). 1dp in this document = 1px on web.
- Everything snaps to a **4dp grid**. Icons and type can sit on 2dp half-steps for optical alignment; containers cannot.

## Spacing scale

| Token         | Value | Typical use                                                                                                                                         |
| ------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `space.0`     | 0     |                                                                                                                                                     |
| `space.half`  | 2     | Hairline insets, sidebar item gap                                                                                                                   |
| `space.1`     | 4     | Between an amount and its unit label, chip icon gap, a badge's rise above its icon                                                                  |
| `space.1half` | 6     | The dock's selected pill, between icon and label; gaps in the top-level header (heading, capsule, actions); a closed month's name to its `task_alt` |
| `space.2`     | 8     | Between related items in a row, section title to its content                                                                                        |
| `space.3`     | 12    | Between label and field, list row vertical padding (one-line rows with a 40dp avatar use `space.2`: 40 + 2 × 8 = 56), a badge's overlap of its icon |
| `space.4`     | 16    | Page margin on phones, list row horizontal padding, card padding                                                                                    |
| `space.5`     | 20    | Hero block internal spacing                                                                                                                         |
| `space.6`     | 24    | Page margin on tablet and web, dialog padding, between form groups, the last row's clearance above the dock                                         |
| `space.8`     | 32    | Between page sections                                                                                                                               |
| `space.10`    | 40    | Above the hero, between major blocks on web, web page top margin (above the page title)                                                             |
| `space.12`    | 48    | Top of empty states, bottom padding above the Add button                                                                                            |
| `space.16`    | 64    |                                                                                                                                                     |
| `space.20`    | 80    | Scroll padding at the bottom of lists with no dock under them; top-level screens pad for the dock instead ([Android](#android-compact-window))      |

Rules:

- Space inside a group is smaller than space between groups. A section title sits `space.2` above its content and `space.8` below the previous section.
- Use whitespace before reaching for a divider. A divider appears only between items of the same kind in a long list (transactions within a day do _not_ get dividers; days are separated by their header).

## Fixed sizes

| Thing                                      | Size                                                                                                                                                                                                                                                                 | Source                 |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Minimum touch target                       | 48 × 48dp (web: 40 × 40px for mouse-first controls, 48px on touch). One exception: web sidebar items are 32px for density, 48px on touch                                                                                                                             | Material 3, WCAG 2.5.8 |
| One-line list row                          | min 56dp; with a 40dp avatar the vertical padding is `space.2` (8dp), as in M3                                                                                                                                                                                       | M3 list                |
| Two-line list row                          | min 72dp                                                                                                                                                                                                                                                             | M3 list                |
| Three-line list row                        | min 88dp                                                                                                                                                                                                                                                             | M3 list                |
| Web table row                              | 40px (`size.webTableRow`); the year grid's two-figure rows (real over planned) are 48px (`size.yearGridRow`)                                                                                                                                                         |                        |
| Small top app bar                          | 64dp: detail screens, full-screen flows and forms                                                                                                                                                                                                                    | M3                     |
| Top-level header (Accueil, Comptes)        | 66dp at rest (`size.monthHeader`); Accueil 58dp once content scrolls under it (`size.monthHeaderCompact`), with an 18dp fade below (`size.headerFade`); two rows above 1.15 font scale. See [Top app bars](components/system-components.md#top-app-bars)             | Pocket                 |
| Title row and month strip                  | Activité and Plan: a 56dp title row (`size.topAppBarCompact`) that collapses on scroll, then a sticky month strip, min 54dp (`size.monthStrip`)                                                                                                                      | Pocket                 |
| Month keys                                 | two separate keys, 44 × 38dp each (`size.monthCapsuleButtonWidth` × `size.monthCapsuleButtonHeight`), `space.1half` apart, on a 3dp press base (41dp tall in all), 48dp targets with the hit slop ([Month switcher](components/pocket-components.md#month-switcher)) | Pocket                 |
| Navigation dock                            | 64dp (`size.dock`), floating: `space.4` side margins, bottom edge `space.4` above the bottom inset, `space.1` inner padding; selected pill 40dp (`size.dockIndicator`); other tabs never under 48dp wide                                                             | Pocket                 |
| Back-to-now accessory                      | 40dp tall (`size.monthCapsule`), `space.3` above the dock's top edge, centred                                                                                                                                                                                        | Pocket                 |
| Scroll-edge fade                           | 132dp (`size.scrollEdgeFade`) behind the dock, Add and the accessory                                                                                                                                                                                                 | Pocket                 |
| Navigation rail (collapsed)                | 96dp wide                                                                                                                                                                                                                                                            | M3 Expressive          |
| Web sidebar                                | 248px, collapsible to 0; items 32px tall (`size.webSidebarItem`) and 224px wide (248 − 2 × `space.3`); wordmark 20px (`size.wordmarkSidebar`)                                                                                                                        | Pocket (Notion-like)   |
| Add button                                 | 56dp: the brand pocket, 56 × 56dp, `space.2` after the dock and centred on it (never extended on Android or web compact); plus its 3dp press base (`size.pressDepth`). The web sidebar's Add button is 48px tall (`size.addButtonSidebar`)                           | Pocket                 |
| Icon                                       | 24dp (default), 20dp (dense rows), 18dp (`size.iconInline`: chip leading icons, as in M3, and inline with text), 40dp (avatars contain a 24dp icon)                                                                                                                  | Material Symbols       |
| Group / pot avatar                         | 40dp (`size.avatar`); 32dp in dense web lists and the year grid (`size.avatarDense`); 24dp in chips and group headers (`size.avatarChip`)                                                                                                                            | Pocket                 |
| Keypad key                                 | min 64dp tall (`size.keypadKeyMinHeight`), 72dp on windows ≥ 800dp tall (`size.keypadKeyHeight`), width a quarter of the keypad (4 columns), `corner.large`, plus its 3dp base                                                                                       | Pocket                 |
| Progress bar (line progress)               | 6dp tall, full corner                                                                                                                                                                                                                                                | Pocket                 |
| Button                                     | 40dp (`size.button`); medium 56dp (`size.buttonMedium`) for the bottom action of a full-screen Android flow; primary and secondary buttons add their 3dp base (`size.pressDepth`) under that height                                                                  | Pocket                 |
| Text field                                 | 52dp (`size.textField`), label above it (it grows with text size; never a fixed height); 40px (`size.textFieldDense`) for a field inline in a web row on mouse-first web (the weekly check-in's balance)                                                             | Pocket                 |
| Chip                                       | 32dp tall (`size.chip`), 48dp touch target                                                                                                                                                                                                                           | Pocket                 |
| Switch                                     | track 52 × 32dp (`size.switchTrackWidth`), thumb 16dp off, 24dp on, 28dp pressed (`size.switchThumbOff`, `size.switchThumbOn`, `size.switchThumbPressed`), its check 16dp (`size.switchIcon`)                                                                        | Pocket                 |
| Checkbox, radio button                     | box 18dp (`size.checkbox`), ring 20dp (`size.radio`) with a 10dp dot (`size.radioDot`), both with a 2dp outline (`size.selectionOutline`)                                                                                                                            | Pocket                 |
| Navigation indicator (rail)                | pill 56 × 32dp (`size.navIndicatorWidth` × `size.navIndicatorHeight`); the dock's pill is 40dp tall (`size.dockIndicator`)                                                                                                                                           | M3 Expressive          |
| Badge                                      | count 16dp tall, min 16dp wide (`size.badge`); dot 6dp (`size.badgeDot`)                                                                                                                                                                                             | M3                     |
| Month states                               | No status dot (`size.statusDot` stays only until no code reads it): closed is a filled `task_alt` 18dp `space.1half` (6dp) after the name, future is the name in pencil, current is the highlighter swipe                                                            | Pocket                 |
| Day header (Activity)                      | 40dp (`size.dayHeader`), 56dp when the income wraps to a second line                                                                                                                                                                                                 | Pocket                 |
| Empty state                                | a 96dp brand pocket (`size.pocketOutline`) with a 40dp icon inside (`size.emptyStateIcon`), its text 320dp wide at most (`size.emptyStateMaxWidth`)                                                                                                                  | Pocket                 |
| Loading indicators                         | `LoadingIndicator` and `ContainedLoadingIndicator` 48dp (`size.loadingIndicator`); pull to refresh 40dp (`size.pullToRefreshIndicator`); in a button 18dp (`size.buttonProgress`)                                                                                    | M3 Expressive          |
| Bottom sheet drag handle                   | 32 × 4dp (`size.dragHandleWidth` × `size.dragHandleHeight`), centered in the 48dp M3 handle area                                                                                                                                                                     | M3                     |
| Snackbar                                   | 48dp one line (`size.snackbarOneLine`), 68dp two lines (`size.snackbarTwoLine`); web medium+ max 560px wide (`size.snackbarMaxWidth`)                                                                                                                                | M3                     |
| Tooltip                                    | max width 200dp plain (`size.tooltipPlainMaxWidth`), 320dp rich (`size.tooltipRichMaxWidth`)                                                                                                                                                                         | M3                     |
| Dialog                                     | 280 to 560dp wide (`size.dialogMinWidth`, `size.dialogMaxWidth`)                                                                                                                                                                                                     | M3                     |
| Menu                                       | items 48dp (M3); 40px (`size.menuItemDense`) on mouse-first web menus; 112 to 280dp wide (`size.menuMinWidth`, `size.menuMaxWidth`)                                                                                                                                  | M3                     |
| Year grid                                  | label column 240px (`size.yearGridLabelColumn`), month columns min 96px (`size.yearGridColumn`), rows 48px (`size.yearGridRow`)                                                                                                                                      | Pocket                 |
| Home's pocket, slips, bars, tickets, cards | [Object sizes](#object-sizes)                                                                                                                                                                                                                                        | Pocket                 |

### Object sizes

For [Pocket objects](components/pocket-objects.md). Heights are minimums; they grow with the text.

| Object               | Size                                                                                    | Token                                                      |
| -------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Pocket               | Top corners 18, arc 42 deep, text 20 from the edge, 40 under the last row               | `corner.pocket`, `size.pocketArc`, `size.pocketInset`      |
| Slip                 | Front 62 visible (tip 82), behind 30, corners 14, 8 inside the pocket, then 6 more each | `size.slip`, `size.slipTip`, `size.slipBehind`             |
| Pager dots           | 8, the current one 20; target 40 × 44                                                   | `size.pagerDot`, `size.pagerDotCurrent`                    |
| Account row (pocket) | 53                                                                                      | `size.pocketRow`                                           |
| Spending bar         | 46, 7 apart, corners 8, end slanted by 5                                                | `size.spendingBar`, `size.spendingBarGap`, `size.barSlant` |
| Ticket               | 134 wide (124 wrapped), stub 56, perforation radius 5, corners 12, 9 apart              | `size.ticket`, `size.ticketWrapped`, `size.ticketStub`     |
| Account path         | 176, its drawing 112, corners 16                                                        | `size.pathCard`, `size.pathLine`                           |
| Level card           | 118, its level 12, corners 16, 9 apart                                                  | `size.levelCard`, `size.level`                             |
| Filled pocket        | 82 × 64, three columns, 9 apart                                                         | `size.potPocketWidth`, `size.potPocketHeight`              |
| Second action        | 52, corners 14, 20 above Add or 22 beside it                                            | `size.secondAction`                                        |
| Section              | 22 above its title, the title row 40                                                    | `size.sectionGap`                                          |

### Sizes Comptes added

These use Home’s section spacing, pocket insets and palette. The projected fill uses `motion.duration.potProjection` (250 ms), immediate with reduced motion.

| Object                     | Size                                                            | Token                                                                                     |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Account line               | 116, 64 with no past; its axis 26; today's dot 14 with a 4 ring | `size.accountLine`, `size.accountLineShort`, `size.lineAxis`, `size.lineDot`              |
| A balance that leads       | 48/54, cents 26; 42 under 350 wide; 36/44, cents 22, in a pane  | `type.amount.balance`, `balanceNarrow`, `balanceCents`, `balancePane`, `balancePaneCents` |
| Section heading with total | 44                                                              | `size.sectionGap` above it                                                                |
| Filled pocket, page size   | 116 high, icon 28; the lid 7, 2 above the mouth                 | `size.potPage`, `size.potLid`                                                             |
| Dated row                  | 42, 34 when it shares its day; day column 76                    | `size.datedRow`, `size.datedRowSameDay`, `size.dayColumn`                                 |
| Comptes on a wide screen   | List 420, 64, then the detail                                   | `size.accountsList`                                                                       |

### Lock values

The locks draw some of Android's objects at numbers off the 4 dp grid (D14.8, AS-10b). They keep their exact values, with a name each, in `lock.*` (`tokens.json`, built into `@pocket/tokens` as `lock`). Nothing moves on screen: each token replaces the number written in `apps/mobile/src/ui/objects` today. The web reads the same values from the prototypes' CSS. A new off-grid number in `objects/` is a token added here first.

| Group   | Token                                                                                 | Value                     | Where it replaces a number                                                                                                                                |
| ------- | ------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spacing | `lock.space.gap`                                                                      | 7                         | gap in AccountPath, LevelCard, SheetKeypad, SpendingBar's months, Ticket; SlipStack's slip top                                                            |
|         | `lock.space.cardTop`                                                                  | 13                        | paddingTop in AccountPath, FigureButton, LevelCard, PocketAccountRows                                                                                     |
|         | `lock.space.card`                                                                     | 14                        | paddingHorizontal / paddingRight in AccountPath (×3), LevelCard, SheetKeypad, SpendingBar (×2); LevelCard's paddingBottom; SpendingBar's panel paddingTop |
|         | `lock.space.rowGap`                                                                   | 11                        | gap in PocketAccountRows, SpendingBar (×2)                                                                                                                |
|         | `lock.space.tight`                                                                    | 3                         | marginTop in AccountPath, LevelCard; paddingTop in PocketAccountRows; gap in SpendingBar, Ticket                                                          |
|         | `lock.space.inner`                                                                    | 10                        | FigureButton's marginTop; SheetRows' marginBottom, paddingHorizontal, columnGap; SlipStack's paddingRight; Ticket's top and bottom                        |
|         | `lock.space.pathBottom`                                                               | 9                         | AccountPath's paddingBottom                                                                                                                               |
|         | `lock.space.rowPadV`                                                                  | 5                         | PocketAccountRows' paddingVertical; SlipStack's slip behind, paddingTop                                                                                   |
|         | `lock.space.sheetCaption`                                                             | 18                        | SheetRows' marginTop                                                                                                                                      |
|         | `lock.space.detailIndent`                                                             | 26                        | SheetRows' paddingLeft (the line's axis, as `size.lineAxis`)                                                                                              |
|         | `lock.space.ticketGap`                                                                | 13                        | Ticket's marginBottom                                                                                                                                     |
| Sizes   | `lock.size.objectRow`                                                                 | 44                        | ChoiceStrip `HEIGHT`, PaceRow minHeight, Pocket minHeight and height                                                                                      |
|         | `lock.size.pocketBelowOverlap`                                                        | −38                       | Pocket's marginBottom                                                                                                                                     |
|         | `lock.size.sheetRow`, `sheetMonth`                                                    | 50, 36                    | SheetRows' minHeight (×2), its month row                                                                                                                  |
|         | `lock.size.slipMore`, `slipHidden`, `slipChosenFrom`                                  | 46, 38, 18                | SlipStack's minHeight, `HIDDEN`, `CHOSEN_FROM`                                                                                                            |
|         | `lock.size.sheetKey`                                                                  | 46                        | SheetKeypad `KEY`                                                                                                                                         |
|         | `lock.size.objectIcon`, `ticketStatusIcon`                                            | 22, 15                    | `ICON` in PocketAccountRows, SpendingBar, Ticket; Ticket `STATUS_ICON`                                                                                    |
|         | `lock.size.spendingColumn`, `spendingPanel`, `spendingRow`                            | 54, 92, 34                | SpendingBar `COLUMN`, its panel and panel row minHeight                                                                                                   |
|         | `lock.size.ticketBody`, `ticketTall`, `ticketHole`                                    | 104, 160, 4               | Ticket's body minHeight, tall minHeight, perforation strokeWidth                                                                                          |
|         | `lock.size.filledPocketWidth`, `filledPocketHeight`, `filledPocketWide`, `potLidLift` | 113, 84, 150, −9          | FilledPocket's outline, its wide width, the lid's top                                                                                                     |
|         | `lock.size.pathStroke`                                                                | 2.5                       | AccountPath `LINE`                                                                                                                                        |
|         | `lock.size.figureTravel`, `figureMargin`, `figurePad`                                 | 5, 30, 17                 | FigureButton `TRAVEL`, `MARGIN`, `PAD`                                                                                                                    |
|         | `lock.size.fitStep`, `centsPull`, `amountMin`                                         | 2, 3, 16                  | figure-fit `STEP`, figure-glyphs `CENTS_PULL`, AmountEntry `SMALLEST`                                                                                     |
|         | `lock.size.outOfSight`                                                                | 500                       | Pocket `OUT_OF_SIGHT`                                                                                                                                     |
|         | `lock.size.skeletonTiny`, `skeletonShort`, `skeletonLong`                             | 88, 120, 220              | Pocket's skeleton bars                                                                                                                                    |
|         | `lock.size.kitPage`                                                                   | 200                       | KitObjects' gallery page                                                                                                                                  |
| Corners | `lock.corner.figure`, `key`, `chipTight`, `chipLoose`                                 | 10, 13, 3, 5              | FigureButton's `rx`, SheetKeypad `CORNER`, SheetRows' chip radii                                                                                          |
| Opacity | `lock.opacity.chevron`, `figureChevron`, `ticketIcon`, `hatchHighContrast`            | 0.75, 0.7, 0.8, 0.6       | PaceRow and PocketAccountRows' chevron, FigureButton's chevron, Ticket's icon, FadedHatch in high contrast                                                |
| Ratios  | `lock.ratio.twoARowAt`, `captionCap`, `digit`, `odometerSide`, `centsLine`            | 1.6, 1.4, 0.75, 0.15, 1.2 | FilledPocket `TWO_A_ROW_AT`, SpendingBar `CAPTION_CAP`, AmountEntry `DIGIT`, Odometer `SIDE`, FigureButton `CENTS_LINE`                                   |

0.7 and 0.75 stay two tokens: the rule is the exact value. Text sizes off the type scale are in [03-typography § Lock text values](03-typography.md#lock-text-values). FigureButton's measuring room (`left: -9999`, `width: 4000`) is not a size: it stays a number, listed as an off-screen measure.

## Android (compact window)

Pocket on Android is portrait only (`app.json`), one compact layout.

```
┌──────────────────────────────┐ ← status bar (drawn behind, edge-to-edge)
│ Header 66dp (58dp scrolled)  │  month heading + capsule, or title row + month strip
│                              │
│ ←16→ content          ←16→   │  page margin space.4
│                              │
│      ( ↶ Revenir à … )       │  back-to-now accessory, only away from now, 12dp above the dock
│ ┌──────────────────┐ ┌────┐  │
│ │ Dock 64dp        │ │ +  │  │  dock + Add (56dp), 16dp side margins, 8dp between
│ └──────────────────┘ └────┘  │  16dp above the bottom inset; scroll-edge fade behind
└──────────────────────────────┘ ← gesture/nav bar inset (drawn behind)
```

- **Edge-to-edge** (mandatory from Android 15): the app draws behind the status bar and the gesture bar; content is padded by the system insets. The header extends its color behind the status bar. Content scrolls under the dock, which floats over it with the [scroll-edge fade](components/system-components.md#scroll-edge-fade) behind it.
- **Bottom padding**: a top-level screen's scroll content ends with the bottom inset + `space.4` + `size.dock` + `space.6`, so its last row clears the dock by 24dp; while the back-to-now accessory shows, add `space.3` + 40dp. Pushed screens have no dock and keep their own padding. See the [bars spec](../superpowers/specs/2026-12-09-bars-design.md#content-padding).
- **Keyboard**: the Add screen uses Pocket's keypad, so the system keyboard only appears for description and tag fields. Forms resize with the IME inset (`imePadding`) so the focused field and the primary button stay visible.
- **One column**. Nothing sits side by side except a label and its amount, or two short figures (_par jour_ | _jusqu’à dimanche_), level cards and pots.
- **Bottom-heavy actions**: primary actions on Android sit within thumb reach: the Add button beside the dock, sheet buttons at the bottom of the sheet, the keypad's save button bottom right.

## Web (adaptive)

Material 3 window size classes, applied to the browser width.

| Class       | Width        | Navigation                                                       | Layout                                                       |
| ----------- | ------------ | ---------------------------------------------------------------- | ------------------------------------------------------------ |
| Compact     | < 600        | The navigation dock and the Add button beside it, as on Android  | Same as Android                                              |
| Medium      | 600 to 839   | Navigation rail (collapsed, 96px) with the Add button at its top | One column, max width 640px, centered in the remaining space |
| Expanded    | 840 to 1199  | Sidebar (248px)                                                  | List-detail screens show the list only; the detail is a page |
| Large       | 1200 to 1599 | Sidebar                                                          | List-detail (see below)                                      |
| Extra-large | ≥ 1600       | Sidebar                                                          | Content stops growing: max 1440px, centered                  |

### Page widths

Pocket's web content is a page, not a full-bleed dashboard.

| Page type    | Max content width                                     | Used by                                                                       |
| ------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Reading page | 720px                                                 | Home (single column at medium), Settings, Setup, Month close, Weekly check-in |
| List-detail  | list 400 to 480px + detail fills the rest (min 400px) | Activity, Plan, Accounts                                                      |
| Wide         | 1440px                                                | Year grid, Reports, Ahead (coming months)                                     |

Page padding: 24px on medium, 32px on expanded and up. Page top margin: 40px (`space.10`, expanded and up) above the page title.

### Home on expanded web

```
┌────────┬───────────────────────────────────────────────────────────┐
│Sidebar │  Décembre                                        [‹] [›]  │
│248px   │  5 déc. → 4 janv.                                         │
│        │  ┌────────── 1.3fr ─────────────┐ ┌─────── 1fr ────────┐  │
│        │  │ slips                        │ │ À venir            │  │
│        │  │ the pocket: 507,85 €         │ │ [12] [15┊  ] [28]  │  │
│        │  │ 19,53 € par jour             │ │                    │  │
│        │  │                              │ │ Comptes            │  │
│        │  │ Dépenses au fil du mois      │ │ the account's path │  │
│        │  │ Courses   ██░░░░░░░░░░░░░    │ │ [card] [card]      │  │
│        │  │ …                            │ │ pots               │  │
│        │  └──────────────────────────────┘ └────────────────────┘  │
└────────┴───────────────────────────────────────────────────────────┘
```

The page is at most 1 056 wide with the month heading as its header, the keys at the end of its row. From 840 of content it has two columns, 1.3 : 1, 44 apart; below, the second goes under the first. Bars keep their 46 height at every width. Another month has one column, 540 at most.

### List-detail on web

Activity, Plan and Accounts use M3's list-detail pattern:

- Large and up (1200px): list on the left (400 to 480px), detail on the right. Selecting a row opens it in the detail pane and highlights the row with `secondaryContainer`. The URL reflects the selection so it can be reloaded.
- Below large (expanded, medium, compact): the list only; the detail replaces it as a page, with `close` for an editor and `arrow_back` for a read-only detail.
- Why large and not expanded: the two panes need 248 (sidebar) + 64 (padding) + 400 (list) + 32 (gap) + 400 (detail) = 1144px, and an 840px window leaves 528px for both.

### Sidebar (expanded web)

Notion-like: quiet, `surfaceContainerLow` background, no border, items 32px tall and 224px wide, pill-shaped (`corner.full`), icon 20px + `labelLarge`. Not a brand surface (D24). Component spec: [Web sidebar](components/system-components.md#web-sidebar).

```
⌓ pocket               [⇤]  ← pocket mark + wordmark in Encre, 20px; collapse button
[ + Ajouter ]               ← the Add button, wide pocket, full width

Accueil
Activité
Plan
À venir
Comptes
Rapports
Abonnements

(push to bottom)
Synchronisation             ← only while offline, above App Android
App Android                 ← downloads the APK
Réglages
```

Selected item: the yellow `pocket.navIndicator` pill, filled icon. Hover: 8% state layer. A count (the _Comptes_ badge) sits trailing in the item row, not on the 20px icon.

### Narrow widths

Three widths below the window size classes, for reflow (findings ledger RC5). They are breakpoints on Android and on web, and container sizes on web, all from `tokens.json` (`breakpoint.narrow`, `breakpoint.slim`, `breakpoint.compactSmall`):

| Width          | Value             | What it is                                                                                        | Web                                                                 |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `narrow`       | 300dp (18.75rem)  | A 320 px window or 400 % zoom, after the scrollbar (WCAG 1.4.10 reflow)                           | `max-narrow:` (below it), `@max-narrow:` in a container             |
| `slim`         | 350dp (21.875rem) | Where the locks' phone layouts tighten (`max-width: 350px` in Plan's, À venir's and Comptes' CSS) | `max-slim:` (below it), `@max-slim:` in a container                 |
| `compactSmall` | 390dp (24.375rem) | A small phone                                                                                     | `compact-small:` (from it), `max-compact-small:`, `@compact-small:` |

A part that changes below a small width uses one of these, never a number of its own (`max-[18rem]:`, `min-[24rem]:`, a `max-width` media query in a CSS module): equal parts then switch at the same width. A value a few rem off is remapped to the nearer one after checking the part at 320, 360 and 390 px. CSS modules use `@variant large` (and the others) for the window size classes.

## Alignment

- Text is left aligned; amounts are right aligned and line up on the decimal comma (tabular figures make this automatic when they share a right edge).
- Home's figure is start aligned at every width: label, digits, pace and slips share one edge, 20 inside the pocket, and the stroke comes in from outside it (D42).
- Icons in rows align to the first line of text, not to the row's vertical center, when the row has more than two lines.
- In forms, labels sit above fields: Pocket's fields always put the label above, never inside. No side-by-side label columns, except on web settings where a two-column form is acceptable at expanded width, and the web Add dialog's options rows.

## Layers

| Layer      | Elements                                                                                         | Elevation (M3 level)                                                               |
| ---------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Page       | content                                                                                          | 0                                                                                  |
| Pinned     | the header and month strip when scrolled, sticky day headers, year grid sticky column and header | 0; a header keeps the page's colour when scrolled, with the 18 fade under it (D47) |
| Navigation | rail, sidebar                                                                                    | 0 (color only)                                                                     |
| Floating   | the navigation dock, the back-to-now accessory                                                   | 1, the dock with a 1dp hairline ([05-shape-elevation.md](05-shape-elevation.md))   |
| Floating   | the Add button beside the dock                                                                   | 0: no shadow, its press base is its edge                                           |
| Overlays   | menus, tooltips                                                                                  | 2                                                                                  |
| Sheets     | bottom sheets (modal)                                                                            | 1, with scrim                                                                      |
| Dialogs    | dialogs                                                                                          | 3, with scrim                                                                      |
| Messages   | snackbars                                                                                        | 3, above the accessory, or above the dock and Add when it's hidden                 |

Scrim: `scrim` at 32% opacity (`elevation.scrimOpacity`); behind an [object sheet](components/pocket-objects.md#sheets), `scrim` at 47% (`elevation.scrimOpacityObject`, the locks' `.scrim`).

**Stacking order on web** (WS-18). The layers above are named once, in `apps/web/src/app/globals.css`'s `@theme`, and every `z-*` class or `z-index` outside a local stacking context uses them, from the lowest:

| Name           | Holds                                                                                |
| -------------- | ------------------------------------------------------------------------------------ |
| `--z-raised`   | something lifted inside the page: a sticky day header, the year grid's sticky column |
| `--z-sticky`   | the pinned header and month strip                                                    |
| `--z-dock`     | the dock, Add, the back-to-now accessory, the tray                                   |
| `--z-snackbar` | snackbars, above the dock                                                            |
| `--z-gate`     | what covers the whole app: the unlock and first-run gates                            |

Native `<dialog>` and popovers sit in the top layer and need none. An object's own stack (its level, hatch, figure and press base, −2 to 4 inside the object) stays local and keeps its numbers.

## Density

- Android uses Material's default density. No compact mode.
- Web tables (activity at expanded width) use 40px rows and `bodyMedium`; the year grid's two-figure rows are 48px, cells in `amount.small` (real) over `amount.caption` (planned).
- Never shrink touch targets for density; shrink padding.
