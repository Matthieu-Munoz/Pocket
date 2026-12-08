# 2. Color

Pocket's colors are a full Material 3 color scheme generated from Pocket's own palettes, plus a small Pocket layer on top (highlighter, pencil and ink, overspend, groups, charts). Canonical values live in [tokens.json](tokens.json); this file explains them and how to use them.

## The palette

Six source palettes. Each is an HCT tonal palette (hue, chroma fixed; tone 0 to 100), generated with Material Color Utilities so tones are perceptually even.

| Palette         | Name in Pocket               | HCT hue / chroma | Key tone        | What it's for                                                                                                                                                                                   |
| --------------- | ---------------------------- | ---------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary         | **Encre** (ink)              | 282 / 74         | `#3A47E7` (T40) | Everything interactive: filled buttons, links, selection, focus rings, the FAB, progress on the hero.                                                                                           |
| Secondary       | **Graphite** (pencil)        | 282 / 8          | `#5E5D67` (T40) | Planned values, secondary buttons and chips, tonal containers. A grey with a hint of the ink's hue.                                                                                             |
| Tertiary        | **Surligneur** (highlighter) | 99 / 55          | `#FFE255` (T90) | The highlight: the hero swipe, the current month and today ([where it's allowed](#the-highlighter-where-its-allowed)), search matches, auto-logged entries, setup's current step. Nothing else. |
| Neutral         | **Papier** (paper)           | 220 / 2.5        | `#FAF9F9` (T98) | Page and surface colors, text. Practically achromatic.                                                                                                                                          |
| Neutral variant | **Papier variante**          | 240 / 4          | `#454749` (T30) | Secondary text, outlines, dividers.                                                                                                                                                             |
| Error           | **Groseille** (redcurrant)   | 12 / 68          | `#AE2C47` (T40) | Form and system errors only. Never money.                                                                                                                                                       |

Key tones of each palette (the full 0 to 100 ramps are in `tokens.json`):

| Tone | Encre     | Graphite  | Surligneur | Papier    | Papier variante | Groseille |
| ---- | --------- | --------- | ---------- | --------- | --------------- | --------- |
| 10   | `#000469` | `#1B1B23` | `#211B00`  | `#1A1C1C` | `#191C1E`       | `#400010` |
| 20   | `#000BA6` | `#303038` | `#393000`  | `#2F3131` | `#2E3133`       | `#67001F` |
| 30   | `#1A27D0` | `#46464F` | `#534600`  | `#464748` | `#454749`       | `#8D0F31` |
| 40   | `#3A47E7` | `#5E5D67` | `#6E5E00`  | `#5D5E5F` | `#5D5E61`       | `#AE2C47` |
| 50   | `#5764FF` | `#777680` | `#8A7600`  | `#767778` | `#75777A`       | `#D0455E` |
| 60   | `#7A85FF` | `#91909A` | `#A79000`  | `#909191` | `#8F9193`       | `#F15E76` |
| 70   | `#9CA4FF` | `#ACAAB4` | `#C5AA0D`  | `#ABABAC` | `#AAABAE`       | `#FF8796` |
| 80   | `#BEC2FF` | `#C7C5D0` | `#E2C632`  | `#C6C6C7` | `#C5C6C9`       | `#FFB2B9` |
| 90   | `#E0E0FF` | `#E3E1EC` | `#FFE255`  | `#E3E2E3` | `#E2E2E5`       | `#FFDADC` |
| 95   | `#F1EFFF` | `#F2EFFA` | `#FFF1BB`  | `#F1F0F1` | `#F0F0F3`       | `#FFECED` |
| 98   | `#FBF8FF` | `#FBF8FF` | `#FFF9ED`  | `#FAF9F9` | `#F9F9FC`       | `#FFF8F7` |

## Material 3 color roles

Generated with `DynamicScheme` (variant _tonal spot_ tone mapping, Pocket's custom palettes), standard contrast and high contrast. These are the values given to Android's `MaterialTheme` (through Expo UI's `Host colorOverrides`) and to the web's CSS variables. Do not hand-edit one role; regenerate from the palettes (see [Regenerating](#regenerating)).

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
| `background`              | `#FAF9F9` | `#121414` | `#FAF9F9`            | `#121414`           |
| `onBackground`            | `#1A1C1C` | `#E3E2E3` | `#1A1C1C`            | `#E3E2E3`           |
| `surface`                 | `#FAF9F9` | `#121414` | `#FAF9F9`            | `#121414`           |
| `onSurface`               | `#1A1C1C` | `#E3E2E3` | `#000000`            | `#FFFFFF`           |
| `surfaceVariant`          | `#E2E2E5` | `#454749` | `#E2E2E5`            | `#454749`           |
| `onSurfaceVariant`        | `#454749` | `#C5C6C9` | `#000000`            | `#FFFFFF`           |
| `surfaceDim`              | `#DADADA` | `#121414` | `#B9B9B9`            | `#121414`           |
| `surfaceBright`           | `#FAF9F9` | `#38393A` | `#FAF9F9`            | `#4F5051`           |
| `surfaceContainerLowest`  | `#FFFFFF` | `#0D0E0F` | `#FFFFFF`            | `#000000`           |
| `surfaceContainerLow`     | `#F4F3F4` | `#1A1C1C` | `#F1F0F1`            | `#1E2020`           |
| `surfaceContainer`        | `#EEEEEE` | `#1E2020` | `#E3E2E3`            | `#2F3131`           |
| `surfaceContainerHigh`    | `#E8E8E8` | `#292A2B` | `#D4D4D5`            | `#3A3C3C`           |
| `surfaceContainerHighest` | `#E3E2E3` | `#343536` | `#C6C6C7`            | `#464748`           |
| `inverseSurface`          | `#2F3131` | `#E3E2E3` | `#2F3131`            | `#E3E2E3`           |
| `inverseOnSurface`        | `#F1F0F1` | `#2F3131` | `#FFFFFF`            | `#000000`           |
| `outline`                 | `#75777A` | `#8F9193` | `#2A2C2F`            | `#EFF0F3`           |
| `outlineVariant`          | `#C5C6C9` | `#454749` | `#47494C`            | `#C1C2C5`           |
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

| Surface                       | Role                                                                            | Used for                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Page                          | `surface`                                                                       | Screen background on Android and the main content area on web.                               |
| Raised page area              | `surfaceContainerLow`                                                           | Web sidebar, the Add screen's keypad area, grouped settings blocks.                          |
| Object                        | `pocket.object`: `surfaceContainerLowest` (light) / `surfaceContainer` (dark)   | Things you act on as a whole: pot tiles, the year grid's sticky column, form dialogs on web. |
| Input / well                  | `surfaceContainerHigh`                                                          | Filled text fields, search bar, progress tracks, keypad keys.                                |
| Strong well                   | `surfaceContainerHighest`                                                       | Pressed keypad keys, selected segment backgrounds where secondaryContainer is too colored.   |
| Sheet, menu, dialog (Android) | M3 defaults (`surfaceContainerLow`, `surfaceContainer`, `surfaceContainerHigh`) | Let the native component pick.                                                               |

Two neighbouring surfaces must differ by at least one step in the list. Never place `surfaceContainerHigh` content on a `surfaceContainerHigh` page.

### Text

| Text                                                            | Role               | Contrast on `surface` (light / dark) |
| --------------------------------------------------------------- | ------------------ | ------------------------------------ |
| Ink: primary text, real amounts                                 | `onSurface`        | 16.3 / 14.3                          |
| Pencil: planned amounts, secondary text, meta (dates, accounts) | `onSurfaceVariant` | 8.9 / 10.8                           |
| Interactive text (links, text buttons)                          | `primary`          | 6.2 / 10.9                           |
| Disabled                                                        | `onSurface` at 38% | not required to pass                 |
| Error message                                                   | `error`            | 6.2 / 10.9                           |

`outline` (4.3:1 on light) is for borders and icons, not for body text.

### The Pocket layer

Pocket-specific semantic tokens, each mapped onto a role so it themes and switches with the scheme.

| Token                                              | Light                 | Dark                  | Maps to                                                      | Rule                                                                                                                                                                                                              |
| -------------------------------------------------- | --------------------- | --------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pocket.ink`                                       | `#1A1C1C`             | `#E3E2E3`             | `onSurface`                                                  | Real amounts.                                                                                                                                                                                                     |
| `pocket.pencil`                                    | `#454749`             | `#C5C6C9`             | `onSurfaceVariant`                                           | Planned amounts, always with the slanted number style (see [03-typography.md](03-typography.md#pencil-and-ink)).                                                                                                  |
| `pocket.pencilLine`                                | `#75777A`             | `#8F9193`             | `outline`                                                    | Dashed outlines of planned items (a due bill, a future month bar).                                                                                                                                                |
| `pocket.pencilHatch`                               | `#C5C6C9`             | `#454749`             | `outlineVariant`                                             | 45° hatch fill for planned areas in charts and the overspend segment.                                                                                                                                             |
| `pocket.highlight`                                 | `#FFE255`             | `#534600`             | `tertiaryContainer`                                          | The highlighter. Text fully on it uses `pocket.onHighlight`. The hero's digits are the exception: the stroke covers only their lower half, so they stay `pocket.ink` (13.2:1 light, 7.2:1 dark on the highlight). |
| `pocket.onHighlight`                               | `#1A1C1C`             | `#FFE255`             | `onSurface` (light) / `onTertiaryContainer` (dark)           | 13.2:1 light, 7.3:1 dark.                                                                                                                                                                                         |
| `pocket.action`                                    | `#3A47E7`             | `#BEC2FF`             | `primary`                                                    | Interactive: buttons, links, selected states, the FAB, focus rings.                                                                                                                                               |
| `pocket.over`                                      | `#454749`             | `#C5C6C9`             | `onSurfaceVariant`                                           | Overspend stripes and text. Neutral on purpose.                                                                                                                                                                   |
| `pocket.overTrack`                                 | `#E8E8E8`             | `#292A2B`             | `surfaceContainerHigh`                                       | Background behind the overspend stripes.                                                                                                                                                                          |
| `pocket.divider`                                   | `#C5C6C9`             | `#454749`             | `outlineVariant`                                             | Hairlines between list sections (1dp, or 1px on web).                                                                                                                                                             |
| `pocket.object`                                    | `#FFFFFF`             | `#1E2020`             | `surfaceContainerLowest` (light) / `surfaceContainer` (dark) | The object surface: pot tiles, web form dialogs, the year grid's sticky column. High contrast maps the same way (light `surfaceContainerLowest`, dark `surfaceContainer`).                                        |
| `pocket.unplannedContainer` / `pocket.onUnplanned` | `#FAF9F9` / `#454749` | `#121414` / `#C5C6C9` | `surface` / `onSurfaceVariant`                               | The neutral avatar of unplanned expenses (no group): `surface` inside the 1.5dp dashed `pocket.pencilLine` ring, in all four modes ([Avatars](07-iconography.md#avatars)).                                        |

**In high contrast** every Pocket token keeps its role mapping, read from the high-contrast scheme, with three exceptions:

| Token                | Light, high contrast     | Dark, high contrast      | Why                                                                                                                                                                                     |
| -------------------- | ------------------------ | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pocket.highlight`   | `#FFE255` (tertiary T90) | `#534600` (tertiary T30) | The high-contrast `tertiaryContainer` (`#554900` light, `#DEC22D` dark) leaves the hero's ink digits at 2.3:1 and 1.8:1. The standard highlighter values keep them at 16.3:1 and 9.4:1. |
| `pocket.onHighlight` | `onSurface` (`#000000`)  | `onSurface` (`#FFFFFF`)  | 16.3:1 and 9.4:1 on the highlighter above.                                                                                                                                              |
| `pocket.pencilHatch` | `outline`                | `outline`                | Hatches must stay visible: `outline` is 13.3:1 and 16.2:1 on the page.                                                                                                                  |

### The highlighter: where it's allowed

The highlighter is a budget, not a style. At most **one highlighted thing per screen**, except search results (where each match is highlighted, like a real highlighter on a page).

| Allowed                                                                                                                                                                                                                                                                   | Not allowed                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Behind the home _Reste à dépenser_ figure when it's above zero                                                                                                                                                                                                            | Buttons, chips, badges              |
| The current month in the month list, today in Pocket-built (web) calendars, the current month header in the year grid and in charts. Never on the _Aujourd’hui_ day header in Activity, and never inside the native Android date picker (it keeps its own `primary` ring) | Section backgrounds, cards          |
| Matched text in search results                                                                                                                                                                                                                                            | Warnings or errors                  |
| A row that was just logged automatically (fades after 2 seconds, see [06-motion-haptics.md](06-motion-haptics.md))                                                                                                                                                        | Marking something as "good"         |
| The current step in setup's progress                                                                                                                                                                                                                                      | Text color (it's a background only) |

**On small text in lists** (`labelLarge` and below: the month list, search matches), the highlighter fills the text box like a search match: `pocket.highlight`, `pocket.onHighlight` text, `corner.extraSmall`, no overhang, no tilt. The hand-drawn swipe (overhang, skew, rotation) is for the hero and the year grid and chart month headers only.

When _Reste à dépenser_ is zero or below, the highlighter goes away and the figure is shown in ink with the overspend sentence. Removing the highlight is the signal; no red appears.

## Group colors

Every group has one of ten colors. They're tuned at equal HCT tones so none of them shouts, and named in French because the UI shows the names in the group editor.

| Name                | Hue / chroma | Light container | Light on-container | Light accent | Dark container | Dark on-container | Dark accent |
| ------------------- | ------------ | --------------- | ------------------ | ------------ | -------------- | ----------------- | ----------- |
| Ardoise (slate)     | 250 / 10     | `#E8EEF9`       | `#404750`          | `#7D848E`    | `#2E353E`      | `#D7DDE8`         | `#AAB1BB`   |
| Bleuet (cornflower) | 258 / 42     | `#E6EEFF`       | `#0A4880`          | `#5786C2`    | `#24364D`      | `#CADEFF`         | `#85B3F2`   |
| Lagon (lagoon)      | 205 / 34     | `#D8F3F6`       | `#004F55`          | `#418F96`    | `#0F3A3E`      | `#9DE9F1`         | `#70BDC4`   |
| Menthe (mint)       | 160 / 34     | `#DCF4E1`       | `#125133`          | `#55906C`    | `#1C3B29`      | `#ACEBC2`         | `#81BE97`   |
| Olive               | 118 / 36     | `#EEF1CC`       | `#434B06`          | `#808940`    | `#333714`      | `#D9E490`         | `#ADB768`   |
| Mimosa              | 92 / 52      | `#FDEDC6`       | `#574400`          | `#A08000`    | `#40330D`      | `#FFD96A`         | `#D4AC22`   |
| Abricot (apricot)   | 62 / 46      | `#FFEADB`       | `#6B3B00`          | `#BC7222`    | `#4B2E12`      | `#FFD5B2`         | `#F19E4B`   |
| Cacao               | 48 / 20      | `#FFEAE0`       | `#603F2C`          | `#A47B64`    | `#4C2D1C`      | `#FFD4BE`         | `#D5A78E`   |
| Pivoine (peony)     | 350 / 42     | `#FFE8F0`       | `#722F55`          | `#B96B94`    | `#4B2B3B`      | `#FFD0E4`         | `#EC96C2`   |
| Lilas (lilac)       | 305 / 36     | `#F5EAFF`       | `#523C73`          | `#9179B5`    | `#3B2F4C`      | `#E8D5FF`         | `#BFA5E4`   |

Each group color has three tokens per theme:

- **container**: background of the group's icon avatar and group chips (light T94 at chroma ≤16, dark T22 at chroma ≤22);
- **onContainer**: the icon and text on that container (≥8:1 in both themes);
- **accent**: progress bar fills and chart segments. Against the page it is 3.6:1 in light and 8.6:1 in dark. Against the progress track (`surfaceContainerHigh`) it is 3.1:1 in light and 6.7:1 in dark. Both meet the 3:1 non-text minimum.

In high contrast, containers and on-containers keep their standard values (≥8:1). The light high-contrast track (`#D4D4D5`) drops the light accent to 2.5:1, so in light high contrast **accent takes the on-container value** (6.3:1 on the track). The dark accent stays at 5.1:1 on the dark high-contrast track.

Rules:

- Group colors identify; they never rate. A group's color doesn't change when it's over plan.
- New groups get the next unused color in table order. The starter groups from setup have fixed colors: Logement → Ardoise, Courses → Menthe, Transport → Bleuet, Abonnements → Lilas, Sorties → Abricot, Santé → Lagon, Animaux → Cacao, Cadeaux → Pivoine, Épargne → Mimosa, Revenus → Olive. (Builder may adjust the starter list; keep one color per group.)
- Two groups can share a color only after all ten are used. The icon tells them apart.
- _Encre_ blue is never a group color.

## Charts and data

Full rules in [08-data-viz.md](08-data-viz.md). Color summary:

| Series                | Fill                                        | Planned version                                          |
| --------------------- | ------------------------------------------- | -------------------------------------------------------- |
| Income (_Entrées_)    | `primary`                                   | Outline `pocket.pencilLine` + hatch `pocket.pencilHatch` |
| Spending (_Dépenses_) | `secondary`                                 | same pencil treatment                                    |
| Saved (_Épargné_)     | Mimosa accent                               | same pencil treatment                                    |
| By group              | that group's accent                         | same pencil treatment                                    |
| Overspend             | stripes `pocket.over` on `pocket.overTrack` | n/a                                                      |

## Interaction states

Material 3 state layers: a translucent overlay of the content color on top of the container.

| State                           | Overlay opacity                                                                                                                                                                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web, mouse on Android)   | 8%                                                                                                                                                                                                                                                              |
| Focus                           | 10%, plus the focus ring on web (see [10-accessibility.md](10-accessibility.md))                                                                                                                                                                                |
| Pressed                         | 10% (plus ripple on Android)                                                                                                                                                                                                                                    |
| Dragged                         | 16%                                                                                                                                                                                                                                                             |
| Disabled                        | content `onSurface` at 38%, container `onSurface` at 12% (filled text fields: 4%, `motion.stateLayer.disabledFieldContainer`)                                                                                                                                   |
| Selected (list rows, nav items) | `secondaryContainer` background with `onSecondaryContainer` content. Navigation bar and rail: the pill is `secondaryContainer` with the filled icon in `onSecondaryContainer`; the label sits outside the pill, on the bar, so it is `onSurface` in every theme |

## Dark theme

- Generated, not inverted: same palettes, M3 dark tone mapping. The page is `#121414`, never pure black.
- Group containers become deep (T22) and their content light (T88), so avatars still read as "colored" without glowing.
- The highlighter becomes a deep olive-gold (`#534600`) with light yellow text: a bright yellow swipe on a dark page is glaring and fails contrast with light text.
- Shadows are almost invisible in dark mode; elevation is carried by the surface container steps.

## Rules of thumb

- If you're picking a hex value in a component, stop: use a role or a Pocket token.
- Blue means "you can tap this". If a blue thing isn't tappable, change it.
- Yellow means "look here". If two things on a screen are yellow, remove one.
- Red appears only in a form field error, a failed sync, or a destructive confirmation button's text. Never on an amount.
- Never convey something with color alone: planned also slants, overspend also has stripes and a sentence, selected also has a check or a filled icon.
- In dark high contrast `error` (`#FFEBEC`) and `primary` (`#F0EEFF`) are both near-white. That's acceptable because an error never relies on color: it always carries the `error` icon and a message in words ([10-accessibility.md](10-accessibility.md)).

## Regenerating

The scheme comes from these inputs; change an input and regenerate everything, never patch one role:

```
primary        TonalPalette.fromHueAndChroma(282, 74)
secondary      TonalPalette.fromHueAndChroma(282, 8)
tertiary       TonalPalette.fromHueAndChroma(99, 55)
neutral        TonalPalette.fromHueAndChroma(220, 2.5)
neutralVariant TonalPalette.fromHueAndChroma(240, 4)
error          TonalPalette.fromHueAndChroma(12, 68)
scheme         DynamicScheme, tonal-spot tone mapping, contrast 0 and 1, light and dark
groups         TonalPalette(hue, chroma): container T94 (chroma ≤16) / T22 (chroma ≤22),
               onContainer T30 / T88, accent T55 / T72
```

Tool: `@material/material-color-utilities` (the official Material library). Output goes into [tokens.json](tokens.json).
