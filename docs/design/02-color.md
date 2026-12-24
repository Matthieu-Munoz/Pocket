# 2. Color

Pocket's colors are a full Material 3 color scheme generated from Pocket's own palettes, plus a Pocket layer on top (brand surfaces, fields, press bases, the highlighter, pencil and ink, overspend, groups, charts). Canonical values live in [tokens.json](tokens.json); this file explains them and how to use them.

Since the rebrand (December 2026, [01-direction.md](01-direction.md#design-decisions-log) D22 to D26) color is the brand: the page is tinted with _Encre_, _Encre_ fills brand surfaces and every action, _Surligneur_ marks attention and _now_, group colors are fuller. It still means something everywhere, and nothing judges money.

## The palette

Seven source palettes. Each is an HCT tonal palette (hue, chroma fixed; tone 0 to 100), generated with Material Color Utilities so tones are perceptually even.

| Palette         | Name in Pocket               | HCT hue / chroma | Key tone        | What it's for                                                                                                                                                          |
| --------------- | ---------------------------- | ---------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary         | **Encre** (ink)              | 282 / 74         | `#3A47E7` (T40) | Pocket's color: brand surfaces ([below](#brand-surfaces)) and everything interactive: buttons, links, selection, focus, the Add button, progress on the hero.          |
| Secondary       | **Graphite** (pencil)        | 282 / 8          | `#5E5D67` (T40) | Planned values, tonal containers. A grey with a hint of the ink's hue.                                                                                                 |
| Tertiary        | **Surligneur** (highlighter) | 99 / 55          | `#FFE255` (T90) | Attention and _now_ ([where it's allowed](#the-highlighter-where-its-allowed)): the hero swipe, the active navigation item, the current month and today. Never status. |
| Neutral         | **Papier** (paper)           | 278 / 9          | `#F4F2FF` (T96) | Light page and surface colors, text in both modes. Tinted with the ink's hue, never grey (D23).                                                                        |
| Neutral variant | **Papier variante**          | 278 / 12         | `#444654` (T30) | Secondary text, outlines, field borders, dividers: blue-grey ink, not grey.                                                                                            |
| Night           | **Nuit**                     | 282 / 24         | `#0D102E` (T6)  | Dark surfaces only: the dark page is a deep ink navy, not grey-black. Dark text and outlines still come from Papier and Papier variante.                               |
| Error           | **Groseille** (redcurrant)   | 12 / 68          | `#AE2C47` (T40) | Form and system errors only. Never money.                                                                                                                              |

Key tones of each palette (the full 0 to 100 ramps are in `tokens.json`, under the keys `primary`, `secondary`, `tertiary`, `neutral`, `neutralVariant`, `night` and `error`):

| Tone | Encre     | Graphite  | Surligneur | Papier    | Papier variante | Nuit      | Groseille |
| ---- | --------- | --------- | ---------- | --------- | --------------- | --------- | --------- |
| 10   | `#000469` | `#1B1B23` | `#211B00`  | `#1A1B24` | `#191B27`       | `#161937` | `#400010` |
| 20   | `#000BA6` | `#303038` | `#393000`  | `#2F3039` | `#2E303D`       | `#2B2E4D` | `#67001F` |
| 30   | `#1A27D0` | `#46464F` | `#534600`  | `#454650` | `#444654`       | `#424465` | `#8D0F31` |
| 40   | `#3A47E7` | `#5E5D67` | `#6E5E00`  | `#5D5E68` | `#5C5D6C`       | `#595C7E` | `#AE2C47` |
| 50   | `#5764FF` | `#777680` | `#8A7600`  | `#767681` | `#757685`       | `#727498` | `#D0455E` |
| 60   | `#7A85FF` | `#91909A` | `#A79000`  | `#90909B` | `#8F909F`       | `#8C8EB3` | `#F15E76` |
| 70   | `#9CA4FF` | `#ACAAB4` | `#C5AA0D`  | `#AAAAB6` | `#A9AABA`       | `#A6A8CE` | `#FF8796` |
| 80   | `#BEC2FF` | `#C7C5D0` | `#E2C632`  | `#C6C5D1` | `#C5C5D6`       | `#C2C3EB` | `#FFB2B9` |
| 90   | `#E0E0FF` | `#E3E1EC` | `#FFE255`  | `#E2E1EE` | `#E1E1F3`       | `#E0E0FF` | `#FFDADC` |
| 92   | `#E7E6FF` | `#E9E7F2` | `#FFE883`  | `#E8E7F3` | `#E7E7F8`       | `#E7E6FF` | `#FFE1E3` |
| 94   | `#EDECFF` | `#EFECF8` | `#FFEEAA`  | `#EEEDF9` | `#EDECFE`       | `#EDECFF` | `#FFE9E9` |
| 95   | `#F1EFFF` | `#F2EFFA` | `#FFF1BB`  | `#F1EFFC` | `#F0EFFF`       | `#F1EFFF` | `#FFECED` |
| 96   | `#F4F2FF` | `#F5F2FD` | `#FFF3CC`  | `#F4F2FF` | `#F4F2FF`       | `#F4F2FF` | `#FFF0F0` |
| 98   | `#FBF8FF` | `#FBF8FF` | `#FFF9ED`  | `#FBF8FF` | `#FBF8FF`       | `#FBF8FF` | `#FFF8F7` |

Before the rebrand, Papier was hue 220, chroma 2.5 and the page `#FAF9F9` / `#121414` (D5, superseded by D23).

## Material 3 color roles

Generated with `DynamicScheme` (variant _tonal spot_ tone mapping, Pocket's custom palettes), standard contrast and high contrast, then three overrides ([Regenerating](#regenerating)): the light surfaces are fixed Papier tones (page T96, white containers at T100), the dark surface roles read from Nuit, and the light high-contrast page is Papier T96 too. These are the values given to Android's `MaterialTheme` (through Expo UI's `Host colorOverrides`) and to the web's CSS variables. Do not hand-edit one role; regenerate from the palettes.

| Role                      | Light     | Dark      | Light, high contrast | Dark, high contrast |
| ------------------------- | --------- | --------- | -------------------- | ------------------- |
| `primary`                 | `#3A47E7` | `#BEC2FF` | `#000A99`            | `#F0EEFF`           |
| `onPrimary`               | `#FFFFFF` | `#000BA6` | `#FFFFFF`            | `#000000`           |
| `primaryContainer`        | `#E0E0FF` | `#1A27D0` | `#1E2BD2`            | `#B9BEFF`           |
| `onPrimaryContainer`      | `#1A27D0` | `#E0E0FF` | `#FFFFFF`            | `#00013A`           |
| `inversePrimary`          | `#BEC2FF` | `#3A47E7` | `#BEC2FF`            | `#1C29D1`           |
| `secondary`               | `#5E5D67` | `#C7C5D0` | `#2B2B34`            | `#F1EEFA`           |
| `onSecondary`             | `#FFFFFF` | `#303038` | `#FFFFFF`            | `#000000`           |
| `secondaryContainer`      | `#E3E1EC` | `#46464F` | `#494851`            | `#C3C1CC`           |
| `onSecondaryContainer`    | `#46464F` | `#E3E1EC` | `#FFFFFF`            | `#0A0B12`           |
| `tertiary`                | `#6E5E00` | `#E2C632` | `#342C00`            | `#FFF0B7`           |
| `onTertiary`              | `#FFFFFF` | `#393000` | `#FFFFFF`            | `#000000`           |
| `tertiaryContainer`       | `#FFE255` | `#534600` | `#554900`            | `#DEC22D`           |
| `onTertiaryContainer`     | `#534600` | `#FFE255` | `#FFFFFF`            | `#0F0B00`           |
| `error`                   | `#AE2C47` | `#FFB2B9` | `#5F001C`            | `#FFEBEC`           |
| `onError`                 | `#FFFFFF` | `#67001F` | `#FFFFFF`            | `#000000`           |
| `errorContainer`          | `#FFDADC` | `#8D0F31` | `#911333`            | `#FFACB5`           |
| `onErrorContainer`        | `#8D0F31` | `#FFDADC` | `#FFFFFF`            | `#210005`           |
| `background`              | `#F4F2FF` | `#0D102E` | `#F4F2FF`            | `#0D102E`           |
| `onBackground`            | `#1A1B24` | `#E2E1EE` | `#1A1B24`            | `#E2E1EE`           |
| `surface`                 | `#F4F2FF` | `#0D102E` | `#F4F2FF`            | `#0D102E`           |
| `onSurface`               | `#1A1B24` | `#E2E1EE` | `#000000`            | `#FFFFFF`           |
| `surfaceVariant`          | `#E1E1F3` | `#444654` | `#E1E1F3`            | `#444654`           |
| `onSurfaceVariant`        | `#444654` | `#C5C5D6` | `#000000`            | `#FFFFFF`           |
| `surfaceDim`              | `#D7D6E2` | `#0D102E` | `#B8B8C4`            | `#0D102E`           |
| `surfaceBright`           | `#FBF8FF` | `#343756` | `#FBF8FF`            | `#4B4D6F`           |
| `surfaceContainerLowest`  | `#FFFFFF` | `#080B29` | `#FFFFFF`            | `#000000`           |
| `surfaceContainerLow`     | `#EEEDF9` | `#161937` | `#F1EFFC`            | `#1A1D3B`           |
| `surfaceContainer`        | `#E8E7F3` | `#1A1D3B` | `#E2E1EE`            | `#2B2E4D`           |
| `surfaceContainerHigh`    | `#E2E1EE` | `#252746` | `#D4D3DF`            | `#363959`           |
| `surfaceContainerHighest` | `#DDDCE8` | `#2F3252` | `#C6C5D1`            | `#424465`           |
| `inverseSurface`          | `#2F3039` | `#E2E1EE` | `#2F3039`            | `#E2E1EE`           |
| `inverseOnSurface`        | `#F1EFFC` | `#2B2E4D` | `#FFFFFF`            | `#000000`           |
| `outline`                 | `#757685` | `#8F909F` | `#292B38`            | `#EFEEFF`           |
| `outlineVariant`          | `#C5C5D6` | `#444654` | `#474856`            | `#C1C1D2`           |
| `scrim`                   | `#000000` | `#000000` | `#000000`            | `#000000`           |
| `shadow`                  | `#000000` | `#000000` | `#000000`            | `#000000`           |
| `surfaceTint`             | `#3A47E7` | `#BEC2FF` | `#3A47E7`            | `#BEC2FF`           |
| `primaryFixed`            | `#E0E0FF` | `#E0E0FF` | `#1E2BD2`            | `#E0E0FF`           |
| `primaryFixedDim`         | `#BEC2FF` | `#BEC2FF` | `#000CAC`            | `#BEC2FF`           |
| `onPrimaryFixed`          | `#000469` | `#000469` | `#FFFFFF`            | `#000000`           |
| `onPrimaryFixedVariant`   | `#1A27D0` | `#1A27D0` | `#FFFFFF`            | `#00024B`           |
| `secondaryFixed`          | `#E3E1EC` | `#E3E1EC` | `#494851`            | `#E3E1EC`           |
| `secondaryFixedDim`       | `#C7C5D0` | `#C7C5D0` | `#32323A`            | `#C7C5D0`           |
| `onSecondaryFixed`        | `#1B1B23` | `#1B1B23` | `#FFFFFF`            | `#000000`           |
| `onSecondaryFixedVariant` | `#46464F` | `#46464F` | `#FFFFFF`            | `#101118`           |
| `tertiaryFixed`           | `#FFE255` | `#FFE255` | `#554900`            | `#FFE255`           |
| `tertiaryFixedDim`        | `#E2C632` | `#E2C632` | `#3C3200`            | `#E2C632`           |
| `onTertiaryFixed`         | `#211B00` | `#211B00` | `#FFFFFF`            | `#000000`           |
| `onTertiaryFixedVariant`  | `#534600` | `#534600` | `#FFFFFF`            | `#151100`           |

**High contrast** schemes are used when Android's _contrast_ accessibility setting is set to high (Android 14+), and on web when `prefers-contrast: more`. Medium contrast uses the standard scheme.

## How Pocket uses the roles

### Surfaces (the page model)

| Surface                       | Role                                                                            | Used for                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page                          | `surface` (`#F4F2FF` / `#0D102E`)                                               | Screen background on Android and the main content area on web. Tinted, never grey.                                                                          |
| Raised page area              | `surfaceContainerLow`                                                           | Web sidebar, the Add screen's keypad panel, grouped settings blocks.                                                                                        |
| Object                        | `pocket.object`: `surfaceContainerLowest` (light) / `surfaceContainer` (dark)   | Things you act on as a whole: pot tiles, the plan summary, the year grid's sticky column, form dialogs on web (D33).                                        |
| Field                         | `pocket.field`: `surfaceContainerLowest` (light) / `surfaceContainer` (dark)    | Every Pocket control you type into or press that isn't filled with a color: text fields, selects, search, unselected chips, secondary buttons, keypad keys. |
| Brand surface                 | `pocket.brand`                                                                  | Home's pocket, the splash. At most one per screen ([Brand surfaces](#brand-surfaces)).                                                                      |
| Well                          | `surfaceContainerHigh`                                                          | Progress tracks, skeletons, the transfer and adjustment avatars.                                                                                            |
| Strong well                   | `surfaceContainerHighest`                                                       | The background revealed behind a row swiped to delete.                                                                                                      |
| Sheet, menu, dialog (Android) | M3 defaults (`surfaceContainerLow`, `surfaceContainer`, `surfaceContainerHigh`) | Let the native container pick.                                                                                                                              |

Two neighbouring surfaces must differ by at least one step in the list. Never place `surfaceContainerHigh` content on a `surfaceContainerHigh` page. White objects and fields on the tinted page are separated by the tint itself, plus a border where a control boundary must be seen (fields: `pocket.fieldBorder`, [10-accessibility.md](10-accessibility.md#color-and-contrast)).

### Text

| Text                                                            | Role               | Contrast on `surface` (light / dark) |
| --------------------------------------------------------------- | ------------------ | ------------------------------------ |
| Ink: primary text, real amounts                                 | `onSurface`        | 15.5 / 14.4                          |
| Pencil: planned amounts, secondary text, meta (dates, accounts) | `onSurfaceVariant` | 8.4 / 10.9                           |
| Interactive text (links, text buttons)                          | `primary`          | 5.9 / 10.9                           |
| Disabled                                                        | `onSurface` at 38% | not required to pass                 |
| Error message                                                   | `error`            | 5.8 / 10.9                           |

On a white field or object every one of these is higher (`onSurface` 17.1:1, `onSurfaceVariant` 9.3:1, `primary` and `error` 6.5:1 in light). Text on a brand surface uses `pocket.onBrand` and `pocket.brandPencil` ([Brand surfaces](#brand-surfaces)).

`outline` (4.1:1 on the light page) is for borders and icons, not for body text.

### The Pocket layer

Pocket-specific semantic tokens, each mapped onto a role (or an _Encre_ tone) so it themes and switches with the scheme. Light and dark values below; the four-scheme values are in `tokens.json`.

| Token                                              | Light                 | Dark                  | Maps to                                                      | Rule                                                                                                                                                                              |
| -------------------------------------------------- | --------------------- | --------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pocket.ink`                                       | `#1A1B24`             | `#E2E1EE`             | `onSurface`                                                  | Real amounts.                                                                                                                                                                     |
| `pocket.pencil`                                    | `#444654`             | `#C5C5D6`             | `onSurfaceVariant`                                           | Planned amounts, always with the slanted number style (see [03-typography.md](03-typography.md#pencil-and-ink)).                                                                  |
| `pocket.pencilLine`                                | `#757685`             | `#8F909F`             | `outline`                                                    | Dashed outlines of planned items (a due bill, a future month bar).                                                                                                                |
| `pocket.pencilHatch`                               | `#C5C5D6`             | `#444654`             | `outlineVariant`                                             | 45° hatch fill for planned areas in charts and the overspend segment.                                                                                                             |
| `pocket.highlight`                                 | `#FFE255`             | `#534600`             | `tertiaryContainer`                                          | The highlighter on the page: the current month and today, search matches, auto-logged rows, setup's current step. Text on it uses `pocket.onHighlight`.                           |
| `pocket.onHighlight`                               | `#1A1B24`             | `#FFE255`             | `onSurface` (light) / `onTertiaryContainer` (dark)           | 13.3:1 light, 7.2:1 dark.                                                                                                                                                         |
| `pocket.action`                                    | `#3A47E7`             | `#BEC2FF`             | `primary`                                                    | Interactive: buttons, links, selected states, focus rings.                                                                                                                        |
| `pocket.over`                                      | `#1A1B24`             | `#E2E1EE`             | `onSurface`                                                  | Overspend: the hatch past the plan mark, the `+20 €` tag's text and the overspend sentence. Ink, and still neutral on purpose: no red, no warm accent (D39).                      |
| `pocket.overTrack`                                 | `#E2E1EE`             | `#252746`             | `surfaceContainerHigh`                                       | Background behind the overspend hatch.                                                                                                                                            |
| `pocket.divider`                                   | `#C5C5D6`             | `#444654`             | `outlineVariant`                                             | Hairlines between list sections (1dp, or 1px on web).                                                                                                                             |
| `pocket.object`                                    | `#FFFFFF`             | `#1A1D3B`             | `surfaceContainerLowest` (light) / `surfaceContainer` (dark) | The white object surface: pot tiles, the plan summary, web form dialogs, the year grid's sticky column. High contrast maps the same way (D33).                                    |
| `pocket.unplannedContainer` / `pocket.onUnplanned` | `#F4F2FF` / `#444654` | `#0D102E` / `#C5C5D6` | `surface` / `onSurfaceVariant`                               | The neutral avatar of unplanned expenses (no group): `surface` inside the 1.5dp dashed `pocket.pencilLine` ring, in all four modes ([Avatars](07-iconography.md#avatars)).        |
| `pocket.brand`                                     | `#3A47E7`             | `#1A27D0`             | `primary` (light) / `primaryContainer` (dark)                | The brand surface ([below](#brand-surfaces)). Never a pill, never on a press base.                                                                                                |
| `pocket.onBrand`                                   | `#FFFFFF`             | `#E0E0FF`             | `onPrimary` / `onPrimaryContainer`                           | Text, icons and ink amounts on a brand surface. 6.5:1 light, 7.2:1 dark.                                                                                                          |
| `pocket.brandPencil`                               | `#E0E0FF`             | `#BEC2FF`             | `primaryFixed` / `primaryFixedDim`                           | Secondary text and pencil amounts on a brand surface (still slanted). 5.0:1 light, 5.5:1 dark.                                                                                    |
| `pocket.field`                                     | `#FFFFFF`             | `#1A1D3B`             | `surfaceContainerLowest` / `surfaceContainer`                | Fill of text fields, selects, search, unselected chips, secondary buttons, keypad keys and the month keys.                                                                        |
| `pocket.fieldBorder`                               | `#757685`             | `#8F909F`             | `outline`                                                    | Resting field border, 1.5dp. 4.5:1 against the field and 4.1:1 against the page in light (5.2:1 and 5.9:1 dark): above WCAG 1.4.11's 3:1 on both sides.                           |
| `pocket.focusHalo`                                 | `#E0E0FF`             | `#1A27D0`             | `primaryContainer`                                           | The soft 4dp ring outside a focused field's 2dp `primary` border. Decorative: the border carries the 3:1. A field that is focused and in error takes `errorContainer` instead.    |
| `pocket.pressBasePrimary`                          | `#000BA6`             | `#7A85FF`             | _Encre_ T20 (light) / T60 (dark)                             | The solid base under primary buttons, the keypad's save key and the Add button.                                                                                                   |
| `pocket.pressBaseSecondary`                        | `#3A47E7`             | `#BEC2FF`             | `primary`                                                    | The solid base under secondary buttons.                                                                                                                                           |
| `pocket.pressBaseKey`                              | `#757685`             | `#080B29`             | `outline` (light) / `surfaceContainerLowest` (dark)          | The solid base under keypad keys and the month keys.                                                                                                                              |
| `pocket.heroSwipe` / `pocket.onHeroSwipe`          | `#FFE255` / `#211B00` | `#FFE255` / `#211B00` | `tertiaryFixed` / `onTertiaryFixed`                          | The hero's full swipe and its ink digits: the same yellow in light and dark (fixed roles), 13.3:1 ([Figure button](components/pocket-objects.md#figure-button)).                  |
| `pocket.navIndicator` / `pocket.onNavIndicator`    | `#FFE255` / `#534600` | `#534600` / `#FFE255` | `tertiaryContainer` / `onTertiaryContainer`                  | The active navigation item's pill (bar, rail, web sidebar) and its icon. 7.2:1 in both modes. In dark it is the deep olive-gold of the dark highlighter, like `pocket.highlight`. |

**In high contrast** every Pocket token keeps its role mapping, read from the high-contrast scheme, with these exceptions:

| Token                                     | Light, high contrast                    | Dark, high contrast        | Why                                                                                                                                                                            |
| ----------------------------------------- | --------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pocket.highlight`                        | `#FFE255` (Surligneur T90)              | `#534600` (Surligneur T30) | The high-contrast `tertiaryContainer` (`#554900` light, `#DEC22D` dark) leaves ink text on it at 2.3:1 and 1.8:1. The standard highlighter values keep it at 16.3:1 and 9.4:1. |
| `pocket.onHighlight`                      | `onSurface` (`#000000`)                 | `onSurface` (`#FFFFFF`)    | 16.3:1 and 9.4:1 on the highlighter above.                                                                                                                                     |
| `pocket.pencilHatch`                      | `outline`                               | `outline`                  | Hatches must stay visible: `outline` is 12.7:1 and 16.2:1 on the page.                                                                                                         |
| `pocket.brand` / `pocket.onBrand`         | `primary` / `onPrimary`                 | `primary` / `onPrimary`    | Brand surfaces fall back to the high-contrast `primary`: `#000A99` with white (14.0:1) in light, `#F0EEFF` with black (18.4:1) in dark.                                        |
| `pocket.brandPencil`                      | `onPrimary`                             | `onPrimary`                | No reduced-strength text in high contrast: pencil on a brand surface is told apart by its slant and the word _prévu_ only.                                                     |
| `pocket.focusHalo`                        | `surface`                               | `surface`                  | No halo in high contrast: the 2dp border carries focus on its own.                                                                                                             |
| `pocket.pressBasePrimary`                 | _Encre_ T10 (`#000469`)                 | _Encre_ T90 (`#E0E0FF`)    | The base stays a step away from the high-contrast `primary` fill so the edge still shows.                                                                                      |
| `pocket.pressBaseKey`                     | `outline`                               | `outline`                  | The dark standard base (`surfaceContainerLowest`) is too close to the page; in high contrast the key's edge uses `outline`.                                                    |
| `pocket.heroSwipe` / `pocket.onHeroSwipe` | `tertiaryFixed` (`#554900`) / `#FFFFFF` | `#FFE255` / `#000000`      | The high-contrast fixed roles, same layout: 9.0:1 in light (an olive swipe with white digits) and 16.3:1 in dark.                                                              |

### Object colors

The colors of [Pocket objects](components/pocket-objects.md) (D44 to D46). Everything else an object needs is a token above: a bar's level, a ticket's stub and a pot's content are the group's `fill`, cards the group's `container`. They join `tokens.json` with the first build wave; the contrast test covers every pair below in the four schemes.

| Token                 | Light                       | Dark                        | High contrast                                         | Rule                                                                                                                                             |
| --------------------- | --------------------------- | --------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pocket.slip`         | `#FFFFFF`                   | `#252746`                   | `surfaceContainerLowest` / `surfaceContainerHigh`     | Paper: the front slip, a ticket's body, an opened bar. Text 17.1:1 / 11.1:1                                                                      |
| `pocket.slipBehind`   | `#E7E5F8`                   | `#191C3A`                   | the same paper, with a 1.5 `outline`                  | The slip behind. Pencil text 7.5:1 / 9.7:1                                                                                                       |
| `pocket.slipFar`      | `#DCD9F2`                   | `#141733`                   | the same paper, with a 1.5 `outline`                  | The third slip. Pencil text 6.8:1 / 10.3:1                                                                                                       |
| `pocket.past`         | `#2B2F57`                   | `#1B1F45`                   | `inverseSurface` / `surfaceContainerHigh`, outlined   | A past month's pocket, content in white: 12.8:1 / 15.8:1                                                                                         |
| `pocket.path`         | `#E0E0FF`                   | `#1B2052`                   | `surface`, outlined                                   | The account path's card                                                                                                                          |
| `pocket.pathLine`     | `#3A47E7`                   | `#9AA2FF`                   | `primary`                                             | Its line, 5.0:1 / 6.5:1 on the card; at 16 % for the tint under it                                                                               |
| `group.<color>.track` | 17 % of `fill` in `#ECEAF6` | 14 % of `fill` in `#181B38` | `surface`, outlined, and the level's end drawn in ink | What's gone from a bar or a level. Ink text on it 13.8:1 / 11.9:1; the level against it only 1.2:1 / 2:1, so the level is never the only carrier |
| `group.<color>.edge`  | the group's hue at T66      | the same at T72             | `onContainer` in light, `accent` in dark              | The surface line of a filled pocket. Decoration: the amount under the pocket says it                                                             |

### Plan and À venir colours

Colours the locked prototypes draw outside the palette (findings ledger RC6), as Pocket roles generated by `packages/tokens/scripts/palette.ts` (`LOCK_ROLES`): light and dark are the locks' values; high contrast steps away from the lock so each holds 3:1 where it is drawn. `contrast.test.ts` checks every pair below in the four schemes.

| Token                                                                 | Light                                | Dark                                 | High contrast                                                  | Rule                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------ | ------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pocket.planSegmentBill` / `…Spending` / `…Savings`                   | `#E7E9FC` / `#ACB2F5` / `#7982EF`    | `#E3E5F9` / `#9FA4EB` / `#646CDF`    | `onBrand` over the brand at 100 / 75 / 50 %                    | Plan's split on the brand pocket: white at 88, 58 and 32 % over `pocket.brand`, made opaque. Bills 5.4:1 / 7.5:1 and spending 3.2:1 / 4.0:1 against the brand; savings (1.9:1 / 2.1:1) is named by its caption, never by colour alone; all 3:1 in high contrast |
| `pocket.planSegmentBillFuture` / `…SpendingFuture` / `…SavingsFuture` | `#8D8FB5` / `#B1B2D2` / `#D0D0E8`    | `#8F93C9` / `#656AA5` / `#454A80`    | `outline` over the page at 100 / 75 / 60 %                     | The split in a future month's dashed pocket, on the page; named by their captions; 3:1 in high contrast                                                                                                                                                         |
| `pocket.monthBar` / `pocket.monthBarHover`                            | `#C3C7FB` / `#A5ABF6`                | `#3A4190` / `#4D55B0`                | `outline` over the page at 60 / 75 % (light), 45 / 60 % (dark) | Plan's month list; the current month's bar is `primary`. Each month is named under its bar; 3:1 in high contrast                                                                                                                                                |
| `pocket.monthLevel` / `pocket.monthLevelTrack`                        | `monthBar` / 17 % of it in `#ECEAF6` | `monthBar` / 14 % of it in `#181B38` | `monthBar` / `surface`                                         | _Mois après mois_' level and what's under it, as a group's level and track (WM15: the dark level is the lock's clear blue). Ink on both at least 4.5:1                                                                                                          |
| `pocket.rule`                                                         | `#E1DFF1`                            | `#262A4D`                            | `outlineVariant`                                               | A row's top rule in the locks' lists and pick rows (`--rule`); a hairline like `pocket.divider`, 3:1 in high contrast                                                                                                                                           |

### Brand surfaces

A brand surface is an area filled with `pocket.brand`. It is how _Encre_ shows up as Pocket's color rather than only as "tap here" (D24).

- **Where:** Home's pocket ([Pocket with pages](components/pocket-objects.md#pocket-with-pages)); the splash background ([07-iconography.md](07-iconography.md#splash-screen)).
- **At most one per screen.** Large, never pill-shaped, never on a press base, so it can't be mistaken for a button. Buttons are always pills (or the pocket Add button) and the primary and secondary ones sit on a base.
- **The web sidebar is not a brand surface:** it sits on every page, next to the Home hero card and above the _Encre_ Add button. Its header shows the wordmark in _Encre_ with the pocket mark, on the sidebar's tinted surface.
- **On a brand surface:** text, icons and real amounts in `pocket.onBrand`; secondary text and planned amounts in `pocket.brandPencil` (planned stays slanted). No other color sits on it except the hero swipe. A button on it is a text button in `pocket.onBrand`, never a pill ([components/pocket-controls.md](components/pocket-controls.md#on-a-brand-surface)).
- Selected chips and segments use `primaryContainer`, which is lighter: a selection, not a brand surface.

### The highlighter: where it's allowed

The highlighter marks **attention** or **now**, never status, never a button (D25). It is used generously, but every use carries one of those two meanings.

| Allowed                                                                                                                                                                                                                                                                           | Not allowed                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| The stroke behind Home's _Reste à dépenser_, on the current month, when it's above zero (`pocket.heroSwipe`). It is also that figure's button: the one place where yellow is pressed ([Figure button](components/pocket-objects.md#figure-button), D42)                           | Any other button, chips, badges                    |
| The active navigation item: the selected tab's pill in the [navigation dock](components/system-components.md#navigation-dock), the rail and the web sidebar (`pocket.navIndicator`)                                                                                               | Section backgrounds, cards, brand surfaces         |
| The current month and today, wherever they appear: the month heading's or month strip's current month (the hand-drawn swipe under the name), the month list (a text-box fill), the year grid's current month header and charts. Never on the _Aujourd’hui_ day header in Activity | Warnings or errors, or marking something as "good" |
| A figure that just changed because of something the person did, for the length of its motion only ([06-motion-haptics.md](06-motion-haptics.md#other-changes))                                                                                                                    | Text color (it's a background only)                |
| A pot that reached its goal: the small lid above its mouth ([Later level](components/pocket-objects.md#later-level)). It is the fact that just became true, it never moves, and the words _objectif atteint_ carry it                                                             | A pot on its way, whatever its pace                |
| Matched text in search results; a row that was just logged automatically (fades after 2 seconds); the current step in setup's progress                                                                                                                                            | Detail screens, sheets, dialogs, form screens      |

**On small text in lists** (`labelLarge` and below: the month list, search matches), the highlighter fills the text box like a search match: `pocket.highlight`, `pocket.onHighlight` text, `corner.extraSmall`, no overhang, no tilt (D21). The hand-drawn swipe (overhang, tilt, irregular ends) is for the hero, the current month's name on the month strip (`titleMedium`; Home's month heading leaves it to the hero: audit M5), and the year grid and chart month headers only. Top-level titles (_Activité_, _Plan_, _Comptes_, and on web _À venir_, _Rapports_, _Abonnements_) take no swipe since the bars redesign: yellow already marks the current tab and the current month there ([spec](../superpowers/specs/2026-12-09-bars-design.md), D38).

Only one swipe draws in per screen arrival; the active navigation pill and a highlighted month are states, not swipes. Inside a native date picker the theme's roles decide: Pocket doesn't paint the highlighter inside it ([components/system-components.md](components/system-components.md#date-and-time-pickers)).

When _Reste à dépenser_ is zero, the hero swipe goes away and the figure is shown in `pocket.onBrand` on the blue card. Below zero, the yellow swipe is replaced by a hatched one of the same shape and tilt, drawn in `pocket.onBrand` on the blue (stripes at 38% with a 55% outline), with the figure and the overspend sentence in `pocket.onBrand` ([Hero amount](components/pocket-components.md#hero-amount)). Losing the yellow and gaining the hatch is the signal; no red appears.

## Group colors

Every group has one of fifteen colors. They're tuned at equal HCT tones so none of them shouts, and named in French because the UI shows the names in the group editor. Light and dark values are generated against the tinted neutrals.

| Name     | Light container | Light on-container | Light accent | Light fill | Light on-fill | Dark container | Dark on-container | Dark accent | Dark fill | Dark on-fill |
| -------- | --------------- | ------------------ | ------------ | ---------- | ------------- | -------------- | ----------------- | ----------- | --------- | ------------ |
| Ardoise  | `#E8EEF9`       | `#404750`          | `#717881`    | `#CAD5E5`  | `#353C44`     | `#2E353E`      | `#D7DDE8`         | `#AAB1BB`   | `#485361` | `#E2E9F4`    |
| Bleuet   | `#E6EEFF`       | `#0A4880`          | `#4A79B5`    | `#BCD6FF`  | `#003C70`     | `#24364D`      | `#CADEFF`         | `#85B3F2`   | `#3B5476` | `#DDE9FF`    |
| Lagon    | `#D8F3F6`       | `#004F55`          | `#318289`    | `#8FE2EA`  | `#004248`     | `#0F3A3E`      | `#9DE9F1`         | `#70BDC4`   | `#1D5A60` | `#A8F5FD`    |
| Menthe   | `#DCF4E1`       | `#125133`          | `#488360`    | `#A0E3B8`  | `#004528`     | `#1C3B29`      | `#ACEBC2`         | `#81BE97`   | `#2F5B42` | `#B7F6CD`    |
| Olive    | `#EEF1CC`       | `#434B06`          | `#737C35`    | `#D1DB88`  | `#383F00`     | `#333714`      | `#D9E490`         | `#ADB768`   | `#505624` | `#E5EF9A`    |
| Mimosa   | `#FDEDC6`       | `#574400`          | `#917400`    | `#F1D279`  | `#4A3900`     | `#40330D`      | `#FFD96A`         | `#D4AC22`   | `#62511A` | `#FFE6A6`    |
| Abricot  | `#FFEADB`       | `#6B3B00`          | `#AD6615`    | `#FFCA9C`  | `#5B3100`     | `#4B2E12`      | `#FFD5B2`         | `#F19E4B`   | `#724921` | `#FFE3CD`    |
| Cacao    | `#FFEAE0`       | `#603F2C`          | `#966E59`    | `#FFC9AC`  | `#533422`     | `#4C2D1C`      | `#FFD4BE`         | `#D5A78E`   | `#76472B` | `#FFE2D5`    |
| Pivoine  | `#FFE8F0`       | `#722F55`          | `#AB5E87`    | `#FFC4DF`  | `#642349`     | `#4B2B3B`      | `#FFD0E4`         | `#EC96C2`   | `#72445B` | `#FFE0EC`    |
| Lilas    | `#F5EAFF`       | `#523C73`          | `#836CA7`    | `#E1CBFF`  | `#463067`     | `#3B2F4C`      | `#E8D5FF`         | `#BFA5E4`   | `#5B4B74` | `#F1E3FF`    |
| Corail   | `#FFE9E6`       | `#7D2B23`          | `#BB5A4E`    | `#FFC7C0`  | `#6E2019`     | `#4F2B26`      | `#FFD3CC`         | `#FF9385`   | `#79443D` | `#FFE2DD`    |
| Sable    | `#FFEBD0`       | `#53452E`          | `#86755B`    | `#EDD0A5`  | `#473923`     | `#40331D`      | `#F0DABB`         | `#C2AE91`   | `#634F2D` | `#FBE5C6`    |
| Pistache | `#E3F3D7`       | `#1C520A`          | `#4D8439`    | `#B5E1A0`  | `#0F4500`     | `#273A1F`      | `#AFED94`         | `#85C06C`   | `#3E5933` | `#BAF99F`    |
| Ciel     | `#DCF1FF`       | `#124C64`          | `#4B7D96`    | `#9DDDFF`  | `#004157`     | `#183848`      | `#B3E4FF`         | `#86B7D2`   | `#29586E` | `#CEEDFF`    |
| Orchidée | `#FFE7FA`       | `#722479`          | `#AA57AE`    | `#FCC2F9`  | `#65166D`     | `#452D44`      | `#FFCDFB`         | `#EA91EC`   | `#694769` | `#FFDFFA`    |

Hue / chroma inputs: Ardoise 250 / 10, Bleuet 258 / 42, Lagon 205 / 34, Menthe 160 / 34, Olive 118 / 36, Mimosa 92 / 52, Abricot 62 / 46, Cacao 48 / 20, Pivoine 350 / 42, Lilas 305 / 36, Corail 26 / 48, Sable 80 / 14, Pistache 140 / 48, Ciel 232 / 30, Orchidée 330 / 56. The last five joined on 23 December 2026, each in a gap of the hue wheel or of the chroma: no two fills are closer than the closest two of the first ten.

Each group color has five tokens per theme:

- **container**: the soft tone, for group chips and small marks (light T94 at chroma ≤ 16, dark T22 at chroma ≤ 22);
- **onContainer**: the icon and text on that container (≥ 8:1 in both themes);
- **fill**: the stronger tone for large areas, added by the rebrand: group and pot avatars, pot tiles' marks, chart series areas (light T85, dark T35, chroma raised to 1.4 × the input, capped at 36 light and 28 dark);
- **onFill**: the icon and text on the fill (light T25, dark T92; at least 7.5:1 light and 6.3:1 dark);
- **accent**: progress bar fills and chart segments (light T50, dark T72). Light moved from T55 to T50 in the design-system repass so every accent passes 3:1 on the progress track (`surfaceContainerHigh`): at least 3.4:1 on the track and about 4:1 on the page in light; 6.7:1 on the track and 8.6:1 on the page in dark. The contrast test checks every accent against both ([10-accessibility.md](10-accessibility.md#the-contrast-test)).

In high contrast, containers, on-containers, fills and on-fills keep their standard values. The light high-contrast track (`#D4D3DF`) would drop the light accent further, so in light high contrast **accent takes the on-container value** (6.3:1 on the track). The dark accent stays at 5.1:1 on the dark high-contrast track.

Rules:

- Group colors identify; they never rate. A group's color doesn't change when it's over plan.
- New groups get the next unused color in table order. The starter groups from setup have fixed colors: Logement → Ardoise, Courses → Menthe, Transport → Bleuet, Abonnements → Lilas, Sorties → Abricot, Santé → Lagon, Animaux → Cacao, Cadeaux → Pivoine, Épargne → Mimosa, Revenus → Olive. (Builder may adjust the starter list; keep one color per group.)
- A new group is offered a free color. The group editor marks a taken one with its group's icon and, once it is chosen, says who has it (_Déjà utilisée par Logement._). Sharing stays possible: the icon tells the groups apart.
- _Encre_ blue is never a group color.

## Charts and data

Full rules in [08-data-viz.md](08-data-viz.md). Color summary:

| Series                | Fill                                                                  | Planned version                                          |
| --------------------- | --------------------------------------------------------------------- | -------------------------------------------------------- |
| Income (_Entrées_)    | `outlineVariant`, 1px `outline` edge (neutral: savings is the accent) | Outline `pocket.pencilLine` + hatch `pocket.pencilHatch` |
| Spending (_Dépenses_) | `secondary`                                                           | same pencil treatment                                    |
| Saved (_Épargné_)     | Mimosa accent                                                         | same pencil treatment                                    |
| By group              | that group's accent                                                   | same pencil treatment                                    |
| Overspend             | hatch `pocket.over` on `pocket.overTrack`                             | n/a                                                      |

## Interaction states

Material 3 state layers: a translucent overlay of the content color on top of the container.

| State                         | Overlay opacity                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web, mouse on Android) | 8%                                                                                                                                                                                                                                                                                                |
| Focus                         | 10%, plus the focus ring on web (see [10-accessibility.md](10-accessibility.md))                                                                                                                                                                                                                  |
| Pressed                       | 10% (plus ripple on Android). Buttons with a base and keypad keys also press down onto their base ([Press base](components/pocket-controls.md#press-base))                                                                                                                                        |
| Dragged                       | 16%                                                                                                                                                                                                                                                                                               |
| Disabled                      | content `onSurface` at 38%, container `onSurface` at 12%. Pocket fields: `surfaceContainer` fill, no border, text at 38% ([components/pocket-controls.md](components/pocket-controls.md#text-field-family)). Buttons with a base lose it ([Press base](components/pocket-controls.md#press-base)) |
| Selected (list rows)          | `secondaryContainer` background with `onSecondaryContainer` content                                                                                                                                                                                                                               |
| Selected (chips, segments)    | `primaryContainer` fill with `onPrimaryContainer` content and a `check` ([components/pocket-controls.md](components/pocket-controls.md#chips))                                                                                                                                                    |
| Active navigation item        | `pocket.navIndicator` pill with the filled icon in `pocket.onNavIndicator`; the label sits outside the pill, on the bar, so it is `onSurface` in every theme (D20). Web sidebar: the whole item takes the pill, label and icon in `pocket.onNavIndicator`                                         |

## Dark theme

- Generated, not inverted: same palettes, M3 dark tone mapping, with the surface roles read from _Nuit_ (D23). The page is `#0D102E`, a deep ink navy: never pure black, never grey-black.
- White objects and fields become `surfaceContainer` (`#1A1D3B`): a step lighter than the page, still blue.
- The brand surface is `primaryContainer` (`#1A27D0`) with `onPrimaryContainer` text: the light `#3A47E7` would glare on a dark page.
- `secondaryContainer` is _Graphite_ T30 (`#46464F`), a near-neutral grey on the navy page (_Graphite_ has chroma 8). It is kept for selected list rows and account avatars: a selection there is a pencil mark, not _Encre_ (a full-width blue row would read as a brand surface, D24), and it stands 2.0:1 off the page with the check or filled icon as its second cue. Where a tinted selection reads better and isn't a row (the date range band), use `primaryContainer`.
- Group containers become deep (T22) and their content light (T88); fills become T35 with T92 content, so avatars still read as "colored" without glowing.
- The page highlighter becomes a deep olive-gold (`#534600`) with light yellow text: a bright yellow swipe on a dark page is glaring and fails contrast with light text. The hero swipe is the exception: it stays `#FFE255` with ink digits (fixed roles), inside the blue card, so the image is the same in both themes.
- Shadows are almost invisible in dark mode; elevation is carried by the surface container steps. Press bases stay solid and visible (`#7A85FF` under primary buttons).

## Rules of thumb

- If you're picking a hex value in a component, stop: use a role or a Pocket token.
- Blue is Pocket's color and means "you can act". A large non-pill blue area is a brand surface (one per screen); anything else blue must be tappable.
- Yellow means "look here" or "this is now". If a yellow thing means neither, remove it.
- Red appears only in a form field error, a failed sync, a destructive confirmation's text button, or a menu's last, destructive item. Never on an amount.
- Never convey something with color alone: planned also slants, overspend also has the hatch, the taller plan mark, the `+20 €` tag and a sentence, selected also has a check or a filled icon.
- In dark high contrast `error` (`#FFEBEC`) and `primary` (`#F0EEFF`) are both near-white. That's acceptable because an error never relies on color: it always carries the `error` icon and a message in words ([10-accessibility.md](10-accessibility.md)).

## Regenerating

`pnpm tokens` regenerates everything: `packages/tokens/scripts/palette.ts` writes the palettes, every role in four modes and the group colors into [tokens.json](tokens.json) from the inputs below, then `build.ts` writes `@pocket/tokens` (the TypeScript theme and `tokens.css`). Change an input and regenerate; never patch one role or one hex.

```
primary (encre)              TonalPalette.fromHueAndChroma(282, 74)
secondary (graphite)         TonalPalette.fromHueAndChroma(282, 8)
tertiary (surligneur)        TonalPalette.fromHueAndChroma(99, 55)
neutral (papier)             TonalPalette.fromHueAndChroma(278, 9)
neutralVariant (variante)    TonalPalette.fromHueAndChroma(278, 12)
night (nuit)                 TonalPalette.fromHueAndChroma(282, 24)
error (groseille)            TonalPalette.fromHueAndChroma(12, 68)
scheme                       DynamicScheme, tonal-spot tone mapping, contrast 0 and 1, light and dark
light surfaces (contrast 0)  Papier tones: surface and background T96, surfaceBright T98,
                             surfaceContainerLowest T100, Low T94, Container T92, High T90,
                             Highest T88, surfaceDim T86
light surfaces (contrast 1)  surface and background Papier T96; containers as generated
dark surfaces                the same scheme built on Nuit for background, surface, surfaceDim,
                             surfaceBright, the five surfaceContainer roles and inverseOnSurface
groups                       TonalPalette(hue, chroma): container T94 (chroma ≤ 16) / T22 (chroma ≤ 22),
                             onContainer T30 / T88, accent T55 / T72,
                             fill T85 (chroma 1.4×, ≤ 36) / T35 (chroma 1.4×, ≤ 28), onFill T25 / T92
```

The Pocket layer (`color.pocket`) is written by hand in `tokens.json` as references to roles or palette tones (`{color.palette.primary.T20}`), so it follows every regeneration. `packages/tokens/src/contrast.test.ts` checks the pairs in [10-accessibility.md](10-accessibility.md#the-contrast-test) in all four schemes.

Tool: `@material/material-color-utilities` 0.3.0 (the official Material library; 0.4.0's ESM build doesn't load in plain Node). 0.3.0 reproduces the pre-rebrand roles exactly.
