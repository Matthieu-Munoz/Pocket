# 11. Platforms

[Motion rules and exceptions](06-motion-haptics.md) · [Interaction catalogue](motion/coverage.md)

How the system maps onto the two apps. This is guidance for the builder, not an implementation: no code lives here, only which platform feature carries which part of the design. Check current Expo and Next.js docs before building (see `apps/mobile/AGENTS.md` and `apps/web/AGENTS.md`).

## One source of tokens

[tokens.json](tokens.json) is the single source for colors, type, spacing, corners, elevation and motion. `pnpm tokens` regenerates its color sections from the palette inputs ([02-color.md](02-color.md#regenerating)), then builds `@pocket/tokens` (`packages/tokens`) from it:

- `src/theme.ts`, used by the mobile app: the M3 role maps for the four schemes, the Pocket layer, group colors, type styles, spacing, corners, sizes, motion;
- `css/tokens.css`, custom properties for the web, wired into Tailwind 4's `@theme`.

Hand-copying values into either app is how the two drift apart: a component never holds a hex value. A missing token goes into `tokens.json` first.

### Naming across platforms

The mobile column names the paths a component writes on the theme from `useTheme()`. `@pocket/tokens` itself exports per-scheme maps (`colors[scheme]`, `pocket[scheme]`, `groups[name][scheme]`), which the theme resolves for the current scheme.

| Token             | tokens.json                       | Mobile theme (TS)             | Web CSS variable                                                          | Tailwind utility             |
| ----------------- | --------------------------------- | ----------------------------- | ------------------------------------------------------------------------- | ---------------------------- |
| Role              | `color.role.primary`              | `colors.primary`              | `--color-primary`                                                         | `bg-primary`, `text-primary` |
| On-role           | `color.role.onPrimary`            | `colors.onPrimary`            | `--color-on-primary`                                                      | `text-on-primary`            |
| Surface container | `color.role.surfaceContainerHigh` | `colors.surfaceContainerHigh` | `--color-surface-container-high`                                          | `bg-surface-container-high`  |
| Pocket token      | `color.pocket.pencil`             | `pocket.pencil`               | `--color-pencil`                                                          | `text-pencil`                |
| Pocket layer      | `color.pocket.fieldBorder`        | `pocket.fieldBorder`          | `--color-field-border`                                                    | `border-field-border`        |
| Group             | `color.group.menthe.light.fill`   | `group("menthe").fill`        | `--color-group-menthe-fill`                                               | `bg-group-menthe-fill`       |
| Space             | `space.4`                         | `space[4]`                    | `--spacing-4` (Tailwind's own 4px scale already matches: `p-4` = 16px)    | `p-4`, `gap-2`               |
| Corner            | `corner.medium`                   | `corner.medium`               | `--radius-medium`                                                         | `rounded-medium`             |
| Fixed size        | `size.button`                     | `size.button`                 | `--spacing-button` (Tailwind 4 makes sizing utilities from `--spacing-*`) | `h-button`, `size-avatar`    |
| Press depth       | `size.pressDepth`                 | `size.pressDepth`             | `--spacing-press-depth`                                                   | `translate-y-press-depth`    |
| Type role         | `typography.bodyLarge`            | `type.bodyLarge`              | `--text-body-large` (+ line height)                                       | `text-body-large`            |

Tailwind's default spacing scale (multiples of 4px) is the same as Pocket's, so web spacing uses Tailwind's numbers directly. Colors, radii and type are replaced with Pocket's: Tailwind's default palette (`blue-500`, `gray-200`…) is not used anywhere.

## Android (Expo SDK 58)

### Theming native components

- Wrap Compose content (the native containers) in Expo UI's `Host` with `colorOverrides` set to the **full** Pocket role map for the current scheme (light, dark, or high contrast). Pass every role, so nothing falls back to Material You wallpaper colors or the M3 baseline purple.
- Do **not** pass `seedColor`: Pocket's scheme uses custom palettes (near-neutral surfaces, graphite secondary) that a single seed can't reproduce.
- Follow the system theme (`userInterfaceStyle: "automatic"` is already set in `app.json`). Choose the high-contrast map when the system contrast level is high.
- Pocket's controls and components (React Native) read the same theme object, so a native dialog and the Pocket button inside the screen behind it use identical colors.

### What renders natively vs in React Native

Principle 6 ([01-direction.md](01-direction.md#visual-principles), D28): everything you type into or press is Pocket's own control, on both platforms; containers and system UI stay native.

| Native (Expo UI, Jetpack Compose), themed                                                                                                                                                                                             | Pocket (React Native on Android, React + Tailwind on web), from `ui/system` and Pocket components                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dialogs, modal bottom sheets (the month list sheet too), menus and dropdown lists, date and time pickers, snackbars, the small top app bar of detail, flow and form screens, the loading indicator, pull to refresh, tooltips, badges | **Controls** ([components/pocket-controls.md](components/pocket-controls.md)): the press base, buttons (primary, secondary, tonal, text), icon buttons, the Add button, text field, amount field, select trigger, date field trigger, search field, notes, chips, segmented buttons, checkbox, radio, switch, the keypad. **Components** ([components/pocket-components.md](components/pocket-components.md)): hero amount, money text, line progress, rows, amount entry, pot tiles, avatars, charts and the year grid (web), month switcher, setup progress, empty states. **Bars** (D38): the top-level header, the [navigation dock](components/system-components.md#navigation-dock), the back-to-now accessory and the scroll-edge fade |

Rule of thumb: if it's in [components/system-components.md](components/system-components.md), it's native, except the top-level header and the navigation dock, which that file documents and Pocket draws (D38); if it's in [pocket-controls.md](components/pocket-controls.md) or [pocket-components.md](components/pocket-components.md), it's Pocket's. A select or date field is a Pocket trigger that opens a native container (Expo UI's dropdown menu, the Compose date picker). Inside a container: a native dialog's actions are its own text buttons, never a Pocket button; a form sheet's content is React Native, so it uses Pocket fields and ends with one full-width Pocket primary button (D31). Long lists use React Native's virtualized lists with Pocket rows.

Where a native container can't take a needed override (a themed date picker), the gap is reported with the closest themed fallback, and the container is not rebuilt ([Keeping both apps in step](#keeping-both-apps-in-step)).

### Shared visual logic (`@pocket/shared` ui)

The decisions that make a control look one way are pure functions, shared by both apps so Android and web can't drift. They return token names, never colors; each app maps them to its theme.

| Helper                                                     | Returns                                                                                                                                                                                                      | Used by                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `pocketPath({ width, height, topRadius, depth })`          | The pocket shape as an SVG path (flat top with `topRadius` corners, straight sides, an elliptical bottom of radii `width / 2` and `depth`)                                                                   | Hero card, pot tiles and avatars, the Add button, empty states ([05-shape-elevation.md](05-shape-elevation.md#drawing-it)) |
| `fieldLook({ focused, hovered?, error, disabled })`        | `FieldLook`: `border` (`fieldBorder`, `onSurfaceVariant`, `primary`, `error`, `none`), `borderWidth` (0, 1.5, 2), `halo` (`focusHalo`, `errorContainer`, none), `label` (`onSurface`, `primary`, `disabled`) | The text field family ([pocket-controls.md](components/pocket-controls.md#text-field-family))                              |
| `pressLook({ variant, pressed, disabled, reducedMotion })` | `PressLook`: `offset` (0 or 3), `base` (`pressBasePrimary`, `pressBaseSecondary`, `pressBaseKey`, none), `animate`; `PressVariant` is `primary`, `secondary`, `tonal`, `text`, `key`, `keySave`, `add`       | Buttons, the Add button, keypad keys ([pocket-controls.md](components/pocket-controls.md#press-base))                      |

Android draws pocket shapes with `react-native-svg` (installed with the rebrand: rebuild the dev build after pulling it).

### Navigation

- **expo-router** for all routes (`apps/mobile/AGENTS.md`).
- Tabs: expo-router's JS **`Tabs`** (`@react-navigation/bottom-tabs` under it) with the four destinations, `headerShown: false`, `animation: "fade"` and lazy screens. Its custom `tabBar` renders Pocket's [navigation dock](components/system-components.md#navigation-dock), the Add button, the back-to-now accessory and the scroll-edge fade, positioned absolutely, so every tab gets them. Per-tab state, Android back and TalkBack's tab semantics stay; `NativeTabs` is not used any more (D38, [bars spec](../superpowers/specs/2026-12-09-bars-design.md#android-build)).
- Pushed routes (Add, line, transaction, subscriptions, setup) stay on the root stack, above the tabs, so the dock and the Add button hide under them and Android back pops them.
- Stacks: native stack, Android default transitions, **predictive back on**: `predictiveBackGestureEnabled` is enabled in `app.json`. Check cancellation and unsaved forms on device.
- The Add screen is a modal route presented full screen, opened from the Add button beside the dock (container transform where the navigator supports it, otherwise the default modal transition).

### System integration

| Feature                  | Platform piece                                                                                                 | Design spec                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Edge-to-edge             | Default on Android 15+; safe-area insets via `react-native-safe-area-context`                                  | [04-layout.md](04-layout.md#android-compact-window)                   |
| Status bar               | Icons dark on light pages, light on dark; transparent                                                          |                                                                       |
| Navigation bar (system)  | Transparent, gesture navigation assumed; 3-button nav gets a translucent `surfaceContainer` scrim              |                                                                       |
| Splash screen            | `expo-splash-screen` config plugin                                                                             | [07-iconography.md](07-iconography.md#splash-screen)                  |
| Adaptive and themed icon | `app.json` `android.adaptiveIcon` (foreground, background, monochrome)                                         | [07-iconography.md](07-iconography.md#app-icon)                       |
| Quick-add shortcut       | Static launcher shortcuts (config plugin) deep-linking to `pocket://ajouter`, which opens the `/add` route     | [09-content.md](09-content.md#quick-add-shortcut-launcher-long-press) |
| Shared text, _Rappels_   | `plugins/incoming-intents`: a shared text and Android's notification settings become Pocket links              | [patterns.md](patterns.md#quick-add-shortcut)                         |
| Local notifications      | `expo-notifications` with two channels (_Rappels_, _Clôture du mois_), monochrome small icon                   | [09-content.md](09-content.md#notifications-android-local)            |
| Haptics                  | `expo-haptics` Android semantic haptics                                                                        | [06-motion-haptics.md](06-motion-haptics.md#haptics-android)          |
| Fonts                    | `expo-font`, static instances of Google Sans Flex                                                              | [03-typography.md](03-typography.md#font-files)                       |
| Icons                    | `expo-symbols` (Material Symbols on Android) or Expo UI `Icon`                                                 | [07-iconography.md](07-iconography.md)                                |
| Locale                   | French formatting from `@pocket/shared` (`format/`), not `Intl`: ICU differs between Node, browsers and Hermes | [03-typography.md](03-typography.md#money)                            |

Icon, splash and fonts are set in `app.json` from the files in [07-iconography.md](07-iconography.md#asset-files). The Android app has no iOS-specific icon: iOS, if ever built, uses `icon.png`.

### Data on the phone (local-first)

The phone holds the whole budget ([design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md), [patterns § Offline and sync](patterns.md#offline-and-sync)). What each piece is, for whoever touches a screen:

| Piece                     | Platform piece                                                                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The store                 | `expo-sqlite`, one encrypted record per row, through `@/data/local-store` (`useLocalPhase`, `useBundle`, `useRelaySync`); every screen reads it, and `useBundle` rebuilds when the store's state changes, never on a sync status alone |
| Encryption                | AES-256-GCM, HKDF and X25519 through `react-native-quick-crypto`, behind the shared `CryptoProvider` (the same code and test vectors as the web)                                                                                       |
| The key                   | `expo-secure-store` (the Android Keystore), without user authentication, so the quick-add shortcut and a new fingerprint never lose it; `android.allowBackup: false`                                                                   |
| Sync                      | The runner on the relay, triggered after a write, on reconnect, at foreground and on pull to refresh                                                                                                                                   |
| Scanning a QR code        | `expo-camera` (the CAMERA permission is asked when _Scanner_ opens)                                                                                                                                                                    |
| Printing the recovery kit | The local module `modules/pocket-print` (A4: Expo has no API that sets the paper)                                                                                                                                                      |
| The app lock              | `expo-local-authentication` (fingerprint or the screen lock), `FLAG_SECURE` while locked                                                                                                                                               |
| The backup file           | The system folder picker (Storage Access Framework), as the export                                                                                                                                                                     |
| Dev pages                 | Loaded through `src/dev/pages.ts` behind build-time guards; `scripts/verify.sh` fails if their markers reach the release bundle                                                                                                        |

## Web (Next.js 16, Tailwind 4)

### Theme

- CSS custom properties for every role, defined for light on `:root`, for dark under `@media (prefers-color-scheme: dark)`, and for high contrast under `@media (prefers-contrast: more)`. No manual theme toggle in v1 (spec: theme follows the device).
- `color-scheme: light dark` on `:root` so native form controls and scrollbars match.
- Body background `surface` (the tinted page), text `onSurface`, font Google Sans Flex variable (loaded with `next/font/google` if the family is available there, otherwise the Google Fonts CSS API with `display=swap`).

### Components

The web has no component library. Each control in [components/pocket-controls.md](components/pocket-controls.md) is built once in `apps/web/src/ui/system` from the same shared helpers as Android, and each container in [components/system-components.md](components/system-components.md) reproduces the Material anatomy with Pocket's tokens. Prefer native HTML where it carries behaviour and accessibility for free:

| Need                                                 | Native element                                                                                                                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dialogs, the Add dialog, confirmations               | `<dialog>` with `showModal()`                                                                                                                                                                                             |
| Menus anchored to a button                           | Popover API (`popover`) with CSS anchor positioning where supported                                                                                                                                                       |
| Switch                                               | `<input type="checkbox" role="switch">`                                                                                                                                                                                   |
| Date input                                           | `<input type="date">` (with `max`) inside the Pocket field anatomy (`DateField`); the browser's own picker is the native container                                                                                        |
| Tables (year grid, activity at wide sizes)           | `<table>`                                                                                                                                                                                                                 |
| Disclosure (expand a group)                          | `<details>`/`<summary>` or a button with `aria-expanded`                                                                                                                                                                  |
| Navigation (the compact dock, the rail, the sidebar) | `<nav aria-label="Navigation principale">` with links, the current one `aria-current="page"`. At compact the header is `position: sticky`, and the dock, the Add button, the accessory and the fade are `position: fixed` |

### Layout

Breakpoints are Material's window size classes ([04-layout.md](04-layout.md#web-adaptive)): `compact` < 600, `medium` 600, `expanded` 840, `large` 1200, `extraLarge` 1600, set as Tailwind's breakpoints so `expanded:` means the same thing everywhere.

### Data in the browser (local-first)

The browser holds the whole budget too, and works offline as the phone does ([patterns § The web](patterns.md#the-web)):

| Piece         | Platform piece                                                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The store     | IndexedDB (`apps/web/src/local`), one encrypted record per row; the root layout hosts the tab's only store (`LocalStoreHost`), and every page, the Add dialog and `/setup` read it through `useStore` and `useBundle` |
| One tab leads | A Web Lock elects the tab that opens the store and syncs; the others reach it through a `BroadcastChannel`. Keys cross tabs only as non-extractable `CryptoKey`s, never bytes                                         |
| Encryption    | `crypto.subtle` (AES-256-GCM, HKDF, X25519), the shared `CryptoProvider`                                                                                                                                              |
| The key       | _Se souvenir de ce navigateur_ (the default): sealed by a non-extractable key this browser generated, kept in IndexedDB. Otherwise in the tab's memory only                                                           |
| Sync          | The leader's runner on the relay, after a write, when the connection returns and when the tab comes back to the front                                                                                                 |
| The QR code   | Drawn as SVG from `uqr`; the browser never scans                                                                                                                                                                      |
| Pages for ids | Only the browser knows the budget's ids, so an id or month it doesn't hold renders the not-found page with HTTP 200 (a month before the first is a real 404)                                                          |

### Not on web

- Cloud Sync off: the web needs Cloud Sync and shows the data-home screen instead of figures ([sync.md](screens/sync.md#the-data-home-screen)).
- The backup file and the app lock.
- Local notifications.
- Haptics.
- The launcher shortcut.

## Keeping both apps in step

- A component spec change updates both platforms in the same change, or says in the spec which platform is behind. A control that looks one way on Android and another on web is a defect.
- Screenshots of each screen on Android (light, dark) and web (expanded, compact) are the review material for design changes.
- If a native Expo UI container can't be themed to match the spec, note the gap in the component's section with the closest themed fallback, rather than silently building a custom one.
