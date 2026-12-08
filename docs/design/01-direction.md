# 1. Direction

What Pocket looks and feels like, and why. Every other file in this folder applies these decisions. When a design question isn't answered elsewhere, answer it from here, then write the answer down in the right file.

## The brief, restated

- **Product:** a personal budget app for one person, French, Android first for logging and checking, web for planning and looking back. See [../spec/01-vision.md](../spec/01-vision.md).
- **Audience:** the owner. Comfortable with Notion, tired of spreadsheets, opens the app several times a day for a few seconds, and once a week or month for a few minutes.
- **The job of the interface:** answer "how much is left?" in one glance, take an expense in under five seconds, and keep _planned_ and _real_ visibly apart everywhere.
- **Tone asked for:** modern and minimal like Notion, with a strong personality and a good palette. Not heavy, not stale, not classic.
- **Platform rule:** use the official Android design system (Material 3, Expressive update) for every system component. Pocket's personality lives in color, type, a few custom components and copy, not in reinvented buttons.

## The idea: le cahier

A French school notebook. Everyone who grew up in France planned in **pencil**, wrote the real thing in **ink** (the blue fountain-pen ink of every school bag) and used a **yellow highlighter** on the one line that mattered before an exam.

That maps exactly onto Pocket's hardest design problem (spec principle 3: _plan and actual never share a cell_):

| In the notebook | In Pocket                                                                   | How it looks                                                                                                                    |
| --------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Pencil          | Anything **planned**: plan amounts, future months, projections, "due" items | Graphite grey, numbers **slanted** (the font's slant axis), outlined or hatched in charts                                       |
| Ink             | Anything **real**: transactions, actual totals, balances                    | Full-strength text, **upright** numbers, solid fills                                                                            |
| Blue ink        | What you can **act on**                                                     | _Encre_ blue: buttons, links, selection, focus. Nothing decorative is this blue.                                                |
| Highlighter     | The **one thing to look at**                                                | _Surligneur_ yellow swipe behind the home number, the current month marker, search matches, entries that just logged themselves |

The metaphor is never drawn literally: no ruled-paper backgrounds, no handwriting fonts, no paper textures, no skeuomorphic pens. It shows up only as rules for color, type and fills. Someone who never notices the metaphor still gets a clean, consistent app; someone who does gets a small smile.

## Personality

Four words, with what each one rules out.

| Pocket is | So it never                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| **Calm**  | alarms, flashes red, nags, celebrates with confetti, counts streaks                                        |
| **Exact** | rounds a number without saying so, mixes a planned figure with a real one, hides where a number comes from |
| **Warm**  | lectures, uses banking jargon, writes like a bank letter                                                   |
| **Light** | stacks cards in a dashboard grid, adds a chart where a sentence will do, shows a setting nobody asked for  |

## Where the boldness goes

Spend it in a few places and keep the rest quiet.

1. **The home number.** _Reste à dépenser_ set very large in Google Sans Flex at full roundness and slightly wide, with a hand-drawn-feeling highlighter swipe behind it. This is the one memorable image of the app. See [components/pocket-components.md#hero-amount](components/pocket-components.md#hero-amount).
2. **Pencil and ink numbers.** Planned amounts are slanted and grey, real amounts upright and dark, across every screen and chart. The type system does the work, so it costs no extra UI.
3. **The group palette.** Ten soft, named colors (Ardoise, Bleuet, Lagon, Menthe, Olive, Mimosa, Abricot, Cacao, Pivoine, Lilas) carry identity for groups of lines, like Notion's tag colors but tuned to sit next to _Encre_ blue.
4. **The keypad.** The Add screen's keypad is Pocket's own component with Material 3 Expressive shape morphing: keys are round at rest and squash to a rounded square when pressed. The most-used screen gets the most tactile feel.

Everything else (lists, settings, forms, dialogs, navigation) is plain Material 3, themed.

## Visual principles

1. **Pages, not cards.** Content sits on the page and is separated by whitespace, section titles and hairlines, like a Notion page. A container (card, sheet, filled field) appears only when something is a separate object you can act on as a whole: a pot, a dialog, a selected item. No dashboard grid of identical cards.
2. **One number first.** Every screen has one primary figure or one primary action, and it is obviously the biggest thing. Secondary numbers are at least two type steps smaller.
3. **Planned is pencil, real is ink.** Never show a planned and a real number in the same style. When both appear side by side, real comes first.
4. **Color means something.** _Encre_ = interactive. _Surligneur_ = look here. Group colors = which group. Grey = planned or secondary. There is no "good" green or "bad" red for money.
5. **Overspending is information, not an alarm.** It is shown with the same neutral palette plus a graphite hatch, a plain sentence (_20 € de plus que prévu_) and a way to fix it.
6. **Native first.** If Material 3 has the component, use it with Pocket's theme. A custom component needs a reason written in [components/pocket-components.md](components/pocket-components.md).
7. **Quiet until touched.** Motion and haptics answer what you do. Screens arrive when you go to them, and the number settles after you log an expense. Changes you didn’t cause (a sync, the other device) cross-fade in place. Nothing else moves by itself except progress indicators while something loads.
8. **French, properly.** Narrow no-break spaces in amounts (`1 234,56 €`), Monday-first weeks, French dates, sentence case. Typography details are part of the look.

## What Pocket avoids (and the default it would otherwise fall into)

| Avoid                                                       | Why                                                             |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| Red/green money coloring                                    | Violates _no guilt_; color-only meaning fails accessibility.    |
| Gradient washes, glassmorphism, glow                        | Decoration with no meaning; heavy.                              |
| A grid of identical rounded cards with the same grey shadow | The generic SaaS dashboard look. Pocket is a page.              |
| ALL-CAPS tracked labels above every section                 | Template chrome. Section titles are sentence case `titleSmall`. |
| Monospace for numbers                                       | Google Sans Flex has tabular figures; no second font needed.    |
| Emoji as icons                                              | Material Symbols only. Emoji may appear in user-typed text.     |
| Cream background + serif display + terracotta               | The most common generated "warm" look; also not this subject.   |
| Arrows appended to button text ("Continuer →")              | The button already says where it goes.                          |
| Confetti, streak counters, badges for logging               | Gamified guilt in reverse.                                      |
| Illustrated mascots                                         | Pocket is a tool. Empty states use an icon and one sentence.    |

## Material 3, how much

Pocket follows **Material 3 with the Expressive update** (the current Android design language) and the official tooling around it:

- **Color:** the full M3 color-role set, generated with Material Color Utilities from Pocket's own palettes, so every native component themes correctly. **Dynamic color (Material You wallpaper colors) is off**: Pocket's colors carry meaning (ink, highlighter, groups), so they must not change with the wallpaper. See [02-color.md](02-color.md).
- **Type:** the M3 type scale roles, set in **Google Sans Flex**, the typeface Material 3 Expressive is built around. See [03-typography.md](03-typography.md).
- **Shape, elevation, motion:** M3 tokens as they are, including the Expressive shape scale and spring motion. See [05-shape-elevation.md](05-shape-elevation.md) and [06-motion-haptics.md](06-motion-haptics.md).
- **Components:** rendered natively on Android through **Expo UI (Jetpack Compose)** wherever it provides the component. See [11-platforms.md](11-platforms.md) and [components/system-components.md](components/system-components.md).
- **Icons:** Material Symbols Rounded.

The web app follows the same tokens and component anatomy, built with Tailwind, so the two apps read as one product. The web is allowed to be denser and Notion-like (sidebar, tables), never a different brand.

## Design decisions log

Decisions made while writing this system, with the reason. Change one by editing it here and saying why in the commit, as with the spec.

| #   | Decision                                                                                                                                                                   | Why                                                                                                                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Concept: pencil (planned), ink (real), highlighter (focus)                                                                                                                 | Solves spec principle 3 with type and color rules, and is grounded in a French subject rather than a generic fintech look.                                                                                                                                           |
| D2  | Brand blue _Encre_ `#3A47E7` (HCT hue 282, chroma 74)                                                                                                                      | Blue-violet ink: recognisably "ink", far enough from the royal blue of banking apps, strong contrast on light (6.2:1) and as a light tone on dark.                                                                                                                   |
| D3  | Accent _Surligneur_ `#FFE14D` used only for focus, never for status                                                                                                        | One rare, bright color keeps the minimal page lively without decoration.                                                                                                                                                                                             |
| D4  | Dynamic color off                                                                                                                                                          | Colors carry meaning in Pocket.                                                                                                                                                                                                                                      |
| D5  | Neutrals almost achromatic (HCT chroma 2.5, hue 220)                                                                                                                       | Notion-like clean page; no cream, no tinted near-black.                                                                                                                                                                                                              |
| D6  | Google Sans Flex as the only typeface, on Android and web                                                                                                                  | It is Material 3 Expressive's typeface, has tabular figures and a slant axis (pencil numbers) and a roundness axis (the hero number). One family keeps the app light.                                                                                                |
| D7  | No red for money, ever. Error red only for form and system errors                                                                                                          | Spec principle 8.                                                                                                                                                                                                                                                    |
| D8  | Custom numeric keypad on Add instead of the system keyboard                                                                                                                | Five-second entry: fixed layout, large keys, French decimal comma, no keyboard animation, works the same on every phone.                                                                                                                                             |
| D9  | Navigation bar with four destinations plus a FAB for Add on Android; Notion-style sidebar on web                                                                           | M3 guidance (3 to 5 destinations), Add is an action not a place.                                                                                                                                                                                                     |
| D10 | Light and dark themes follow the system; no in-app theme switch in v1                                                                                                      | Spec settings: theme follows the phone.                                                                                                                                                                                                                              |
| D11 | Informal _tu_ in French copy                                                                                                                                               | A personal app for one person; matches the calm, warm tone. See [09-content.md](09-content.md).                                                                                                                                                                      |
| D12 | Cents hidden when they are zero in plan contexts, always shown on real transactions                                                                                        | Plans are round numbers; real amounts must be exact. See [03-typography.md#money](03-typography.md#money).                                                                                                                                                           |
| D13 | One "object" surface token, `pocket.object`: `surfaceContainerLowest` (light) / `surfaceContainer` (dark), same in high contrast                                           | Pot tiles, web form dialogs and the year grid's sticky column are things you act on as a whole; one token keeps them the same step above the page in every mode. See [02-color.md](02-color.md#the-pocket-layer).                                                    |
| D14 | Focus ring 2px `primary` outside, even around selected elements; `inversePrimary` on `inverseSurface`; only inset rings on a selected container use `onSecondaryContainer` | `primary` vanishes on `inverseSurface` in light high contrast and drops to 1.5:1 on `secondaryContainer`/`primaryContainer` in high contrast; an outside ring sits on the page, where `primary` holds. See [10-accessibility.md](10-accessibility.md#keyboard-web).  |
| D15 | The unplanned avatar sits on `surface` with only its dashed pencil ring, in all four modes                                                                                 | It has no group, so no fill: the dashed ring alone says "not in the plan yet", and a grey fill would read as disabled.                                                                                                                                               |
| D16 | Type roles keep their weights; emphasis uses another role                                                                                                                  | A `bodyLarge` at 500 is a role M3 doesn't have and drifts from Android's native components. Only `emphasized` (+100) and pencil (−50) change weight. See [03-typography.md](03-typography.md).                                                                       |
| D17 | `home` is reserved for Accueil; the Logement-type group icon is `cottage`                                                                                                  | One meaning per icon: a group avatar with the Accueil glyph would read as a way back to Home. See [07-iconography.md](07-iconography.md#group-icons).                                                                                                                |
| D18 | Coming-month margin bars have no track                                                                                                                                     | A track would turn a hatched plan into "part of a whole filled"; the shared scale across rows already gives the comparison. See [08-data-viz.md](08-data-viz.md#coming-months-à-venir).                                                                              |
| D19 | Dark high-contrast `error` stays close to `primary` (both near-white)                                                                                                      | Generated by the high-contrast scheme; changing it would break the role set. Errors never rely on color (icon and words), so the near match costs nothing. See [10-accessibility.md](10-accessibility.md#color-and-contrast).                                        |
| D20 | The navigation bar and rail label is `onSurface` when selected, in every theme                                                                                             | It sits outside the pill, on the bar: `onSecondaryContainer` vanishes there in high contrast and M3's `secondary` reads lighter than the unselected labels. See [components/system-components.md](components/system-components.md#navigation-bar).                   |
| D21 | On small text in lists the highlighter is a text-box fill; never on the _Aujourd’hui_ day header                                                                           | The swipe's overhang and tilt need room a `labelLarge` row lacks; Activity's today header says _Aujourd’hui_ in words, and that screen's highlight goes to the auto-logged row and search matches. See [02-color.md](02-color.md#the-highlighter-where-its-allowed). |
