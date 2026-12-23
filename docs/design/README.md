# Pocket design system

**Required for UI changes** — [Motion workflow](motion/README.md) · [Offline previews](motion-library.html) · [Coverage and implementation owners](motion/coverage.md)

How Pocket looks, feels, reads and behaves on Android and the web. The [product spec](../spec/README.md) says _what_ Pocket does; this folder says _how it appears and responds_. Code follows both; when the code and this folder disagree, fix one of them in the same change.

## In one paragraph

Pocket is a French school notebook made modern, and drawn boldly (_Cahier à fond_): plans are written in **pencil** (graphite grey, slanted numbers, dashed and hatched shapes), what really happened is in **ink** (upright, full-strength), **Encre** blue is both what you can act on and Pocket's own color, and the **yellow highlighter** marks what to look at and what is now. The page is tinted with the ink's blue (a deep ink navy in dark mode); the things that hold money are pocket-shaped objects, with the Home number in ink on a yellow stroke inside a blue pocket, things to do as slips in its mouth, bills as tickets and pots as pockets filled to their goal; fields are white and rounded with the label above; buttons, the Add button and keypad keys press down onto a solid base. Pocket's own controls on both platforms, native Material 3 Expressive containers around them, Google Sans Flex throughout, fifteen group colors for identity and no red anywhere near money.

## Files

| File                                                                              | What's in it                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [01-direction.md](01-direction.md)                                                | The concept, personality, principles, what Pocket avoids, decisions log                                                                                                                                                                                                                                                                          |
| [02-color.md](02-color.md)                                                        | Palettes, the full Material 3 role set (light, dark, high contrast), Pocket tokens, highlighter rules, group colors, states                                                                                                                                                                                                                      |
| [03-typography.md](03-typography.md)                                              | Google Sans Flex, type scale, amount styles, pencil and ink numbers, money/date formats, French typography, font files                                                                                                                                                                                                                           |
| [04-layout.md](04-layout.md)                                                      | Spacing scale, fixed sizes, Android layout, web window classes, page widths, list-detail, sidebar, layers                                                                                                                                                                                                                                        |
| [05-shape-elevation.md](05-shape-elevation.md)                                    | Corner scale, the pocket shape, borders and dashed (planned) outlines, elevation and web shadows                                                                                                                                                                                                                                                 |
| [06-motion-haptics.md](06-motion-haptics.md)                                      | The motion catalogue: springs and web curves, touch reactions, containers, screen transitions and arrival, the signature "number settles" moment, data changes, loading, haptics, reduced motion, per-component index                                                                                                                            |
| [07-iconography.md](07-iconography.md)                                            | Material Symbols settings, icon vocabulary, group icons, avatars, app icon, splash, wordmark                                                                                                                                                                                                                                                     |
| [08-data-viz.md](08-data-viz.md)                                                  | The few charts, pencil/ink encoding in charts, series colors, accessibility                                                                                                                                                                                                                                                                      |
| [09-content.md](09-content.md)                                                    | Voice, the French glossary, copy library (buttons, snackbars, empty states, errors, dialogs, notifications)                                                                                                                                                                                                                                      |
| [10-accessibility.md](10-accessibility.md)                                        | Contrast, color independence, screen readers and spoken money, keyboard, text size, testing checklist                                                                                                                                                                                                                                            |
| [11-platforms.md](11-platforms.md)                                                | Token pipeline and naming, what is native and what is Pocket's, the shared `@pocket/shared` ui helpers, Android (Expo UI, expo-router, system integration), web (Tailwind, native HTML)                                                                                                                                                          |
| [components/pocket-controls.md](components/pocket-controls.md)                    | Pocket's controls on both platforms: press base, buttons and the Add button, the text field family, chips, segmented buttons, checkbox, radio, switch                                                                                                                                                                                            |
| [components/system-components.md](components/system-components.md)                | The native containers and system UI Pocket themes (dialogs, sheets, menus, pickers, snackbars, detail app bars…), the top-level header and navigation dock, the rail and sidebar, and the components it doesn't use                                                                                                                              |
| [12-composition.md](12-composition.md)                                            | How to compose a screen: its one figure, which part answers which question, order, states, and how to redesign the next screen                                                                                                                                                                                                                   |
| [components/pocket-objects.md](components/pocket-objects.md)                      | The objects Home introduced, for every screen: pocket with pages, figure button, slips, spending bars, tickets, account path, level cards, filled pockets, the second action                                                                                                                                                                     |
| [components/pocket-components.md](components/pocket-components.md)                | Pocket's other components: money, thin line progress, rows, keypad, year grid…                                                                                                                                                                                                                                                                   |
| [prototypes/](prototypes/README.md)                                               | Locked prototypes, runnable                                                                                                                                                                                                                                                                                                                      |
| [patterns.md](patterns.md)                                                        | Cross-screen behaviour: adding an expense, undo, offline, overspending, due items, pots, month close, setup…                                                                                                                                                                                                                                     |
| [screens/](screens/README.md)                                                     | Every v1 screen on Android and web: wireframes, hierarchy, states, interactions; local-first's new ones: [sign-in](screens/sign-in.md), [the 12 words](screens/recovery-phrase.md), [adding a device](screens/pairing.md), [devices](screens/devices.md), [sync](screens/sync.md), [app lock](screens/app-lock.md), [backups](screens/backup.md) |
| [tokens.json](tokens.json)                                                        | Canonical token values (W3C design tokens format)                                                                                                                                                                                                                                                                                                |
| [Design system page](https://claude.ai/artifact/XR18s1gsEdNVsJTwsG9UpY) (private) | The visual reference: tokens rendered, live previews of the key components and the Home screen, light and dark                                                                                                                                                                                                                                   |

## Read in this order

- **Redesigning a screen:** [12-composition.md](12-composition.md) first.
- **Building a screen:** its file in [screens/](screens/README.md), then the components it links, then [patterns.md](patterns.md) for behaviour.
- **Building a control or component:** its section in [components/](components/) ([pocket-controls.md](components/pocket-controls.md) for anything you type into or press), then [02-color.md](02-color.md), [03-typography.md](03-typography.md) and [06-motion-haptics.md](06-motion-haptics.md) for its tokens.
- **Writing any UI text:** [09-content.md](09-content.md) first.
- **Writing an example (figures, names, dates):** use the one example world in [components/pocket-components.md#example-data](components/pocket-components.md#example-data) (Thursday 10 December 2026, _Reste à dépenser_ 507,85 €). Every file uses it, so figures can be checked against each other.
- **Making a design decision that isn't covered:** [01-direction.md](01-direction.md), then add the decision to the right file and to the decisions log.

## Quick reference

|                                     | Light     | Dark      |
| ----------------------------------- | --------- | --------- |
| Page (`surface`)                    | `#F4F2FF` | `#0D102E` |
| Ink text (`onSurface`)              | `#1A1B24` | `#E2E1EE` |
| Pencil text (`onSurfaceVariant`)    | `#444654` | `#C5C5D6` |
| Encre (`primary`)                   | `#3A47E7` | `#BEC2FF` |
| Brand surface (`pocket.brand`)      | `#3A47E7` | `#1A27D0` |
| Field (`pocket.field`)              | `#FFFFFF` | `#1A1D3B` |
| Field border (`pocket.fieldBorder`) | `#757685` | `#8F909F` |
| Highlighter (`tertiaryContainer`)   | `#FFE255` | `#534600` |
| Hero swipe (`pocket.heroSwipe`)     | `#FFE255` | `#FFE255` |
| Hairline (`outlineVariant`)         | `#C5C5D6` | `#444654` |

- Type: Google Sans Flex. Words crisp (`ROND 0`), display and headline titles round (`ROND 100`, weight 550), amounts soft (`ROND 60`), hero round and wide (`ROND 100`, `wdth 110`), planned amounts slanted (`slnt −10`). Tabular figures on every amount.
- Grid: 4dp. Phone margin 16dp, web 24 to 32px. Touch targets 48dp.
- Corners: Material 3 scale, from 4 (tooltips) to full (buttons are pills); fields 12, keypad keys 16; the pocket shape on the hero card, pots, the Add button and empty states.
- Press: primary and secondary buttons, the Add button and keypad keys sit on a solid base 3dp below (`size.pressDepth`) and press down into it; the action fires on release.
- Fields: label above, 52dp, white, 1.5dp border; focus is a 2dp `primary` border plus a 4dp halo.
- Motion: Material 3 Expressive springs; standard (no overshoot) for numbers and bars, except the digit wheels (hero roll, digits typed on Add). Movement answers what you do; changes you didn’t cause cross-fade in place.
- Icons: Material Symbols Rounded, weight 400 (500 in navigation), fill on selection.

## Principles (short)

1. Pages with objects.
2. One number first.
3. Planned is pencil, real is ink.
4. Color is the brand, and still means something: blue is Pocket and acts, yellow marks attention and now, groups identify, nothing judges.
5. Overspending is information, not an alarm.
6. Pocket's own controls, native infrastructure.
7. Quiet until touched, then physical.
8. French, properly.

## Status

Version 2, December 2026: rebrand (_Cahier à fond_, [spec](../superpowers/specs/2026-12-08-rebrand-design.md), decisions D22 to D34 in [01-direction.md](01-direction.md#design-decisions-log)). Complete for the v1 scope in [../spec/04-v1-scope.md](../spec/04-v1-scope.md). Tokens are regenerated (`pnpm tokens`) and brand assets rebuilt (icons, splash, favicons, fonts, wordmark: [07-iconography.md](07-iconography.md#asset-files), `pnpm brand`).

Home redesign, 16 December 2026: one figure, slips, spending bars, tickets and account objects (D42 to D49, [spec](../superpowers/specs/2026-12-16-home-redesign-design.md)), and the composition rules the next screens start from.

Local-first, 12 December 2026: the [design pass](screens/local-first/README.md) (approved 11 December) becomes screen docs for [sign-in](screens/sign-in.md), [the 12 words](screens/recovery-phrase.md), [adding a device](screens/pairing.md), [devices](screens/devices.md), [sync and the data home](screens/sync.md), [the app lock](screens/app-lock.md) and [backups](screens/backup.md); its copy is in [09-content.md](09-content.md), and [patterns.md § Offline and sync](patterns.md#offline-and-sync) describes both apps working offline.

Bars redesign, 9 December 2026: the top bars and the navigation dock (the header says when, the dock says where, Add sits beside the dock; D38, [spec](../superpowers/specs/2026-12-09-bars-design.md)).

Version 1, December 2026: the first complete book; Plan, login (retired on 8 December 2026) and setup were built from it in Phase 1.

Changing the system: edit the relevant file and, for anything in the decisions log, say why in the commit. Token changes go through [tokens.json](tokens.json) and the regeneration inputs in [02-color.md](02-color.md#regenerating) (`pnpm tokens`), never a one-off hex in a component.
