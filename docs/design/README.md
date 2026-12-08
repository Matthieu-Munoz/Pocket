# Pocket design system

How Pocket looks, feels, reads and behaves on Android and the web. The [product spec](../spec/README.md) says _what_ Pocket does; this folder says _how it appears and responds_. Code follows both; when the code and this folder disagree, fix one of them in the same change.

## In one paragraph

Pocket is a French school notebook made modern: plans are written in **pencil** (graphite grey, slanted numbers, dashed and hatched shapes), what really happened is in **ink** (upright, full-strength), anything you can tap is **Encre** blue, and the one number that matters is marked with a **yellow highlighter**. The rest is a calm, Notion-like page built from native Material 3 Expressive components in Google Sans Flex, with ten soft group colors for identity and no red anywhere near money.

## Files

| File                                                                              | What's in it                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [01-direction.md](01-direction.md)                                                | The concept, personality, principles, what Pocket avoids, decisions log                                                                                                                                               |
| [02-color.md](02-color.md)                                                        | Palettes, the full Material 3 role set (light, dark, high contrast), Pocket tokens, highlighter rules, group colors, states                                                                                           |
| [03-typography.md](03-typography.md)                                              | Google Sans Flex, type scale, amount styles, pencil and ink numbers, money/date formats, French typography, font files                                                                                                |
| [04-layout.md](04-layout.md)                                                      | Spacing scale, fixed sizes, Android layout, web window classes, page widths, list-detail, sidebar, layers                                                                                                             |
| [05-shape-elevation.md](05-shape-elevation.md)                                    | Corner scale, the pocket shape, borders and dashed (planned) outlines, elevation and web shadows                                                                                                                      |
| [06-motion-haptics.md](06-motion-haptics.md)                                      | The motion catalogue: springs and web curves, touch reactions, containers, screen transitions and arrival, the signature "number settles" moment, data changes, loading, haptics, reduced motion, per-component index |
| [07-iconography.md](07-iconography.md)                                            | Material Symbols settings, icon vocabulary, group icons, avatars, app icon, splash, wordmark                                                                                                                          |
| [08-data-viz.md](08-data-viz.md)                                                  | The few charts, pencil/ink encoding in charts, series colors, accessibility                                                                                                                                           |
| [09-content.md](09-content.md)                                                    | Voice, the French glossary, copy library (buttons, snackbars, empty states, errors, dialogs, notifications)                                                                                                           |
| [10-accessibility.md](10-accessibility.md)                                        | Contrast, color independence, screen readers and spoken money, keyboard, text size, testing checklist                                                                                                                 |
| [11-platforms.md](11-platforms.md)                                                | Token pipeline and naming, Android (Expo UI, expo-router, system integration), web (Tailwind, native HTML)                                                                                                            |
| [components/system-components.md](components/system-components.md)                | Every Material 3 component Pocket uses, themed and configured, and the ones it doesn't                                                                                                                                |
| [components/pocket-components.md](components/pocket-components.md)                | Pocket's own components: hero amount, money, line progress, rows, keypad, year grid…                                                                                                                                  |
| [patterns.md](patterns.md)                                                        | Cross-screen behaviour: adding an expense, undo, offline, overspending, due items, pots, month close, setup…                                                                                                          |
| [screens/](screens/README.md)                                                     | Every v1 screen on Android and web: wireframes, hierarchy, states, interactions                                                                                                                                       |
| [tokens.json](tokens.json)                                                        | Canonical token values (W3C design tokens format)                                                                                                                                                                     |
| [Design system page](https://claude.ai/artifact/XR18s1gsEdNVsJTwsG9UpY) (private) | The visual reference: tokens rendered, live previews of the key components and the Home screen, light and dark                                                                                                        |

## Read in this order

- **Building a screen:** its file in [screens/](screens/README.md), then the components it links, then [patterns.md](patterns.md) for behaviour.
- **Building a component:** its section in [components/](components/), then [02-color.md](02-color.md), [03-typography.md](03-typography.md) and [06-motion-haptics.md](06-motion-haptics.md) for its tokens.
- **Writing any UI text:** [09-content.md](09-content.md) first.
- **Writing an example (figures, names, dates):** use the one example world in [components/pocket-components.md#example-data](components/pocket-components.md#example-data) (Thursday 10 December 2026, _Reste à dépenser_ 785,65 €). Every file uses it, so figures can be checked against each other.
- **Making a design decision that isn't covered:** [01-direction.md](01-direction.md), then add the decision to the right file and to the decisions log.

## Quick reference

|                                   | Light     | Dark      |
| --------------------------------- | --------- | --------- |
| Page (`surface`)                  | `#FAF9F9` | `#121414` |
| Ink text (`onSurface`)            | `#1A1C1C` | `#E3E2E3` |
| Pencil text (`onSurfaceVariant`)  | `#454749` | `#C5C6C9` |
| Encre (`primary`)                 | `#3A47E7` | `#BEC2FF` |
| Highlighter (`tertiaryContainer`) | `#FFE255` | `#534600` |
| Hairline (`outlineVariant`)       | `#C5C6C9` | `#454749` |

- Type: Google Sans Flex. Words crisp (`ROND 0`), amounts soft (`ROND 60`), hero round and wide (`ROND 100`, `wdth 110`), planned amounts slanted (`slnt −10`). Tabular figures on every amount.
- Grid: 4dp. Phone margin 16dp, web 24 to 32px. Touch targets 48dp.
- Corners: Material 3 scale, from 4 (tooltips) to full (buttons at rest); pots use the pocket shape.
- Motion: Material 3 Expressive springs; standard (no overshoot) for numbers and bars, except the digit wheels (hero roll, digits typed on Add). Movement answers what you do; changes you didn’t cause cross-fade in place.
- Icons: Material Symbols Rounded, weight 400 (500 in navigation), fill on selection.

## Principles (short)

1. Pages, not cards.
2. One number first.
3. Planned is pencil, real is ink.
4. Color means something: blue acts, yellow points, groups identify, nothing judges.
5. Overspending is information, not an alarm.
6. Native first: Material 3 components, themed.
7. Quiet until touched.
8. French, properly.

## Status

Version 1, December 2026: complete for the v1 scope in [../spec/04-v1-scope.md](../spec/04-v1-scope.md). Brand assets are built (icons, splash, favicons, fonts, wordmark: [07-iconography.md](07-iconography.md#asset-files), `pnpm brand`); screens are not implemented yet.

Changing the system: edit the relevant file and, for anything in the decisions log, say why in the commit. Token changes go through [tokens.json](tokens.json) and the regeneration inputs in [02-color.md](02-color.md#regenerating), never a one-off hex in a component.
