# 5. Shape, borders and elevation

## Corner scale

Material 3 Expressive corner tokens, used as they are.

| Token                        | Radius | Pocket uses it for                                                                                        |
| ---------------------------- | ------ | --------------------------------------------------------------------------------------------------------- |
| `corner.none`                | 0      | Full-bleed bars, the year grid cells                                                                      |
| `corner.extraSmall`          | 4      | Filled text fields (top corners), tooltips, the hero highlight's small end, chart bars (top corners only) |
| `corner.small`               | 8      | Chips, menu items, web sidebar items, web table selection, snackbar, skeleton text lines                  |
| `corner.medium`              | 12     | Pressed keypad keys and small buttons, menu containers, the pending transfer row                          |
| `corner.large`               | 16     | FAB, pot tiles (the only cards), Home banners, leftover choice cards, grouped settings blocks             |
| `corner.largeIncreased`      | 20     | Pressed state of medium buttons and the keypad's save key                                                 |
| `corner.extraLarge`          | 28     | Dialogs, bottom sheet top corners, the Add screen's keypad panel top corners                              |
| `corner.extraLargeIncreased` | 32     | Unused, reserved                                                                                          |
| `corner.extraExtraLarge`     | 48     | Unused, reserved                                                                                          |
| `corner.full`                | 50%    | Buttons at rest, keypad keys at rest, avatars, progress bars, switches, badges                            |

Rules:

- **Bigger things get bigger corners.** A component's corner grows with its size, never the same radius on everything.
- **Nested corners shrink**: inner radius = outer radius − padding (min 4). A 16dp tile with 12dp padding holds 4dp-corner content.
- **Shape morphs on press** (Material 3 Expressive): buttons and keypad keys go from `full` to `medium` (small buttons) or `largeIncreased` (medium buttons, the save key) while pressed, then spring back. Toggle buttons that are selected stay in the squarer shape. This is handled by the native components on Android; on web, animate `border-radius` with the motion tokens in [06-motion-haptics.md](06-motion-haptics.md).

## The pocket shape

Pocket's one signature shape: an **arch turned upside down**, flat at the top, rounded at the bottom, like a pocket. It's Material 3 Expressive's _Arch_ shape from the shape library, rotated 180°.

Used in exactly three places:

1. **Pot avatars** (savings pots and set-asides): the pocket shape in the pot's group color container, with the pot's icon, at every avatar size (40dp, 32dp `size.avatarDense`, 24dp `size.avatarChip` in chips). Pots are where money is kept, so they look like pockets. Lines and accounts use circles.
2. **The app icon** foreground glyph (see [07-iconography.md](07-iconography.md#app-icon)).
3. **The empty state of Home** before setup: a large outlined pocket shape (96dp, `size.pocketOutline`).

Nowhere else. It must stay rare to stay recognisable.

## Expressive shapes elsewhere

- **Loading**: Material 3 Expressive's `LoadingIndicator` (morphing shapes) for waits over 300ms on Android and web. The linear wavy progress indicator is not used: Pocket's progress bars are data, and a wave would look like a value.
- No other decorative shape morphing, polygons or "cookie" shapes.

## Borders and dividers

| Element                                | Spec                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hairline divider                       | 1dp `outlineVariant`, full width in lists with inset matching the row's text start (72dp when rows have an avatar, 16dp otherwise)                                                                                                                                                                                                                                          |
| Section separation on web              | whitespace first; a 1px `outlineVariant` rule only between major page regions                                                                                                                                                                                                                                                                                               |
| Outlined button                        | 1dp `outline` (M3 default)                                                                                                                                                                                                                                                                                                                                                  |
| Unselected chips                       | 1dp `outlineVariant` (M3 default)                                                                                                                                                                                                                                                                                                                                           |
| Planned item outline (pencil)          | 1.5dp dashed `pocket.pencilLine`, dash 4 gap 3                                                                                                                                                                                                                                                                                                                              |
| Selected outline (web list-detail row) | none: selection is a `secondaryContainer` fill                                                                                                                                                                                                                                                                                                                              |
| Focus ring (web)                       | 2px `primary`, 2px offset outside, follows the element's corner radius; outside rings stay `primary` even around selected elements; `inversePrimary` on `inverseSurface`; inset (−2px) on full-bleed rows and sidebar items, and only an inset ring on a selected container uses `onSecondaryContainer`. Full rule: [10-accessibility.md](10-accessibility.md#keyboard-web) |
| Year grid                              | 1px `outlineVariant` between month columns, no horizontal lines (rows use alternating `surfaceContainerLowest`/`surface` only when the grid is over 20 rows)                                                                                                                                                                                                                |

Dashed outlines mean **planned or pending** everywhere: a due bill not yet confirmed, a pending transfer, a future month's bar. Never use a dashed border for anything else (drop zones, placeholders).

## Elevation

Material 3 elevation: tonal surfaces first, shadows only for things that float above the page.

| Level | dp  | Shadow | Pocket elements                                                                 |
| ----- | --- | ------ | ------------------------------------------------------------------------------- |
| 0     | 0   | none   | Page, lists, nav bar, rail (and the FAB inside it), sidebar, top app bar, cards |
| 1     | 1   | subtle | Modal bottom sheet (with scrim)                                                 |
| 2     | 3   | soft   | Menus, dropdowns, autocomplete lists, tooltips                                  |
| 3     | 6   | medium | Floating FAB (compact), dialogs, snackbars, floating toolbar                    |
| 4     | 8   |        | FAB pressed                                                                     |
| 5     | 12  |        | unused                                                                          |

Web shadows (light theme). In dark theme use the same values at half opacity; surface steps carry the elevation.

```
level1: 0 1px 2px rgb(0 0 0 / 0.06), 0 1px 3px 1px rgb(0 0 0 / 0.04)
level2: 0 1px 2px rgb(0 0 0 / 0.08), 0 2px 6px 2px rgb(0 0 0 / 0.05)
level3: 0 1px 3px rgb(0 0 0 / 0.10), 0 4px 8px 3px rgb(0 0 0 / 0.06)
level4: 0 2px 3px rgb(0 0 0 / 0.10), 0 6px 10px 4px rgb(0 0 0 / 0.06)
```

Pocket's shadows are lighter than Material's web defaults to keep the Notion-like flatness. Cards on the page never get a shadow; if something needs separating, give it a surface step.
