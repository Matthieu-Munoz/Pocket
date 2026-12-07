# System components

Every Material 3 (Expressive) component Pocket uses, how it is themed and configured, and the ones Pocket deliberately leaves out. The rule comes from the direction ([../01-direction.md](../01-direction.md#visual-principles), principle 6): **if Material 3 has the component, use it with Pocket's theme.** Pocket's own components (hero amount, keypad, line picker, line progress, and others) are in [pocket-components.md](pocket-components.md).

How the two apps render these components:

- **Android** renders them natively through **Expo UI (Jetpack Compose)**, `@expo/ui` 58.1. Every Compose tree sits inside a `Host` that receives Pocket's full color scheme through `colorOverrides` (light, dark, and the two high-contrast schemes from [../02-color.md](../02-color.md#material-3-color-roles)). Dynamic color is off. Components then pick their M3 default roles from that scheme; this file only lists a role when Pocket changes the default or when the default matters.
- **Web** has no component library. Each component is built with Tailwind from the same tokens (roles as CSS variables, `space.N`, `corner.*`, type roles, motion tokens) and the same anatomy. Where the web differs (hover, focus ring, native `<dialog>`, `<select>`, keyboard), the section says so.

Token names used below are defined in the foundations: colors in [../02-color.md](../02-color.md), type roles and amount styles in [../03-typography.md](../03-typography.md), `space.N` and fixed sizes in [../04-layout.md](../04-layout.md), `corner.*` and elevation levels in [../05-shape-elevation.md](../05-shape-elevation.md), springs and haptic constants in [../06-motion-haptics.md](../06-motion-haptics.md), icon names in [../07-iconography.md](../07-iconography.md), French strings in [../09-content.md](../09-content.md).

## Summary

| Component                                       | Android (native)                                                | Web                                                                  | Where Pocket uses it                               |
| ----------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------- |
| [Buttons](#buttons)                             | `Button`, `FilledTonalButton`, `OutlinedButton`, `TextButton`   | `<button>` with M3 anatomy                                           | Forms, flows, dialogs, empty states                |
| [Icon buttons](#icon-buttons)                   | `IconButton`, `FilledTonalIconButton`                           | `<button>` with icon + tooltip                                       | Top app bars, month switcher, rows                 |
| [FAB](#fab)                                     | `ExtendedFloatingActionButton`                                  | Same anatomy (compact), rail FAB (medium), sidebar button (expanded) | Home, Activity                                     |
| [Segmented buttons](#segmented-buttons)         | `SingleChoiceSegmentedButtonRow` + `SegmentedButton`            | Radio group or tab list styled as segments                           | Add (type), Plan / À venir, Reports                |
| [Toggle buttons](#toggle-buttons)               | `IconToggleButton`                                              | `<button aria-pressed>`                                              | Activity filter row, web sidebar collapse          |
| [Chips](#chips)                                 | `FilterChip`, `AssistChip`, `InputChip`, `SuggestionChip`       | `<button>` / `<span>` chips                                          | Add (lines, account, date, tags), Activity filters |
| [Text fields](#text-fields)                     | `TextField` (filled)                                            | Filled field built with tokens                                       | Every form                                         |
| [Search](#search)                               | `SearchBar` + `ExpandedFullScreenSearchBar`                     | Search field in the list pane                                        | Activity                                           |
| [Menus and selects](#menus-and-selects)         | `DropdownMenu`, `ExposedDropdownMenuBox`                        | Popover menu; native `<select>` for plain option lists               | Overflow actions, frequency, default account       |
| [Selection controls](#selection-controls)       | `Checkbox`, `RadioButton`, `Switch`                             | Native inputs restyled                                               | Setup, month close, line editor, settings          |
| [Sliders](#sliders)                             | `Slider`                                                        | `<input type="range">`                                               | None in v1                                         |
| [Date and time pickers](#date-and-time-pickers) | `DatePickerDialog`, `DateRangePickerDialog`, `TimePickerDialog` | Custom calendar popover or sheet                                     | Add, transaction edit, Activity period, reminders  |
| [Top app bars](#top-app-bars)                   | `TopAppBar` (small); medium flexible see builder note           | Page title (expanded), small bar (compact)                           | Every Android screen                               |
| [Navigation bar](#navigation-bar)               | expo-router `NativeTabs` (or Expo UI `NavigationBar`)           | Bottom bar at compact                                                | Android main navigation                            |
| [Navigation rail](#navigation-rail)             | Not used                                                        | Rail at medium width                                                 | Web medium                                         |
| [Web sidebar](#web-sidebar)                     | Not used                                                        | Pocket's Notion-like sidebar                                         | Web expanded and up                                |
| [Lists](#lists)                                 | `ListItem` in `LazyColumn`                                      | `<ul>` rows with the same anatomy                                    | Activity, Accounts, Settings, pickers, upcoming    |
| [Dividers](#dividers)                           | `HorizontalDivider`                                             | 1px rule                                                             | Long lists of the same kind                        |
| [Cards](#cards)                                 | `Card` (elevation 0)                                            | `<article>` / `<a>` tile                                             | Pot tiles, web setup container                     |
| [Bottom sheets](#bottom-sheets)                 | `ModalBottomSheet`                                              | `<dialog>` as sheet (compact), menu or dialog (medium+)              | Pickers, one-field forms                           |
| [Dialogs](#dialogs)                             | `AlertDialog`                                                   | `<dialog>` with `showModal()`                                        | Confirmations; web Add at medium+                  |
| [Snackbars](#snackbars)                         | `SnackbarHost` + `Snackbar`                                     | Live-region toast                                                    | Undo and confirmations                             |
| [Tooltips](#tooltips)                           | `Tooltip` (plain and rich)                                      | Popover on hover and focus                                           | Icon buttons, info icons, year grid cells          |
| [Badges](#badges)                               | `BadgedBox` + `Badge`                                           | Positioned `<span>`                                                  | Pending transfers, sync failures                   |
| [Progress and loading](#progress-and-loading)   | `LoadingIndicator`, `ContainedLoadingIndicator`                 | Same shapes in SVG/CSS                                               | Waits over 300ms                                   |
| [Pull to refresh](#pull-to-refresh)             | `PullToRefreshBox`                                              | Not used                                                             | Android lists                                      |

## Buttons

### What and where

Text-labelled actions. One filled button per screen region, the rest quieter.

| Variant      | Android             | Pocket uses it for                                                                                                                                                                                                                         |
| ------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Filled       | `Button`            | The one primary action of a form or flow: _Enregistrer_ (edit forms), _Continuer_ and _Commencer_ (Setup), _Clôturer juillet_ (Month close), _Faire le point_ (Weekly check-in entry), _Corriger le solde_ (sheet), _Se connecter_ (Login) |
| Filled tonal | `FilledTonalButton` | Secondary emphasis next to content: _Valider_ on a due bill row (Home upcoming), _C'est fait_ on a pending transfer (Accounts & pots), _Ajouter_ in the web sidebar, _Créer une poche_ (Accounts empty state)                              |
| Outlined     | `OutlinedButton`    | Two equal alternatives side by side: _Exporter en CSV_ / _Exporter en JSON_ (Settings)                                                                                                                                                     |
| Text         | `TextButton`        | Dismissive and low-emphasis actions: _Annuler_, _Passer_, all dialog buttons, _Effacer la recherche_, _Ajouter une ligne_ (empty group in Plan), _Prendre sur une autre ligne_, _Réessayer_                                                |

Not used: `ElevatedButton` (shadow on a flat page, see [Not used in v1](#not-used-in-v1)), split buttons, connected button groups (segmented buttons cover that job).

### Native mapping

- **Android:** the four Expo UI button components above. Shape morph on press is native (M3 Expressive).
- **Web:** `<button>` (or `<a>` when it navigates) with the same height, padding, corner, type and state layers. The state layer is a pseudo-element over the container in the content color at the opacities in [../02-color.md](../02-color.md#interaction-states).

### Sizes

M3 Expressive button sizes. Pocket uses two.

| Size            | Height                  | Padding (start/end) | Icon                | Label         | Pocket use                                                                                                          |
| --------------- | ----------------------- | ------------------- | ------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------- |
| Small (default) | 40dp, 48dp touch target | `space.4`           | 20dp, gap `space.2` | `labelLarge`  | Everything except below                                                                                             |
| Medium          | 56dp                    | `space.6`           | 24dp, gap `space.2` | `titleMedium` | The single primary action at the bottom of a full-screen flow on Android: Setup steps, Month close, Weekly check-in |

Extra small, large and extra large sizes are not used.

### Tokens

| Part                | Filled                                                    | Filled tonal           | Outlined                             | Text                         |
| ------------------- | --------------------------------------------------------- | ---------------------- | ------------------------------------ | ---------------------------- |
| Container           | `primary`                                                 | `secondaryContainer`   | none, 1dp `outline` border           | none                         |
| Label and icon      | `onPrimary`                                               | `onSecondaryContainer` | `onSurfaceVariant` (label `primary`) | `primary`                    |
| Destructive version | not allowed                                               | not allowed            | not allowed                          | label `error` (dialogs only) |
| Shape at rest       | `corner.full`                                             | `corner.full`          | `corner.full`                        | `corner.full`                |
| Shape pressed       | `corner.medium` (small), `corner.largeIncreased` (medium) | same                   | same                                 | same                         |
| Elevation           | 0                                                         | 0                      | 0                                    | 0                            |

Layout:

- Android full-screen forms and sheets: the primary button is full width (minus `space.4` margins), pinned at the bottom above the IME inset, in thumb reach ([../04-layout.md](../04-layout.md#android-compact-window)). A dismissive text button, when there is one, sits to its left or above it, never below.
- Web forms and dialogs: buttons end-aligned, dismissive first then confirming (left to right), `space.2` apart.
- Labels are verbs from [../09-content.md](../09-content.md#buttons-and-actions), sentence case, no trailing arrow, 40 characters max.

### States

| State              | Treatment                                                                                                                                                                                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default            | As above                                                                                                                                                                                                                                                                                 |
| Hover (web, mouse) | 8% state layer of the label color                                                                                                                                                                                                                                                        |
| Focus              | 10% state layer; web adds the focus ring: 2px `primary`, 2px offset, following `corner.full`                                                                                                                                                                                             |
| Pressed            | 10% state layer, ripple on Android, shape morph (`spring.spatial.fast`; web 250ms `cubic-bezier(0.34, 1.36, 0.64, 1)`)                                                                                                                                                                   |
| Disabled           | Container `onSurface` 12%, label `onSurface` 38%. Avoid it: prefer an enabled button that explains the problem on press (field error + `REJECT` haptic). Disabled is used only when the action makes no sense yet (_Continuer_ before a required Setup choice).                          |
| Loading (web only) | When a submit takes over 300ms: the icon (or the start of the label) is replaced by an 18px `CircularProgressIndicator` in the label color; width doesn't change; `aria-busy="true"`, `aria-disabled="true"`. Android forms save optimistically and close, so they never show a spinner. |

### Accessibility

- Role button (link when it navigates). The visible label is the accessible name; don't override it.
- Touch target 48 × 48dp minimum on Android and touch web; 40px on mouse-first web.
- Web: `Enter` and `Space` activate. The confirming button of a form is its submit button, so `Enter` in a field submits.

### Do / don't

| Do                                                          | Don't                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------- |
| One filled button per screen region                         | Two filled buttons side by side                            |
| _Supprimer_ as a text button with `error` label in a dialog | A filled red button                                        |
| _Clôturer juillet_ (verb + object from 09-content)          | _OK_, _Valider_ for anything but a due item, _Continuer →_ |
| Keep the button enabled and show why it can't proceed       | Grey out _Enregistrer_ with no explanation                 |

## Icon buttons

### What and where

Icon-only actions, mostly in top app bars and rows.

| Variant      | Android                 | Pocket uses it for                                                                                                                                                                               |
| ------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Standard     | `IconButton`            | Top bar actions (`search`, `settings`, `more_vert`, `close`, `arrow_back`), the month switcher (`chevron_left`, `chevron_right`), clearing a field (`close`), row trailing actions (`more_vert`) |
| Filled tonal | `FilledTonalIconButton` | Inline confirm on compact rows where a text button doesn't fit: `check` beside a due bill in dense web lists only                                                                                |

Toggleable icon buttons are in [Toggle buttons](#toggle-buttons). `FilledIconButton` and `OutlinedIconButton` are not used.

### Native mapping

- **Android:** Expo UI `IconButton` / `FilledTonalIconButton` with an Expo UI `Icon` (Material Symbols Rounded).
- **Web:** `<button>` containing the Material Symbols glyph, `aria-label` from the table below, plus a plain [tooltip](#tooltips).

### Tokens

| Part       | Value                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size       | Small: 40dp container, 24dp icon, 48dp touch target. Web mouse-first: 40px container and target.                                                           |
| Width      | Default (not narrow or wide)                                                                                                                               |
| Icon color | Standard: `onSurfaceVariant`; in a top app bar, the bar's action color (`onSurfaceVariant`). Filled tonal: `onSecondaryContainer` on `secondaryContainer`. |
| Shape      | `corner.full`, morphs to `corner.medium` pressed                                                                                                           |
| Icon axes  | `FILL 0`, `wght 400`, `GRAD 0` light / `−25` dark ([../07-iconography.md](../07-iconography.md#icon-set))                                                  |

### States

Hover 8%, focus 10% + web focus ring (2px `primary`, 2px offset, circular), pressed 10% + ripple + morph, disabled icon `onSurface` 38%. Month switcher's `chevron_right` is disabled only past the last month that has a plan (never in practice) and `chevron_left` before the first budget month.

### Accessibility

Every icon button has a content description (Android) / `aria-label` (web), in French:

| Icon                             | Label                             |
| -------------------------------- | --------------------------------- |
| `arrow_back`                     | _Retour_                          |
| `close` (screen)                 | _Fermer_                          |
| `close` (clear a field)          | _Effacer_                         |
| `search`                         | _Rechercher_                      |
| `settings`                       | _Réglages_                        |
| `more_vert`                      | _Plus d'actions_                  |
| `chevron_left` / `chevron_right` | _Mois précédent_ / _Mois suivant_ |
| `check` (due bill)               | _Valider_                         |

Web: plain tooltip on hover and focus repeats the label. Android: long-press shows the same tooltip.

### Do / don't

| Do                                                           | Don't                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------ |
| Use the icon from the vocabulary in 07-iconography           | Pick a synonym icon for an existing meaning            |
| Put a third or fourth top bar action in the `more_vert` menu | Show more than two action icons in a small top app bar |
| Give every icon button a French label                        | Rely on the icon alone for TalkBack                    |

## FAB

### What and where

The one floating action: add an expense. Shown on **Home** and **Activity** only. Plan, Comptes and detail screens have no FAB.

### Native mapping

| Platform      | Component                                                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android       | Expo UI `ExtendedFloatingActionButton` with `ExtendedFloatingActionButton.Icon` (`add`) and `.Text` (_Dépense_). The `expanded` prop collapses it to a 56dp FAB on scroll down and expands it on scroll up. |
| Web compact   | Same anatomy, fixed bottom-right above the navigation bar                                                                                                                                                   |
| Web medium    | The [navigation rail](#navigation-rail)'s FAB: icon only, 56px, at the top of the rail                                                                                                                      |
| Web expanded+ | No FAB: the sidebar's _Ajouter_ filled tonal button replaces it ([Web sidebar](#web-sidebar))                                                                                                               |

### Variants

Extended FAB (expanded / collapsed) only. Small, large and medium (80dp) FABs, the FAB menu and the floating toolbar are not used.

### Tokens

| Part           | Value                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container      | `primaryContainer` (M3 default)                                                                                                                   |
| Icon and label | `onPrimaryContainer`                                                                                                                              |
| Height         | 56dp (extended and collapsed); collapsed is 56 × 56dp                                                                                             |
| Icon           | `add`, 24dp                                                                                                                                       |
| Label          | _Dépense_, `labelLarge`                                                                                                                           |
| Padding        | `space.4` start/end, `space.3` icon-to-label                                                                                                      |
| Shape          | `corner.large` (16)                                                                                                                               |
| Elevation      | Level 3 (6dp), level 4 (8dp) pressed. Web: `level3` / `level4` shadows.                                                                           |
| Position       | `space.4` from the right edge, `space.4` above the navigation bar. Lists end with `space.20` bottom padding so the FAB never covers the last row. |

Why `primaryContainer` and not `primary`: the FAB is always on screen, and the filled `primary` color is kept for the single primary button of a flow. A lavender container with _Encre_ content still reads as Pocket's action color without competing with the hero's highlighter.

### Behaviour

- **Scroll:** collapses after a scroll down of more than 8dp; expands on any scroll up and when the list is at the top. Animated with `spring.spatial.default` (width) and `spring.effects.fast` (label fade).
- **Open Add:** container transform, the FAB grows into the Add screen (`spring.spatial.slow`); saving reverses it into the FAB ([../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens)). Web: Add opens as a dialog (compact: full-screen page).
- **Snackbar:** when a snackbar shows, the FAB moves up by the snackbar's height + `space.2` with `spring.spatial.default`, and back down when it leaves.
- **Hidden:** while the IME is open, while Activity's full-screen search is open, and while a sheet or dialog covers the screen.
- **Haptic:** none (opening a screen gets no haptic).

### States

Hover 8% (web, mouse), focus 10% + focus ring (2px `primary`, 2px offset, `corner.large`), pressed 10% + ripple + elevation level 4. Never disabled.

### Accessibility

- Expanded: accessible name _Dépense_ is too short out of context, so the content description is always _Ajouter une dépense_ (09-content), expanded or collapsed.
- Collapsed: same description; tooltip on long-press (Android) and hover/focus (web).
- Web keyboard: the FAB is in the tab order after the main content's first control.
- Target 56dp, above the 48dp minimum.

### Do / don't

| Do                                           | Don't                                                    |
| -------------------------------------------- | -------------------------------------------------------- |
| One FAB, for adding an expense               | A FAB on Plan or Comptes for "new line" or "new account" |
| Collapse on scroll down, expand on scroll up | Hide the FAB entirely on scroll                          |
| Move the FAB above the snackbar              | Let the snackbar cover the FAB                           |

## Segmented buttons

### What and where

Two or three mutually exclusive options or views. Pocket has no M3 Tabs component; segmented buttons do that job.

| Where          | Segments                          | Kind                                                                                                                                                 |
| -------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add            | _Dépense_ / _Revenu_ / _Virement_ | Form choice. _Remboursement_ is a switch in the expense's options, not a fourth segment ([pocket-components.md](pocket-components.md#entry-options)) |
| Plan (Android) | _Plan_ / _À venir_                | View switch (shared axis X, [../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens))                                          |
| À venir (web)  | _Les mois à venir_ / _Vue année_  | View switch                                                                                                                                          |
| Reports        | _Par mois_ / _Par groupe_         | View switch                                                                                                                                          |

Four or more options use radio buttons ([Selection controls](#selection-controls)) or an exposed dropdown ([Menus and selects](#menus-and-selects)), never a 4-segment row.

### Native mapping

- **Android:** `SingleChoiceSegmentedButtonRow` with `SegmentedButton` children, label only. The native selected segment shows a `check` icon.
- **Web:** visually the same row. Semantics depend on the kind: form choice → `role="radiogroup"` with `role="radio"` segments; view switch → `role="tablist"` / `role="tab"` / `role="tabpanel"`.

### Variants

Single choice, label only. `MultiChoiceSegmentedButtonRow` is not used (multi-select filters are [chips](#chips)). Segments with icons are not used.

### Tokens

| Part       | Value                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------- |
| Height     | 40dp, 48dp touch target                                                                         |
| Width      | Full width on Android (equal segments); intrinsic on web, minimum 96px per segment              |
| Outline    | 1dp `outline` (M3 default), shared between segments                                             |
| Shape      | Row `corner.full` (outer ends), inner edges square                                              |
| Unselected | Container transparent, label `onSurface`                                                        |
| Selected   | Container `secondaryContainer`, label and `check` `onSecondaryContainer`                        |
| Label      | `labelLarge`                                                                                    |
| Spacing    | Sits `space.3` below the top app bar (Android) or the page title (web), `space.6` above content |

### States

Hover 8%, focus 10% + web focus ring (inset 2px `primary`, following the segment's shape), pressed 10% + ripple. Selection change: container fill with `spring.effects.fast`, check icon draws in. Haptic `SEGMENT_TICK`. Disabled segments are not used.

### Accessibility

- Android: TalkBack announces each segment as a radio button with its selected state, and "1 sur 3".
- Web radiogroup: `Tab` enters the group on the selected segment, arrow keys move and select. Web tablist: arrow keys move and activate (automatic activation, content is local), `Home`/`End` jump.
- Selected is never color only: the check icon marks it.

### Do / don't

| Do                                      | Don't                                      |
| --------------------------------------- | ------------------------------------------ |
| Two or three short labels               | Four segments, or labels that wrap         |
| Use it to switch views on the same data | Use it for navigation between destinations |
| Keep the label-only native check        | Add icons and drop the check               |

## Toggle buttons

### What and where

An icon button with an on/off state, for a view option that isn't a setting. Two uses:

| Where                                                 | Icon                                   | Off / on                               |
| ----------------------------------------------------- | -------------------------------------- | -------------------------------------- |
| Activity top bar (Android) and list pane header (web) | `filter_list`                          | Shows or hides the filter chip row     |
| Web sidebar header                                    | `left_panel_close` / `left_panel_open` | Collapses the sidebar to 0 or opens it |

Settings and flags (_Automatique_, _Abonnement_, _Report_) are [switches](#selection-controls), not toggle buttons.

### Native mapping

- **Android:** Expo UI `IconToggleButton`.
- **Web:** `<button aria-pressed="true|false">` (filter) or `<button aria-expanded aria-controls>` (sidebar, because it shows and hides a region).

### Tokens

| Part      | Off                          | On                                                                                                                              |
| --------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Container | none                         | `secondaryContainer`                                                                                                            |
| Icon      | `onSurfaceVariant`, `FILL 0` | `onSecondaryContainer`, `FILL 1`                                                                                                |
| Shape     | `corner.full`                | `corner.medium` (selected toggles stay in the squarer shape, [../05-shape-elevation.md](../05-shape-elevation.md#corner-scale)) |
| Size      | 40dp, 48dp target            | same                                                                                                                            |

### States

Hover 8%, focus 10% + ring, pressed 10% + morph (`spring.spatial.fast`). The filter toggle shows a dot [badge](#badges) when filters are active and the row is hidden, so active filters are never invisible.

### Accessibility

Labels: _Filtrer_ (filter); _Masquer la barre latérale_ / _Afficher la barre latérale_ (sidebar). TalkBack announces "activé/désactivé".

### Do / don't

| Do                                           | Don't                                 |
| -------------------------------------------- | ------------------------------------- |
| Fill the icon and change the shape when on   | Rely on a color change alone          |
| Use a switch for anything saved as a setting | Use a toggle button for _Automatique_ |

## Chips

### What and where

Compact choices and entries. Pocket uses all four M3 chip types, each for one job.

| Type       | Android          | Pocket uses it for                                                                                                                                                                                                                        |
| ---------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filter     | `FilterChip`     | **Line picker** on Add (single select; the component is specified in [pocket-components.md](pocket-components.md) as "Line picker", this section is its base); Activity filters (_Ligne_, _Compte_, _Étiquettes_, _Période_, _Hors plan_) |
| Assist     | `AssistChip`     | Add's quick fields that open a picker: account (`account_balance_wallet` + account name), date (`calendar_today` + _Aujourd'hui_), _Payé avec la poche…_ when a pot is chosen                                                             |
| Input      | `InputChip`      | Tags already added to a transaction (Add, transaction edit), each with a `close` trailing icon                                                                                                                                            |
| Suggestion | `SuggestionChip` | Recent tags offered under the tag field                                                                                                                                                                                                   |

### Native mapping

- **Android:** the four Expo UI chips, laid out in a `FlowRow` (wrap) or `LazyRow` (single scrolling row, Add's line picker).
- **Web:** filter and assist chips are `<button>` (`aria-pressed` for filter chips); input chips are a `<span>` with a nested remove `<button>`; suggestion chips are `<button>`.

### Tokens

| Part                                    | Value                                                                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height                                  | 32dp, 48dp touch target (padding extends the hit area, not the chip)                                                                                                            |
| Shape                                   | `corner.small` (8)                                                                                                                                                              |
| Label                                   | `labelLarge`, one line, ellipsis after 24 characters                                                                                                                            |
| Leading content                         | 18dp icon, or a 24dp group avatar for line chips ([../07-iconography.md](../07-iconography.md#avatars))                                                                         |
| Padding                                 | `space.2` with leading content, `space.4` without; `space.1` icon-to-label                                                                                                      |
| Gap between chips                       | `space.2` horizontal, `space.2` vertical (wrap)                                                                                                                                 |
| Unselected (filter, assist, suggestion) | No fill, 1dp `outlineVariant` border (M3 default), label `onSurfaceVariant`, icon `primary` (assist) / `onSurfaceVariant`                                                       |
| Selected filter                         | Container `secondaryContainer`, no border, label `onSecondaryContainer`, leading `check` (`FILL 1`) replaces the icon; a line chip keeps its avatar and adds the check after it |
| Input chip                              | Container none, 1dp `outlineVariant`, label `onSurfaceVariant`, trailing `close` 18dp                                                                                           |
| Elevation                               | 0 (elevated chips not used)                                                                                                                                                     |

Group colors appear only inside the 24dp avatar, never as the chip's fill ([../02-color.md](../02-color.md#group-colors)). The highlighter never appears on a chip.

Activity filter chips that open a picker (_Ligne_, _Compte_, _Étiquettes_, _Période_) carry a trailing `expand_more`; when a value is chosen they show it (_Courses_, _Livret A_, _5 déc. → 4 janv._) and become selected.

### States

| State       | Treatment                                                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer                                                                                                                         |
| Focus       | 10% + focus ring (2px `primary`, 2px offset, `corner.small`)                                                                           |
| Pressed     | 10% + ripple                                                                                                                           |
| Selected    | Fill `spring.effects.fast`, check draws in ([../06-motion-haptics.md](../06-motion-haptics.md#smaller-moments)); haptic `SEGMENT_TICK` |
| Disabled    | Label `onSurface` 38%, border `onSurface` 12%. Not used in v1.                                                                         |

### Accessibility

- Filter chips: TalkBack announces "sélectionné"; web `aria-pressed`. The line picker is a single-select group: wrap it in `role="radiogroup"` on web with chips as `role="radio"` (see pocket-components.md).
- Input chips: the remove button's label is _Retirer « [étiquette] »_. Web: `Backspace` in the empty tag field removes the last chip.
- Chips are in reading order; arrow keys are not required (each chip is a tab stop), except in the line picker radiogroup.

### Do / don't

| Do                                           | Don't                                            |
| -------------------------------------------- | ------------------------------------------------ |
| Use the chip type that matches the job above | Use filter chips as buttons that trigger actions |
| Show the group avatar inside a line chip     | Fill a chip with the group color                 |
| Keep chips to one line                       | Let a chip label wrap                            |

## Text fields

### What and where

Every typed input except the Add amount (Pocket's keypad, [pocket-components.md](pocket-components.md)). Examples: description and tags on Add; name, amount, _Prélevé le_ / _Reçu le_ in the line editor (Plan); _Solde affiché par ta banque_ (Corriger le solde); pot name and target (Accounts & pots); account names and starting balances (Setup); password (Login).

### Native mapping

- **Android:** Expo UI `TextField` (the **filled** field). `OutlinedTextField` and `BasicTextField` are not used.
- **Web:** the same filled anatomy built with tokens: `<label>` + `<input>` in a container, floating label, active indicator line, supporting text below.

### Anatomy

```
┌──────────────────────────────────┐  corner.extraSmall top corners, square bottom
│ Label (floats up when filled)    │  container surfaceContainerHigh
│ Value                     suffix │
└━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┘  active indicator line
  Supporting or error text
```

### Variants

| Variant                  | Use                                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Single line              | Default                                                                                                     |
| Multi-line (max 4 lines) | Description                                                                                                 |
| Amount                   | Numeric keyboard with decimal comma, suffix `€`, value in `amount.body` with tabular figures, right aligned |
| Day                      | Numeric keyboard, 1 to 31 (_Prélevé le_)                                                                    |
| Password                 | Trailing toggle icon button `visibility` / `visibility_off`                                                 |
| With leading icon        | Only where the icon carries meaning (`sell` in the tag field, `search` in search)                           |

Values typed into an amount field are upright even when they are planned amounts: slanted text under a caret is hard to edit. The saved value is shown in pencil everywhere else.

### Tokens

| Part             | Value                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Container        | `surfaceContainerHigh` (Pocket's "input / well" surface; Compose's default is `surfaceContainerHighest`, so set it through the field colors) |
| Height           | 56dp single line                                                                                                                             |
| Shape            | `corner.extraSmall` (4) top corners, 0 bottom                                                                                                |
| Padding          | `space.4` start/end; label and value per M3                                                                                                  |
| Label            | Resting `bodyLarge` `onSurfaceVariant`; floated `bodySmall`                                                                                  |
| Value            | `bodyLarge` `onSurface` (amounts: `amount.body`)                                                                                             |
| Placeholder      | `bodyLarge` `onSurfaceVariant`, only when there's no label to float (_Ajouter une description_)                                              |
| Active indicator | 1dp `onSurfaceVariant` unfocused, 2dp `primary` focused, 2dp `error` in error                                                                |
| Supporting text  | `bodySmall` `onSurfaceVariant`, `space.1` below, `space.4` start inset                                                                       |
| Cursor           | `primary`                                                                                                                                    |
| Spacing          | Fields stacked `space.3` apart within a group, `space.6` between groups ([../04-layout.md](../04-layout.md#spacing-scale))                   |
| Width            | Full width on Android; on web, max `68ch` and 360px for short fields (amount, day)                                                           |

### States

| State       | Treatment                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default     | As above                                                                                                                                                                                                                                                                                                                                        |
| Hover (web) | Container gets an 8% `onSurface` state layer                                                                                                                                                                                                                                                                                                    |
| Focus       | Indicator 2dp `primary`, label `primary`. The indicator is the focus signal; no extra ring on web (the 2dp line meets the 3:1 non-text contrast).                                                                                                                                                                                               |
| Disabled    | Container `onSurface` 4%, content `onSurface` 38%. Read-only data is shown as text, not as a disabled field.                                                                                                                                                                                                                                    |
| Error       | Label, indicator, supporting text and cursor `error`; trailing `error` icon; message from [../09-content.md](../09-content.md#errors) (_Indique un montant_, _Donne un nom à cette ligne_, _Choisis un jour entre 1 et 31_, _La fin doit être après le début_, _Mot de passe incorrect_). Haptic `REJECT` on the save attempt that triggers it. |

Validation runs on save and on leaving a field that was already in error, never on every keystroke of a fresh field. The first field in error receives focus.

### Accessibility

- The label is the accessible name; supporting and error text are linked (`aria-describedby` on web; Compose's supporting text on Android). Errors are announced (`aria-invalid="true"` + the message in a polite live region on web).
- Labels always visible (floated), never placeholder-only.
- Android: `imeAction` _next_ between fields and _done_ on the last; the IME inset keeps the field and the primary button visible.
- Web: `autocomplete="current-password"` on login, `inputmode="decimal"` on amounts, `inputmode="numeric"` on days.

### Do / don't

| Do                                                          | Don't                                           |
| ----------------------------------------------------------- | ----------------------------------------------- |
| Use the filled field everywhere, Android and web            | Mix filled and outlined fields                  |
| Put the error message under the field, in the field's words | Show a dialog or a red banner for a field error |
| Use the keypad for the Add amount                           | Open the system keyboard for the main amount    |

## Search

### What and where

Search in **Activity**: by text, amount, line, tag, account and date range. Matches are highlighted in the results with `pocket.highlight` (the one exception to "one highlight per screen", [../02-color.md](../02-color.md#the-highlighter-where-its-allowed)).

### Native mapping

| Platform    | Component                                                                                                                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android     | `search` icon button in Activity's top app bar opens `ExpandedFullScreenSearchBar`: the input at the top, the filter chip row under it, results grouped by day below. Back or `arrow_back` closes it. |
| Web compact | Same: full-screen search page                                                                                                                                                                         |
| Web medium+ | A search field at the top of Activity's list pane, always visible; results replace the list in place                                                                                                  |

`DockedSearchBar` is not used.

### Tokens

| Part                    | Value                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| Input container         | `surfaceContainerHigh`, `corner.full`, 56dp (Android), 48px (web)                                             |
| Leading icon            | `search` 24dp `onSurfaceVariant` (Android full-screen: `arrow_back`)                                          |
| Trailing                | `close` icon button (_Effacer_) when there's text                                                             |
| Placeholder             | _Rechercher une opération_, `bodyLarge` `onSurfaceVariant`                                                    |
| Input text              | `bodyLarge` `onSurface`                                                                                       |
| Expanded view container | `surfaceContainerHigh` (M3 default for the full-screen view) on Android; `surface` page on web                |
| Match highlight         | Background `pocket.highlight`, text `pocket.onHighlight`, `corner.extraSmall`, on the matched characters only |
| Results                 | [Lists](#lists) anatomy with day headers                                                                      |

### States

Hover 8% (web), focus: container keeps its color, caret `primary`, web focus ring on the container (2px `primary`, 2px offset, `corner.full`). Typing filters after 150ms without input. No results: the empty state from 09-content (_Aucune opération pour « vétérinaire »_ + text button _Effacer la recherche_).

### Accessibility

- Web: `role="search"` landmark containing `<input type="search">` with `aria-label` _Rechercher une opération_; the result count is announced in a polite live region (_12 opérations_). `Escape` clears, then blurs. No app keyboard shortcuts (the spec rules them out).
- Android: TalkBack announces the result count after typing stops.
- Highlighting is not the only signal: results are already filtered to matches.

### Do / don't

| Do                                         | Don't                                        |
| ------------------------------------------ | -------------------------------------------- |
| Let amounts be searched as typed (_12,40_) | Require a filter to search by amount         |
| Highlight every match in results           | Highlight anything else on the search screen |

## Menus and selects

### What and where

| Use                                                                                                                                                                             | Android                                                  | Web                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overflow actions (`more_vert`): line detail (_Archiver_, _Supprimer_), transaction detail (_Supprimer_), account detail (_Corriger le solde_, _Archiver_), Plan (_Abonnements_) | `DropdownMenu` anchored to the icon button               | Popover menu (`role="menu"`) anchored to the button                                                                                                 |
| Plain option list in a form: _Fréquence_, start day, _Compte par défaut_, group in the line editor                                                                              | `ExposedDropdownMenuBox` (read-only filled field + menu) | Native `<select>` styled as the filled field; customizable select (`appearance: base-select`) where the browser supports it, plain native otherwise |
| Option list with avatars or many items: account and line pickers on Add, month pickers (_À partir de_, _Jusqu'à_, _Compte pour_)                                                | [Bottom sheet](#bottom-sheets)                           | Compact: sheet. Medium+: popover listbox (`role="listbox"`) anchored to the chip or field                                                           |

### Tokens

| Part                    | Value                                                                                                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container               | `surfaceContainer` (M3 default)                                                                                                                                                                                      |
| Shape                   | Container `corner.medium` (12): items have `corner.small` (8) with a `space.1` inset, so the nested-corner rule gives 12 ([../05-shape-elevation.md](../05-shape-elevation.md#corner-scale)). Android: native shape. |
| Elevation               | Level 2 (3dp); web `level2` shadow                                                                                                                                                                                   |
| Item height             | 48dp (Android and touch web), 40px (mouse-first web)                                                                                                                                                                 |
| Item padding            | `space.3` start/end                                                                                                                                                                                                  |
| Item label              | `labelLarge` `onSurface`                                                                                                                                                                                             |
| Item icon               | 20dp leading, `onSurfaceVariant`                                                                                                                                                                                     |
| Selected item (selects) | `secondaryContainer` fill, `onSecondaryContainer` label, trailing `check`                                                                                                                                            |
| Destructive item        | _Supprimer_ label in `error`, icon `delete` in `error`, always last, separated by a `HorizontalDivider`                                                                                                              |
| Width                   | Min 112dp, max 280dp; web select fills the field width                                                                                                                                                               |
| Exposed field           | Same as [Text fields](#text-fields), trailing `expand_more`, rotates 180° when open (`spring.spatial.fast`)                                                                                                          |

### States

Hover 8% on items (web), focus 10% (keyboard focus on items, no ring inside menus: the state layer is the focus indicator, plus `secondaryContainer` for the selected value), pressed 10% + ripple. Open: scale from 0.9 + fade, `spring.spatial.fast`; close: exit 150ms. Disabled items are hidden instead.

### Accessibility

- Web menu: `aria-haspopup="menu"` + `aria-expanded` on the trigger; arrow keys move, `Enter` activates, `Escape` closes and returns focus to the trigger, type-ahead jumps by first letter.
- Web listbox: `aria-activedescendant` pattern; selection with `Enter`, the field shows the chosen value.
- Native `<select>` keeps the platform picker on touch devices, which is the right control there.
- Android: TalkBack reads "menu déroulant", items as buttons; exposed dropdowns announce the current value.

### Do / don't

| Do                                                        | Don't                                            |
| --------------------------------------------------------- | ------------------------------------------------ |
| Put destructive actions last, in `error`, after a divider | Put _Supprimer_ first in an overflow menu        |
| Use a sheet when options need avatars or search           | Cram 30 lines into a dropdown                    |
| Use native `<select>` on web for plain text options       | Rebuild a select that loses touch-device pickers |

## Selection controls

### Checkbox

|             |                                                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**   | Setup's _Ce qui s'est déjà passé ce mois-ci_ step (income and dated lines that already happened, each checked or not, with an editable amount); Setup's starter groups (keep or drop each); Weekly check-in's optional balance check. |
| **Android** | `Checkbox` in a `ListItem` trailing or leading slot; the whole row toggles it.                                                                                                                                                        |
| **Web**     | `<input type="checkbox">` restyled: 18px box, `corner.extraSmall`-ish 2px radius (M3), inside a 40px target.                                                                                                                          |
| **Tokens**  | Unchecked: 2dp `onSurfaceVariant` border. Checked: `primary` fill, `onPrimary` check. Error: `error` border and fill. Disabled: `onSurface` 38%.                                                                                      |
| **States**  | Hover 8% circular state layer (40dp), focus 10% + ring (web, circular), pressed 10% + ripple; check draws with `spring.spatial.fast`.                                                                                                 |
| **A11y**    | Row is the target (min 56dp). Label is the row text. TalkBack "case cochée / non cochée". Web `Space` toggles.                                                                                                                        |

`TriStateCheckbox` is not used (no select-all in v1).

### Radio button

|             |                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**   | Month close: _Mettre dans une poche_ / _Garder pour [mois suivant]_ (positive leftover), _Garder pour [mois suivant]_ / _Couvrir avec une poche_ (negative); line kind in the line editor (_Revenu_, _Charge_, _Dépense courante_, _Épargne_, each row with its kind icon from 07); budget month start day options in Setup when shown as a short list. |
| **Android** | `RadioButton` in a `ListItem` leading slot, rows wrapped in a selectable group.                                                                                                                                                                                                                                                                         |
| **Web**     | `<input type="radio">` in a `<fieldset>` with a `<legend>`; restyled 20px circle.                                                                                                                                                                                                                                                                       |
| **Tokens**  | Unselected: 2dp `onSurfaceVariant` ring. Selected: `primary` ring and dot. Disabled: `onSurface` 38%.                                                                                                                                                                                                                                                   |
| **States**  | Hover 8%, focus 10% + web ring, pressed 10%; dot scales in with `spring.spatial.fast`. Haptic `SEGMENT_TICK` on Android.                                                                                                                                                                                                                                |
| **A11y**    | Group label (`fieldset`/`legend` on web; a heading the group references on Android). Arrow keys move selection on web. TalkBack "1 sur 2".                                                                                                                                                                                                              |

### Switch

|             |                                                                                                                                                                                                                                   |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**   | Line editor: _Automatique_ (helper _Enregistré tout seul le jour prévu._), _Abonnement_, _Reporter le reste au mois suivant_. Add: _Payé avec la poche…_. Settings: _Rappel quotidien_, _Point de la semaine_, _Clôture du mois_. |
| **Android** | `Switch` with `SwitchThumbContent` showing `check` when on (M3 Expressive). No icon when off.                                                                                                                                     |
| **Web**     | `<button role="switch" aria-checked>` (or `<input type="checkbox" switch>` where supported), same anatomy.                                                                                                                        |
| **Anatomy** | Track 52 × 32dp, `corner.full`. Thumb 16dp off, 24dp on, 28dp pressed.                                                                                                                                                            |
| **Tokens**  | On: track `primary`, thumb `onPrimary`, icon `onPrimaryContainer` 16dp. Off: track `surfaceContainerHighest`, 2dp `outline` border, thumb `outline`. Disabled: track and thumb `onSurface` at 12% / 38%.                          |
| **States**  | Hover 8% on the thumb's 40dp state layer, focus 10% + web ring around the track, pressed thumb grows to 28dp. Thumb moves with `spring.spatial.fast`. Haptic `TOGGLE_ON` / `TOGGLE_OFF`.                                          |
| **A11y**    | The row is the target; the switch sits trailing in a `ListItem` with the label as headline and the helper as supporting text. TalkBack "activé / désactivé". Web `Space` toggles. The `check` icon means state isn't color only.  |

Switches apply immediately in Settings (no save button); in the line editor they are part of the form and saved with _Enregistrer_.

### Do / don't

| Do                                                                                        | Don't                                           |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Switch for on/off flags and settings                                                      | Checkbox for a setting that applies immediately |
| Radio for one choice among 4 or more listed options, or when each option needs a sentence | Segmented buttons for the four line kinds       |
| Make the whole row the target                                                             | Make users hit the 20dp control                 |

## Sliders

### What and where

**Not used in v1.** Every number in Pocket is exact money or an exact day, typed or picked; a slider would make amounts approximate ("Exact", [../01-direction.md](../01-direction.md#personality)). Rollover is on/off ([../../spec/02-concepts.md](../../spec/02-concepts.md#rollover)), and reminder times use the [time picker](#date-and-time-pickers).

If a later feature needs one (for example a what-if amount), use Expo UI `Slider` on Android and `<input type="range">` on web with: active track `primary`, inactive track `secondaryContainer`, handle `primary` (M3 Expressive bar handle, 4dp wide, 44dp tall), value label `inverseSurface` / `inverseOnSurface` in `labelLarge`, steps haptic `SEGMENT_FREQUENT_TICK`, and always a text field beside it for the exact value. `RangeSlider` is not used.

## Date and time pickers

### What and where

| Use                                                                         | Picker                                                                                                                        |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Add: date of the expense                                                    | Quick choices first in a [bottom sheet](#bottom-sheets): _Aujourd'hui_, _Hier_, _Autre date…_; the last opens the date picker |
| Transaction edit (Activity)                                                 | Date picker                                                                                                                   |
| Pot target date (Accounts & pots)                                           | Month list (see below)                                                                                                        |
| Activity filter _Période_                                                   | Date range picker                                                                                                             |
| _À partir de_, _Jusqu'à_, _Compte pour_, month override (Plan, transaction) | Month list (see below)                                                                                                        |
| Reminder times (Settings)                                                   | Time picker                                                                                                                   |

**Month list.** M3 has no month picker. Months are chosen from a list of budget months (_Juillet_, _Août_, … _Juillet 2027_): a sheet on Android and web compact, a popover listbox on web medium+ ([Menus and selects](#menus-and-selects)). The current month is marked with the highlighter (`pocket.highlight` behind the name), closed months show a filled dot and are disabled where a closed month can't be chosen.

### Native mapping

|            | Android                                                                                           | Web                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Date       | `DatePickerDialog` (variant `picker`, `showVariantToggle` on so the text input mode is available) | The field accepts typed _dd/mm/yyyy_; a `calendar_today` icon button opens a calendar: popover at medium+, sheet at compact |
| Date range | `DateRangePickerDialog`                                                                           | Same calendar with two-click range selection                                                                                |
| Time       | `TimePickerDialog`, 24-hour, input mode toggle available                                          | `<input type="time">` styled as a filled field (24-hour follows the `fr-FR` locale)                                         |

### Configuration

- **French locale, Monday first.** The Compose picker takes month names, weekday initials and first day of week from the locale. Pocket sets the app locale to `fr-FR` so the picker shows _lundi_ first regardless of the phone's region (see [Decisions](#decisions)).
- **Date format** in the input mode and headline: _07/12/2026_ and _Lundi 7 décembre_ ([../03-typography.md](../03-typography.md#dates-and-time)).
- **Range limits:** transactions can't be dated in the future beyond today on Add (planned things live in the plan); edits allow any past date.
- **Buttons:** _Annuler_ and _OK_ (text buttons).
- **Today:** the native picker marks today with its own ring (`todayDateBorderColor`, `primary`). Pocket keeps that ring on Android and does not paint the highlighter inside the native picker. Pocket-built calendars (web calendar, month list) mark today with `pocket.highlight`, as allowed in [../02-color.md](../02-color.md#the-highlighter-where-its-allowed).

### Tokens

| Part                 | Value                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Container            | `surfaceContainerHigh` (M3 default), `corner.extraLarge` (28), elevation level 3                                                            |
| Headline             | `headlineSmall` (Android native: `headlineLarge` in the picker header is the M3 default and stays)                                          |
| Weekday initials     | `bodySmall` `onSurface`                                                                                                                     |
| Day                  | `bodyLarge`, 40dp cell, `corner.full`                                                                                                       |
| Selected day         | `primary` fill, `onPrimary` text                                                                                                            |
| Range                | `secondaryContainer` band between the ends, ends `primary`                                                                                  |
| Today (web calendar) | `pocket.highlight` circle, `pocket.onHighlight` text; when today is also selected, `primary` wins and a 2dp `pocket.highlight` ring remains |
| Time dial            | Container `surfaceContainerHighest`, selector `primary`, period selector not shown (24-hour)                                                |

### States

Day cells: hover 8% (web), focus 10% + ring (web), pressed 10%. Disabled dates `onSurface` 38%. Opening a dialog: native; web popover scales from 0.96 + fade (`spring.spatial.default`).

### Accessibility

- Web calendar follows the date picker dialog pattern: `role="dialog"` with a `role="grid"`; arrow keys move by day, `PageUp`/`PageDown` by month, `Home`/`End` to week start/end (Monday/Sunday), `Enter` selects, `Escape` closes and returns focus to the field. Typed input always works without opening the calendar.
- Each day's name is the full date (_lundi 7 décembre 2026_); today adds _aujourd'hui_.
- Android: the input mode toggle gives a keyboard alternative to the grid.

### Do / don't

| Do                                                 | Don't                                                |
| -------------------------------------------------- | ---------------------------------------------------- |
| Offer _Aujourd'hui_ and _Hier_ before any calendar | Open a calendar for the default case on Add          |
| Use a month list for month-level choices           | Make people pick a day to mean a month               |
| Keep the native today ring on Android              | Override the native picker's today color with yellow |

## Top app bars

### What and where

| Screen                                                                                      | Bar                                            | Content                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                                                                                        | Small, no title text (the hero is the title)   | Title slot: month switcher (`chevron_left`, month name + range, `chevron_right`). Actions: sync status icon (`cloud_off` or `sync_problem`, only when offline or failing) and `settings`. |
| Activité, Plan, Comptes                                                                     | Medium flexible, collapsing to small on scroll | Title _Activité_ / _Plan_ / _Comptes_ (`headlineMedium` expanded, `titleLarge` collapsed). Actions: Activity `search` + `filter_list` toggle; Plan `more_vert`; Comptes none.             |
| Detail screens (line, transaction, account, pot, Subscriptions, Settings, Les mois à venir) | Small                                          | `arrow_back`, title (`titleLarge`, one line, ellipsis), up to two actions (`edit`, `more_vert`)                                                                                           |
| Full-screen flows (Add, Weekly check-in, Month close, Setup)                                | Small                                          | `close` (Add, check-in, month close) or `arrow_back` (Setup steps), title per flow or none (Add)                                                                                          |

The month switcher's name is a button: tapping it opens the month list ([Date and time pickers](#date-and-time-pickers)). Month changes slide the content with shared axis X and give a `SEGMENT_TICK` haptic.

### Native mapping

- **Android small bar:** Expo UI `TopAppBar` with `TopAppBar.NavigationIcon`, `TopAppBar.Title`, `TopAppBar.Actions`.
- **Android medium flexible bar:** Expo UI 58.1 doesn't expose `MediumFlexibleTopAppBar` or a scroll behavior. Decision ([Decisions](#decisions), 1): a small local Expo module wraps Compose's `MediumFlexibleTopAppBar` with `exitUntilCollapsed` scroll behavior. Interim if it slips: a `TopAppBar` whose title fades in (`spring.effects.default`) once the `headlineMedium` page title at the top of the scroll content scrolls under it.
- **Web compact:** same as Android (small bar, sticky).
- **Web medium and up:** no app bar. The page title (`headlineLarge`) sits at the top of the page with actions on the same line, end-aligned. Home shows the month switcher in place of a title ([../04-layout.md](../04-layout.md#home-on-expanded-web)).

### Tokens

| Part           | Value                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Height         | Small 64dp; medium flexible 112dp expanded → 64dp                                                                                         |
| Container      | `surface` at rest; `surfaceContainer` once content scrolls under it (M3 scroll behavior, `spring.effects.default`)                        |
| Title          | Small `titleLarge` `onSurface`; medium expanded `headlineMedium`                                                                          |
| Month switcher | Month name `titleLarge` `onSurface`, range `bodySmall` `onSurfaceVariant` under it                                                        |
| Icons          | 24dp, navigation `onSurface`, actions `onSurfaceVariant`                                                                                  |
| Padding        | `space.1` start (icon button's own padding brings it to 16), `space.1` end; title starts at 16dp without a navigation icon, 56dp with one |
| Elevation      | 0; color carries the scrolled state                                                                                                       |
| Insets         | Extends behind the status bar (edge-to-edge); content padded by the inset                                                                 |

### States

Icon buttons follow [Icon buttons](#icon-buttons). The bar itself has no interactive states. The sync status icon is the only bar element that appears or disappears; it fades with `spring.effects.default`.

### Accessibility

- The title is a heading (TalkBack heading; web `<h1>`). Home's hero label is its heading (_Reste à dépenser_), the month switcher is announced as _Décembre, 5 déc. au 4 janv., bouton_ (name + range, then the action).
- Sync icon content description: _Pas de connexion_ / _Synchronisation_ + the count from 09-content (_3 opérations n'ont pas pu être envoyées._).
- Web: skip link _Aller au contenu_ before the bar at compact; landmark `<header>`.

### Do / don't

| Do                                            | Don't                                         |
| --------------------------------------------- | --------------------------------------------- |
| Let Home's hero be the title                  | Add _Accueil_ or _Pocket_ as Home's title     |
| Two action icons max, the rest in `more_vert` | Put the sync icon on screen when sync is fine |
| Change color, not shadow, when scrolled       | Add a shadow under the bar                    |

## Navigation bar

### What and where

Android's main navigation (and web compact): four destinations, labels always visible.

| Destination     | Label      | Icon (unselected `FILL 0`, selected `FILL 1`) |
| --------------- | ---------- | --------------------------------------------- |
| Home            | _Accueil_  | `home`                                        |
| Activity        | _Activité_ | `receipt_long`                                |
| Plan            | _Plan_     | `edit_note`                                   |
| Accounts & pots | _Comptes_  | `account_balance_wallet`                      |

Add is the [FAB](#fab), not a destination ([../01-direction.md](../01-direction.md#design-decisions-log), D9).

### Native mapping

- **Android:** prefer expo-router's **`NativeTabs`** (`expo-router/unstable-native-tabs`): native Material bottom navigation, per-tab stacks, native back handling and lazy screens for free.
- **Builder note:** `NativeTabs` is marked unstable and renders Android's Material bottom navigation, not the Compose M3 Expressive bar. Verify it can do all of: labels always visible, a selected icon that differs from the unselected one (filled), `secondaryContainer` indicator, Pocket's container color, Google Sans Flex labels. If any of those fail, use expo-router `Tabs` with a custom tab bar that renders Expo UI **`NavigationBar`** (with `alwaysShowLabel` and the item colors below) inside a `Host`. Same tokens either way.
- **Web compact:** a `<nav>` fixed at the bottom with the same four items; _À venir_, _Rapports_, _Abonnements_ and _Réglages_ are reached from Home's and Plan's links at that width.

### Tokens

| Part          | Value                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------- |
| Height        | 64dp + bottom inset (M3 Expressive short bar, icon above label)                                    |
| Container     | `surfaceContainer` (M3 default), elevation 0                                                       |
| Indicator     | Pill 56 × 32dp, `corner.full`, `secondaryContainer`, behind the icon only                          |
| Icon          | 24dp, `wght 500`; selected `onSecondaryContainer` `FILL 1`, unselected `onSurfaceVariant` `FILL 0` |
| Label         | `labelMedium`, always visible; selected `secondary`, unselected `onSurfaceVariant`                 |
| Icon-to-label | `space.1`                                                                                          |

### States

| State       | Treatment                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer on the indicator area                                                        |
| Focus       | 10% on the indicator + web focus ring around the indicator pill                             |
| Pressed     | 10% + ripple on the indicator                                                               |
| Selected    | Indicator grows from the center (`spring.spatial.fast`), icon fills (`spring.effects.fast`) |
| Reselect    | Scrolls the destination to top; on Home also resets the month to the current one            |

Switching destinations uses fade-through, no slide, no haptic ([../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens)).

### Accessibility

- Android: each item is a tab; TalkBack "Activité, onglet, 2 sur 4, sélectionné". A badge adds its count to the description (_Comptes, 2 virements à faire_).
- Web: `<nav aria-label="Navigation principale">` with links; the current one has `aria-current="page"`.
- Each item fills a quarter of the width, at least 48dp tall: well above the target minimum.

### Do / don't

| Do                                       | Don't                           |
| ---------------------------------------- | ------------------------------- |
| Four destinations, labels always visible | Hide labels on unselected items |
| Fill the selected icon and show the pill | Mark selection with color alone |
| Keep Add in the FAB                      | Add a fifth "+" item to the bar |

## Navigation rail

### What and where

Web at **medium** width (600 to 839px). Not used on Android: the app is portrait phone only.

### Anatomy

```
┌──────────┐
│  [ + ]   │  FAB, 56px, icon only (add)
│          │
│   ◉      │  Accueil
│ Accueil  │
│   ○      │  Activité, Plan, À venir, Comptes, Rapports, Abonnements
│   …      │
│          │
│ (bottom) │
│   ○      │  Réglages
└──────────┘
```

Seven destinations in the main group (_Accueil_, _Activité_, _Plan_, _À venir_, _Comptes_, _Rapports_, _Abonnements_), _Réglages_ pushed to the bottom. Same icons as the sidebar ([../07-iconography.md](../07-iconography.md#navigation)).

### Tokens

| Part       | Value                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width      | 96px (collapsed rail; the expanded rail isn't used, the sidebar takes over at 840px)                                                                  |
| Container  | `surfaceContainerLow`, no border, elevation 0 (matches the sidebar's surface)                                                                         |
| FAB        | 56px, `primaryContainer` / `onPrimaryContainer`, `corner.large`, `space.10` above the first item, elevation 0 inside the rail (it doesn't float here) |
| Item       | Indicator pill 56 × 32px `secondaryContainer`, icon 24px, label `labelMedium` below, item height 64px                                                 |
| Selected   | Icon `onSecondaryContainer` `FILL 1`, label `secondary`                                                                                               |
| Unselected | Icon and label `onSurfaceVariant`                                                                                                                     |
| Gap        | `space.1` between items                                                                                                                               |

### States

Hover 8% on the pill, focus 10% + ring around the pill, pressed 10%. Selected pill grows from the center (250ms spatial.fast easing).

### Accessibility

`<nav aria-label="Navigation principale">`, links with `aria-current="page"`. The FAB is a button with _Ajouter une dépense_ and a tooltip. Tab order: FAB, then items top to bottom, then _Réglages_.

### Do / don't

| Do                            | Don't                                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Keep labels under every icon  | Use an icon-only rail                                                                                           |
| Push _Réglages_ to the bottom | Mix the sync status into the main group (it goes at the bottom, above _Réglages_, only when offline or failing) |

## Web sidebar

### What and where

Web navigation at **expanded and up** (≥ 840px). Notion-like: quiet, part of the page, not a drawer. Specified as a layout in [../04-layout.md](../04-layout.md#sidebar-expanded-web); this is its component spec.

### Anatomy

```
┌────────────────────────────┐
│ pocket                 [⇤] │  wordmark 20px + collapse toggle
│                            │
│ [ +  Ajouter            ]  │  filled tonal button, full width
│                            │
│ ⌂  Accueil                 │  items 32px, icon 20 + labelLarge
│ ☰  Activité                │
│ ✎  Plan                    │
│ ▦  À venir                 │
│ ▣  Comptes                 │
│ ▮  Rapports                │
│ ↻  Abonnements             │
│                            │
│          (flex)            │
│ ☁  Synchronisation     (3) │  only when offline or failing
│ ⚙  Réglages                │
└────────────────────────────┘
```

Icons per item: `home`, `receipt_long`, `edit_note`, `calendar_view_month`, `account_balance_wallet`, `bar_chart`, `autorenew`, `settings`; the sync item uses `cloud_off` (offline) or `sync_problem` (failed).

### Tokens

| Part             | Value                                                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width            | 248px; collapsible to 0 (content takes the full width; the toggle moves into the page header)                                                                        |
| Container        | `surfaceContainerLow`, no border, no shadow, full height, sticky                                                                                                     |
| Padding          | `space.3` horizontal, `space.4` top, `space.3` bottom                                                                                                                |
| Wordmark         | "pocket", 20px, specs in [../07-iconography.md](../07-iconography.md#wordmark), `onSurface`                                                                          |
| _Ajouter_ button | Filled tonal (`secondaryContainer` / `onSecondaryContainer`), small size (40px), full width, icon `add`, `space.4` below the wordmark row, `space.4` above the items |
| Item             | 32px tall, `corner.small` (8), `space.2` start padding, icon 20px + `space.2` gap + `labelLarge`                                                                     |
| Item colors      | Unselected: icon `onSurfaceVariant` `FILL 0`, label `onSurface`. Selected: `secondaryContainer` fill, icon and label `onSecondaryContainer`, icon `FILL 1`.          |
| Item gap         | `space.half`                                                                                                                                                         |
| Sync item        | Label _Synchronisation_, icon in `error` only when failed (`sync_problem`), count [badge](#badges) trailing                                                          |

The sync item is called _Statut de synchro_ in the 04-layout sketch; the label is _Synchronisation_, the glossary term.

### States

| State             | Treatment                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| Hover             | 8% `onSurface` state layer on the item, `corner.small`                                                               |
| Focus             | Focus ring 2px `primary`, inset (−2px offset) so it isn't clipped by the sidebar edge                                |
| Pressed           | 10%                                                                                                                  |
| Selected          | `secondaryContainer`, filled icon                                                                                    |
| Collapse / expand | Width animates 248 ↔ 0 with `spatial.default` timing (400ms); content reflows without animation under reduced motion |

### Accessibility

- `<nav aria-label="Navigation principale">`, items are links, current page `aria-current="page"`.
- Items are 32px tall and full width (216px): above WCAG 2.5.8's 24px minimum, below Pocket's 40px mouse-first rule, a deliberate exception for Notion-like density (noted in 04-layout). On `pointer: coarse` (touch laptops, tablets) items grow to 48px. See [Decisions](#decisions).
- Collapse toggle: [toggle button](#toggle-buttons) with `aria-expanded`.

### Do / don't

| Do                                                    | Don't                                              |
| ----------------------------------------------------- | -------------------------------------------------- |
| Keep it flat: surface step, no border, no shadow      | Draw a border or a shadow between sidebar and page |
| One selected item, filled icon + container            | Highlight with _Encre_ blue or the highlighter     |
| Show the sync item only when there's something to say | Show "Synchronisé" all the time                    |

## Lists

### What and where

The main way Pocket shows things. Base row for: transactions (Activity, account history), accounts and loans (Comptes), upcoming bills and income (Home _À venir ce mois-ci_), subscriptions, settings rows, picker rows in sheets, the Weekly check-in and Setup lists. Pocket-specific rows (line progress row, transaction row with pencil/ink amounts) follow this anatomy and are specified in [pocket-components.md](pocket-components.md).

### Native mapping

- **Android:** Expo UI `ListItem` inside a `LazyColumn` (or React Native `FlashList` rendering `ListItem` hosts when lists are long and mixed with RN content; builder's choice, same anatomy).
- **Web:** `<ul>`/`<li>` with a full-row `<a>` or `<button>`; tables only for the year grid and Activity at expanded width ([../04-layout.md](../04-layout.md#density)).

### Anatomy and sizes

| Slot       | Content                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leading    | 40dp avatar (group, pot, account, unplanned, transfer: [../07-iconography.md](../07-iconography.md#avatars)), a 24dp icon, a checkbox or a radio                                                     |
| Headline   | `bodyLarge` `onSurface`, one line, ellipsis                                                                                                                                                          |
| Supporting | `bodyMedium` `onSurfaceVariant` (meta: account, date, tag; _Prélevé le 5_), one or two lines                                                                                                         |
| Trailing   | Amount (`amount.body`, ink or pencil per [../03-typography.md](../03-typography.md#pencil-and-ink)), a switch, or a tonal button (_Valider_); rows don't get a trailing chevron                      |
| Heights    | One line 56dp, two lines 72dp, three lines 88dp (minimums; text scaling grows them)                                                                                                                  |
| Padding    | `space.4` start/end, `space.3` top/bottom; `space.4` between leading and text, `space.4` between text and trailing                                                                                   |
| Headers    | Day headers (_Aujourd'hui_, _Hier_, _Lundi 7 décembre_) and group headers in `titleSmall` `onSurfaceVariant`, `space.4` start, sticky on scroll with `surface` (then `surfaceContainer` when pinned) |

At 130% font scale and above, the trailing amount moves under the headline instead of truncating it ([../03-typography.md](../03-typography.md#scaling)).

### Tokens

| Part                       | Value                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Container                  | Transparent on `surface`; in grouped settings blocks `surfaceContainerLow` with `corner.large` on the block |
| Selected (web list-detail) | `secondaryContainer`, content `onSecondaryContainer`, `corner.small` with `space.2` side inset              |
| Dividers                   | None between transactions of the same day; see [Dividers](#dividers)                                        |
| Auto-logged row            | `pocket.highlight` background for 2s, then fades (`spring.effects.slow`), first view only                   |
| Due row (_À valider_)      | 1.5dp dashed `pocket.pencilLine` outline, `corner.medium`, amount in pencil, trailing _Valider_             |

### States

| State       | Treatment                                          |
| ----------- | -------------------------------------------------- |
| Hover (web) | 8% state layer, full row                           |
| Focus       | 10%; web focus ring inset 2px, `corner.small`      |
| Pressed     | 10% + ripple                                       |
| Dragged     | 16% (swipe to delete, Android Activity)            |
| Disabled    | Not used; unavailable rows are hidden or explained |

Swipe to delete (Android Activity): Expo UI 58.1 has no `SwipeToDismissBox`, so the row sits in a gesture-handler swipeable. Past the threshold the trailing `delete` icon scales 1 → 1.2 with `GESTURE_THRESHOLD_ACTIVATE`; release deletes and shows the undo [snackbar](#snackbars). Delete is always also in the transaction's `more_vert` menu.

### Accessibility

- One focus stop per row; the row's description reads in order headline, amount (with _prévu_ for pencil amounts), supporting text: _Courses, 92 euros sur 140 prévus, Carte titres-restaurant_.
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

Rare. "Pages, not cards" ([../01-direction.md](../01-direction.md#visual-principles)): a card appears only for a separate object you act on as a whole.

| Where               | Card                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts & pots     | **Pot tiles**: pocket-shaped avatar, pot name, balance (`amount.title`), target progress (_1 800 € sur 3 000 € (objectif juin)_); tap opens the pot |
| Setup (web medium+) | The step container that holds each step's form                                                                                                      |

Nothing else is a card: Home sections, Month close, Weekly check-in, Reports and coming months are page content.

### Native mapping

- **Android:** Expo UI `Card` with elevation 0 and Pocket's object color. `ElevatedCard` and `OutlinedCard` are not used.
- **Web:** `<a>` (pot tile, navigates) or `<section>` (setup container).

### Tokens

| Part          | Value                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Container     | `surfaceContainerLowest` (light) / `surfaceContainer` (dark): the "object" surface ([../02-color.md](../02-color.md#surfaces-the-page-model)) |
| Shape         | Pot tile `corner.large` (16) on both platforms; setup container `corner.large`; other web cards would be `corner.medium`                      |
| Padding       | `space.4`                                                                                                                                     |
| Elevation     | 0, no shadow, no border                                                                                                                       |
| Layout        | Pot tiles: one column on Android; a 2-column grid on web medium+ with `space.3` gap                                                           |
| Pending state | A pot with _À reprendre_ shows the dashed `pocket.pencilLine` treatment on that line inside the tile, not around the tile                     |

### States

Clickable pot tiles: hover 8% (web), focus 10% + ring (`corner.large`), pressed 10% + ripple. Non-clickable cards have no states.

### Accessibility

The whole tile is one target and one announcement: _Poche Voyage, 1 800 euros sur 3 000, objectif juin_. Web: one `<a>` wrapping the content, no nested interactive elements.

### Do / don't

| Do                                          | Don't                                        |
| ------------------------------------------- | -------------------------------------------- |
| Use a surface step to separate the tile     | Add a shadow or border to a card             |
| Keep cards for pots and the setup container | Turn Home sections into a dashboard of cards |

## Bottom sheets

### What and where

Modal sheets for quick choices and one-field forms on Android, keeping actions in thumb reach.

| Sheet                                                                                 | Content                                                                                                    |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Account picker (Add, transaction edit)                                                | Account rows with avatar and balance; the default is selected                                              |
| Line picker overflow (Add, _Toutes les lignes_)                                       | All active lines grouped by group, with a search field at the top when there are more than 12              |
| Date quick choices (Add)                                                              | _Aujourd'hui_, _Hier_, _Autre date…_                                                                       |
| Pot picker (_Payé avec la poche…_, _Mettre dans une poche_, _Couvrir avec une poche_) | Pot rows with balance                                                                                      |
| Month list                                                                            | Budget months ([Date and time pickers](#date-and-time-pickers))                                            |
| Activity filters                                                                      | The picker behind each filter chip                                                                         |
| One-field forms                                                                       | _Corriger le solde_ (field _Solde affiché par ta banque_ + filled button), _Montant différent pour [mois]_ |
| Group editor pickers (Plan)                                                           | Icon grid, color swatches with French names                                                                |

Dialogs are for confirmations only on Android; anything else that overlays is a sheet.

### Native mapping

| Platform    | Component                                                                                                                                                                   |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android     | Expo UI `ModalBottomSheet`, `showDragHandle` on. `skipPartiallyExpanded` on for short pickers (≤ 6 rows) and forms; partial expansion for long lists.                       |
| Web compact | `<dialog>` opened with `showModal()`, styled as a bottom sheet                                                                                                              |
| Web medium+ | Short option lists become a popover menu or listbox anchored to the trigger ([Menus and selects](#menus-and-selects)); forms and grids become a centered [dialog](#dialogs) |

Standard (non-modal) bottom sheets and side sheets are not used.

### Tokens

| Part        | Value                                                                                                                                   |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Container   | `surfaceContainerLow` (M3 default)                                                                                                      |
| Shape       | `corner.extraLarge` (28) top corners, 0 bottom                                                                                          |
| Drag handle | 32 × 4dp, `onSurfaceVariant`, `space.4` from the top, `corner.full`                                                                     |
| Title       | `headlineSmall` `onSurface`, `space.6` start, `space.2` under the handle area; the title is the field label (_Compte_, _Ligne_, _Date_) |
| Content     | Rows use [Lists](#lists) padding; forms `space.4` margins                                                                               |
| Actions     | At the bottom, full-width filled button, above the IME and navigation insets                                                            |
| Elevation   | Level 1 + scrim `scrim` at 32%                                                                                                          |
| Max height  | Full height minus the status bar; web compact 90vh                                                                                      |

### States and behaviour

- Open: slides up with `spring.spatial.slow` and follows the finger ([../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens)). Close: drag down, scrim tap, back gesture (predictive back shrinks it).
- Single-choice pickers close on selection; the trigger chip updates. No confirm button.
- A sheet with a form that has unsaved changes asks once before closing (_Abandonner les modifications ?_).

### Accessibility

- TalkBack moves focus to the sheet title; the handle has the native description and a dismiss action.
- Web: `<dialog aria-labelledby>` on the title; focus goes to the selected option (pickers) or the first field (forms); `Escape` closes; focus returns to the trigger. The handle is decorative on web; a `close` icon button (_Fermer_) sits in the title row.

### Do / don't

| Do                                                | Don't                                   |
| ------------------------------------------------- | --------------------------------------- |
| Close a single-choice picker on tap               | Add an _OK_ button to a list of options |
| Put the primary button at the bottom of the sheet | Put it in the sheet's header            |
| Use the trigger's label as the sheet title        | Write a new sentence as a title         |

## Dialogs

### What and where

**Confirmations**, with the exact copy from the [confirmation table](../09-content.md#confirmation-dialogs): delete a line with history, delete an account, reopen a closed month, leave with unsaved changes, log out with unsent operations. On web medium+, dialogs also host Add (Pocket's keypad, [pocket-components.md](pocket-components.md)) and the forms that are sheets on Android.

### Native mapping

- **Android:** Expo UI `AlertDialog` (title, text, confirm and dismiss buttons). `BasicAlertDialog` is not used.
- **Web:** `<dialog>` opened with `showModal()` (native focus trap, `Escape`, top layer, `::backdrop` scrim). Confirmations get `role="alertdialog"`.

### Anatomy

Title (the question) → body (the consequence) → buttons (verbs), all left-aligned except the buttons.

Button layout:

| Case                                 | Layout (left to right)                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Two buttons                          | End-aligned: dismissive, then confirming (_Annuler_ / _Supprimer_)                                                           |
| Three buttons (delete a line)        | Destructive alternative at the start edge, then end-aligned dismissive and recommended: _Supprimer_ … _Annuler_ / _Archiver_ |
| Buttons don't fit (large font scale) | Stacked full width, end-aligned text, confirming on top, dismissive last                                                     |

All dialog buttons are text buttons. The destructive one (_Supprimer_, _Se déconnecter quand même_, _Abandonner_) uses `error` for its label; it is never a filled red button.

### Tokens

| Part      | Value                                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container | `surfaceContainerHigh` (M3 default) on Android; web confirmations the same, web form dialogs `surfaceContainerLowest` (light) / `surfaceContainer` (dark) as objects |
| Shape     | `corner.extraLarge` (28)                                                                                                                                             |
| Padding   | `space.6`                                                                                                                                                            |
| Width     | 280 to 560dp; web form dialogs up to 560px, Add sized to the keypad                                                                                                  |
| Title     | `headlineSmall` `onSurface`, `space.4` below                                                                                                                         |
| Body      | `bodyMedium` `onSurfaceVariant`                                                                                                                                      |
| Buttons   | Text buttons, `labelLarge` `primary` (destructive `error`), `space.6` above, `space.2` apart                                                                         |
| Elevation | Level 3 + scrim `scrim` at 32%                                                                                                                                       |

### States

Open: native on Android; web scales from 0.96 + fade (`spring.spatial.default`), backdrop fades (`spring.effects.default`). Close: exit 150ms. Buttons follow [Buttons](#buttons). Haptic: `CONFIRM` when a dialog's confirming action completes a key action (reopen, delete).

### Accessibility

- Android: TalkBack reads title then body; back = dismissive action.
- Web: `aria-labelledby` (title) and `aria-describedby` (body). Initial focus goes to the **least destructive** button (_Annuler_, _Continuer l'édition_); for the delete-a-line dialog, to _Archiver_. `Escape` = dismissive action. Focus returns to the element that opened the dialog.

### Do / don't

| Do                                                             | Don't                                         |
| -------------------------------------------------------------- | --------------------------------------------- |
| Ask a question in the title, state the consequence in the body | _Êtes-vous sûr ?_ with no consequence         |
| Use a dialog only when an action can't be undone or loses work | Confirm a delete that has an undo snackbar    |
| Destructive label in `error` text                              | Filled red button, or a red icon in the title |

## Snackbars

### What and where

Short confirmations with at most one action, from the [snackbar table](../09-content.md#snackbars-confirmations): _Dépense supprimée_ + _Annuler_, _Ligne archivée_ + _Annuler_, _Électricité validée : 71,20 €_ + _Annuler_, _Solde corrigé : ajustement de −12,40 €_ + _Annuler_, _Juillet clôturé_, _Enregistrée sur le téléphone. Envoi dès que possible._, _Export prêt_ + _Ouvrir_. Saving an expense from Home shows none (the number settling confirms it).

### Native mapping

- **Android:** Expo UI `SnackbarHost` placed above the navigation bar, shown through its ref's `showSnackbar` with `actionLabel` and `withDismissAction` off.
- **Web:** a fixed container with `role="status"` (`aria-live="polite"`); the snackbar is rendered inside it.

### Timing

| Snackbar                        | Stays                                                                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| With an action (undo, _Ouvrir_) | **8 s**. Android: use `duration: 'indefinite'` and dismiss after 8 s from Pocket's own timer (Compose's `long` is 10 s). While TalkBack is on, it stays until the action is used, it's swiped away, or the screen changes. |
| Without an action               | 4 s (`short`)                                                                                                                                                                                                              |
| Web                             | Same durations; the timer pauses while the pointer is over the snackbar or focus is inside it (WCAG 2.2.1)                                                                                                                 |

New snackbars queue behind the current one (native behaviour), so an earlier undo is never lost.

### Tokens

| Part      | Value                                                                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container | `inverseSurface`                                                                                                                                                                                                                         |
| Text      | `bodyMedium` `inverseOnSurface`, max 2 lines, 60 characters max ([../09-content.md](../09-content.md#writing-checklist))                                                                                                                 |
| Action    | Text button, `labelLarge` `inversePrimary`                                                                                                                                                                                               |
| Shape     | `corner.small` (8) per [../05-shape-elevation.md](../05-shape-elevation.md#corner-scale) (Compose's default is `corner.extraSmall`; set the shape if Expo UI exposes it, otherwise accept native and match the web to Android)           |
| Height    | 48dp one line, 68dp two lines                                                                                                                                                                                                            |
| Padding   | `space.4` start, `space.2` end (action's own padding)                                                                                                                                                                                    |
| Elevation | Level 3                                                                                                                                                                                                                                  |
| Position  | Android and web compact: bottom, `space.4` side margins, `space.2` above the navigation bar; the [FAB](#fab) moves up above it. Web medium+: bottom-start of the content area, `space.6` from the edges, width fits content up to 560px. |

### States

Enter: slides up + fade (`spring.spatial.default`); exit 150ms. Swipe to dismiss on Android. Action pressed: 10% state layer; after _Annuler_ the change reverses (row re-expands, [../06-motion-haptics.md](../06-motion-haptics.md#smaller-moments)) and the snackbar leaves.

### Accessibility

- Android: TalkBack announces the message and that an action is available; the 8 s timeout is lifted while TalkBack is on (above).
- Web: the live region announces the text; focus does not move to the snackbar. The action is reachable with `F6`/`Tab` from the end of the page. The action is a real `<button>`.

### Do / don't

| Do                                             | Don't                                          |
| ---------------------------------------------- | ---------------------------------------------- |
| One action, usually _Annuler_                  | Two actions, or a close `×` next to the action |
| Name the thing that changed (_Ligne archivée_) | _Opération réussie_                            |
| Move the FAB above it                          | Stack two snackbars on screen                  |

## Tooltips

### What and where

| Type  | Where                                                                                                                                                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plain | Every icon-only button on web (hover and focus), and on Android on long-press; collapsed FAB and rail FAB; web year grid cells and chart marks (exact value: _1 234,56 €_ when the cell shows _1 235_) |
| Rich  | `info` icons next to computed figures that need their source explained ("Exact": never hide where a number comes from): _par jour_, _cette semaine_, _Marge prévue_, _Avant Pocket_ in Setup           |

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
| Max width | 200dp                                    | 320dp                                                                           |
| Elevation | Level 2                                  | Level 2                                                                         |
| Offset    | `space.1` from the trigger               | `space.1`                                                                       |

### States

Plain: fade in `spring.effects.fast`, out on pointer leave / blur / 1.5 s after a long-press release. Rich: stays until tap outside, `Escape`, or back.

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

| Where                                           | Badge | Meaning                                                    |
| ----------------------------------------------- | ----- | ---------------------------------------------------------- |
| _Comptes_ (nav bar, rail, sidebar)              | Count | _Virements à faire_ waiting to be confirmed (_C'est fait_) |
| Sync status (sidebar item, Home's top bar icon) | Count | Operations not sent after retries                          |
| Activity's `filter_list` toggle                 | Dot   | Filters are active while the filter row is hidden          |

### Native mapping

Android: Expo UI `BadgedBox` wrapping the icon, `Badge` with the number. Web: an absolutely positioned `<span>` on the icon, the count also in the accessible name.

### Tokens

| Part          | Value                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Small (dot)   | 6dp, `corner.full`                                                                                                                               |
| Large (count) | 16dp tall, min 16dp wide, `space.1` horizontal padding, `corner.full`, `labelSmall`                                                              |
| Color         | Default `primary` / `onPrimary` (it marks a tappable destination: blue means "you can act"). Sync failure: `error` / `onError` (a system error). |
| Position      | Top-end of the 24dp icon, offset `space.half`                                                                                                    |
| Max           | _9+_ above 9                                                                                                                                     |

The M3 default badge color is `error`; Pocket changes it, because red is only for errors ([../02-color.md](../02-color.md#rules-of-thumb)).

### Accessibility

The count is part of the item's description: _Comptes, 2 virements à faire_; _Synchronisation, 3 opérations non envoyées_. The dot adds _filtres actifs_ to _Filtrer_. Badges are never the only way to find the pending items (they are listed on the destination screen).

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
| Submit in progress on web                                                     | 18px `CircularProgressIndicator` inside the button ([Buttons](#buttons))                                                                          |
| Line progress, pot target progress, hero ring                                 | **Not system components.** Pocket's own components ([pocket-components.md](pocket-components.md)); `LinearProgressIndicator` is not used for data |

Wavy progress indicators (`LinearWavyProgressIndicator`, `CircularWavyProgressIndicator`) are not used: Pocket's bars are data, and a wave would read as a value.

### Native mapping

Android: Expo UI `LoadingIndicator`, `ContainedLoadingIndicator`, `CircularProgressIndicator`. Web: the same morphing-shape indicator as an SVG animation (or the circular arc for buttons), honoring reduced motion.

### Tokens

| Part                        | Value                                                                            |
| --------------------------- | -------------------------------------------------------------------------------- |
| `LoadingIndicator`          | 48dp, active indicator `primary`                                                 |
| `ContainedLoadingIndicator` | 48dp container `primaryContainer`, indicator `onPrimaryContainer`, `corner.full` |
| Circular (button)           | 18dp, 2dp stroke, label color, no track                                          |
| Skeleton                    | `surfaceContainerHigh`, `corner.small` for text lines, `corner.full` for avatars |
| Status text                 | `bodyMedium` `onSurfaceVariant`, `space.4` below the indicator                   |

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

| Part      | Value                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------- |
| Indicator | `ContainedLoadingIndicator` style: container `primaryContainer`, indicator `onPrimaryContainer`, 40dp |
| Position  | Below the top app bar, centered                                                                       |
| Threshold | Native default                                                                                        |

### Behaviour

- Refresh ends as soon as both the queue flush and the refetch finish. If it fails, the sync status icon appears and the error snackbar/copy from 09-content applies (_Le serveur ne répond pas. Réessaie dans un moment._).
- No haptic (scrolling gestures get none, [../06-motion-haptics.md](../06-motion-haptics.md#haptics-android)).
- Reduced motion: native behaviour, without the morphing animation.

### Accessibility

Pull gestures aren't available to every user, so nothing depends on them: data also refreshes when a screen gains focus, and the sync item/icon has _Réessayer_. TalkBack users get the refreshed content without a gesture.

### Do / don't

| Do                                    | Don't                                       |
| ------------------------------------- | ------------------------------------------- |
| Use it on lists that show server data | Make it the only way to retry a failed sync |

## Not used in v1

| Component                                       | Reason                                                                                                    |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Tabs (primary and secondary tab rows)           | Two or three views use [segmented buttons](#segmented-buttons); no screen has more                        |
| Carousel, `HorizontalPager`                     | Nothing in Pocket is browsed by swiping; pots and months are lists                                        |
| Wavy progress (linear and circular)             | Pocket's progress bars are data; a wave reads as a value                                                  |
| `LinearProgressIndicator` for data              | Line and pot progress are Pocket components with pencil/ink and overspend rules                           |
| Split button (`SplitButtonLayout`)              | No action in Pocket has a primary choice plus variants                                                    |
| Connected button groups                         | Segmented buttons and chips cover grouped choices                                                         |
| `ElevatedButton`, `ElevatedCard`                | Shadows don't belong on a flat page ([../05-shape-elevation.md](../05-shape-elevation.md#elevation))      |
| `OutlinedCard`                                  | Outlines are for inputs, and dashed outlines mean planned; a solid card outline would add a third meaning |
| `FilledIconButton`, `OutlinedIconButton`        | Standard and tonal icon buttons cover every case                                                          |
| Small, medium and large FABs, FAB menu          | One action, one extended FAB                                                                              |
| Floating toolbar (`HorizontalFloatingToolbar`)  | No screen needs floating contextual actions; top bars and rows hold them                                  |
| Navigation drawer (modal or standard)           | Four bottom destinations on Android; the web has the sidebar                                              |
| Bottom app bar                                  | The navigation bar and FAB fill the bottom                                                                |
| Center-aligned and large flexible top app bars  | Small and medium flexible cover every screen                                                              |
| Side sheets, standard (non-modal) bottom sheets | Web medium+ uses menus, dialogs and the list-detail pane instead                                          |
| `BasicAlertDialog`                              | Android dialogs are confirmations only (`AlertDialog`); custom content goes in a sheet                    |
| `OutlinedTextField`, `BasicTextField`           | One field style, filled, everywhere; the Add amount is the keypad                                         |
| `DockedSearchBar`                               | Full-screen search on Android, an inline field on web                                                     |
| `MultiChoiceSegmentedButtonRow`                 | Multi-select filters are chips                                                                            |
| `TriStateCheckbox`                              | No select-all lists in v1                                                                                 |
| `Slider`, `RangeSlider`                         | Amounts and days are exact ([Sliders](#sliders))                                                          |
| `DateTimePicker` (combined)                     | Pocket never asks for a date and a time together                                                          |
| Extended FAB on the rail, expanded rail         | The sidebar takes over at 840px                                                                           |

## Strings

Every label, content description and tooltip this file uses is in [../09-content.md](../09-content.md#controls-fields-and-spoken-labels).

## Decisions

Settled December 2026. Items 1 to 4 are build choices; check 2 on a device in M1.

1. **Medium flexible top app bar on Android.** Expo UI 58.1 only has the small `TopAppBar`. Pocket adds a small local Expo module (one Kotlin file) wrapping Compose's `MediumFlexibleTopAppBar` with its scroll behavior, so the collapsing title is the real M3 Expressive one. If it slips, the interim is the small `TopAppBar` with the large title as the first scrolling row.
2. **`NativeTabs` first, `NavigationBar` as fallback.** Start with `expo-router/unstable-native-tabs` (it keeps one back stack per tab). In M1, check on a device: filled selected icons, the `secondaryContainer` indicator, labels always visible, Google Sans Flex labels. If any fails, switch to Expo UI `NavigationBar` in a custom tab layout; the screens don't change.
3. **FAB to Add.** A Reanimated container transform: the FAB's bounds grow into the full-screen Add (`spring.spatial.slow`), and the keypad accepts input from the first frame. Add stays a React Native screen.
4. **Date and time picker locale.** Pocket is French only, so it sets its per-app locale to `fr-FR` at the Android level. Compose pickers then start weeks on Monday and use French month and day names on any phone.
5. **Sidebar item height.** Items stay 32px, a documented exception in [../04-layout.md](../04-layout.md#fixed-sizes): it passes WCAG 2.5.8 at 24px and grows to 48px on touch.
6. **Foundation rows.** [../05-shape-elevation.md](../05-shape-elevation.md#corner-scale) now gives filled text fields `corner.extraSmall` top corners and chips the M3 default `outlineVariant` border.
7. **Slider haptic.** v1 has no slider; the haptics table's row is now the time picker wheel.
8. **Icons.** `visibility` / `visibility_off` and `left_panel_close` / `left_panel_open` are in [../07-iconography.md](../07-iconography.md#states-and-actions).
9. **No web keyboard shortcuts.** The spec rules them out; standard widget keys only.
