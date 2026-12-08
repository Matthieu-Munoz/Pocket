# System components

The native containers and system UI Pocket themes, and the Material 3 components it deliberately leaves out. Since the rebrand (principle 6, [../01-direction.md](../01-direction.md#visual-principles); D28) the rule is: **everything you type into or press is a Pocket control** ([pocket-controls.md](pocket-controls.md)); **containers and system UI stay native**, themed with Pocket's roles. Pocket's own money components (hero amount, keypad, line picker, line progress, and others) are in [pocket-components.md](pocket-components.md).

How the two apps render these containers:

- **Android** renders them natively through **Expo UI (Jetpack Compose)**, `@expo/ui` 58.1. Every Compose tree sits inside a `Host` that receives Pocket's full color scheme through `colorOverrides` (light, dark, and the two high-contrast schemes from [../02-color.md](../02-color.md#material-3-color-roles)). Dynamic color is off. Containers then pick their M3 default roles from that scheme; this file only lists a role when Pocket changes the default or when the default matters. Where a container can't take a needed override (the yellow navigation indicator, a themed date picker), the gap is reported with the closest themed fallback; the container is not rebuilt ([../11-platforms.md](../11-platforms.md#what-renders-natively-vs-in-react-native)).
- **Web** has no component library. Each container is built with Tailwind from the same tokens (roles as CSS variables, `space.N`, `corner.*`, type roles, motion tokens) and the same anatomy, on native HTML where it exists (`<dialog>`, `<select>`, `<input type="date">`, popovers). Where the web differs (hover, focus ring, keyboard), the section says so.
- **Inside a container** (D31): a native dialog's actions are the `AlertDialog`'s own text buttons, never a Pocket button, and web confirmation dialogs match them. A sheet's content is React Native on Android and HTML on web, so a form sheet uses Pocket fields and ends with one full-width Pocket primary button; a menu or picker opened from a Pocket trigger (select, date field) is the native one.

Token names used below are defined in the foundations: colors in [../02-color.md](../02-color.md), type roles and amount styles in [../03-typography.md](../03-typography.md), `space.N` and fixed sizes in [../04-layout.md](../04-layout.md), `corner.*` and elevation levels in [../05-shape-elevation.md](../05-shape-elevation.md), springs and haptic constants in [../06-motion-haptics.md](../06-motion-haptics.md), icon names in [../07-iconography.md](../07-iconography.md), French strings in [../09-content.md](../09-content.md).

## Summary

| Component                                       | Android (native)                                                       | Web                                                               | Where Pocket uses it                              |
| ----------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| [Menus and selects](#menus-and-selects)         | `DropdownMenu`, opened from icon buttons and the Pocket select trigger | Popover menu; native `<select>` behind the Pocket select trigger  | Overflow actions, frequency, default account      |
| [Sliders](#sliders)                             | `Slider`                                                               | `<input type="range">`                                            | None in v1                                        |
| [Date and time pickers](#date-and-time-pickers) | `DatePickerDialog`, `DateRangePickerDialog`, `TimePickerDialog`        | The browser's picker behind `<input type="date">`; the month list | Add, transaction edit, Activity period, reminders |
| [Top app bars](#top-app-bars)                   | `TopAppBar` (small); medium flexible see builder note                  | Page title (expanded), small bar (compact)                        | Every Android screen                              |
| [Navigation bar](#navigation-bar)               | expo-router `NativeTabs` (or Expo UI `NavigationBar`)                  | Bottom bar at compact                                             | Android main navigation                           |
| [Navigation rail](#navigation-rail)             | Not used                                                               | Rail at medium width                                              | Web medium                                        |
| [Web sidebar](#web-sidebar)                     | Not used                                                               | Pocket's Notion-like sidebar                                      | Web expanded and up                               |
| [Lists](#lists)                                 | React Native virtualized lists of Pocket rows                          | `<ul>` rows with the same anatomy                                 | Activity, Accounts, Settings, pickers, upcoming   |
| [Dividers](#dividers)                           | `HorizontalDivider`                                                    | 1px rule                                                          | Long lists of the same kind                       |
| [Cards](#cards)                                 | Pocket pot tile (a pocket card, not an M3 `Card`)                      | `<a>` tile                                                        | Pot tiles                                         |
| [Bottom sheets](#bottom-sheets)                 | `ModalBottomSheet`                                                     | `<dialog>` as sheet (compact), menu or dialog (medium+)           | Pickers, one-field forms                          |
| [Dialogs](#dialogs)                             | `AlertDialog`                                                          | `<dialog>` with `showModal()`                                     | Confirmations; web Add at medium+                 |
| [Snackbars](#snackbars)                         | `SnackbarHost` + `Snackbar`                                            | Live-region toast                                                 | Undo and confirmations                            |
| [Tooltips](#tooltips)                           | `Tooltip` (plain and rich)                                             | Popover on hover and focus                                        | Icon buttons, info icons, year grid cells         |
| [Badges](#badges)                               | `BadgedBox` + `Badge`                                                  | Positioned `<span>`                                               | Pending transfers, sync queue and failures        |
| [Progress and loading](#progress-and-loading)   | `LoadingIndicator`, `ContainedLoadingIndicator`                        | Same shapes in SVG/CSS                                            | Waits over 300ms                                  |
| [Pull to refresh](#pull-to-refresh)             | `PullToRefreshBox`                                                     | Not used                                                          | Android lists                                     |

Buttons, icon buttons, the Add button (the old FAB), segmented buttons, chips, text fields, search, checkboxes, radio buttons and switches moved to [pocket-controls.md](pocket-controls.md).

## Menus and selects

### What and where

| Use                                                                                                                                                                                                                                                                         | Android                                                                                                          | Web                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overflow actions (`more_vert`): line editor (_Archiver la ligne_, _Supprimer la ligne_), transaction detail (_Supprimer_), account detail (_Corriger le solde_, _Archiver_), Activity (_Faire le point_), Comptes (_Comptes archivés_), Plan (_Rapports_, compact web only) | `DropdownMenu` anchored to the icon button                                                                       | Popover menu (`role="menu"`) anchored to the button                                                                                                       |
| Plain option list in a form: _Fréquence_, start day, group in the line editor; account fields in forms (_Compte par défaut_, transfer _De_ / _Vers_), whose items show the account avatar, name and balance                                                                 | `DropdownMenu` anchored to the Pocket select trigger ([Text field family](pocket-controls.md#text-field-family)) | Native `<select>` inside the Pocket select trigger; customizable select (`appearance: base-select`) where the browser supports it, plain native otherwise |
| Option list opened from a chip, or long: the account picker (Add's account chip, transaction edit), the line picker on Add, the month list (month switcher, _À partir de_, _Jusqu’à_, _Compte pour_, overrides, pot target)                                                 | [Bottom sheet](#bottom-sheets)                                                                                   | Compact: sheet. Medium+: popover listbox (`role="listbox"`) anchored to the chip or field                                                                 |

### Tokens

| Part                    | Value                                                                                                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container               | `surfaceContainer` (M3 default)                                                                                                                                                                                      |
| Shape                   | Container `corner.medium` (12): items have `corner.small` (8) with a `space.1` inset, so the nested-corner rule gives 12 ([../05-shape-elevation.md](../05-shape-elevation.md#corner-scale)). Android: native shape. |
| Elevation               | Level 2 (3dp); web `level2` shadow                                                                                                                                                                                   |
| Item height             | 48dp (Android and touch web), 40px on mouse-first web (`size.menuItemDense`)                                                                                                                                         |
| Item padding            | `space.3` start/end                                                                                                                                                                                                  |
| Item label              | `labelLarge` `onSurface`                                                                                                                                                                                             |
| Item icon               | 20dp leading, `onSurfaceVariant`                                                                                                                                                                                     |
| Selected item (selects) | `secondaryContainer` fill, `onSecondaryContainer` label, trailing `check`                                                                                                                                            |
| Destructive item        | _Supprimer_ label in `error`, icon `delete` in `error`, always last, separated by a `HorizontalDivider`                                                                                                              |
| Width                   | `size.menuMinWidth` (112) to `size.menuMaxWidth` (280); web select fills the field width                                                                                                                             |
| Trigger                 | The Pocket select trigger ([Text field family](pocket-controls.md#text-field-family)), trailing `expand_more`, rotates 180° when open (`spring.spatial.fast`)                                                        |

### States

Hover 8% on items (web), focus 10% (keyboard focus on items, no ring inside menus: the state layer is the focus indicator, plus `secondaryContainer` for the selected value), pressed 10% + ripple on Android. Open: expands from its anchor, height from `scale-menu-enter` (0.8) + fade, `spring.spatial.default`, items fading in `stagger-menu` apart; close: exit 150ms ([Menu](../06-motion-haptics.md#containers)). A menu hides an action that can't be used instead of disabling it. Listboxes are different: the [month list](#date-and-time-pickers) shows months that can't be chosen as disabled rows, so the timeline has no gaps.

### Accessibility

- Web menu: `aria-haspopup="menu"` + `aria-expanded` on the trigger; arrow keys move, `Enter` activates, `Escape` closes and returns focus to the trigger, type-ahead jumps by first letter.
- Web listbox: `aria-activedescendant` pattern; selection with `Enter`, the field shows the chosen value.
- Native `<select>` keeps the platform picker on touch devices, which is the right control there.
- Android: TalkBack reads "menu déroulant", items as buttons; the select trigger announces its label and current value.

### Do / don't

| Do                                                        | Don't                                            |
| --------------------------------------------------------- | ------------------------------------------------ |
| Put destructive actions last, in `error`, after a divider | Put _Supprimer_ first in an overflow menu        |
| Use a sheet when options need avatars or search           | Cram 30 lines into a dropdown                    |
| Use native `<select>` on web for plain text options       | Rebuild a select that loses touch-device pickers |

## Sliders

### What and where

**Not used in v1.** Every number in Pocket is exact money or an exact day, typed or picked; a slider would make amounts approximate ("Exact", [../01-direction.md](../01-direction.md#personality)). Rollover is on/off ([../../spec/02-concepts.md](../../spec/02-concepts.md#rollover)), and reminder times use the [time picker](#date-and-time-pickers).

If a later feature needs one (for example a what-if amount), use Expo UI `Slider` on Android and `<input type="range">` on web with: active track `primary`, inactive track `secondaryContainer`, handle `primary` (M3 Expressive bar handle, 4dp wide, 44dp tall), value label `inverseSurface` / `inverseOnSurface` in `labelLarge`, steps haptic `SEGMENT_FREQUENT_TICK`, and always an amount field beside it for the exact value. A slider is pressed and dragged, so it would be a Pocket control ([pocket-controls.md](pocket-controls.md)) built on these tokens. `RangeSlider` is not used.

## Date and time pickers

### What and where

| Use                                                                                               | Picker                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add: date of the expense                                                                          | Quick choices first, from the date chip: _Aujourd’hui_, _Hier_, _Autre date…_ in a [bottom sheet](#bottom-sheets) (Android, web compact) or a popover (web medium+); _Autre date…_ opens the date picker |
| Transaction edit (Activity)                                                                       | Date picker                                                                                                                                                                                              |
| Pot target date (Accounts & pots)                                                                 | Month list (see below)                                                                                                                                                                                   |
| Activity filter _Période_                                                                         | Date range picker                                                                                                                                                                                        |
| Month switcher title, _À partir de_, _Jusqu’à_, _Compte pour_, month override (Plan, transaction) | Month list (see below)                                                                                                                                                                                   |
| Reminder times (Settings, Android only)                                                           | Time picker                                                                                                                                                                                              |

**Month list.** M3 has no month picker, and Pocket uses one month list for every month choice: no 3 × 4 grid, no dropdown menu ([Decisions](#decisions), 10). It is a listbox, not a menu: a [bottom sheet](#bottom-sheets) on Android and web compact (titled _Choisir un mois_ when opened from the month switcher, the field's label otherwise), a popover listbox on web medium+ ([Menus and selects](#menus-and-selects)). It lists budget months newest first (_Janvier 2027_, _Décembre_, _Novembre_…, the year shown when it isn't the current one) and opens scrolled to the selected month. Each row: month name, its dates under it on every row, as in the switcher (_5 déc. → 4 janv._; left out only when months start on the 1st), the 8dp status dot (`size.statusDot`: outline open, filled closed, as in the [Month switcher](pocket-components.md#month-switcher)) and _Clôturé_ for a closed month. The current month's name carries the highlighter as a text-box fill ([../02-color.md](../02-color.md#the-highlighter-where-its-allowed)). From the month switcher, _Revenir à ce mois-ci_ sits at the top when another month is shown, pinned above the scrolling rows (it stays visible while the list opens scrolled to the selected month). Months that can't be chosen in a field (before the first budget month, closed months for plan edits) stay in the list, disabled (`onSurface` 38%, `aria-disabled`): the menu rule of hiding unusable items doesn't apply to a listbox.

### Native mapping

|            | Android                                                                                                                              | Web                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Date       | `DatePickerDialog` (variant `picker`, `showVariantToggle` on so the text input mode is available), opened from the Pocket date field | `<input type="date">` (with `max`) inside the Pocket date field: typed _jj/mm/aaaa_ in the French locale, and the browser's own calendar |
| Date range | `DateRangePickerDialog`                                                                                                              | Two Pocket date fields (start and end) in the filter's popover or sheet                                                                  |
| Time       | `TimePickerDialog`, 24-hour, input mode toggle available                                                                             | Not used: reminders are Android only ([../screens/settings.md](../screens/settings.md))                                                  |

### Configuration

- **French locale, Monday first.** The Compose picker takes month names, weekday initials and first day of week from the locale. Pocket sets the app locale to `fr-FR` so the picker shows _lundi_ first regardless of the phone's region (see [Decisions](#decisions)).
- **Date format** in the input mode and headline: _07/12/2026_ and _Lundi 7 décembre_ ([../03-typography.md](../03-typography.md#dates-and-time)).
- **Range limits:** transactions can't be dated in the future beyond today on Add (planned things live in the plan); edits allow any past date.
- **Buttons:** _Annuler_ and _OK_ (text buttons).
- **Today:** the native picker marks today with its own ring (`todayDateBorderColor`, `primary`). Pocket keeps that ring on Android and does not paint the highlighter inside a native or browser picker. The month list, which Pocket builds, marks the current month with `pocket.highlight`, as allowed in [../02-color.md](../02-color.md#the-highlighter-where-its-allowed).

### Tokens

| Part             | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container        | `surfaceContainerHigh` (M3 default), `corner.extraLarge` (28), elevation level 3; the date range picker is full-screen, on `surface`                                                                                                                                                                                                                                                                                                                                                      |
| Headline         | `headlineSmall` (Android native: `headlineLarge` in the picker header is the M3 default and stays)                                                                                                                                                                                                                                                                                                                                                                                        |
| Weekday initials | `bodySmall` `onSurface`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Day              | `bodyLarge`, 40dp cell, `corner.full`                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Selected day     | `primary` fill, `onPrimary` text                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Range            | `primaryContainer` band between the ends, days on it `onPrimaryContainer`, ends `primary` (not M3's `secondaryContainer`: in light it is the same tone as `surfaceContainerHigh`, 1.0:1, and Graphite's near-grey; `primaryContainer` keeps an _Encre_ tint in light and is a clear band in dark, like a selected chip). The band is not the only cue: the ends and the header's dates carry the range. If Expo UI can't set the band's color, report the gap and keep the native default |
| Time dial        | Container `surfaceContainerHighest`, selector `primary`, period selector not shown (24-hour)                                                                                                                                                                                                                                                                                                                                                                                              |

### States

Native on Android (disabled dates `onSurface` 38%); the browser's own on web. The Pocket date field that opens them follows [Text field family](pocket-controls.md#text-field-family).

### Accessibility

- Web: the native date input gives typed entry and the browser's accessible picker for free; typed input always works without opening the picker. The page sets `lang="fr"`, so the input shows French dates.
- Each day's name in the Android picker is the full date (_lundi 7 décembre 2026_); today adds _aujourd’hui_.
- Android: the input mode toggle gives a keyboard alternative to the grid; its labels are _Saisir la date_ / _Afficher le calendrier_ (time picker: _Saisir l’heure_ / _Afficher le cadran_). The Pocket date field's `calendar_today` is labelled _Choisir une date_.

### Do / don't

| Do                                                 | Don't                                                 |
| -------------------------------------------------- | ----------------------------------------------------- |
| Offer _Aujourd’hui_ and _Hier_ before any calendar | Open a calendar for the default case on Add           |
| Use the month list for every month-level choice    | Make people pick a day to mean a month, or use a grid |
| Keep the native today ring on Android              | Override the native picker's today color with yellow  |
| Open the native picker from the Pocket date field  | Build a calendar grid                                 |

## Top app bars

### What and where

| Screen                                                                                                       | Bar                                            | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home                                                                                                         | Small, no title text (the hero is the title)   | Title slot: the [Month switcher](pocket-components.md#month-switcher): its `chevron_left` sits in the navigation-icon slot, the month name + range start at 56dp, then `chevron_right`. Actions: the sync status icon (only when there's something to say), `settings`, and, when another month is shown, the standard icon button `today` (accessible name and tooltip _Revenir à ce mois-ci_): a text button _Ce mois-ci_ doesn't fit at 360dp (chevrons, title, `settings` and the button come to about 412dp). Web keeps the text button ([Month navigation](../patterns.md#back-to-today)). |
| Activité, Plan, Comptes                                                                                      | Medium flexible, collapsing to small on scroll | Title _Activité_ / _Plan_ / _Comptes_ (`headlineMedium` expanded, `titleLarge` collapsed), with the highlighter swipe under its first word (the first two when the first has fewer than two letters), drawn in once on arrival ([../02-color.md](../02-color.md#the-highlighter-where-its-allowed)). Actions: Activité: sync status icon, `search`, `more_vert` (_Faire le point_), with the month switcher and the filter chip row under the title. Plan (both segments): `autorenew` (_Abonnements_), `more_vert`. Comptes: `more_vert` (_Comptes archivés_).                                  |
| Detail screens (line, transaction, account, pot, Subscriptions, Settings, Les mois à venir)                  | Small                                          | `arrow_back`, title (`titleLarge`, one line, ellipsis), up to two actions (`edit`, `more_vert`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Full-screen flows (Add, Weekly check-in, Month close, Setup)                                                 | Small                                          | `close` (Add, check-in, month close) or `arrow_back` (Setup steps, month close after step 1), title per flow or none (Add). Month close adds the subtitle _Étape 1 sur 3_ (`labelMedium`, `onSurfaceVariant`) under the title _Clôture de novembre_.                                                                                                                                                                                                                                                                                                                                             |
| Full-screen forms (line editor, instalment, set-aside, transaction edit; the group editor is a bottom sheet) | Small                                          | `close`, title (_Modifier la ligne_, _Nouvelle ligne_…), no save action in the bar: the primary _Enregistrer_ is pinned at the bottom ([Buttons](pocket-controls.md#buttons)). Destructive actions (_Supprimer la ligne_) sit last in a `more_vert` menu, in `error`, after a divider; never as an error text button in the form.                                                                                                                                                                                                                                                                |

Two action icons at most; the rest go into `more_vert`. The sync status icon is a status, not an action: when present it sits before the actions and doesn't count toward the two ([Sync status](pocket-components.md#sync-status)), on Home and Activité.

The month switcher's name is a button: tapping it opens the month list ([Date and time pickers](#date-and-time-pickers)). Month changes slide the content with shared axis X and give a `SEGMENT_TICK` haptic.

### Native mapping

- **Android small bar:** Expo UI `TopAppBar` with `TopAppBar.NavigationIcon`, `TopAppBar.Title`, `TopAppBar.Actions`.
- **Android medium flexible bar:** Expo UI 58.1 doesn't expose `MediumFlexibleTopAppBar` or a scroll behavior. Decision ([Decisions](#decisions), 1): a small local Expo module wraps Compose's `MediumFlexibleTopAppBar` with `exitUntilCollapsed` scroll behavior. Interim if it slips: a `TopAppBar` whose title fades in (`spring.effects.default`) once the `headlineMedium` page title at the top of the scroll content scrolls under it.
- **Web compact:** same as Android (small bar, sticky).
- **Web medium and up:** no app bar. The page title (`headlineLarge`) sits at the top of the page with actions on the same line, end-aligned. Home shows the month switcher in place of a title ([../04-layout.md](../04-layout.md#home-on-expanded-web)).

### Tokens

| Part           | Value                                                                                                                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height         | Small 64dp; medium flexible 112dp expanded → 64dp                                                                                                                                                                                 |
| Container      | `surface` at rest; `surfaceContainer` once content scrolls under it (M3 scroll behavior, `spring.effects.default`)                                                                                                                |
| Title          | Small `titleLarge` `onSurface`; medium expanded `headlineMedium`; top-level titles get the title swipe (`pocket.highlight`) under the first word (the first two when the first has fewer than two letters: _À venir_), on web too |
| Month switcher | Month name `titleLarge` `onSurface`, range `bodySmall` `onSurfaceVariant` under it                                                                                                                                                |
| Icons          | 24dp, navigation `onSurface`, actions `onSurfaceVariant`                                                                                                                                                                          |
| Padding        | `space.1` start (icon button's own padding brings it to 16), `space.1` end; title starts at 16dp without a navigation icon, 56dp with one (Home's `chevron_left` counts as the navigation icon)                                   |
| Elevation      | 0; color carries the scrolled state                                                                                                                                                                                               |
| Insets         | Extends behind the status bar (edge-to-edge); content padded by the inset                                                                                                                                                         |

### States

Icon buttons follow [Icon buttons](pocket-controls.md#icon-buttons). The bar itself has no interactive states. The sync status icon is the only bar element that appears or disappears; it fades with `spring.effects.default`.

### Accessibility

- The title is a heading (TalkBack heading; web `<h1>`). On Home the month is the page heading ([../screens/home.md](../screens/home.md#accessibility)); the month switcher's title button is announced as in [Month switcher](pocket-components.md#month-switcher): _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._
- Sync icon content description, from [09-content](../09-content.md#offline-and-sync): _Pas de connexion_, _Pas de connexion, 2 opérations pas encore envoyées_, _Synchronisation…_ or _3 opérations n’ont pas pu être envoyées._
- Web: skip link _Aller au contenu_ first in the tab order at every width (before the bar at compact, before the sidebar at expanded); landmark `<header>`. The skip link is visually hidden until focused, then shows at the top start as a tonal button (`primaryContainer`, [Buttons](pocket-controls.md#buttons)), `space.2` from the edges, with the focus ring ([../10-accessibility.md](../10-accessibility.md#keyboard-web)).

### Do / don't

| Do                                                                                             | Don't                                         |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Let Home's hero be the title                                                                   | Add _Accueil_ or _Pocket_ as Home's title     |
| Swipe the first word of top-level titles only (two when the first is a lone letter: _À venir_) | Swipe detail, sheet or form titles            |
| Two action icons max, the rest in `more_vert` (the sync status doesn't count)                  | Put the sync icon on screen when sync is fine |
| Change color, not shadow, when scrolled                                                        | Add a shadow under the bar                    |

## Navigation bar

### What and where

Android's main navigation (and web compact): four destinations, labels always visible.

| Destination     | Label      | Icon (unselected `FILL 0`, selected `FILL 1`) |
| --------------- | ---------- | --------------------------------------------- |
| Home            | _Accueil_  | `home`                                        |
| Activity        | _Activité_ | `receipt_long`                                |
| Plan            | _Plan_     | `edit_note`                                   |
| Accounts & pots | _Comptes_  | `account_balance_wallet`                      |

Add is the [Add button](pocket-controls.md#add-button), not a destination ([../01-direction.md](../01-direction.md#design-decisions-log), D9).

### Native mapping

- **Android:** prefer expo-router's **`NativeTabs`** (`expo-router/unstable-native-tabs`): native Material bottom navigation, per-tab stacks, native back handling and lazy screens for free.
- **Builder note:** `NativeTabs` is marked unstable and renders Android's Material bottom navigation, not the Compose M3 Expressive bar. Verify it can do all of: labels always visible, a selected icon that differs from the unselected one (filled), the yellow `pocket.navIndicator` indicator, Pocket's container color, Google Sans Flex labels. If any of those fail, use expo-router `Tabs` with a custom tab bar that renders Expo UI **`NavigationBar`** (with `alwaysShowLabel` and the item colors below) inside a `Host`. Same tokens either way. If neither takes the yellow indicator, report the gap and ship the closest themed fallback; don't rebuild the bar.
- **Web compact:** a `<nav>` fixed at the bottom with the same four items; _À venir_, _Rapports_, _Abonnements_ and _Réglages_ are reached from Home's and Plan's links at that width. The bar has no _App Android_ item: below 600px every page ends with a centered _Télécharger l’app Android_ link (`bodyMedium`, `onSurfaceVariant`, underlined; `<a href="/pocket.apk" download>`), since the phone's browser is where the APK gets installed.

### Tokens

| Part          | Value                                                                                                                                                                                                                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height        | 64dp + bottom inset (M3 Expressive short bar, icon above label)                                                                                                                                                                                                                                                                                             |
| Container     | `surfaceContainer` (M3 default), elevation 0                                                                                                                                                                                                                                                                                                                |
| Indicator     | Pill 56 × 32dp (`size.navIndicatorWidth` × `size.navIndicatorHeight`), `corner.full`, `pocket.navIndicator` (yellow; olive in dark), behind the icon only                                                                                                                                                                                                   |
| Icon          | 24dp, `wght 500`; selected `pocket.onNavIndicator` `FILL 1`, unselected `onSurfaceVariant` `FILL 0`                                                                                                                                                                                                                                                         |
| Label         | `labelMedium`, always visible; selected `onSurface`, unselected `onSurfaceVariant`. The label sits outside the pill, on the bar's `surfaceContainer`, so it takes a page text color in every theme: `pocket.onNavIndicator` is for the pill, and M3's `secondary` reads lighter than the unselected label in Pocket's palette ([Decisions](#decisions), 14) |
| Icon-to-label | `space.1`                                                                                                                                                                                                                                                                                                                                                   |

### States

| State       | Treatment                                                                                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer on the indicator area                                                                                                                                                                                                                                            |
| Focus       | 10% on the indicator + web focus ring around the indicator pill                                                                                                                                                                                                                 |
| Pressed     | 10% + ripple on the indicator (Android; the web has the state layer only)                                                                                                                                                                                                       |
| Selected    | Android: indicator grows from the center (`spring.spatial.fast`), icon fills (`FILL` 0 → 1, weight stays 500) (`spring.effects.default`). Web compact: the page arrives with its item already selected, no grow ([Selected indicator](../06-motion-haptics.md#touch-reactions)) |
| Reselect    | Scrolls the destination to top; on Home also resets the month to the current one                                                                                                                                                                                                |

Switching destinations uses fade-through, no slide, no haptic ([../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens)).

### Accessibility

- Android: each item is a tab; TalkBack "Activité, onglet, 2 sur 4, sélectionné". A badge adds its count to the description (_Comptes, 2 virements à faire_).
- Web: `<nav aria-label="Navigation principale">` with links; the current one has `aria-current="page"`.
- Each item fills a quarter of the width, at least 48dp tall: well above the target minimum.

### Do / don't

| Do                                              | Don't                           |
| ----------------------------------------------- | ------------------------------- |
| Four destinations, labels always visible        | Hide labels on unselected items |
| Fill the selected icon and show the yellow pill | Mark selection with color alone |
| Keep Add in the Add button                      | Add a fifth "+" item to the bar |

## Navigation rail

### What and where

Web at **medium** width (600 to 839px). Not used on Android: the app is portrait phone only.

### Anatomy

```
┌──────────┐
│  [ + ]   │  the Add button: brand pocket, 56px, icon only (add)
│          │
│   ◉      │  Accueil
│ Accueil  │
│   ○      │  Activité, Plan, À venir, Comptes, Rapports, Abonnements
│   …      │
│          │
│ (bottom) │
│   ☁      │  sync status, icon only, only while offline
│   ○      │  App Android (downloads the APK)
│   ○      │  Réglages
└──────────┘
```

Seven destinations in the main group (_Accueil_, _Activité_, _Plan_, _À venir_, _Comptes_, _Rapports_, _Abonnements_), _Réglages_ pushed to the bottom, _App Android_ above it, the sync status icon above both when offline. The _Comptes_ count badge sits at the top-end of its 24px icon, as on the navigation bar. Same icons as the sidebar ([../07-iconography.md](../07-iconography.md#navigation)).

### Tokens

| Part        | Value                                                                                                                                                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width       | 96px (`size.navigationRail`; collapsed rail, the expanded rail isn't used, the sidebar takes over at 840px)                                                                                                                                               |
| Container   | `surfaceContainerLow`, no border, elevation 0 (matches the sidebar's surface)                                                                                                                                                                             |
| Add button  | The 56px brand pocket on its base ([Add button](pocket-controls.md#add-button)), `space.10` above the first item, elevation 0                                                                                                                             |
| Item        | Indicator pill 56 × 32px (`size.navIndicatorWidth` × `size.navIndicatorHeight`) `pocket.navIndicator`, icon 24px, label `labelMedium` below, item height 64px                                                                                             |
| Selected    | Pill `pocket.navIndicator`, icon `pocket.onNavIndicator` `FILL 1`, label `onSurface` (outside the pill, as on the [navigation bar](#navigation-bar))                                                                                                      |
| Unselected  | Icon and label `onSurfaceVariant`                                                                                                                                                                                                                         |
| Gap         | `space.1` between items                                                                                                                                                                                                                                   |
| Padding     | `space.4` top (above the Add button) and bottom (under _Réglages_)                                                                                                                                                                                        |
| Sync status | Icon only (24px, no label, no pill: it's a status, not a destination), centered directly above _App Android_ (which sits above _Réglages_), `space.2` above it; only while offline; plain tooltip and accessible name _Synchronisation, pas de connexion_ |

### States

Hover 8% on the pill, focus 10% + ring around the pill, pressed 10%. The selected pill and filled icon arrive with the page (each destination is a page), without the grow ([Selected indicator](../06-motion-haptics.md#touch-reactions)).

### Accessibility

`<nav aria-label="Navigation principale">`, links with `aria-current="page"`. The Add button is a button named _Ajouter une dépense_, with a tooltip; disabled while offline ([../patterns.md](../patterns.md#web-online-only)). Tab order: the Add button, then items top to bottom, then _Réglages_.

### Do / don't

| Do                                       | Don't                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Keep labels under every destination icon | Use an icon-only rail                                                                                              |
| Push _Réglages_ to the bottom            | Mix the sync status into the main group (it goes at the bottom, above _App Android_, icon only, only when offline) |

## Web sidebar

### What and where

Web navigation at **expanded and up** (≥ 840px). Notion-like: quiet, part of the page, not a drawer, and not a brand surface (D24). Specified as a layout in [../04-layout.md](../04-layout.md#sidebar-expanded-web); this is its component spec.

### Anatomy

```
┌────────────────────────────┐
│ ⌓ pocket               [⇤] │  pocket mark + wordmark in Encre, 20px; collapse button
│                            │
│ [ +  Ajouter            ]  │  the Add button, wide pocket, full width
│                            │
│ ⌂  Accueil                 │  items 32px, icon 20 + labelLarge
│ ☰  Activité                │
│ ✎  Plan                    │
│ ▦  À venir                 │
│ ▣  Comptes              1  │  count badge trailing
│ ▮  Rapports                │
│ ↻  Abonnements             │
│                            │
│          (flex)            │
│ ☁  Synchronisation         │  only while offline, above App Android
│ ◆  App Android             │  downloads the APK (/pocket.apk)
│ ⚙  Réglages                │
└────────────────────────────┘
```

Icons per item: `home`, `receipt_long`, `edit_note`, `calendar_view_month`, `account_balance_wallet`, `bar_chart`, `autorenew`, `settings`; the sync item uses `cloud_off`, _App Android_ uses `android`. The web has no queue, so its only sync state is offline (including an API silent for more than 10 s): no count, no sending or failed state ([Decisions](#decisions), 15; [../patterns.md](../patterns.md#web-online-only)).

### Tokens

| Part             | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Width            | 248px (`size.webSidebar`); collapsible to 0 (content takes the full width; the collapse button, now `left_panel_open`, moves to the start of the page header)                                                                                                                                                                                                                                                                                                            |
| Container        | `surfaceContainerLow`, no border, no shadow, full height, sticky                                                                                                                                                                                                                                                                                                                                                                                                         |
| Padding          | `space.3` horizontal, `space.4` top, `space.3` bottom                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Wordmark         | The pocket mark (with its _Surligneur_ bar) and "pocket" (lowercase), 20px (`size.wordmarkSidebar`), in _Encre_ (`primary`) on the sidebar's tinted surface ([../07-iconography.md](../07-iconography.md#wordmark), D32)                                                                                                                                                                                                                                                 |
| _Ajouter_ button | The [Add button](pocket-controls.md#add-button), `placement="sidebar"`: the wide pocket, 224 × 48px plus its base, `topRadius` 12 and `depth` 12 (a quarter of its height), `add` + _Ajouter_ with `space.3` between them, accessible name _Ajouter une dépense_; `space.4` from the wordmark row to its bar, `space.4` from its base to the items. Disabled (flat) while offline, like every web control that writes ([../patterns.md](../patterns.md#web-online-only)) |
| Item             | 32px tall (`size.webSidebarItem`), 224px wide (248 − 2 × `space.3`), `corner.full` (a pill, like the navigation indicator on the bar and rail: rebrand), `space.3` start padding (the pill's round end needs the room), icon 20px + `space.2` gap + `labelLarge`; a count [badge](#badges) sits trailing in the row, `space.2` from the end, never on the 20px icon                                                                                                      |
| Item colors      | Unselected: icon `onSurfaceVariant` `FILL 0`, label `onSurface`. Selected: the yellow `pocket.navIndicator` pill over the whole item, icon and label `pocket.onNavIndicator`, icon `FILL 1`.                                                                                                                                                                                                                                                                             |
| Item gap         | `space.half`                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Sync item        | Label _Synchronisation_, icon `cloud_off` `onSurfaceVariant`, no count; `space.3` start padding like the items, so its icon lines up with theirs; directly above _App Android_; accessible name _Synchronisation, pas de connexion_                                                                                                                                                                                                                                      |
| _App Android_    | An unselected item (icon `android`) directly above _Réglages_ in the sidebar and rail, never selected, not in the compact bottom bar. A plain `<a href="/pocket.apk" download>`, not a page: it downloads the APK (`deploy/publish-apk.sh`). Below 600px, every page ends with the link instead (see [Navigation bar](#navigation-bar))                                                                                                                                  |

### States

| State             | Treatment                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover             | 8% `onSurface` state layer on the item, `corner.full`                                                                                                                                                   |
| Focus             | Focus ring 2px, inset (−2px offset) so it isn't clipped by the sidebar edge: `primary`, or `pocket.onNavIndicator` on the selected item ([../10-accessibility.md](../10-accessibility.md#keyboard-web)) |
| Pressed           | 10%                                                                                                                                                                                                     |
| Selected          | `pocket.navIndicator` pill over the whole item, filled icon                                                                                                                                             |
| Collapse / expand | Width animates 248 ↔ 0 with `spring.spatial.default` (web `spatial-default`, 325ms); content reflows without animation under reduced motion                                                             |

### Accessibility

- `<nav aria-label="Navigation principale">`, items are links, current page `aria-current="page"`.
- Items are 32px tall and full width (224px): above WCAG 2.5.8's 24px minimum, below Pocket's 40px mouse-first rule, a deliberate exception for Notion-like density (noted in 04-layout). On `pointer: coarse` (touch laptops, tablets) items grow to 48px. See [Decisions](#decisions).
- Collapse control: a standard [icon button](pocket-controls.md#icon-buttons) (no on-state container) with `aria-expanded` and `aria-controls`, labelled _Masquer la barre latérale_ / _Afficher la barre latérale_. The icon swaps between `left_panel_close` (sidebar open, at the end of the wordmark row) and `left_panel_open` (sidebar closed, at the start of the page header).

### Do / don't

| Do                                                    | Don't                                                     |
| ----------------------------------------------------- | --------------------------------------------------------- |
| Keep it flat: surface step, no border, no shadow      | Draw a border or a shadow between sidebar and page        |
| One selected item: the yellow pill and a filled icon  | Fill the sidebar with _Encre_ (it is not a brand surface) |
| Show the sync item only when there's something to say | Show "Synchronisé" all the time                           |

## Lists

### What and where

The main way Pocket shows things. Base row for: transactions (Activity, account history), accounts and loans (Comptes), upcoming bills and income (Home _À venir ce mois-ci_), subscriptions, settings rows, picker rows in sheets, the Weekly check-in and Setup lists. Pocket-specific rows (line progress row, transaction row with pencil/ink amounts) follow this anatomy and are specified in [pocket-components.md](pocket-components.md).

### Native mapping

- **Android:** React Native virtualized lists (`FlatList` / `SectionList`, or `FlashList` for long ones) of Pocket rows with this anatomy; rows hold Pocket controls (switches, text buttons), so they are not Compose `ListItem`s.
- **Web:** `<ul>`/`<li>` with a full-row `<a>` or `<button>`; tables only for the year grid and Activity at expanded width ([../04-layout.md](../04-layout.md#density)).

### Anatomy and sizes

| Slot       | Content                                                                                                                                                                                                                                                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leading    | 40dp avatar (group, pot, account, unplanned, transfer: [../07-iconography.md](../07-iconography.md#avatars)), a 24dp icon, a checkbox or a radio                                                                                                                                                                                                                      |
| Headline   | `bodyLarge` `onSurface`, one line, ellipsis                                                                                                                                                                                                                                                                                                                           |
| Supporting | `bodyMedium` `onSurfaceVariant` (meta: account, date, tag; _Prélevé le 5_), one or two lines                                                                                                                                                                                                                                                                          |
| Trailing   | Amount (`amount.body`, ink or pencil per [../03-typography.md](../03-typography.md#pencil-and-ink)), a switch, or a text button (_Valider_, _C’est fait_); rows never get a trailing chevron (settings rows and _Hors plan_ included)                                                                                                                                 |
| Heights    | One line 56dp (`size.listOneLine`), two lines 72dp, three lines 88dp (minimums; text scaling grows them). A row with a trailing action (an [Upcoming row](pocket-components.md#upcoming-row) with _Valider_, a [Line row](pocket-components.md#line-row) over plan) is at least 88dp and grows to fit its content: amount on the first line, the text button under it |
| Padding    | `space.4` start/end; top/bottom `space.2` on one-line rows with a 40dp avatar (40 + 2 × 8 = 56), `space.3` otherwise; `space.4` between leading and text, `space.4` between text and trailing                                                                                                                                                                         |
| Headers    | [Day headers](pocket-components.md#day-header) (_Aujourd’hui_, _Hier_, _Lundi 7 décembre_) and [group headers](pocket-components.md#group-header) in `titleSmall` `onSurface`, `space.4` start, sticky on scroll with `surface` (then `surfaceContainer` when pinned)                                                                                                 |

At 130% font scale and above, the trailing amount moves under the headline instead of truncating it ([../03-typography.md](../03-typography.md#scaling)).

### Tokens

| Part                       | Value                                                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Container                  | Transparent on `surface`; in grouped settings blocks `surfaceContainerLow` with `corner.large` on the block                                                                          |
| Selected (web list-detail) | `secondaryContainer`, content `onSecondaryContainer`, `corner.small` with `space.2` side inset                                                                                       |
| Dividers                   | None between transactions of the same day; see [Dividers](#dividers)                                                                                                                 |
| Auto-logged row            | `pocket.highlight` background for 2s, then fades (`spring.effects.slow`), first view only                                                                                            |
| Due row (_À valider_)      | A 1.5dp dashed `pocket.pencilLine` ring around the avatar ([Avatars](pocket-components.md#avatars)), amount in pencil, trailing text button _Valider_; the row itself has no outline |

### States

| State       | Treatment                                                                                                                                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer, full row                                                                                                                                              |
| Focus       | 10%; web focus ring inset 2px, `corner.small`: `primary`, or `onSecondaryContainer` on a selected row ([../10-accessibility.md](../10-accessibility.md#keyboard-web)) |
| Pressed     | 10% + ripple on Android                                                                                                                                               |
| Dragged     | 16% (swipe to delete, Android Activity)                                                                                                                               |
| Disabled    | Not used; unavailable rows are hidden or explained                                                                                                                    |

Swipe to delete (Android Activity): Expo UI 58.1 has no `SwipeToDismissBox`, so the row sits in a gesture-handler swipeable, end-to-start only, over a `surfaceContainerHighest` background with `delete` (24dp, `onSurfaceVariant`) at the trailing edge; never red ([Transaction row](pocket-components.md#transaction-row)). Past the 40% threshold the `delete` icon scales 1 → 1.2 with `GESTURE_THRESHOLD_ACTIVATE`; release deletes and shows the undo [snackbar](#snackbars). Delete is always also in the transaction's `more_vert` menu.

### Accessibility

- One focus stop per row; the row's description reads in order headline, amount (with _prévus_ for pencil amounts), supporting text: _Courses, 64 euros 30 sur 155 prévus, Carte titres-restaurant_.
- Swipe actions have a TalkBack custom action (_Supprimer_) on the row.
- Day headers are headings, so TalkBack users can jump by day.
- Web: arrow keys are not required; rows are tab stops in list-detail panes, where `↑`/`↓` move selection when the list has focus (`role="listbox"` only in list-detail).

### Do / don't

| Do                                                | Don't                                    |
| ------------------------------------------------- | ---------------------------------------- |
| Separate days with headers, not lines             | Divide every transaction with a hairline |
| Right-align amounts so the decimal commas line up | Put amounts in the supporting line       |
| Offer every swipe action another way              | Make swipe the only way to delete        |

## Dividers

### What and where

Hairlines, used only after whitespace and headers have done what they can ([../04-layout.md](../04-layout.md#spacing-scale)).

| Use                                                                                                                  | Divider                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Between items of the same kind in a long list without headers: accounts, subscriptions, settings rows inside a block | Inset horizontal divider                                                                      |
| Before the destructive item in a menu                                                                                | Full-width divider inside the menu                                                            |
| Web: between major page regions (list pane and detail pane)                                                          | 1px vertical rule                                                                             |
| Web year grid: between month columns                                                                                 | 1px vertical rule ([../05-shape-elevation.md](../05-shape-elevation.md#borders-and-dividers)) |

### Native mapping

Android `HorizontalDivider` (`VerticalDivider` not used on Android in v1). Web: `<hr>` (horizontal, decorative ones `aria-hidden`) or a border on the pane.

### Tokens

| Part      | Value                                                          |
| --------- | -------------------------------------------------------------- |
| Color     | `pocket.divider` (`outlineVariant`)                            |
| Thickness | 1dp / 1px                                                      |
| Inset     | 72dp start when rows have a 40dp avatar, 16dp otherwise; 0 end |

### Do / don't

| Do                                      | Don't                                   |
| --------------------------------------- | --------------------------------------- |
| Use whitespace and section titles first | Put a divider under every section title |
| Inset dividers to the text start        | Use `outline` (too dark) for a hairline |

## Cards

### What and where

Rare. "Pages with objects" ([../01-direction.md](../01-direction.md#visual-principles)): a card appears only for a separate object you act on as a whole, and it is pocket-shaped.

| Where           | Card                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts & pots | **Pot tiles** ([Pot tile](pocket-components.md#pot-tile)): a white pocket card with the pocket-shaped avatar, pot name, balance (`amount.title`), target progress (_1 800,00 € sur 3 000 € (objectif juin)_); tap opens the pot |

Nothing else is a card: Home sections, Setup (a reading page on web, [../screens/setup.md](../screens/setup.md)), Month close, Weekly check-in, Reports and coming months are page content ([Decisions](#decisions), 12).

### Native mapping

- **Android:** a Pocket `PocketShape` (`tone: "object"`) in a `Pressable`, not an Expo UI `Card`: the pocket shape is drawn with `react-native-svg`. `ElevatedCard` and `OutlinedCard` are not used.
- **Web:** `<a>` (the pot tile navigates) with `PocketShape` behind its content.

### Tokens

| Part          | Value                                                                                                                                                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Container     | `pocket.object` (`surfaceContainerLowest` light, `surfaceContainer` dark): the "object" surface ([../02-color.md](../02-color.md#surfaces-the-page-model))                                                                                                                                             |
| Shape         | The pocket card ([../05-shape-elevation.md](../05-shape-elevation.md#drawing-it)): `topRadius` 16dp, a shallow arc a quarter of the height                                                                                                                                                             |
| Padding       | `space.4`                                                                                                                                                                                                                                                                                              |
| Elevation     | 0, no shadow, no border                                                                                                                                                                                                                                                                                |
| Layout        | One column on every width, `space.3` between tiles; never a grid. Tiles show wherever Comptes is a full-width list (Android, web compact and medium); in the web list-detail left pane (expanded and up) pots are 72px two-line rows (avatar, name, balance, the target bar under the name), not tiles |
| Pending state | A pot with _À reprendre_ shows the owed part as a dashed `pocket.pencilLine` segment of its bar, and the line _180 € à reprendre_ as plain text (no chevron, no nested button); it is reached through the tile's custom action _Voir le virement à faire_ ([Pot tile](pocket-components.md#pot-tile))  |

### States

Pot tiles: hover 8% (web), focus 10% + ring (2px `primary`, 2px offset outside, following the pocket), pressed 10% + ripple on Android. No press base: a tile opens, it doesn't press down.

### Accessibility

The whole tile is one target and one announcement, as in [Pot tile](pocket-components.md#pot-tile): _Poche Voyage, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre._ Web: one `<a>` wrapping the content, no nested interactive elements.

### Do / don't

| Do                                                        | Don't                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------- |
| Let the white pocket on the tinted page separate the tile | Add a shadow, a border or a press base to a card                  |
| Keep cards for pot tiles, in one column                   | Turn Home sections into a dashboard of cards, or pots into a grid |

## Bottom sheets

### What and where

Modal sheets for quick choices and one-field forms on Android, keeping actions in thumb reach.

| Sheet                                                                                 | Content                                                                                                                                                              |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account picker (Add's account chip, transaction edit)                                 | [Account rows](pocket-components.md#account-row), picker variant (one line, avatar, name, balance); the current account is selected ([Decisions](#decisions), 11)    |
| Line picker overflow (Add, _Toutes les lignes_)                                       | All active lines grouped by group, with the search field _Rechercher une ligne_ always at the top ([Line picker](pocket-components.md#line-picker))                  |
| Date quick choices (Add)                                                              | _Aujourd’hui_, _Hier_, _Autre date…_                                                                                                                                 |
| Pot picker (_Payé avec la poche…_, _Mettre dans une poche_, _Couvrir avec une poche_) | Pot rows with balance                                                                                                                                                |
| Month list                                                                            | Budget months ([Date and time pickers](#date-and-time-pickers)); title _Choisir un mois_ from the month switcher, the field's label from a form field                |
| Activity filters                                                                      | The picker behind each filter chip                                                                                                                                   |
| One-field forms                                                                       | _Corriger le solde_ (title _Corriger le solde_, field _Solde affiché par ta banque_, full-width primary button _Corriger le solde_), _Montant différent pour [mois]_ |
| Group editor pickers (Plan)                                                           | Icon grid, color swatches with French names                                                                                                                          |

Dialogs are for confirmations only on Android; anything else that overlays is a sheet.

### Native mapping

| Platform    | Component                                                                                                                                                                   |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android     | Expo UI `ModalBottomSheet`, `showDragHandle` on. `skipPartiallyExpanded` on for short pickers (≤ 6 rows) and forms; partial expansion for long lists.                       |
| Web compact | `<dialog>` opened with `showModal()`, styled as a bottom sheet                                                                                                              |
| Web medium+ | Short option lists become a popover menu or listbox anchored to the trigger ([Menus and selects](#menus-and-selects)); forms and grids become a centered [dialog](#dialogs) |

Standard (non-modal) bottom sheets and side sheets are not used.

### Tokens

| Part        | Value                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container   | `surfaceContainerLow` (M3 default)                                                                                                                                                                                                                                                                                                                                                                          |
| Shape       | `corner.extraLarge` (28) top corners, 0 bottom                                                                                                                                                                                                                                                                                                                                                              |
| Drag handle | 32 × 4dp (`size.dragHandleWidth` × `size.dragHandleHeight`), `onSurfaceVariant`, `corner.full`, centered in the 48dp M3 handle area (22dp above and below it)                                                                                                                                                                                                                                               |
| Title       | `headlineSmall` `onSurface`, `space.6` start, `space.2` under the 48dp handle area. The title is the trigger's label (_Compte_, _Ligne_, _Date_, _Corriger le solde_), with two exceptions where the trigger's words don't name the content: the line picker sheet opened from _Autre…_ is titled _Toutes les lignes_, and the month list opened from the month switcher's name is titled _Choisir un mois_ |
| Content     | React Native (Android) or HTML (web): rows use [Lists](#lists) padding; forms are Pocket fields and buttons with `space.4` margins                                                                                                                                                                                                                                                                          |
| Actions     | Forms only (D31): one full-width Pocket primary button ([Buttons](pocket-controls.md#buttons)) at the bottom of the sheet's content, above the IME and navigation insets; no _Annuler_ (drag, back and a scrim tap dismiss). The same form on web medium+ is a [dialog](#dialogs) with _Annuler_ and the primary button end-aligned                                                                         |
| Elevation   | Level 1 + scrim `scrim` at 32%                                                                                                                                                                                                                                                                                                                                                                              |
| Max height  | Full height minus the status bar; web compact 90vh                                                                                                                                                                                                                                                                                                                                                          |

### States and behaviour

- Open: slides up with the standard `spring.standard.spatial.slow` (no overshoot, it never lifts off the bottom edge) and follows the finger ([Bottom sheet](../06-motion-haptics.md#containers)). Close: drag down, scrim tap, back gesture (predictive back shrinks it).
- Single-choice pickers close on selection; the trigger chip updates. No confirm button.
- A sheet with a form that has unsaved changes asks once before closing (_Abandonner les modifications ?_).

### Accessibility

- TalkBack moves focus to the sheet title; the handle has the native description and a dismiss action.
- Web: `<dialog aria-labelledby>` on the title; focus goes to the selected option (pickers) or the first field (forms); `Escape` closes; focus returns to the trigger. The handle is decorative on web; a `close` icon button (_Fermer_) sits in the title row.

### Do / don't

| Do                                                                                            | Don't                                   |
| --------------------------------------------------------------------------------------------- | --------------------------------------- |
| Close a single-choice picker on tap                                                           | Add an _OK_ button to a list of options |
| Put the primary button at the bottom of the sheet                                             | Put it in the sheet's header            |
| Use the trigger's label as the sheet title (except _Toutes les lignes_ and _Choisir un mois_) | Write a new sentence as a title         |

## Dialogs

### What and where

**Confirmations**, with the exact copy from the [confirmation table](../09-content.md#confirmation-dialogs): delete a line with history, delete an account, reopen a closed month, leave with unsaved changes. On web medium+, dialogs also host Add (Pocket's keypad, [pocket-components.md](pocket-components.md)) and the forms that are sheets on Android.

### Native mapping

- **Android:** Expo UI `AlertDialog` (title, text, confirm and dismiss buttons). `BasicAlertDialog` is not used.
- **Web:** `<dialog>` opened with `showModal()` (native focus trap, `Escape`, top layer, `::backdrop` scrim). Confirmations get `role="alertdialog"`.

### Anatomy

Title (the question) → body (the consequence) → buttons (verbs), all left-aligned except the buttons.

Button layout:

| Case                                     | Layout (left to right)                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two buttons                              | End-aligned: dismissive, then confirming (_Annuler_ / _Supprimer_); in a form dialog the confirming one is a primary button (_Annuler_ / _Corriger le solde_)                                                                                                                                                                                      |
| Three buttons (delete a line)            | Compact width (Android, web compact): stacked full-width text buttons, end-aligned labels, recommended first and destructive last: _Archiver_, _Annuler_, _Supprimer_ (M3 behavior). Medium and up: side by side, the destructive alternative at the start edge, then end-aligned dismissive and recommended: _Supprimer_ … _Annuler_ / _Archiver_ |
| Two buttons don't fit (large font scale) | Stacked full width, end-aligned text, confirming on top, dismissive last                                                                                                                                                                                                                                                                           |

Confirmation buttons are the dialog's own text buttons (D31). The destructive one (_Supprimer_, _Abandonner_) uses `error` for its label; it is never a red pill.

**Form dialogs** (web medium+: Add and the forms that are sheets on Android) end with _Annuler_ as a text button, then the confirming action as a primary button on its base, both end-aligned ([Decisions](#decisions), 16). They are web dialogs, so they hold Pocket controls; Android's native `AlertDialog` never does (D31).

### Tokens

| Part      | Value                                                                                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container | `surfaceContainerHigh` (M3 default) on Android; web confirmations the same, web form dialogs `pocket.object` ([../02-color.md](../02-color.md))                                                                      |
| Shape     | `corner.extraLarge` (28)                                                                                                                                                                                             |
| Padding   | `space.6`                                                                                                                                                                                                            |
| Width     | `size.dialogMinWidth` (280) to `size.dialogMaxWidth` (560); web form dialogs up to 560px, Add sized to the keypad                                                                                                    |
| Title     | `headlineSmall` `onSurface`, `space.4` below                                                                                                                                                                         |
| Body      | `bodyMedium` `onSurfaceVariant`                                                                                                                                                                                      |
| Buttons   | Confirmations: text buttons, `labelLarge` `primary` (destructive `error`). Form dialogs: _Annuler_ text button + primary confirming button ([Buttons](pocket-controls.md#buttons)). `space.6` above, `space.2` apart |
| Elevation | Level 3 + scrim `scrim` at 32%                                                                                                                                                                                       |

### States

Open: native on Android; web scales from 0.96 + fade (`spring.spatial.default`), backdrop fades (`spring.effects.default`). Close: exit 150ms. Form dialog buttons follow [Buttons](pocket-controls.md#buttons). Haptic: `CONFIRM` when a dialog's confirming action completes a key action (reopen, delete).

### Accessibility

- Android: TalkBack reads title then body; back = dismissive action.
- Web: `aria-labelledby` (title) and `aria-describedby` (body). Initial focus goes to the **least destructive** button (_Annuler_, _Continuer l’édition_); for the delete-a-line dialog, to _Archiver_. `Escape` = dismissive action. Focus returns to the element that opened the dialog.

### Do / don't

| Do                                                             | Don't                                      |
| -------------------------------------------------------------- | ------------------------------------------ |
| Ask a question in the title, state the consequence in the body | _Êtes-vous sûr ?_ with no consequence      |
| Use a dialog only when an action can't be undone or loses work | Confirm a delete that has an undo snackbar |
| Destructive label in `error` text                              | A red pill, or a red icon in the title     |

## Snackbars

### What and where

Short confirmations with at most one action, from the [snackbar table](../09-content.md#snackbars-confirmations): _Dépense enregistrée_ + _Annuler_ (saved anywhere but Home), _Dépense supprimée_ + _Annuler_, _Ligne archivée_ + _Annuler_, _Électricité validée : 71,20 €_ + _Annuler_, _Virement noté_ + _Annuler_, _Solde corrigé : ajustement de −12,40 €_ + _Annuler_, _Juillet clôturé_, _Novembre clôturé. Virement à faire : 126,40 €._, _Enregistrée sur le téléphone. Envoi dès que possible._, _Export prêt_ + _Ouvrir_. Saving an expense from Home shows none (the number settling confirms it).

### Native mapping

- **Android:** Expo UI `SnackbarHost` placed above the navigation bar, shown through its ref's `showSnackbar` with `actionLabel` and `withDismissAction` off.
- **Web:** a fixed container with `role="status"` (`aria-live="polite"`); the snackbar is rendered inside it.

### Timing

| Snackbar                        | Stays                                                                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| With an action (undo, _Ouvrir_) | **8 s**. Android: use `duration: 'indefinite'` and dismiss after 8 s from Pocket's own timer (Compose's `long` is 10 s). While TalkBack is on, it stays until the action is used, it's swiped away, or the screen changes. |
| Without an action               | 4 s (`short`)                                                                                                                                                                                                              |
| Web                             | Same durations; the timer pauses while the pointer is over the snackbar or focus is inside it (WCAG 2.2.1)                                                                                                                 |

One snackbar at a time: a new one replaces the current one instead of queuing behind it. If the replaced snackbar offered _Annuler_, its action stands (the first deletion is kept), as [Undo](../patterns.md#undo) says. Both apps follow this; the undo window is 8 s everywhere.

### Tokens

| Part      | Value                                                                                                                                                                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container | `inverseSurface`                                                                                                                                                                                                                                                                                   |
| Text      | `bodyMedium` `inverseOnSurface`, max 2 lines, 60 characters max ([../09-content.md](../09-content.md#writing-checklist))                                                                                                                                                                           |
| Action    | Text button, `labelLarge` `inversePrimary`; its focus ring is `inversePrimary` ([../10-accessibility.md](../10-accessibility.md#keyboard-web))                                                                                                                                                     |
| Shape     | `corner.small` (8) per [../05-shape-elevation.md](../05-shape-elevation.md#corner-scale) (Compose's default is `corner.extraSmall`; set the shape if Expo UI exposes it, otherwise accept native and match the web to Android)                                                                     |
| Height    | `size.snackbarOneLine` (48) one line, `size.snackbarTwoLine` (68) two lines                                                                                                                                                                                                                        |
| Padding   | `space.4` start, `space.2` end (action's own padding)                                                                                                                                                                                                                                              |
| Elevation | Level 3                                                                                                                                                                                                                                                                                            |
| Position  | Android and web compact: bottom, `space.4` side margins, `space.2` above the navigation bar; the [Add button](pocket-controls.md#add-button) moves up above it. Web medium+: bottom-start of the content area, `space.6` from the edges, width fits content up to `size.snackbarMaxWidth` (560px). |

### States

Enter: slides up + fade (`spring.spatial.default`); exit 150ms. Swipe to dismiss on Android. Action pressed: 10% state layer; after _Annuler_ the change reverses (row re-expands, [Delete with undo](../06-motion-haptics.md#other-changes)) and the snackbar leaves.

### Accessibility

- Android: TalkBack announces the message and that an action is available; the 8 s timeout is lifted while TalkBack is on (above).
- Web: the live region announces the text; focus does not move to the snackbar. The snackbar region sits after the main content in DOM order, so `Tab` reaches the action from the end of the page; there is no shortcut key ([Decisions](#decisions), 9). The action is a real `<button>`.

### Do / don't

| Do                                             | Don't                                          |
| ---------------------------------------------- | ---------------------------------------------- |
| One action, usually _Annuler_                  | Two actions, or a close `×` next to the action |
| Name the thing that changed (_Ligne archivée_) | _Opération réussie_                            |
| Move the Add button above it                   | Stack two snackbars on screen                  |

## Tooltips

### What and where

| Type  | Where                                                                                                                                                                                                                                                                                                                                                                               |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plain | Every icon-only button on web (hover and focus), and on Android on long-press; the collapsed Add button and the rail's Add button; on the web, any Add button while offline (_Disponible en ligne_, its description rather than its name: [Add button](pocket-controls.md#add-button)); web year grid cells and chart marks (exact value: _1 234,56 €_ when the cell shows _1 235_) |
| Rich  | `info` icon buttons (_D’où vient ce chiffre_) next to the two figures whose source isn't on screen: _Marge prévue_ and _Avant Pocket_ in Setup. Summary figures (_par jour_, _cette semaine_) have none: their breakdown sheet explains them                                                                                                                                        |

### Native mapping

- **Android:** Expo UI `Tooltip` (plain); rich tooltips persistent (`isPersistent`), opened by tapping the `info` icon button.
- **Web:** a popover anchored to the trigger, shown on hover (after 500ms) and on focus (immediately); rich tooltips open on click and stay until dismissed.

### Tokens

| Part      | Plain                                    | Rich                                                                            |
| --------- | ---------------------------------------- | ------------------------------------------------------------------------------- |
| Container | `inverseSurface`                         | `surfaceContainer`                                                              |
| Text      | `bodySmall` `inverseOnSurface`           | Title `titleSmall` `onSurface` (optional), body `bodyMedium` `onSurfaceVariant` |
| Shape     | `corner.extraSmall` (4)                  | `corner.medium` (12)                                                            |
| Padding   | `space.1` vertical, `space.2` horizontal | `space.3` vertical, `space.4` horizontal                                        |
| Max width | `size.tooltipPlainMaxWidth` (200)        | `size.tooltipRichMaxWidth` (320)                                                |
| Elevation | Level 2                                  | Level 2                                                                         |
| Offset    | `space.1` from the trigger               | `space.1`                                                                       |

### States

Plain and rich: fade in and scale from `scale-tooltip-enter` (0.8), `spring.spatial.fast` + `spring.effects.fast` ([Tooltip](../06-motion-haptics.md#containers)); plain ones leave on pointer leave / blur / 1.5 s after a long-press release. Rich: stays until tap outside, `Escape`, or back.

### Accessibility

- Web plain tooltips: the tooltip text is the button's `aria-label`; the popover is `aria-hidden` to avoid double reading. Rich: the `info` button has `aria-expanded` and `aria-controls`; the content is reachable by keyboard.
- Tooltips never hold information that isn't available elsewhere on touch: rich tooltip text is also read by TalkBack when the `info` button is activated.
- Nothing essential is hover-only.

### Do / don't

| Do                                                       | Don't                                                   |
| -------------------------------------------------------- | ------------------------------------------------------- |
| Explain how a figure is computed in one or two sentences | Put instructions or actions in a plain tooltip          |
| Show the exact amount behind a rounded one               | Use a tooltip on a button that already has a text label |

## Badges

### What and where

Small counts on navigation, for things waiting for the owner. Calm and rare: no badge for "new" content, never for logging or streaks.

| Where                                                  | Badge | Meaning                                                                                                                         |
| ------------------------------------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------- |
| _Comptes_ (nav bar, rail, sidebar)                     | Count | _Virements à faire_ waiting to be confirmed (_C’est fait_)                                                                      |
| Sync status icon (Android, Home and Activité top bars) | Count | Operations waiting: queued while offline (`primary`), or failed after retries (`error`). The web has no queue, so no sync badge |

### Native mapping

Android: Expo UI `BadgedBox` wrapping the icon, `Badge` with the number. Web: an absolutely positioned `<span>` on the icon, the count also in the accessible name.

### Tokens

| Part          | Value                                                                                                                                                                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Small (dot)   | `size.badgeDot` (6), `corner.full`; not used in v1                                                                                                                                                                                                                                                                                |
| Large (count) | `size.badge` (16) tall, min 16 wide, `space.1` horizontal padding, `corner.full`, `labelSmall`                                                                                                                                                                                                                                    |
| Color         | Default `primary` / `onPrimary` (it marks a tappable destination or a waiting queue: blue means "you can act"). Sync failure: `error` / `onError` (a system error).                                                                                                                                                               |
| Position      | Nav bar and rail: on the top-end corner of the 24dp icon, as M3 places it: the badge's top `space.1` above the icon's top, its start at the icon's end minus `space.3`, so it overlaps the icon by 12dp and grows outward with the count. Sync status icon: the same. Web sidebar: trailing in the item row, not on the 20dp icon |
| Max           | _9+_ above 9                                                                                                                                                                                                                                                                                                                      |

The M3 default badge color is `error`; Pocket changes it, because red is only for errors ([../02-color.md](../02-color.md#rules-of-thumb)).

### Accessibility

The count is part of the item's description: _Comptes, 2 virements à faire_; _Pas de connexion, 2 opérations pas encore envoyées_ (queued) or _3 opérations n’ont pas pu être envoyées._ (failed), the sync icon's labels from [../09-content.md](../09-content.md#offline-and-sync). Badges are never the only way to find the pending items (they are listed on the destination screen).

### Do / don't

| Do                                                      | Don't                                    |
| ------------------------------------------------------- | ---------------------------------------- |
| Badge things that need an action at the bank or a retry | Badge new transactions or unread screens |
| Use `error` only for the sync failure                   | Use red for a pending transfer           |

## Progress and loading

### What and where

| Need                                                                          | Component                                                                                                                                         |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole-screen wait over 300ms (first load, month change without cache, export) | `LoadingIndicator` (M3 Expressive morphing shapes), centered; over 2 s add a line of text (_Synchronisation…_)                                    |
| Wait inside a bounded area over a surface (refresh, a pane on web)            | `ContainedLoadingIndicator`                                                                                                                       |
| List content waiting 300ms to 2 s                                             | Skeleton rows: static `surfaceContainerHigh` blocks, no shimmer ([../06-motion-haptics.md](../06-motion-haptics.md#loading))                      |
| Server save in progress (web, and Android's server saves)                     | `size.buttonProgress` (18) circular indicator inside the button ([Buttons](pocket-controls.md#buttons))                                           |
| Line progress, pot target progress                                            | **Not system components.** Pocket's own components ([pocket-components.md](pocket-components.md)); `LinearProgressIndicator` is not used for data |

Wavy progress indicators (`LinearWavyProgressIndicator`, `CircularWavyProgressIndicator`) are not used: Pocket's bars are data, and a wave would read as a value.

### Native mapping

Android: Expo UI `LoadingIndicator`, `ContainedLoadingIndicator`; the in-button circular indicator is drawn by the Pocket button. Web: the same morphing-shape indicator as an SVG animation (or the circular arc for buttons), honoring reduced motion.

### Tokens

| Part                        | Value                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `LoadingIndicator`          | `size.loadingIndicator` (48), active indicator `primary`                                                 |
| `ContainedLoadingIndicator` | `size.loadingIndicator` (48) container `primaryContainer`, indicator `onPrimaryContainer`, `corner.full` |
| Circular (button)           | `size.buttonProgress` (18), 2dp stroke, label color, no track                                            |
| Skeleton                    | `surfaceContainerHigh`, `corner.small` for text lines, `corner.full` for avatars                         |
| Status text                 | `bodyMedium` `onSurfaceVariant`, `space.4` below the indicator                                           |

### States and motion

Nothing shows before 300ms. Indicators are the only things allowed to move on their own ([../01-direction.md](../01-direction.md#visual-principles), principle 7). Reduced motion: the loading indicator holds a static shape and the text carries the state.

### Accessibility

- Android: content description _Chargement…_ (or the status text); live region polite.
- Web: `role="progressbar"` without a value (indeterminate) and `aria-label` _Chargement…_; the container being loaded has `aria-busy="true"`.

### Do / don't

| Do                                 | Don't                                    |
| ---------------------------------- | ---------------------------------------- |
| Wait 300ms before showing anything | Flash a spinner on every tap             |
| Static skeletons                   | Shimmering skeletons                     |
| Say what's happening after 2 s     | Leave an indicator spinning with no text |

## Pull to refresh

### What and where

Android lists where data can change on the server: Home, Activity, Comptes, Plan. Pulling sends the offline queue and refetches. Web: not used (data refreshes on window focus and after each change).

### Native mapping

Expo UI `PullToRefreshBox` wrapping the screen's list, with the M3 Expressive indicator (contained loading indicator).

### Tokens

| Part      | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Indicator | `ContainedLoadingIndicator` style: container `surfaceContainerHigh`, indicator `primary`, `size.pullToRefreshIndicator` (40, the M3 default; other contained indicators are 48). Not `primaryContainer`: on Home it appears over the hero card, and dark `primaryContainer` is `pocket.brand` itself (1.0:1), so the circle vanished; `surfaceContainerHigh` stands off the hero (5.0:1 light, 1.5:1 dark) and the page, and `primary` reads on it (5.0:1 light, 8.5:1 dark) |
| Position  | Below the top app bar, centered                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Threshold | Native default                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Behaviour

- Refresh ends as soon as both the queue flush and the refetch finish. If the refetch fails, a snackbar says _Le serveur ne répond pas. Réessaie dans un moment._ The sync status icon only reflects the queue: a refetch failure adds no count.
- No haptic (scrolling gestures get none, [../06-motion-haptics.md](../06-motion-haptics.md#haptics-android)).
- Reduced motion: native behaviour, without the morphing animation.

### Accessibility

Pull gestures aren't available to every user, so nothing depends on them: data also refreshes when a screen gains focus, and the sync item/icon has _Réessayer_. TalkBack users get the refreshed content without a gesture.

### Do / don't

| Do                                    | Don't                                       |
| ------------------------------------- | ------------------------------------------- |
| Use it on lists that show server data | Make it the only way to retry a failed sync |

## Not used in v1

| Component                                                                                                                                                                                             | Reason                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Tabs (primary and secondary tab rows)                                                                                                                                                                 | Two or three views use [segmented buttons](pocket-controls.md#segmented-buttons); no screen has more                            |
| Carousel, `HorizontalPager`                                                                                                                                                                           | Nothing in Pocket is browsed by swiping; pots and months are lists                                                              |
| Wavy progress (linear and circular)                                                                                                                                                                   | Pocket's progress bars are data; a wave reads as a value                                                                        |
| `LinearProgressIndicator` for data                                                                                                                                                                    | Line and pot progress are Pocket components with pencil/ink and overspend rules                                                 |
| Split button (`SplitButtonLayout`)                                                                                                                                                                    | No action in Pocket has a primary choice plus variants                                                                          |
| Connected button groups                                                                                                                                                                               | Segmented buttons and chips cover grouped choices                                                                               |
| `ElevatedButton`, `ElevatedCard`                                                                                                                                                                      | Shadows don't belong on a flat page ([../05-shape-elevation.md](../05-shape-elevation.md#elevation))                            |
| `OutlinedCard`                                                                                                                                                                                        | Outlines are for inputs, and dashed outlines mean planned; a solid card outline would add a third meaning                       |
| FABs of any size, FAB menu                                                                                                                                                                            | One action, the pocket [Add button](pocket-controls.md#add-button)                                                              |
| Floating toolbar (`HorizontalFloatingToolbar`)                                                                                                                                                        | No screen needs floating contextual actions; top bars and rows hold them                                                        |
| Navigation drawer (modal or standard)                                                                                                                                                                 | Four bottom destinations on Android; the web has the sidebar                                                                    |
| Bottom app bar                                                                                                                                                                                        | The navigation bar and the Add button fill the bottom                                                                           |
| Center-aligned and large flexible top app bars                                                                                                                                                        | Small and medium flexible cover every screen                                                                                    |
| Side sheets, standard (non-modal) bottom sheets                                                                                                                                                       | Web medium+ uses menus, dialogs and the list-detail pane instead                                                                |
| `BasicAlertDialog`                                                                                                                                                                                    | Android dialogs are confirmations only (`AlertDialog`); custom content goes in a sheet                                          |
| `DockedSearchBar`                                                                                                                                                                                     | Full-screen search on Android, an inline field on web                                                                           |
| `Slider`, `RangeSlider`                                                                                                                                                                               | Amounts and days are exact ([Sliders](#sliders))                                                                                |
| `DateTimePicker` (combined)                                                                                                                                                                           | Pocket never asks for a date and a time together                                                                                |
| Extended Add button on the rail, expanded rail                                                                                                                                                        | The sidebar takes over at 840px                                                                                                 |
| Toggle buttons (`IconToggleButton`, toggleable buttons)                                                                                                                                               | The Activity filter toggle is gone and the sidebar collapse control is a standard icon button ([Decisions](#decisions), 13)     |
| Expo UI buttons, icon buttons, `ExtendedFloatingActionButton`, `TextField`, `OutlinedTextField`, `ExposedDropdownMenuBox`, `SearchBar`, chips, `SegmentedButton`, `Checkbox`, `RadioButton`, `Switch` | Replaced by [Pocket controls](pocket-controls.md) on Android, to match the web and carry the press-down and field anatomy (D28) |
| `ListItem`, `Card`                                                                                                                                                                                    | Rows and pot tiles hold Pocket controls and shapes, so they are React Native (see [Lists](#lists), [Cards](#cards))             |

## Strings

Every label, content description and tooltip this file uses is in [../09-content.md](../09-content.md#controls-fields-and-spoken-labels).

## Decisions

Settled December 2026. Items 1 to 4 are build choices; check 2 on a device in M1.

1. **Medium flexible top app bar on Android.** Expo UI 58.1 only has the small `TopAppBar`. Pocket adds a small local Expo module (one Kotlin file) wrapping Compose's `MediumFlexibleTopAppBar` with its scroll behavior, so the collapsing title is the real M3 Expressive one. If it slips, the interim is the small `TopAppBar` with the large title as the first scrolling row.
2. **`NativeTabs` first, `NavigationBar` as fallback.** Start with `expo-router/unstable-native-tabs` (it keeps one back stack per tab). In M1, check on a device: filled selected icons, the indicator color (since the rebrand, the yellow `pocket.navIndicator`), labels always visible, Google Sans Flex labels. If any fails, switch to Expo UI `NavigationBar` in a custom tab layout; the screens don't change.
3. **Add button to Add.** A Reanimated container transform: the Add button's bounds grow into the full-screen Add (`spring.spatial.slow`), and the keypad accepts input from the first frame. Add stays a React Native screen.
4. **Date and time picker locale.** Pocket is French only, so it sets its per-app locale to `fr-FR` at the Android level. Compose pickers then start weeks on Monday and use French month and day names on any phone.
5. **Sidebar item height.** Items stay 32px, a documented exception in [../04-layout.md](../04-layout.md#fixed-sizes): it passes WCAG 2.5.8 at 24px and grows to 48px on touch.
6. ~~**Foundation rows.** Filled text fields with `corner.extraSmall` top corners; chips with the M3 default 1dp border.~~ Superseded by the rebrand: fields are `corner.medium` with the label above, chips have a 1.5dp `outlineVariant` border ([pocket-controls.md](pocket-controls.md), D30).
7. **Slider haptic.** v1 has no slider; the haptics table's row is now the time picker wheel.
8. **Icons.** `visibility` / `visibility_off` and `left_panel_close` / `left_panel_open` are in [../07-iconography.md](../07-iconography.md#states-and-actions).
9. **No web keyboard shortcuts.** The spec rules them out; standard widget keys only.
10. **One month list for every month choice.** The month switcher title, _À partir de_, _Jusqu’à_, _Compte pour_, overrides and the pot target all open the same list: a bottom sheet on Android and web compact, a popover listbox on web medium+. Each row: month name (with the year when it isn't the current one), dates, 8dp status dot, _Clôturé_ for closed months; the current month carries the highlighter; _Revenir à ce mois-ci_ sits at the top when away. No 3 × 4 grid and no M3 menu: budget months need their status and dates, and a list scrolls through years without a second control.
11. **Account picker.** From Add's account chip and transaction edit: a bottom sheet on Android and web compact, a popover listbox on web medium+, with the [Account row](pocket-components.md#account-row) picker variant. In forms (line editor _Compte par défaut_, transfer _De_ / _Vers_) it is the Pocket select trigger opening a menu whose items show avatar, name and balance.
12. **Pot tiles in one column, no other cards.** Pot tiles stack in one column at every width, `space.3` apart; there is no two-column grid on web. Cards are used for pot tiles only: Setup on web is a reading page, not a card.
13. **Activity bar without a filter toggle.** Activité's top bar holds the sync status, `search` and `more_vert` (_Faire le point_). The filter chips are always visible under the month switcher, in one horizontally scrolling row, so there is no `filter_list` toggle and no dot badge. That leaves no toggle button in v1; the web sidebar collapse control is a standard icon button with `aria-expanded`.
14. **Selected label on the navigation bar and rail.** `onSurface` in every theme: the label sits outside the pill, on the bar, where the pill's own content color vanishes in high contrast and M3's `secondary` reads lighter than the unselected `onSurfaceVariant` labels. Since the rebrand the pill is `pocket.navIndicator` and the icon `pocket.onNavIndicator` `FILL 1`.
15. **Web sync status is offline only.** The web has no offline queue, so its only sync state is offline (including an API silent for more than 10 s): an app-level banner, plus the sidebar item _Synchronisation_ (`cloud_off`, no count) at expanded, an icon-only status above _App Android_ on the rail at medium, and the banner alone at compact. No sending or failed state on web.
16. **Form dialog buttons.** Confirmation dialogs keep text buttons only. Form dialogs (web medium+: Add and the forms that are sheets on Android) end with an _Annuler_ text button and a primary confirming button, end-aligned. On Android the same forms are sheets with one full-width primary button and no _Annuler_ (drag, back and a scrim tap dismiss).
17. **Back to the current month on Android Home.** A standard icon button `today` (accessible name and tooltip _Revenir à ce mois-ci_) instead of the text button _Ce mois-ci_, which doesn't fit beside the switcher and `settings` at 360dp (about 412dp). Web keeps the text button.
18. **Three-button dialogs.** Stacked full-width text buttons on compact widths, destructive last (M3 behavior); side by side from medium.
19. **Dense text field.** 40px, label inline before the value, only where 04-layout allows it (the weekly check-in's balance on mouse-first web).
20. **The month list is a listbox.** Newest first, opened scrolled to the selected month, dates on every row as in the switcher; months that can't be chosen are disabled, not hidden.
21. **Sheet titles.** The trigger's label, except _Toutes les lignes_ (opened from _Autre…_) and _Choisir un mois_ (opened from the month switcher).
22. **Badge position.** On the icon's top-end corner, as M3: top `space.1` above the icon, start at the icon's end minus `space.3`.
23. **Add's options row scrolls.** Labelled chips are about 128dp (_Compte courant_ about 162dp), so the row is one horizontally scrolling chip group like Activity's filters; the line picker still wraps and never scrolls.
24. **Native containers, Pocket controls (rebrand).** This file keeps only containers and system UI; everything typed into or pressed moved to [pocket-controls.md](pocket-controls.md) (D28). Containers take the regenerated roles through the `Host`; where one can't take an override, the gap is reported with the closest themed fallback, never rebuilt.
25. **Yellow navigation indicator.** The navigation bar, rail and web sidebar mark the active destination with `pocket.navIndicator` (yellow; the olive of the dark highlighter in dark) and `pocket.onNavIndicator`, the highlighter's "now" (D25).
26. **The sidebar header** shows the pocket mark and the wordmark in _Encre_, and its Add button is the wide pocket; the sidebar itself stays `surfaceContainerLow`, not a brand surface (D24, D32).
