# 4. Layout and spacing

How space is measured, how screens adapt from a phone to a wide browser, and the fixed sizes every screen respects.

## Units

- Android: `dp` for space and size, `sp` for type.
- Web: `px` in specs, `rem` in CSS (1rem = 16px). 1dp in this document = 1px on web.
- Everything snaps to a **4dp grid**. Icons and type can sit on 2dp half-steps for optical alignment; containers cannot.

## Spacing scale

| Token        | Value | Typical use                                                                |
| ------------ | ----- | -------------------------------------------------------------------------- |
| `space.0`    | 0     |                                                                            |
| `space.half` | 2     | Icon-to-badge offset, hairline insets                                      |
| `space.1`    | 4     | Between an amount and its unit label, chip icon gap                        |
| `space.2`    | 8     | Between related items in a row, section title to its content               |
| `space.3`    | 12    | Between chips, between label and field, list row vertical padding          |
| `space.4`    | 16    | Page margin on phones, list row horizontal padding, card padding           |
| `space.5`    | 20    | Hero block internal spacing                                                |
| `space.6`    | 24    | Page margin on tablet and web, dialog padding, between form groups         |
| `space.8`    | 32    | Between page sections                                                      |
| `space.10`   | 40    | Above the hero, between major blocks on web                                |
| `space.12`   | 48    | Top of empty states, bottom padding above the FAB                          |
| `space.16`   | 64    | Web page top margin                                                        |
| `space.20`   | 80    | Scroll padding at the bottom of lists so the FAB never covers the last row |

Rules:

- Space inside a group is smaller than space between groups. A section title sits `space.2` above its content and `space.8` below the previous section.
- Use whitespace before reaching for a divider. A divider appears only between items of the same kind in a long list (transactions within a day do _not_ get dividers; days are separated by their header).

## Fixed sizes

| Thing                                  | Size                                                                                                                                     | Source                                      |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Minimum touch target                   | 48 × 48dp (web: 40 × 40px for mouse-first controls, 48px on touch). One exception: web sidebar items are 32px for density, 48px on touch | Material 3, WCAG 2.5.8                      |
| One-line list row                      | min 56dp                                                                                                                                 | M3 list                                     |
| Two-line list row                      | min 72dp                                                                                                                                 | M3 list                                     |
| Three-line list row                    | min 88dp                                                                                                                                 | M3 list                                     |
| Web table row                          | 40px, including the year grid (its cells stack real over planned)                                                                        |                                             |
| Small top app bar                      | 64dp                                                                                                                                     | M3                                          |
| Medium flexible top app bar (expanded) | 112dp, collapses to 64dp                                                                                                                 | M3 Expressive                               |
| Navigation bar                         | 64dp + bottom inset                                                                                                                      | M3 Expressive (short bar, icon above label) |
| Navigation rail (collapsed)            | 96dp wide                                                                                                                                | M3 Expressive                               |
| Web sidebar                            | 248px, collapsible to 0                                                                                                                  | Pocket (Notion-like)                        |
| FAB                                    | 56dp; extended FAB 56dp tall                                                                                                             | M3                                          |
| Icon                                   | 24dp (default), 20dp (dense rows, chips), 18dp (inline with text), 40dp (avatars contain a 24dp icon)                                    | Material Symbols                            |
| Group / pot avatar                     | 40dp                                                                                                                                     | Pocket                                      |
| Keypad key                             | min 64dp tall (72dp on windows ≥ 800dp tall), width a quarter of the keypad (4 columns)                                                  | Pocket                                      |
| Progress bar (line progress)           | 6dp tall, full corner                                                                                                                    | Pocket                                      |
| Hero highlight                         | see [components/pocket-components.md](components/pocket-components.md#hero-amount)                                                       |                                             |

## Android (compact window)

Pocket on Android is portrait only (`app.json`), one compact layout.

```
┌──────────────────────────────┐ ← status bar (drawn behind, edge-to-edge)
│ Top app bar 64dp             │
│                              │
│ ←16→ content          ←16→   │  page margin space.4
│                              │
│                              │
│                     ┌──────┐ │
│                     │ FAB  │ │  16dp from the right edge,
│                     └──────┘ │  16dp above the navigation bar
├──────────────────────────────┤
│  Nav bar 64dp, 4 items       │
└──────────────────────────────┘ ← gesture/nav bar inset (drawn behind)
```

- **Edge-to-edge** (mandatory from Android 15): the app draws behind the status bar and the navigation bar; content is padded by the system insets. Top app bars extend their color behind the status bar. Lists scroll under the navigation bar and end with `space.20` padding.
- **Keyboard**: the Add screen uses Pocket's keypad, so the system keyboard only appears for description and tag fields. Forms resize with the IME inset (`imePadding`) so the focused field and the primary button stay visible.
- **One column**. Nothing sits side by side except a label and its amount, or two short figures (_par jour_ | _cette semaine_).
- **Bottom-heavy actions**: primary actions on Android sit within thumb reach: the FAB, sheet buttons at the bottom of the sheet, the keypad's save button bottom right.

## Web (adaptive)

Material 3 window size classes, applied to the browser width.

| Class       | Width        | Navigation                                                              | Layout                                                       |
| ----------- | ------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| Compact     | < 600        | Navigation bar at the bottom, FAB                                       | Same as Android                                              |
| Medium      | 600 to 839   | Navigation rail (collapsed, 96px) with the Add button as the rail's FAB | One column, max width 640px, centered in the remaining space |
| Expanded    | 840 to 1199  | Sidebar (248px)                                                         | List-detail where useful (see below)                         |
| Large       | 1200 to 1599 | Sidebar                                                                 | Same, with a wider detail pane                               |
| Extra-large | ≥ 1600       | Sidebar                                                                 | Content stops growing: max 1440px, centered                  |

### Page widths

Pocket's web content is a page, not a full-bleed dashboard.

| Page type    | Max content width                                     | Used by                                                                       |
| ------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Reading page | 720px                                                 | Home (single column at medium), Settings, Setup, Month close, Weekly check-in |
| List-detail  | list 400 to 480px + detail fills the rest (min 400px) | Activity, Plan, Accounts                                                      |
| Wide         | 1440px                                                | Year grid, Reports, Ahead (coming months)                                     |

Page padding: 24px on medium, 32px on expanded and up. Page top margin: 40px (expanded) above the page title.

### Home on expanded web

```
┌────────┬───────────────────────────────────────────────────────────┐
│Sidebar │  Décembre (5 déc. au 4 janv.)                              │
│248px   │                                                           │
│        │  ┌───────── main 1fr (max 640) ────────┐ ┌─ side 360 ───┐ │
│        │  │ Reste à dépenser                     │ │ À venir      │ │
│        │  │ 1 234,56 €  (hero)                   │ │ Loyer  5 janv│ │
│        │  │ 41 € par jour   120 € cette semaine │ │ …            │ │
│        │  │                                      │ │              │ │
│        │  │ Dépenses courantes                   │ │ Hors plan    │ │
│        │  │ Courses ▓▓▓▓▓▓░░░ 92 € sur 140 €    │ │ 3 dépenses   │ │
│        │  │ …                                    │ │              │ │
│        │  └──────────────────────────────────────┘ └──────────────┘ │
└────────┴───────────────────────────────────────────────────────────┘
```

Two panes, 32px gap. Below 1100px the side pane moves under the main one.

### List-detail on web

Activity, Plan and Accounts use M3's list-detail pattern:

- Expanded and up: list on the left (400 to 480px), detail on the right. Selecting a row opens it in the detail pane and highlights the row with `secondaryContainer`. The URL reflects the selection so it can be reloaded.
- Medium and compact: the detail replaces the list (full page), with a back button.

### Sidebar (expanded web)

Notion-like: quiet, `surfaceContainerLow` background, no border, items 32px tall, 8px corner, icon 20px + `labelLarge`.

```
Pocket                      ← wordmark, 20px
[ + Ajouter ]               ← filled tonal button, full width

Accueil
Activité
Plan
À venir
Comptes
Rapports
Abonnements

(push to bottom)
Réglages
Statut de synchro           ← only when offline or failing
```

Selected item: `secondaryContainer` background, filled icon. Hover: 8% state layer.

## Alignment

- Text is left aligned; amounts are right aligned and line up on the decimal comma (tabular figures make this automatic when they share a right edge).
- The hero block is centered on Android and left aligned on web (it sits at the top-left of a page, like a Notion page title).
- Icons in rows align to the first line of text, not to the row's vertical center, when the row has more than two lines.
- In forms, labels sit above fields (Material filled/outlined fields have their own floating label). No side-by-side label columns, except on web settings where a two-column form is acceptable at expanded width.

## Layers

| Layer      | Elements                                                                          | Elevation (M3 level)                                                |
| ---------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Page       | content                                                                           | 0                                                                   |
| Pinned     | top app bar when scrolled, sticky day headers, year grid sticky column and header | 0, with `surfaceContainer` color when scrolled (M3 scroll behavior) |
| Navigation | nav bar, rail, sidebar                                                            | 0 (color only)                                                      |
| Floating   | FAB, floating toolbar                                                             | 3                                                                   |
| Overlays   | menus, tooltips                                                                   | 2                                                                   |
| Sheets     | bottom sheets (modal)                                                             | 1, with scrim                                                       |
| Dialogs    | dialogs                                                                           | 3, with scrim                                                       |
| Messages   | snackbars                                                                         | 3, above the FAB (the FAB moves up when a snackbar shows)           |

Scrim: `scrim` at 32% opacity.

## Density

- Android uses Material's default density. No compact mode.
- Web tables (year grid, activity at expanded width) use 40px rows and `bodyMedium`; year grid cells use `amount.small`, real over planned.
- Never shrink touch targets for density; shrink padding.
