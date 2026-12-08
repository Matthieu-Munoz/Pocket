# 11. Platforms

How the system maps onto the two apps. This is guidance for the builder, not an implementation: no code lives here, only which platform feature carries which part of the design. Check current Expo and Next.js docs before building (see `apps/mobile/AGENTS.md` and `apps/web/AGENTS.md`).

## One source of tokens

[tokens.json](tokens.json) is the single source for colors, type, spacing, corners, elevation and motion. When the design system is implemented, a small build step should generate from it:

- a TypeScript theme module in `packages/shared` (or a new `packages/ui-tokens`) used by the mobile app: the M3 role maps for light, dark and high contrast, Pocket tokens, group colors, type styles, spacing;
- a CSS file of custom properties for the web, wired into Tailwind 4's `@theme`.

Hand-copying values into either app is how the two drift apart. If the generation step doesn't exist yet when the first screen is built, create it first.

### Naming across platforms

| Token             | tokens.json                       | Mobile theme (TS)             | Web CSS variable                                                          | Tailwind utility             |
| ----------------- | --------------------------------- | ----------------------------- | ------------------------------------------------------------------------- | ---------------------------- |
| Role              | `color.role.primary`              | `colors.primary`              | `--color-primary`                                                         | `bg-primary`, `text-primary` |
| On-role           | `color.role.onPrimary`            | `colors.onPrimary`            | `--color-on-primary`                                                      | `text-on-primary`            |
| Surface container | `color.role.surfaceContainerHigh` | `colors.surfaceContainerHigh` | `--color-surface-container-high`                                          | `bg-surface-container-high`  |
| Pocket token      | `color.pocket.pencil`             | `pocket.pencil`               | `--color-pencil`                                                          | `text-pencil`                |
| Group             | `color.group.menthe.light.accent` | `groups.menthe.accent`        | `--color-group-menthe-accent`                                             | `bg-group-menthe-accent`     |
| Space             | `space.4`                         | `space[4]`                    | `--spacing-4` (Tailwind's own 4px scale already matches: `p-4` = 16px)    | `p-4`, `gap-2`               |
| Corner            | `corner.medium`                   | `corner.medium`               | `--radius-medium`                                                         | `rounded-medium`             |
| Fixed size        | `size.button`                     | `size.button`                 | `--spacing-button` (Tailwind 4 makes sizing utilities from `--spacing-*`) | `h-button`, `size-avatar`    |
| Type role         | `typography.bodyLarge`            | `type.bodyLarge`              | `--text-body-large` (+ line height)                                       | `text-body-large`            |

Tailwind's default spacing scale (multiples of 4px) is the same as Pocket's, so web spacing uses Tailwind's numbers directly. Colors, radii and type are replaced with Pocket's: Tailwind's default palette (`blue-500`, `gray-200`…) is not used anywhere.

## Android (Expo SDK 58)

### Theming native components

- Wrap Compose content in Expo UI's `Host` with `colorOverrides` set to the **full** Pocket role map for the current scheme (light, dark, or high contrast). Pass every role, so nothing falls back to Material You wallpaper colors or the M3 baseline purple.
- Do **not** pass `seedColor`: Pocket's scheme uses custom palettes (near-neutral surfaces, graphite secondary) that a single seed can't reproduce.
- Follow the system theme (`userInterfaceStyle: "automatic"` is already set in `app.json`). Choose the high-contrast map when the system contrast level is high.
- React Native views (the hero, the keypad, custom rows) read the same theme object, so a native `Button` and a custom row use identical colors.

### What renders natively vs in React Native

| Rendered with Expo UI (Jetpack Compose)                                                                                                                                                                                                                                    | Rendered in React Native (Pocket components)                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buttons, icon buttons, FAB, segmented buttons, chips, text fields, switches, checkboxes, radios, sliders, date and time pickers, menus, dropdowns, modal bottom sheets, dialogs, snackbars, top app bars, search bar, loading indicator, pull to refresh, tooltips, badges | Hero amount, money text, line progress, line and transaction rows, keypad, amount entry, pot tiles, charts and the year grid (web), month switcher, setup progress, empty states |

Rule of thumb: if it's in [components/system-components.md](components/system-components.md), it's native; if it's in [components/pocket-components.md](components/pocket-components.md), it's React Native (possibly hosting native children, like a native `Switch` inside a custom row). Long lists use React Native's virtualized lists with Pocket rows; Compose `LazyColumn` is used only for lists made entirely of native list items, if ever.

### Navigation

- **expo-router** for all routes (`apps/mobile/AGENTS.md`).
- Bottom navigation: expo-router's **native tabs** (platform Material navigation bar) with the four destinations; fall back to Expo UI's `NavigationBar` only if native tabs can't take Pocket's theme colors.
- Stacks: native stack, Android default transitions, **predictive back on**: set `predictiveBackGestureEnabled: true` in `app.json` once screens handle back properly.
- The Add screen is a modal route presented full screen, opened from the FAB (container transform where the navigator supports it, otherwise the default modal transition).

### System integration

| Feature                  | Platform piece                                                                                    | Design spec                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Edge-to-edge             | Default on Android 15+; safe-area insets via `react-native-safe-area-context`                     | [04-layout.md](04-layout.md#android-compact-window)                   |
| Status bar               | Icons dark on light pages, light on dark; transparent                                             |                                                                       |
| Navigation bar (system)  | Transparent, gesture navigation assumed; 3-button nav gets a translucent `surfaceContainer` scrim |                                                                       |
| Splash screen            | `expo-splash-screen` config plugin                                                                | [07-iconography.md](07-iconography.md#splash-screen)                  |
| Adaptive and themed icon | `app.json` `android.adaptiveIcon` (foreground, background, monochrome)                            | [07-iconography.md](07-iconography.md#app-icon)                       |
| Quick-add shortcut       | Static launcher shortcut (config plugin) deep-linking to the Add route (`pocket://add`)           | [09-content.md](09-content.md#quick-add-shortcut-launcher-long-press) |
| Local notifications      | `expo-notifications` with two channels (_Rappels_, _Clôture du mois_), monochrome small icon      | [09-content.md](09-content.md#notifications-android-local)            |
| Haptics                  | `expo-haptics` Android semantic haptics                                                           | [06-motion-haptics.md](06-motion-haptics.md#haptics-android)          |
| Fonts                    | `expo-font`, static instances of Google Sans Flex                                                 | [03-typography.md](03-typography.md#font-files)                       |
| Icons                    | `expo-symbols` (Material Symbols on Android) or Expo UI `Icon`                                    | [07-iconography.md](07-iconography.md)                                |
| Locale                   | French formatting via `Intl` (Hermes supports `Intl.NumberFormat` and `DateTimeFormat`)           | [03-typography.md](03-typography.md#money)                            |

Icon, splash and fonts are set in `app.json` from the files in [07-iconography.md](07-iconography.md#asset-files). The Android app has no iOS-specific icon: iOS, if ever built, uses `icon.png`.

## Web (Next.js 16, Tailwind 4)

### Theme

- CSS custom properties for every role, defined for light on `:root`, for dark under `@media (prefers-color-scheme: dark)`, and for high contrast under `@media (prefers-contrast: more)`. No manual theme toggle in v1 (spec: theme follows the device).
- `color-scheme: light dark` on `:root` so native form controls and scrollbars match.
- Body background `surface`, text `onSurface`, font Google Sans Flex variable (loaded with `next/font/google` if the family is available there, otherwise the Google Fonts CSS API with `display=swap`).

### Components

The web has no component library. Each component in [components/system-components.md](components/system-components.md) is built once as a React component that reproduces the Material anatomy with Pocket's tokens. Prefer native HTML where it carries behaviour and accessibility for free:

| Need                                       | Native element                                                                                            |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Dialogs, the Add dialog, confirmations     | `<dialog>` with `showModal()`                                                                             |
| Menus anchored to a button                 | Popover API (`popover`) with CSS anchor positioning where supported                                       |
| Switch                                     | `<input type="checkbox" role="switch">`                                                                   |
| Date input                                 | Pocket date picker on web (Monday-first, French), with a plain text input fallback accepting `dd/mm/yyyy` |
| Tables (year grid, activity at wide sizes) | `<table>`                                                                                                 |
| Disclosure (expand a group)                | `<details>`/`<summary>` or a button with `aria-expanded`                                                  |

### Layout

Breakpoints are Material's window size classes ([04-layout.md](04-layout.md#web-adaptive)): `compact` < 600, `medium` 600, `expanded` 840, `large` 1200, `extraLarge` 1600, set as Tailwind's breakpoints so `expanded:` means the same thing everywhere.

### Not on web

- Offline logging (spec: web is online-only; show the offline banner and disable saving).
- Local notifications.
- Haptics.
- The launcher shortcut.

## Keeping both apps in step

- A component spec change updates both platforms in the same change, or says in the spec which platform is behind.
- Screenshots of each screen on Android (light, dark) and web (expanded, compact) are the review material for design changes.
- If a native Expo UI component can't be themed to match the spec, note the gap in the component's section rather than silently building a custom one.
