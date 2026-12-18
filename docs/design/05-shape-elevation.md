# 5. Shape, borders and elevation

## Corner scale

Material 3 Expressive corner tokens, used as they are.

| Token                        | Radius | Pocket uses it for                                                                                                                                                                                                                                |
| ---------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `corner.none`                | 0      | Full-bleed bars, the year grid cells                                                                                                                                                                                                              |
| `corner.extraSmall`          | 4      | Tooltips, the text-box highlighter on small text, chart bars (top corners only)                                                                                                                                                                   |
| `corner.small`               | 8      | Chips, menu items, web table selection, snackbar, skeleton text lines                                                                                                                                                                             |
| `corner.medium`              | 12     | Text fields and the whole field family except search (select, date, amount, notes), menu containers, the pending transfer row, the month keys                                                                                                     |
| `corner.large`               | 16     | Keypad keys (squares that read as keys under a press base), the top corners of the pocket cards (hero card, pot tiles), leftover choice cards, grouped settings blocks                                                                            |
| `corner.largeIncreased`      | 20     | Unused since the rebrand (it was the pressed shape of medium buttons and the save key), reserved                                                                                                                                                  |
| `corner.extraLarge`          | 28     | Dialogs, bottom sheet top corners, the Add screen's keypad panel top corners                                                                                                                                                                      |
| `corner.extraLargeIncreased` | 32     | Unused, reserved                                                                                                                                                                                                                                  |
| `corner.extraExtraLarge`     | 48     | Unused, reserved                                                                                                                                                                                                                                  |
| `corner.full`                | 50%    | Buttons (pills, at rest and pressed), the search field, line and account avatars, progress bars, switches, badges, the navigation indicator (the dock's selected-tab pill, web sidebar items too), the navigation dock, the back-to-now accessory |

Rules:

- **Bigger things get bigger corners.** A component's corner grows with its size, never the same radius on everything.
- **Nested corners shrink**: inner radius = outer radius − padding (min 4). A 16dp tile with 12dp padding holds 4dp-corner content.
- **Buttons are pills, brand surfaces never are.** Every button is `corner.full` (or the pocket Add button); a brand surface ([02-color.md](02-color.md#brand-surfaces)) is large-cornered or pocket-shaped, so a blue area can always be told from a blue button.
- **No shape morph on press** (D29). The press-down ([Press base](#press-base)) replaces Material 3 Expressive's morph on buttons with a base and on keypad keys; buttons without a base, icon buttons, chips and segments show the pressed state layer only. Selection keeps its own change (a segment's check, a switch's thumb), which isn't a press reaction.

## The pocket shape

Pocket's signature shape: an **arch turned upside down**, flat at the top with rounded corners, straight sides, and a rounded bottom, like a pocket. Since the rebrand it is used boldly, on everything that holds money or puts money in (D27):

1. **Home's pocket**: an _Encre_ pocket (`pocket.brand`), the screen's one brand surface, holding the figure and its pages ([Pocket with pages](components/pocket-objects.md#pocket-with-pages)). Dashed for a month ahead, night blue for a past one.
2. **Pot tiles and pot avatars**: the tile is a white pocket card (`pocket.object`); the avatar is a brand pocket in the group's `fill` at every size (40dp, 32dp `size.avatarDense`, 24dp `size.avatarChip`).
3. **The Add button**: the 56dp brand pocket beside the navigation dock on Android and web compact (on all four tabs), the rail's button at web medium, the sidebar button at expanded: an _Encre_ pocket with the _Surligneur_ bar across its top, the app icon as a button ([Add button](components/pocket-controls.md#add-button)).
4. **Empty states**: a large pocket in the context's color (a group `fill`, or `pocket.brand`) with one Material Symbol inside ([Empty state](components/pocket-components.md#empty-state)).
5. **The mark**: the app icon and the splash ([07-iconography.md](07-iconography.md#app-icon)).

**Never on line or account avatars.** They stay circles, so a pocket always means a pot or money going in ([Avatars](components/pocket-components.md#avatars)).

### Drawing it

One function draws every pocket on both platforms: `pocketPath({ width, height, topRadius, depth })` in `@pocket/shared` returns an SVG path: a flat top with `topRadius` corners, straight sides, and a bottom that is an elliptical arc of horizontal radius `width / 2` and vertical radius `depth` (clamped to the room under the corners). Android draws it with `react-native-svg`, the web with inline SVG; both measure the element and draw the path behind its content.

| Proportion       | Where                                           | Values                                                                                                                                                                                                                                                                               |
| ---------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The brand pocket | Avatars, the Add button, empty states, the mark | A square with `depth = width / 2` and `topRadius ≈ 0.14 × width`: on a 100 box, `topRadius` 14.142 and `depth` 50 (the shared test's reference path)                                                                                                                                 |
| The pocket card  | Pot tiles, the wide sidebar Add button          | `topRadius` `corner.large` (16dp; 12 on the 48px sidebar button), and a shallow arc: about a quarter of the card's height (the shared test's 300 × 160 card has `depth` 40). The curve must leave room for three lines of content above it; content never sits in the arc's corners. |

Home's pocket has its own proportion: `topRadius` 18 and `depth` 42 whatever its height, so it doesn't change shape when its content does. A [filled pocket](components/pocket-objects.md#filled-pocket) is 82 × 64 with `topRadius` 10 and `depth` 30. Nothing is drawn along the arc: no line, no stitching, no border (a month ahead's dashed outline excepted).

Two more shapes belong to objects only: the **ticket** (two half-circles of 5 cut where the stub meets the body) and the **slanted end** of a level (5, bottom to top), a highlighter lifted off the paper.

## Press base

Things you press sit on a solid base and press down into it (D29). It is the only hard edge in Pocket.

- **What:** a solid shape the same size and corner as the object, offset `size.pressDepth` (3dp) straight down, so 3dp of it shows under the object at rest. No blur, no spread, no offset sideways.
- **Color:** `pocket.pressBasePrimary` under primary buttons, the keypad's save key and the Add button; `pocket.pressBaseSecondary` under secondary buttons; `pocket.pressBaseKey` under keypad keys and the month keys ([02-color.md](02-color.md#the-pocket-layer)).
- **Only under:** primary and secondary buttons, the Add button, keypad keys, and the month keys (the two chevrons of the [Month switcher](components/pocket-components.md#month-switcher), D40). Tonal and text buttons, icon buttons, chips, segments, selection controls, cards, sheets, dialogs and brand surfaces never have one.
- **Pressed:** the object moves down 3dp onto its base; the base stays put and disappears under it. Released, it springs back. Disabled: no base, flat.
- **Layout:** the base is part of the control's box (the control is its height plus 3dp), so pressing never moves anything around it.

Which variant gets which base, and where the object is in each state, is one shared function, `pressLook` in `@pocket/shared` ([components/pocket-controls.md](components/pocket-controls.md#press-base)). Motion and haptic: [06-motion-haptics.md](06-motion-haptics.md#touch-reactions).

## Expressive shapes elsewhere

- **Loading**: Material 3 Expressive's `LoadingIndicator` (morphing shapes) for waits over 300ms on Android and web. The linear wavy progress indicator is not used: Pocket's progress bars are data, and a wave would look like a value.
- No other decorative shape morphing, polygons or "cookie" shapes.

## Borders and dividers

| Element                                           | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hairline divider                                  | 1dp `outlineVariant`, full width in lists with inset matching the row's text start (72dp when rows have an avatar, 16dp otherwise)                                                                                                                                                                                                                                                                                                                                                                                                          |
| Section separation on web                         | whitespace first; a 1px `outlineVariant` rule only between major page regions                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Field (text, amount, select, date, search, notes) | 1.5dp `pocket.fieldBorder` (`size.fieldBorder`) at rest; `onSurfaceVariant` on hover (web); 2dp `primary` (`size.fieldBorderFocus`) plus a 4dp `pocket.focusHalo` ring outside (`size.focusHalo`) when focused; 2dp `error` in error; none when disabled                                                                                                                                                                                                                                                                                    |
| Secondary button                                  | 1.5dp `primary`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Unselected chips and segments                     | 1.5dp `outlineVariant`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Planned item outline (pencil)                     | 1.5dp dashed `pocket.pencilLine`, dash 4 gap 3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Selected outline (web list-detail row)            | none: selection is a `secondaryContainer` fill                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Focus ring (web)                                  | Fields: their own 2dp border and halo, no extra ring. Everything else: 2px `primary`, 2px offset outside, follows the element's corner radius; outside rings stay `primary` even around selected elements; `inversePrimary` on `inverseSurface`; inset (−2px) on full-bleed rows, sidebar items and segments, and an inset ring on a selected fill takes its content color (`onPrimaryContainer` on `primaryContainer`, `onSecondaryContainer` on `secondaryContainer`). Full rule: [10-accessibility.md](10-accessibility.md#keyboard-web) |
| Year grid                                         | 1px `outlineVariant` between month columns, no horizontal lines (rows use alternating `surfaceContainerLowest`/`surface` only when the grid is over 20 rows)                                                                                                                                                                                                                                                                                                                                                                                |

Dashed outlines mean **planned or pending** everywhere: a due bill not yet confirmed, a pending transfer, a future month's bar. Never use a dashed border for anything else (drop zones, placeholders).

## Elevation

Material 3 elevation: tonal surfaces first, shadows only for things that float above the page.

| Level | dp  | Shadow | Pocket elements                                                                                                                                                                                                                                |
| ----- | --- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | 0   | none   | Page, lists, rail, sidebar, top app bars (the top-level header too), cards, the hero card, fields, buttons, the Add button (pressable things have their press base instead of a shadow)                                                        |
| 1     | 1   | subtle | Modal bottom sheet (with scrim); the [navigation dock](components/system-components.md#navigation-dock) (plus a 1dp hairline) and the [back-to-now accessory](components/system-components.md#back-to-now-accessory), which float over content |
| 2     | 3   | soft   | Menus, dropdowns, autocomplete lists, tooltips                                                                                                                                                                                                 |
| 3     | 6   | medium | Dialogs, snackbars                                                                                                                                                                                                                             |
| 4     | 8   |        | unused (it was the pressed FAB)                                                                                                                                                                                                                |
| 5     | 12  |        | unused                                                                                                                                                                                                                                         |

Web shadows (light theme). In dark theme use the same values at half opacity; surface steps carry the elevation.

```
level1: 0 1px 2px rgb(0 0 0 / 0.06), 0 1px 3px 1px rgb(0 0 0 / 0.04)
level2: 0 1px 2px rgb(0 0 0 / 0.08), 0 2px 6px 2px rgb(0 0 0 / 0.05)
level3: 0 1px 3px rgb(0 0 0 / 0.10), 0 4px 8px 3px rgb(0 0 0 / 0.06)
level4: 0 2px 3px rgb(0 0 0 / 0.10), 0 6px 10px 4px rgb(0 0 0 / 0.06)
```

**The tray** (the locks' `.tray`: Plan's editor panes, Abonnements' stop tray) sits at the bottom of a pane on the object fill with 20dp top corners and casts its shadow upward: `elevation.tray`, `0 -8px 24px -12px` in Encre at 30 % in light (`#1A27D04D`) and black at 73 % in dark (`#000000BB`). Web `shadow-tray` (`--elevation-shadow-tray`, which follows the scheme); Android `shadow.tray[scheme]` as `boxShadow`.

Pocket's shadows are lighter than Material's web defaults to keep the page flat. Cards and objects on the page never get a shadow; if something needs separating, give it a surface step (white on the tinted page). The press base is not elevation: it is a hard 3dp edge that exists only under things you press, and never appears under a card, a sheet or a dialog.

**The floating bottom chrome** (D38, [bars spec](../superpowers/specs/2026-12-09-bars-design.md#dock)). The dock floats over the scrolling content, so it is the one object on the page with a shadow: level 1 (web `level1`), plus a 1dp hairline inside its edge, `outline` at 22 % in light and `onSurfaceVariant` at 10 % in dark. In dark the level 1 shadow is `0 1px 2px rgb(0 0 0 / 0.35)` rather than the half-opacity rule, and the dock's `surfaceContainerHigh` carries the step. The back-to-now accessory takes level 1 without a hairline. The Add button beside the dock keeps its press base and no shadow. Behind all three, the **scroll-edge fade** (`size.scrollEdgeFade`, 132dp) runs from transparent to the page colour (`surface`) at 62 %, then solid to the screen's bottom edge, with no blur and no pointer events: it keeps the dock legible over content without a heavier shadow. It is a legibility fade, not the decorative gradient wash [01-direction.md](01-direction.md#what-pocket-avoids-and-the-default-it-would-otherwise-fall-into) rules out ([Scroll-edge fade](components/system-components.md#scroll-edge-fade)).
