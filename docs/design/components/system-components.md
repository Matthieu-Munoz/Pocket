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
| [Toggle buttons](#toggle-buttons)               | Not used in v1                                                  | Not used in v1                                                       | None (see the section)                             |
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
| [Cards](#cards)                                 | `Card` (elevation 0)                                            | `<a>` tile                                                           | Pot tiles                                          |
| [Bottom sheets](#bottom-sheets)                 | `ModalBottomSheet`                                              | `<dialog>` as sheet (compact), menu or dialog (medium+)              | Pickers, one-field forms                           |
| [Dialogs](#dialogs)                             | `AlertDialog`                                                   | `<dialog>` with `showModal()`                                        | Confirmations; web Add at medium+                  |
| [Snackbars](#snackbars)                         | `SnackbarHost` + `Snackbar`                                     | Live-region toast                                                    | Undo and confirmations                             |
| [Tooltips](#tooltips)                           | `Tooltip` (plain and rich)                                      | Popover on hover and focus                                           | Icon buttons, info icons, year grid cells          |
| [Badges](#badges)                               | `BadgedBox` + `Badge`                                           | Positioned `<span>`                                                  | Pending transfers, sync queue and failures         |
| [Progress and loading](#progress-and-loading)   | `LoadingIndicator`, `ContainedLoadingIndicator`                 | Same shapes in SVG/CSS                                               | Waits over 300ms                                   |
| [Pull to refresh](#pull-to-refresh)             | `PullToRefreshBox`                                              | Not used                                                             | Android lists                                      |

## Buttons

### What and where

Text-labelled actions. One filled button per screen region, the rest quieter.

| Variant      | Android             | Pocket uses it for                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Filled       | `Button`            | The one primary action of a form or flow: _Enregistrer_ (edit forms), _Continuer_ and _Commencer_ (Setup), _Clôturer juillet_ (Month close), _Faire le point_ (Weekly check-in entry), _Corriger le solde_ (sheet), _Se connecter_ (Login)                                                                                                                                                                         |
| Filled tonal | `FilledTonalButton` | Secondary emphasis next to content: _Ajouter_ in the web sidebar, _Créer une poche_ (Accounts empty state), _Corriger le solde_ (account detail's first action)                                                                                                                                                                                                                                                    |
| Outlined     | `OutlinedButton`    | Two equal alternatives side by side: _Exporter en CSV_ / _Exporter en JSON_ (Settings)                                                                                                                                                                                                                                                                                                                             |
| Text         | `TextButton`        | Dismissive and low-emphasis actions: _Annuler_, _Passer_, confirmation dialog buttons, _Effacer la recherche_, _Ajouter une ligne_ (end of each group in Plan), _Prendre sur une autre ligne_, _Réessayer_; inline row actions: _Valider_ on a due row ([Upcoming row](pocket-components.md#upcoming-row)), _C’est fait_ on a pending transfer ([Pending transfer row](pocket-components.md#pending-transfer-row)) |

Not used: `ElevatedButton` (shadow on a flat page, see [Not used in v1](#not-used-in-v1)), split buttons, connected button groups (segmented buttons cover that job).

### Native mapping

- **Android:** the four Expo UI button components above. Shape morph on press is native (M3 Expressive).
- **Web:** `<button>` (or `<a>` when it navigates) with the same height, padding, corner, type and state layers. The state layer is a pseudo-element over the container in the content color at the opacities in [../02-color.md](../02-color.md#interaction-states).

### Sizes

M3 Expressive button sizes. Pocket uses two.

| Size            | Height                                  | Padding (start/end) | Icon                | Label         | Pocket use                                                                                                          |
| --------------- | --------------------------------------- | ------------------- | ------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------- |
| Small (default) | 40dp (`size.button`), 48dp touch target | `space.4`           | 20dp, gap `space.2` | `labelLarge`  | Everything except below                                                                                             |
| Medium          | 56dp (`size.buttonMedium`)              | `space.6`           | 24dp, gap `space.2` | `titleMedium` | The single primary action at the bottom of a full-screen flow on Android: Setup steps, Month close, Weekly check-in |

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
- Android sheets have no _Annuler_: drag, back and a scrim tap dismiss them ([Bottom sheets](#bottom-sheets)).
- Web forms and form dialogs: buttons end-aligned, dismissive text button first then the filled confirming button (left to right), `space.2` apart.
- Labels are verbs from [../09-content.md](../09-content.md#buttons-and-actions), sentence case, no trailing arrow, 40 characters max.

### States

| State              | Treatment                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Default            | As above                                                                                                                                                                                                                                                                                                                                                                                                     |
| Hover (web, mouse) | 8% state layer of the label color                                                                                                                                                                                                                                                                                                                                                                            |
| Focus              | 10% state layer; web adds the focus ring ([../10-accessibility.md](../10-accessibility.md#keyboard-web)): 2px `primary`, 2px offset outside, following `corner.full`                                                                                                                                                                                                                                         |
| Pressed            | 10% state layer, ripple on Android, shape morph (`spring.spatial.fast`; web `.morph`, [Press shape morph](../06-motion-haptics.md#touch-reactions))                                                                                                                                                                                                                                                          |
| Disabled           | Container `onSurface` 12%, label `onSurface` 38%. Avoid it: prefer an enabled button that explains the problem on press (field error + `REJECT` haptic). Disabled is used only when the action makes no sense yet (_Continuer_ before a required Setup choice).                                                                                                                                              |
| Loading            | When a server save takes over 300ms (web, and Android's server saves: [patterns.md](../patterns.md#saving-states)): the icon (or the start of the label) is replaced by an 18px (`size.buttonProgress`) `CircularProgressIndicator` in the label color; width doesn't change; `aria-busy="true"`, `aria-disabled="true"`. Expense logging on Android saves optimistically and closes, so it never shows one. |

### Accessibility

- Role button (link when it navigates). The accessible name starts with the visible label (WCAG 2.5.3, label in name); it may add the object after it, never replace the words: _Valider Électricité_ for a row's _Valider_, _Clôturer novembre_ for the banner's _Clôturer_.
- Touch target 48 × 48dp minimum on Android and touch web; 40px on mouse-first web.
- Web: `Enter` and `Space` activate. The confirming button of a form is its submit button, so `Enter` in a field submits.

### Do / don't

| Do                                                          | Don't                                                                       |
| ----------------------------------------------------------- | --------------------------------------------------------------------------- |
| One filled button per screen region                         | Two filled buttons side by side                                             |
| _Supprimer_ as a text button with `error` label in a dialog | A filled red button                                                         |
| _Clôturer juillet_ (verb + object from 09-content)          | _OK_ outside a picker, _Valider_ for anything but a due item, _Continuer →_ |
| Keep the button enabled and show why it can't proceed       | Grey out _Enregistrer_ with no explanation                                  |

## Icon buttons

### What and where

Icon-only actions, mostly in top app bars and rows.

| Variant      | Android                 | Pocket uses it for                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard     | `IconButton`            | Top bar actions (`search`, `settings`, `more_vert`, `autorenew`, `edit`, `close`, `arrow_back`, and `today` on Home when another month is shown), the month switcher (`chevron_left`, `chevron_right`), clearing a field (`close`), row trailing actions (`more_vert`), the date field's `calendar_today`, `info` next to a computed figure, the web sidebar collapse control (`left_panel_close` / `left_panel_open`) |
| Filled tonal | `FilledTonalIconButton` | Inline confirm on compact rows where a text button doesn't fit: `check` beside a due bill in dense web lists only                                                                                                                                                                                                                                                                                                      |

Pocket has no toggleable icon button in v1 ([Toggle buttons](#toggle-buttons)). `FilledIconButton` and `OutlinedIconButton` are not used.

### Native mapping

- **Android:** Expo UI `IconButton` / `FilledTonalIconButton` with an Expo UI `Icon` (Material Symbols Rounded).
- **Web:** `<button>` containing the Material Symbols glyph, `aria-label` from the table below, plus a plain [tooltip](#tooltips).

### Tokens

| Part       | Value                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size       | Small: 40dp container (`size.button`), 24dp icon, 48dp touch target. Web mouse-first: 40px container and target.                                           |
| Width      | Default (not narrow or wide)                                                                                                                               |
| Icon color | Standard: `onSurfaceVariant`; in a top app bar, the bar's action color (`onSurfaceVariant`). Filled tonal: `onSecondaryContainer` on `secondaryContainer`. |
| Shape      | `corner.full`, morphs to `corner.medium` pressed                                                                                                           |
| Icon axes  | `FILL 0`, `wght 400`, `GRAD 0` light / `−25` dark ([../07-iconography.md](../07-iconography.md#icon-set))                                                  |

### States

Hover 8%, focus 10% + web focus ring (2px `primary`, 2px offset, circular; [../10-accessibility.md](../10-accessibility.md#keyboard-web)), pressed 10% + ripple + morph, disabled icon `onSurface` 38%. Month switcher's `chevron_right` is disabled on the month 12 months ahead of the current one (Rapports: on the current month) and `chevron_left` on the first budget month, the range in [Month switcher](pocket-components.md#month-switcher).

### Accessibility

Every icon button has a content description (Android) / `aria-label` (web), in French:

| Icon                                      | Label                                                      |
| ----------------------------------------- | ---------------------------------------------------------- |
| `arrow_back`                              | _Retour_                                                   |
| `close` (screen)                          | _Fermer_                                                   |
| `close` (clear a field)                   | _Effacer_                                                  |
| `search`                                  | _Rechercher_                                               |
| `settings`                                | _Réglages_                                                 |
| `more_vert`                               | _Plus d’actions_                                           |
| `chevron_left` / `chevron_right`          | _Mois précédent_ / _Mois suivant_                          |
| `today` (Home top app bar, another month) | _Revenir à ce mois-ci_                                     |
| `check` (due bill)                        | _Valider_                                                  |
| `edit`                                    | _Modifier_                                                 |
| `delete`                                  | _Supprimer_                                                |
| `autorenew` (Plan)                        | _Abonnements_                                              |
| `calendar_today` (date field)             | _Choisir une date_                                         |
| `info` (next to a computed figure)        | _D’où vient ce chiffre_                                    |
| `left_panel_close` / `left_panel_open`    | _Masquer la barre latérale_ / _Afficher la barre latérale_ |
| Date picker input-mode toggle             | _Saisir la date_ / _Afficher le calendrier_                |
| Time picker input-mode toggle             | _Saisir l’heure_ / _Afficher le cadran_                    |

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

| Where                  | Segments                             | Kind                                                                                                                                                 |
| ---------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add                    | _Dépense_ / _Revenu_ / _Virement_    | Form choice. _Remboursement_ is a switch in the expense's options, not a fourth segment ([pocket-components.md](pocket-components.md#entry-options)) |
| Plan (Android)         | _Lignes_ / _À venir_                 | View switch (shared axis X, [../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens))                                          |
| À venir (web)          | _Les mois à venir_ / _Vue année_     | View switch                                                                                                                                          |
| Reports                | _Par mois_ / _Par groupe_            | View switch                                                                                                                                          |
| Instalment form (Plan) | _Nombre de mois_ / _Chaque paiement_ | Form choice ([../screens/plan.md](../screens/plan.md#instalment-purchase))                                                                           |

Four or more options use radio buttons ([Selection controls](#selection-controls)) or an exposed dropdown ([Menus and selects](#menus-and-selects)), never a 4-segment row.

### Native mapping

- **Android:** `SingleChoiceSegmentedButtonRow` with `SegmentedButton` children, label only. The native selected segment shows a `check` icon.
- **Web:** visually the same row. Semantics depend on the kind: form choice → `role="radiogroup"` with `role="radio"` segments; view switch → `role="tablist"` / `role="tab"` / `role="tabpanel"`.

### Variants

Single choice, label only. `MultiChoiceSegmentedButtonRow` is not used (multi-select filters are [chips](#chips)). Segments with icons are not used.

### Tokens

| Part       | Value                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------- |
| Height     | 40dp (`size.button`), 48dp touch target                                                         |
| Width      | Full width on Android (equal segments); intrinsic on web, minimum 96px per segment              |
| Outline    | 1dp `outline` (M3 default), shared between segments                                             |
| Shape      | Row `corner.full` (outer ends), inner edges square                                              |
| Unselected | Container transparent, label `onSurface`                                                        |
| Selected   | Container `secondaryContainer`, label and `check` `onSecondaryContainer`                        |
| Label      | `labelLarge`                                                                                    |
| Spacing    | Sits `space.3` below the top app bar (Android) or the page title (web), `space.6` above content |

### States

Hover 8%, focus 10% + web focus ring (inset 2px, following the segment's shape: `primary`, or `onSecondaryContainer` on the selected segment), pressed 10% + ripple. Selection change: container fill with `spring.effects.fast`; the check enters by widening the segment (`spring.spatial.fast`, [Selected segment](../06-motion-haptics.md#touch-reactions)). Haptic `SEGMENT_TICK`. Disabled segments are not used.

### Accessibility

- Android: TalkBack announces each segment as a radio button with its selected state, and "1 sur 3". Add's type row is a group labelled _Type_; the instalment form's row is labelled _Paiement en plusieurs fois_.
- Web radiogroup: `Tab` enters the group on the selected segment, arrow keys move and select. Web tablist: arrow keys move and activate (automatic activation, content is local), `Home`/`End` jump.
- Selected is never color only: the check icon marks it.

### Do / don't

| Do                                      | Don't                                      |
| --------------------------------------- | ------------------------------------------ |
| Two or three short labels               | Four segments, or labels that wrap         |
| Use it to switch views on the same data | Use it for navigation between destinations |
| Keep the label-only native check        | Add icons and drop the check               |

## Toggle buttons

**Not used in v1** ([Decisions](#decisions), 13). The two candidates went elsewhere:

- **Activity filters**: the filter chip row is always visible under the month switcher, so there is nothing to toggle and no dot badge to explain hidden filters ([Chips](#chips)).
- **Web sidebar collapse**: a standard [icon button](#icon-buttons) (40px, `onSurfaceVariant`, no on-state container) with `aria-expanded` and `aria-controls`, because it shows and hides a region. The icon swaps between `left_panel_close` (sidebar open, at the end of the wordmark row) and `left_panel_open` (sidebar closed, at the start of the page header). Labels _Masquer la barre latérale_ / _Afficher la barre latérale_.

Settings and flags (_Automatique_, _Abonnement_, _Report_) are [switches](#selection-controls). If a later view option needs an on/off icon, use Expo UI `IconToggleButton` / `<button aria-pressed>`: on = `secondaryContainer` container, `onSecondaryContainer` icon `FILL 1`, `corner.medium`.

## Chips

### What and where

Compact choices and entries. Pocket uses all four M3 chip types, each for one job.

| Type       | Android          | Pocket uses it for                                                                                                                                                                                                                                                                         |
| ---------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Filter     | `FilterChip`     | **Line picker** on Add (single select; the component is specified in [pocket-components.md](pocket-components.md) as "Line picker", this section is its base); Activity filters, in this order: _Période_, _Ligne_ (with _Hors plan_ as a choice inside it), _Étiquette_, _Compte_, _Type_ |
| Assist     | `AssistChip`     | Add's quick fields ([Entry options](pocket-components.md#entry-options)): account (`account_balance_wallet` + account name), date (`calendar_today` + _Aujourd’hui_), description (`notes`) and tags (`sell`), which are icon-only until set, and _Poche Voyage_ when a pot is chosen      |
| Input      | `InputChip`      | Tags already added to a transaction (Add, transaction edit), each with a `close` trailing icon                                                                                                                                                                                             |
| Suggestion | `SuggestionChip` | Recent tags offered under the tag field                                                                                                                                                                                                                                                    |

### Native mapping

- **Android:** the four Expo UI chips. Add's line picker wraps in a `FlowRow` (at most two rows, never scrolled: [Line picker](pocket-components.md#line-picker)). Add's options row and Activity's filter chips are each one horizontally scrolling `LazyRow` (an M3 chip group): their labelled chips are about 128dp each (_Compte courant_ about 162dp), so they don't fit 328dp in one row ([Entry options](pocket-components.md#entry-options)).
- **Web:** filter and assist chips are `<button>` (`aria-pressed` for filter chips); input chips are a `<span>` with a nested remove `<button>`; suggestion chips are `<button>`.

### Tokens

| Part                                    | Value                                                                                                                                                                                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height                                  | 32dp (`size.chip`), 48dp touch target (padding extends the hit area, not the chip)                                                                                                                                                                              |
| Shape                                   | `corner.small` (8)                                                                                                                                                                                                                                              |
| Label                                   | `labelLarge`, one line, ellipsis after 24 characters                                                                                                                                                                                                            |
| Leading content                         | 18dp icon, or a 24dp group avatar (`size.avatarChip`, 18dp icon inside) for line chips ([../07-iconography.md](../07-iconography.md#avatars))                                                                                                                   |
| Padding                                 | Start `space.2` with leading content, `space.4` without; end `space.4`, or `space.2` with a trailing icon; `space.1` icon-to-label. Icon-only assist chips (unset _Description_, _Étiquettes_) are 32 × 32dp                                                    |
| Gap between chips                       | `space.2` horizontal, `space.2` vertical (wrap)                                                                                                                                                                                                                 |
| Unselected (filter, assist, suggestion) | No fill, 1dp `outlineVariant` border (M3 default), label `onSurfaceVariant`, icon `primary` (assist) / `onSurfaceVariant`                                                                                                                                       |
| Selected filter                         | Container `secondaryContainer`, no border, label `onSecondaryContainer`, leading `check` (`FILL 1`) replaces the icon; on a line chip the avatar stays and its icon becomes `check`, so the group color stays visible ([Avatars](pocket-components.md#avatars)) |
| Input chip                              | Container none, 1dp `outlineVariant`, label `onSurfaceVariant`, trailing `close` 18dp                                                                                                                                                                           |
| Elevation                               | 0 (elevated chips not used)                                                                                                                                                                                                                                     |

Group colors appear only inside the 24dp avatar, never as the chip's fill ([../02-color.md](../02-color.md#group-colors)). The highlighter never appears on a chip.

Activity filter chips open a picker and carry a trailing `expand_more` while unset. Once set they become selected, show the filter and its value (_Ligne : Courses_, _Compte : Livret A_, _Période : 5 déc. → 4 janv._) and the trailing icon becomes `close`, which clears that filter; tapping the chip body reopens its picker. _Effacer les filtres_ (text button) ends the row once two or more filters are set ([../patterns.md](../patterns.md#filters)).

### States

| State       | Treatment                                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer                                                                                                                                      |
| Focus       | 10% + focus ring (2px `primary`, 2px offset outside, `corner.small`)                                                                                |
| Pressed     | 10% + ripple                                                                                                                                        |
| Selected    | Fill `spring.effects.fast`, the leading icon cross-fades to `check` ([Chip select](../06-motion-haptics.md#touch-reactions)); haptic `SEGMENT_TICK` |
| Disabled    | Label `onSurface` 38%, border `onSurface` 12%. Not used in v1.                                                                                      |

### Accessibility

- Filter chips: TalkBack announces "sélectionné"; web `aria-pressed`. A set Activity filter announces _Ligne : Courses, filtre actif_; its `close` is a separate button labelled _Effacer_. The line picker is a single-select group: wrap it in `role="radiogroup"` on web with chips as `role="radio"` (see pocket-components.md).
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

| Part             | Value                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container        | `surfaceContainerHigh` (Pocket's "input / well" surface; Compose's default is `surfaceContainerHighest`, so set it through the field colors)                                                                                                                                                                                                                            |
| Height           | 56dp single line (`size.textField`). The dense 40px field (`size.textFieldDense`) only where [../04-layout.md](../04-layout.md#fixed-sizes) allows it: a field inline in a web row on mouse-first web, today only the weekly check-in's balance. It has no floating label: the label sits inline before the value, on the same line, in `bodyMedium` `onSurfaceVariant` |
| Shape            | `corner.extraSmall` (4) top corners, 0 bottom                                                                                                                                                                                                                                                                                                                           |
| Padding          | `space.4` start/end; label and value per M3                                                                                                                                                                                                                                                                                                                             |
| Label            | Resting `bodyLarge` `onSurfaceVariant`; floated `bodySmall`                                                                                                                                                                                                                                                                                                             |
| Value            | `bodyLarge` `onSurface` (amounts: `amount.body`)                                                                                                                                                                                                                                                                                                                        |
| Placeholder      | `bodyLarge` `onSurfaceVariant`, only as a hint inside a labelled field while it's empty and focused (_Description_ field: _Ajouter une description_); never instead of a label. Search fields are the one exception (placeholder + `aria-label`)                                                                                                                        |
| Active indicator | 1dp `onSurfaceVariant` unfocused, 2dp `primary` focused, 2dp `error` in error                                                                                                                                                                                                                                                                                           |
| Supporting text  | `bodySmall` `onSurfaceVariant`, `space.1` below, `space.4` start inset                                                                                                                                                                                                                                                                                                  |
| Cursor           | `primary`                                                                                                                                                                                                                                                                                                                                                               |
| Spacing          | Fields stacked `space.3` apart within a group, `space.6` between groups ([../04-layout.md](../04-layout.md#spacing-scale))                                                                                                                                                                                                                                              |
| Width            | Full width on Android; on web, max `68ch` and 360px for short fields (amount, day)                                                                                                                                                                                                                                                                                      |

### States

| State       | Treatment                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default     | As above                                                                                                                                                                                                                                                                                                                                        |
| Hover (web) | Container gets an 8% `onSurface` state layer                                                                                                                                                                                                                                                                                                    |
| Focus       | Indicator 2dp `primary`, label `primary`. The indicator is the focus signal; no extra ring on web (the 2dp line meets the 3:1 non-text contrast).                                                                                                                                                                                               |
| Disabled    | Container `onSurface` at 4% (`motion.stateLayer.disabledFieldContainer`), content `onSurface` 38%. Read-only data is shown as text, not as a disabled field.                                                                                                                                                                                    |
| Error       | Label, indicator, supporting text and cursor `error`; trailing `error` icon; message from [../09-content.md](../09-content.md#errors) (_Indique un montant_, _Donne un nom à cette ligne_, _Choisis un jour entre 1 et 31_, _La fin doit être après le début_, _Mot de passe incorrect_). Haptic `REJECT` on the save attempt that triggers it. |

Validation runs on save and on leaving a field that was already in error, never on every keystroke of a fresh field. The first field in error receives focus.

### Accessibility

- The label is the accessible name; supporting and error text are linked (`aria-describedby` on web; Compose's supporting text on Android). Errors are announced (`aria-invalid="true"` + the message in a polite live region on web).
- Labels always visible (floated), never placeholder-only; search fields excepted (see [Search](#search)).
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

| Platform         | Component                                                                                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android          | `search` icon button in Activity's top app bar opens `ExpandedFullScreenSearchBar`: the input at the top, the filter chip row under it, results grouped by day below. Back or `arrow_back` closes it. |
| Web (all widths) | A search field at the top of Activity's list (the list pane at expanded, the page at medium and compact), always visible; results replace the list in place                                           |

`DockedSearchBar` is not used.

### Tokens

| Part                    | Value                                                                                                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input container         | Web: `surfaceContainerHigh`, `corner.full`, 48px. Android full-screen view: no container of its own (the input sits in the view's header), 1dp `outlineVariant` divider under the header |
| Leading icon            | `search` 24dp `onSurfaceVariant` (Android full-screen: `arrow_back`)                                                                                                                     |
| Trailing                | `close` icon button (_Effacer_) when there's text                                                                                                                                        |
| Placeholder             | _Rechercher une opération_, `bodyLarge` `onSurfaceVariant`                                                                                                                               |
| Input text              | `bodyLarge` `onSurface`                                                                                                                                                                  |
| Expanded view container | `surfaceContainerHigh` (M3 default for the full-screen view), Android only                                                                                                               |
| Match highlight         | Background `pocket.highlight`, text `pocket.onHighlight`, `corner.extraSmall`, on the matched characters only                                                                            |
| Results                 | [Lists](#lists) anatomy with day headers                                                                                                                                                 |

### States

Hover 8% (web), focus: container keeps its color, caret `primary`, web focus ring on the container (2px `primary`, 2px offset, `corner.full`). Typing filters 250ms after the last keystroke ([../patterns.md](../patterns.md#what-a-query-matches)). No results: the empty state from 09-content (_Aucune opération pour « vétérinaire »_ + text button _Effacer la recherche_).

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

| Use                                                                                                                                                                                                                                                                         | Android                                                  | Web                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overflow actions (`more_vert`): line editor (_Archiver la ligne_, _Supprimer la ligne_), transaction detail (_Supprimer_), account detail (_Corriger le solde_, _Archiver_), Activity (_Faire le point_), Comptes (_Comptes archivés_), Plan (_Rapports_, compact web only) | `DropdownMenu` anchored to the icon button               | Popover menu (`role="menu"`) anchored to the button                                                                                                 |
| Plain option list in a form: _Fréquence_, start day, group in the line editor; account fields in forms (_Compte par défaut_, transfer _De_ / _Vers_), whose items show the account avatar, name and balance                                                                 | `ExposedDropdownMenuBox` (read-only filled field + menu) | Native `<select>` styled as the filled field; customizable select (`appearance: base-select`) where the browser supports it, plain native otherwise |
| Option list opened from a chip, or long: the account picker (Add's account chip, transaction edit), the line picker on Add, the month list (month switcher, _À partir de_, _Jusqu’à_, _Compte pour_, overrides, pot target)                                                 | [Bottom sheet](#bottom-sheets)                           | Compact: sheet. Medium+: popover listbox (`role="listbox"`) anchored to the chip or field                                                           |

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
| Exposed field           | Same as [Text fields](#text-fields), trailing `expand_more`, rotates 180° when open (`spring.spatial.fast`)                                                                                                          |

### States

Hover 8% on items (web), focus 10% (keyboard focus on items, no ring inside menus: the state layer is the focus indicator, plus `secondaryContainer` for the selected value), pressed 10% + ripple. Open: expands from its anchor, height from `scale-menu-enter` (0.8) + fade, `spring.spatial.default`, items fading in `stagger-menu` apart; close: exit 150ms ([Menu](../06-motion-haptics.md#containers)). A menu hides an action that can't be used instead of disabling it. Listboxes are different: the [month list](#date-and-time-pickers) shows months that can't be chosen as disabled rows, so the timeline has no gaps.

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
| **Where**   | Setup's _Ce qui s’est déjà passé ce mois-ci_ step (income and dated lines that already happened, each checked or not, with an editable amount); Setup's starter groups (keep or drop each); Weekly check-in's optional balance check. |
| **Android** | `Checkbox` in a `ListItem` trailing or leading slot; the whole row toggles it.                                                                                                                                                        |
| **Web**     | `<input type="checkbox">` restyled: 18px box, `corner.extraSmall`-ish 2px radius (M3), inside a 40px target.                                                                                                                          |
| **Tokens**  | Unchecked: 2dp `onSurfaceVariant` border. Checked: `primary` fill, `onPrimary` check. Error: `error` border and fill. Disabled: `onSurface` 38%.                                                                                      |
| **States**  | Hover 8% circular state layer (40dp), focus 10% + ring (web, circular), pressed 10% + ripple; the container fills and the check draws in with `spring.effects.default` ([Checkbox](../06-motion-haptics.md#touch-reactions)).         |
| **A11y**    | Row is the target (min 56dp). Label is the row text. TalkBack "case cochée / non cochée". Web `Space` toggles.                                                                                                                        |

`TriStateCheckbox` is not used (no select-all in v1).

### Radio button

|             |                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**   | Month close: _Mettre dans une poche_ / _Garder pour [mois suivant]_ (positive leftover), _Garder pour [mois suivant]_ / _Couvrir avec une poche_ (negative); line kind in the line editor (a group labelled _Genre_: _Revenu_, _Charge_, _Dépense courante_, _Épargne_, each row with its kind icon from 07; not a select); budget month start day options in Setup when shown as a short list. |
| **Android** | `RadioButton` in a `ListItem` leading slot, rows wrapped in a selectable group.                                                                                                                                                                                                                                                                                                                 |
| **Web**     | `<input type="radio">` in a `<fieldset>` with a `<legend>`; restyled 20px circle.                                                                                                                                                                                                                                                                                                               |
| **Tokens**  | Unselected: 2dp `onSurfaceVariant` ring. Selected: `primary` ring and dot. Disabled: `onSurface` 38%.                                                                                                                                                                                                                                                                                           |
| **States**  | Hover 8%, focus 10% + web ring, pressed 10%; dot scales in with `spring.spatial.fast`. Haptic `SEGMENT_TICK` on Android.                                                                                                                                                                                                                                                                        |
| **A11y**    | Group label (`fieldset`/`legend` on web; a heading the group references on Android). Arrow keys move selection on web. TalkBack "1 sur 2".                                                                                                                                                                                                                                                      |

### Switch

|             |                                                                                                                                                                                                                                                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**   | Line editor: _Automatique_ (helper _Enregistré tout seul le jour prévu._), _Abonnement_, _Reporter le reste au mois suivant_. Add: _Payé avec la poche…_. Settings (Android): _Rappel du soir_, _Point de la semaine_, _Clôture du mois_.                                                                               |
| **Android** | `Switch` with `SwitchThumbContent` showing `check` when on (M3 Expressive). No icon when off.                                                                                                                                                                                                                           |
| **Web**     | `<button role="switch" aria-checked>` (or `<input type="checkbox" switch>` where supported), same anatomy.                                                                                                                                                                                                              |
| **Anatomy** | Track 52 × 32dp (`size.switchTrackWidth` × `size.chip`), `corner.full`. Thumb 16dp off, 24dp on, 28dp pressed.                                                                                                                                                                                                          |
| **Tokens**  | On: track `primary`, thumb `onPrimary`, icon `primary` 16dp (≥ 4.5:1 on the `onPrimary` thumb by construction; `onPrimaryContainer` would vanish on it in both high-contrast schemes). Off: track `surfaceContainerHighest`, 2dp `outline` border, thumb `outline`. Disabled: track and thumb `onSurface` at 12% / 38%. |
| **States**  | Hover 8% on the thumb's 40dp state layer, focus 10% + web ring around the track, pressed thumb grows to 28dp. Thumb moves with `spring.spatial.fast`. Haptic `TOGGLE_ON` / `TOGGLE_OFF`.                                                                                                                                |
| **A11y**    | The row is the target; the switch sits trailing in a `ListItem` with the label as headline and the helper as supporting text. TalkBack "activé / désactivé". Web `Space` toggles. The `check` icon means state isn't color only.                                                                                        |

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

|            | Android                                                                                           | Web                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Date       | `DatePickerDialog` (variant `picker`, `showVariantToggle` on so the text input mode is available) | The field accepts typed _dd/mm/yyyy_; a `calendar_today` icon button opens a calendar: popover at medium+, sheet at compact |
| Date range | `DateRangePickerDialog`                                                                           | Same calendar with two-click range selection                                                                                |
| Time       | `TimePickerDialog`, 24-hour, input mode toggle available                                          | Not used: reminders are Android only ([../screens/settings.md](../screens/settings.md))                                     |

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
- Each day's name is the full date (_lundi 7 décembre 2026_); today adds _aujourd’hui_.
- Android: the input mode toggle gives a keyboard alternative to the grid; its labels are _Saisir la date_ / _Afficher le calendrier_ (time picker: _Saisir l’heure_ / _Afficher le cadran_). Web: the `calendar_today` button is labelled _Choisir une date_.

### Do / don't

| Do                                                 | Don't                                                 |
| -------------------------------------------------- | ----------------------------------------------------- |
| Offer _Aujourd’hui_ and _Hier_ before any calendar | Open a calendar for the default case on Add           |
| Use the month list for every month-level choice    | Make people pick a day to mean a month, or use a grid |
| Keep the native today ring on Android              | Override the native picker's today color with yellow  |

## Top app bars

### What and where

| Screen                                                                                                       | Bar                                            | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home                                                                                                         | Small, no title text (the hero is the title)   | Title slot: the [Month switcher](pocket-components.md#month-switcher): its `chevron_left` sits in the navigation-icon slot, the month name + range start at 56dp, then `chevron_right`. Actions: the sync status icon (only when there's something to say), `settings`, and, when another month is shown, the standard icon button `today` (accessible name and tooltip _Revenir à ce mois-ci_): a text button _Ce mois-ci_ doesn't fit at 360dp (chevrons, title, `settings` and the button come to about 412dp). Web keeps the text button ([Month navigation](../patterns.md#back-to-today)). |
| Activité, Plan, Comptes                                                                                      | Medium flexible, collapsing to small on scroll | Title _Activité_ / _Plan_ / _Comptes_ (`headlineMedium` expanded, `titleLarge` collapsed). Actions: Activité: sync status icon, `search`, `more_vert` (_Faire le point_), with the month switcher and the filter chip row under the title. Plan (both segments): `autorenew` (_Abonnements_), `more_vert`. Comptes: `more_vert` (_Comptes archivés_).                                                                                                                                                                                                                                            |
| Detail screens (line, transaction, account, pot, Subscriptions, Settings, Les mois à venir)                  | Small                                          | `arrow_back`, title (`titleLarge`, one line, ellipsis), up to two actions (`edit`, `more_vert`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Full-screen flows (Add, Weekly check-in, Month close, Setup)                                                 | Small                                          | `close` (Add, check-in, month close) or `arrow_back` (Setup steps, month close after step 1), title per flow or none (Add). Month close adds the subtitle _Étape 1 sur 3_ (`labelMedium`, `onSurfaceVariant`) under the title _Clôture de novembre_.                                                                                                                                                                                                                                                                                                                                             |
| Full-screen forms (line editor, instalment, set-aside, transaction edit; the group editor is a bottom sheet) | Small                                          | `close`, title (_Modifier la ligne_, _Nouvelle ligne_…), no save action in the bar: the filled _Enregistrer_ is pinned at the bottom ([Buttons](#buttons)). Destructive actions (_Supprimer la ligne_) sit last in a `more_vert` menu, in `error`, after a divider; never as an error text button in the form.                                                                                                                                                                                                                                                                                   |

Two action icons at most; the rest go into `more_vert`. The sync status icon is a status, not an action: when present it sits before the actions and doesn't count toward the two ([Sync status](pocket-components.md#sync-status)), on Home and Activité.

The month switcher's name is a button: tapping it opens the month list ([Date and time pickers](#date-and-time-pickers)). Month changes slide the content with shared axis X and give a `SEGMENT_TICK` haptic.

### Native mapping

- **Android small bar:** Expo UI `TopAppBar` with `TopAppBar.NavigationIcon`, `TopAppBar.Title`, `TopAppBar.Actions`.
- **Android medium flexible bar:** Expo UI 58.1 doesn't expose `MediumFlexibleTopAppBar` or a scroll behavior. Decision ([Decisions](#decisions), 1): a small local Expo module wraps Compose's `MediumFlexibleTopAppBar` with `exitUntilCollapsed` scroll behavior. Interim if it slips: a `TopAppBar` whose title fades in (`spring.effects.default`) once the `headlineMedium` page title at the top of the scroll content scrolls under it.
- **Web compact:** same as Android (small bar, sticky).
- **Web medium and up:** no app bar. The page title (`headlineLarge`) sits at the top of the page with actions on the same line, end-aligned. Home shows the month switcher in place of a title ([../04-layout.md](../04-layout.md#home-on-expanded-web)).

### Tokens

| Part           | Value                                                                                                                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height         | Small 64dp; medium flexible 112dp expanded → 64dp                                                                                                                                               |
| Container      | `surface` at rest; `surfaceContainer` once content scrolls under it (M3 scroll behavior, `spring.effects.default`)                                                                              |
| Title          | Small `titleLarge` `onSurface`; medium expanded `headlineMedium`                                                                                                                                |
| Month switcher | Month name `titleLarge` `onSurface`, range `bodySmall` `onSurfaceVariant` under it                                                                                                              |
| Icons          | 24dp, navigation `onSurface`, actions `onSurfaceVariant`                                                                                                                                        |
| Padding        | `space.1` start (icon button's own padding brings it to 16), `space.1` end; title starts at 16dp without a navigation icon, 56dp with one (Home's `chevron_left` counts as the navigation icon) |
| Elevation      | 0; color carries the scrolled state                                                                                                                                                             |
| Insets         | Extends behind the status bar (edge-to-edge); content padded by the inset                                                                                                                       |

### States

Icon buttons follow [Icon buttons](#icon-buttons). The bar itself has no interactive states. The sync status icon is the only bar element that appears or disappears; it fades with `spring.effects.default`.

### Accessibility

- The title is a heading (TalkBack heading; web `<h1>`). On Home the month is the page heading ([../screens/home.md](../screens/home.md#accessibility)); the month switcher's title button is announced as in [Month switcher](pocket-components.md#month-switcher): _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._
- Sync icon content description, from [09-content](../09-content.md#offline-and-sync): _Pas de connexion_, _Pas de connexion, 2 opérations pas encore envoyées_, _Synchronisation…_ or _3 opérations n’ont pas pu être envoyées._
- Web: skip link _Aller au contenu_ first in the tab order at every width (before the bar at compact, before the sidebar at expanded); landmark `<header>`. The skip link is visually hidden until focused, then shows at the top start as a filled tonal button (`secondaryContainer`), `space.2` from the edges, with the focus ring ([../10-accessibility.md](../10-accessibility.md#keyboard-web)).

### Do / don't

| Do                                                                            | Don't                                         |
| ----------------------------------------------------------------------------- | --------------------------------------------- |
| Let Home's hero be the title                                                  | Add _Accueil_ or _Pocket_ as Home's title     |
| Two action icons max, the rest in `more_vert` (the sync status doesn't count) | Put the sync icon on screen when sync is fine |
| Change color, not shadow, when scrolled                                       | Add a shadow under the bar                    |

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

| Part          | Value                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height        | 64dp + bottom inset (M3 Expressive short bar, icon above label)                                                                                                                                                                                                                                                                                                            |
| Container     | `surfaceContainer` (M3 default), elevation 0                                                                                                                                                                                                                                                                                                                               |
| Indicator     | Pill 56 × 32dp (`size.navIndicatorWidth` × `size.navIndicatorHeight`), `corner.full`, `secondaryContainer`, behind the icon only                                                                                                                                                                                                                                           |
| Icon          | 24dp, `wght 500`; selected `onSecondaryContainer` `FILL 1`, unselected `onSurfaceVariant` `FILL 0`                                                                                                                                                                                                                                                                         |
| Label         | `labelMedium`, always visible; selected `onSurface`, unselected `onSurfaceVariant`. The label sits outside the pill, on the bar's `surfaceContainer`, so it takes a page text color in every theme: `onSecondaryContainer` vanishes there in high contrast, and M3's `secondary` reads lighter than the unselected label in Pocket's palette ([Decisions](#decisions), 14) |
| Icon-to-label | `space.1`                                                                                                                                                                                                                                                                                                                                                                  |

### States

| State       | Treatment                                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer on the indicator area                                                                                                                                                            |
| Focus       | 10% on the indicator + web focus ring around the indicator pill                                                                                                                                 |
| Pressed     | 10% + ripple on the indicator                                                                                                                                                                   |
| Selected    | Indicator grows from the center (`spring.spatial.fast`), icon fills (`FILL` 0 → 1, weight stays 500) (`spring.effects.default`) ([Selected indicator](../06-motion-haptics.md#touch-reactions)) |
| Reselect    | Scrolls the destination to top; on Home also resets the month to the current one                                                                                                                |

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
│   ☁      │  sync status, icon only, only while offline
│   ○      │  Réglages
└──────────┘
```

Seven destinations in the main group (_Accueil_, _Activité_, _Plan_, _À venir_, _Comptes_, _Rapports_, _Abonnements_), _Réglages_ pushed to the bottom, the sync status icon above it when offline. The _Comptes_ count badge sits at the top-end of its 24px icon, as on the navigation bar. Same icons as the sidebar ([../07-iconography.md](../07-iconography.md#navigation)).

### Tokens

| Part        | Value                                                                                                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width       | 96px (`size.navigationRail`; collapsed rail, the expanded rail isn't used, the sidebar takes over at 840px)                                                                                                     |
| Container   | `surfaceContainerLow`, no border, elevation 0 (matches the sidebar's surface)                                                                                                                                   |
| FAB         | 56px, `primaryContainer` / `onPrimaryContainer`, `corner.large`, `space.10` above the first item, elevation 0 inside the rail (it doesn't float here; the floating FAB's level 3 applies on compact only)       |
| Item        | Indicator pill 56 × 32px (`size.navIndicatorWidth` × `size.navIndicatorHeight`) `secondaryContainer`, icon 24px, label `labelMedium` below, item height 64px                                                    |
| Selected    | Pill `secondaryContainer`, icon `onSecondaryContainer` `FILL 1`, label `onSurface` (outside the pill, as on the [navigation bar](#navigation-bar))                                                              |
| Unselected  | Icon and label `onSurfaceVariant`                                                                                                                                                                               |
| Gap         | `space.1` between items                                                                                                                                                                                         |
| Padding     | `space.4` top (above the FAB) and bottom (under _Réglages_)                                                                                                                                                     |
| Sync status | Icon only (24px, no label, no pill: it's a status, not a destination), centered above _Réglages_, `space.2` above it; only while offline; plain tooltip and accessible name _Synchronisation, pas de connexion_ |

### States

Hover 8% on the pill, focus 10% + ring around the pill, pressed 10%. Selected pill grows from the center (`spring.spatial.fast`; web 221 ms).

### Accessibility

`<nav aria-label="Navigation principale">`, links with `aria-current="page"`. The FAB is a button with _Ajouter une dépense_ and a tooltip. Tab order: FAB, then items top to bottom, then _Réglages_.

### Do / don't

| Do                                       | Don't                                                                                                           |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Keep labels under every destination icon | Use an icon-only rail                                                                                           |
| Push _Réglages_ to the bottom            | Mix the sync status into the main group (it goes at the bottom, above _Réglages_, icon only, only when offline) |

## Web sidebar

### What and where

Web navigation at **expanded and up** (≥ 840px). Notion-like: quiet, part of the page, not a drawer. Specified as a layout in [../04-layout.md](../04-layout.md#sidebar-expanded-web); this is its component spec.

### Anatomy

```
┌────────────────────────────┐
│ pocket                 [⇤] │  wordmark 20px + collapse button
│                            │
│ [ +  Ajouter            ]  │  filled tonal button, full width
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
│ ☁  Synchronisation         │  only while offline, above Réglages
│ ⚙  Réglages                │
└────────────────────────────┘
```

Icons per item: `home`, `receipt_long`, `edit_note`, `calendar_view_month`, `account_balance_wallet`, `bar_chart`, `autorenew`, `settings`; the sync item uses `cloud_off`. The web has no queue, so its only sync state is offline (including an API silent for more than 10 s): no count, no sending or failed state ([Decisions](#decisions), 15; [../patterns.md](../patterns.md#web-online-only)).

### Tokens

| Part             | Value                                                                                                                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width            | 248px (`size.webSidebar`); collapsible to 0 (content takes the full width; the collapse button, now `left_panel_open`, moves to the start of the page header)                                                                                                 |
| Container        | `surfaceContainerLow`, no border, no shadow, full height, sticky                                                                                                                                                                                              |
| Padding          | `space.3` horizontal, `space.4` top, `space.3` bottom                                                                                                                                                                                                         |
| Wordmark         | "pocket" (lowercase), 20px (`size.wordmarkSidebar`), specs in [../07-iconography.md](../07-iconography.md#wordmark), `onSurface`                                                                                                                              |
| _Ajouter_ button | Filled tonal (`secondaryContainer` / `onSecondaryContainer`), small size (40px), full width, icon `add`, `space.4` below the wordmark row, `space.4` above the items                                                                                          |
| Item             | 32px tall (`size.webSidebarItem`), 224px wide (248 − 2 × `space.3`), `corner.small` (8), `space.2` start padding, icon 20px + `space.2` gap + `labelLarge`; a count [badge](#badges) sits trailing in the row, `space.2` from the end, never on the 20px icon |
| Item colors      | Unselected: icon `onSurfaceVariant` `FILL 0`, label `onSurface`. Selected: `secondaryContainer` fill, icon and label `onSecondaryContainer`, icon `FILL 1`.                                                                                                   |
| Item gap         | `space.half`                                                                                                                                                                                                                                                  |
| Sync item        | Label _Synchronisation_, icon `cloud_off` `onSurfaceVariant`, no count; directly above _Réglages_; accessible name _Synchronisation, pas de connexion_                                                                                                        |

### States

| State             | Treatment                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hover             | 8% `onSurface` state layer on the item, `corner.small`                                                                                                                                                 |
| Focus             | Focus ring 2px, inset (−2px offset) so it isn't clipped by the sidebar edge: `primary`, or `onSecondaryContainer` on the selected item ([../10-accessibility.md](../10-accessibility.md#keyboard-web)) |
| Pressed           | 10%                                                                                                                                                                                                    |
| Selected          | `secondaryContainer`, filled icon                                                                                                                                                                      |
| Collapse / expand | Width animates 248 ↔ 0 with `spring.spatial.default` (web `spatial-default`, 325ms); content reflows without animation under reduced motion                                                            |

### Accessibility

- `<nav aria-label="Navigation principale">`, items are links, current page `aria-current="page"`.
- Items are 32px tall and full width (224px): above WCAG 2.5.8's 24px minimum, below Pocket's 40px mouse-first rule, a deliberate exception for Notion-like density (noted in 04-layout). On `pointer: coarse` (touch laptops, tablets) items grow to 48px. See [Decisions](#decisions).
- Collapse control: a standard [icon button](#icon-buttons) (no on-state container) with `aria-expanded` and `aria-controls`, labelled _Masquer la barre latérale_ / _Afficher la barre latérale_ ([Toggle buttons](#toggle-buttons)).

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
| Pressed     | 10% + ripple                                                                                                                                                          |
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

Rare. "Pages, not cards" ([../01-direction.md](../01-direction.md#visual-principles)): a card appears only for a separate object you act on as a whole.

| Where           | Card                                                                                                                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts & pots | **Pot tiles** ([Pot tile](pocket-components.md#pot-tile)): pocket-shaped avatar, pot name, balance (`amount.title`), target progress (_1 800,00 € sur 3 000 € (objectif juin)_); tap opens the pot |

Nothing else is a card: Home sections, Setup (a reading page on web, [../screens/setup.md](../screens/setup.md)), Month close, Weekly check-in, Reports and coming months are page content ([Decisions](#decisions), 12).

### Native mapping

- **Android:** Expo UI `Card` with elevation 0 and Pocket's object color. `ElevatedCard` and `OutlinedCard` are not used.
- **Web:** `<a>` (the pot tile navigates).

### Tokens

| Part          | Value                                                                                                                                                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Container     | `pocket.object` (`surfaceContainerLowest` light, `surfaceContainer` dark): the "object" surface ([../02-color.md](../02-color.md#surfaces-the-page-model))                                                                                                                                             |
| Shape         | `corner.large` (16) on both platforms                                                                                                                                                                                                                                                                  |
| Padding       | `space.4`                                                                                                                                                                                                                                                                                              |
| Elevation     | 0, no shadow, no border                                                                                                                                                                                                                                                                                |
| Layout        | One column on every width, `space.3` between tiles; never a grid. Tiles show wherever Comptes is a full-width list (Android, web compact and medium); in the web list-detail left pane (expanded and up) pots are 72px two-line rows (avatar, name, balance, the target bar under the name), not tiles |
| Pending state | A pot with _À reprendre_ shows the owed part as a dashed `pocket.pencilLine` segment of its bar, and the line _180 € à reprendre_ as plain text (no chevron, no nested button); it is reached through the tile's custom action _Voir le virement à faire_ ([Pot tile](pocket-components.md#pot-tile))  |

### States

Pot tiles: hover 8% (web), focus 10% + ring (2px `primary`, 2px offset outside, `corner.large`), pressed 10% + ripple.

### Accessibility

The whole tile is one target and one announcement, as in [Pot tile](pocket-components.md#pot-tile): _Poche Voyage, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre._ Web: one `<a>` wrapping the content, no nested interactive elements.

### Do / don't

| Do                                      | Don't                                                             |
| --------------------------------------- | ----------------------------------------------------------------- |
| Use a surface step to separate the tile | Add a shadow or border to a card                                  |
| Keep cards for pot tiles, in one column | Turn Home sections into a dashboard of cards, or pots into a grid |

## Bottom sheets

### What and where

Modal sheets for quick choices and one-field forms on Android, keeping actions in thumb reach.

| Sheet                                                                                 | Content                                                                                                                                                             |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account picker (Add's account chip, transaction edit)                                 | [Account rows](pocket-components.md#account-row), picker variant (one line, avatar, name, balance); the current account is selected ([Decisions](#decisions), 11)   |
| Line picker overflow (Add, _Toutes les lignes_)                                       | All active lines grouped by group, with the search field _Rechercher une ligne_ always at the top ([Line picker](pocket-components.md#line-picker))                 |
| Date quick choices (Add)                                                              | _Aujourd’hui_, _Hier_, _Autre date…_                                                                                                                                |
| Pot picker (_Payé avec la poche…_, _Mettre dans une poche_, _Couvrir avec une poche_) | Pot rows with balance                                                                                                                                               |
| Month list                                                                            | Budget months ([Date and time pickers](#date-and-time-pickers)); title _Choisir un mois_ from the month switcher, the field's label from a form field               |
| Activity filters                                                                      | The picker behind each filter chip                                                                                                                                  |
| One-field forms                                                                       | _Corriger le solde_ (title _Corriger le solde_, field _Solde affiché par ta banque_, full-width filled button _Corriger le solde_), _Montant différent pour [mois]_ |
| Group editor pickers (Plan)                                                           | Icon grid, color swatches with French names                                                                                                                         |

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
| Content     | Rows use [Lists](#lists) padding; forms `space.4` margins                                                                                                                                                                                                                                                                                                                                                   |
| Actions     | Forms only: one full-width filled button at the bottom, above the IME and navigation insets; no _Annuler_ (drag, back and a scrim tap dismiss). The same form on web medium+ is a [dialog](#dialogs) with _Annuler_ and the filled button end-aligned                                                                                                                                                       |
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

**Confirmations**, with the exact copy from the [confirmation table](../09-content.md#confirmation-dialogs): delete a line with history, delete an account, reopen a closed month, leave with unsaved changes, log out with unsent operations. On web medium+, dialogs also host Add (Pocket's keypad, [pocket-components.md](pocket-components.md)) and the forms that are sheets on Android.

### Native mapping

- **Android:** Expo UI `AlertDialog` (title, text, confirm and dismiss buttons). `BasicAlertDialog` is not used.
- **Web:** `<dialog>` opened with `showModal()` (native focus trap, `Escape`, top layer, `::backdrop` scrim). Confirmations get `role="alertdialog"`.

### Anatomy

Title (the question) → body (the consequence) → buttons (verbs), all left-aligned except the buttons.

Button layout:

| Case                                     | Layout (left to right)                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two buttons                              | End-aligned: dismissive, then confirming (_Annuler_ / _Supprimer_); in a form dialog the confirming one is filled (_Annuler_ / _Corriger le solde_)                                                                                                                                                                                                |
| Three buttons (delete a line)            | Compact width (Android, web compact): stacked full-width text buttons, end-aligned labels, recommended first and destructive last: _Archiver_, _Annuler_, _Supprimer_ (M3 behavior). Medium and up: side by side, the destructive alternative at the start edge, then end-aligned dismissive and recommended: _Supprimer_ … _Annuler_ / _Archiver_ |
| Two buttons don't fit (large font scale) | Stacked full width, end-aligned text, confirming on top, dismissive last                                                                                                                                                                                                                                                                           |

Confirmation buttons are text buttons. The destructive one (_Supprimer_, _Se déconnecter quand même_, _Abandonner_) uses `error` for its label; it is never a filled red button.

**Form dialogs** (web medium+: Add and the forms that are sheets on Android) end with _Annuler_ as a text button, then the confirming action as a filled button, both end-aligned ([Decisions](#decisions), 16).

### Tokens

| Part      | Value                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container | `surfaceContainerHigh` (M3 default) on Android; web confirmations the same, web form dialogs `pocket.object` ([../02-color.md](../02-color.md))                                                   |
| Shape     | `corner.extraLarge` (28)                                                                                                                                                                          |
| Padding   | `space.6`                                                                                                                                                                                         |
| Width     | `size.dialogMinWidth` (280) to `size.dialogMaxWidth` (560); web form dialogs up to 560px, Add sized to the keypad                                                                                 |
| Title     | `headlineSmall` `onSurface`, `space.4` below                                                                                                                                                      |
| Body      | `bodyMedium` `onSurfaceVariant`                                                                                                                                                                   |
| Buttons   | Confirmations: text buttons, `labelLarge` `primary` (destructive `error`). Form dialogs: _Annuler_ text button + filled confirming button ([Buttons](#buttons)). `space.6` above, `space.2` apart |
| Elevation | Level 3 + scrim `scrim` at 32%                                                                                                                                                                    |

### States

Open: native on Android; web scales from 0.96 + fade (`spring.spatial.default`), backdrop fades (`spring.effects.default`). Close: exit 150ms. Buttons follow [Buttons](#buttons). Haptic: `CONFIRM` when a dialog's confirming action completes a key action (reopen, delete).

### Accessibility

- Android: TalkBack reads title then body; back = dismissive action.
- Web: `aria-labelledby` (title) and `aria-describedby` (body). Initial focus goes to the **least destructive** button (_Annuler_, _Continuer l’édition_); for the delete-a-line dialog, to _Archiver_. `Escape` = dismissive action. Focus returns to the element that opened the dialog.

### Do / don't

| Do                                                             | Don't                                         |
| -------------------------------------------------------------- | --------------------------------------------- |
| Ask a question in the title, state the consequence in the body | _Êtes-vous sûr ?_ with no consequence         |
| Use a dialog only when an action can't be undone or loses work | Confirm a delete that has an undo snackbar    |
| Destructive label in `error` text                              | Filled red button, or a red icon in the title |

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

New snackbars queue behind the current one (native behaviour), so an earlier undo is never lost.

### Tokens

| Part      | Value                                                                                                                                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Container | `inverseSurface`                                                                                                                                                                                                                                                   |
| Text      | `bodyMedium` `inverseOnSurface`, max 2 lines, 60 characters max ([../09-content.md](../09-content.md#writing-checklist))                                                                                                                                           |
| Action    | Text button, `labelLarge` `inversePrimary`; its focus ring is `inversePrimary` ([../10-accessibility.md](../10-accessibility.md#keyboard-web))                                                                                                                     |
| Shape     | `corner.small` (8) per [../05-shape-elevation.md](../05-shape-elevation.md#corner-scale) (Compose's default is `corner.extraSmall`; set the shape if Expo UI exposes it, otherwise accept native and match the web to Android)                                     |
| Height    | `size.snackbarOneLine` (48) one line, `size.snackbarTwoLine` (68) two lines                                                                                                                                                                                        |
| Padding   | `space.4` start, `space.2` end (action's own padding)                                                                                                                                                                                                              |
| Elevation | Level 3                                                                                                                                                                                                                                                            |
| Position  | Android and web compact: bottom, `space.4` side margins, `space.2` above the navigation bar; the [FAB](#fab) moves up above it. Web medium+: bottom-start of the content area, `space.6` from the edges, width fits content up to `size.snackbarMaxWidth` (560px). |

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
| Move the FAB above it                          | Stack two snackbars on screen                  |

## Tooltips

### What and where

| Type  | Where                                                                                                                                                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plain | Every icon-only button on web (hover and focus), and on Android on long-press; collapsed FAB and rail FAB; web year grid cells and chart marks (exact value: _1 234,56 €_ when the cell shows _1 235_)                                       |
| Rich  | `info` icon buttons (_D’où vient ce chiffre_) next to the two figures whose source isn't on screen: _Marge prévue_ and _Avant Pocket_ in Setup. Summary figures (_par jour_, _cette semaine_) have none: their breakdown sheet explains them |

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
| Server save in progress (web, and Android's server saves)                     | `size.buttonProgress` (18) `CircularProgressIndicator` inside the button ([Buttons](#buttons))                                                    |
| Line progress, pot target progress                                            | **Not system components.** Pocket's own components ([pocket-components.md](pocket-components.md)); `LinearProgressIndicator` is not used for data |

Wavy progress indicators (`LinearWavyProgressIndicator`, `CircularWavyProgressIndicator`) are not used: Pocket's bars are data, and a wave would read as a value.

### Native mapping

Android: Expo UI `LoadingIndicator`, `ContainedLoadingIndicator`, `CircularProgressIndicator`. Web: the same morphing-shape indicator as an SVG animation (or the circular arc for buttons), honoring reduced motion.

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

| Part      | Value                                                                                                                                                                                  |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Indicator | `ContainedLoadingIndicator` style: container `primaryContainer`, indicator `onPrimaryContainer`, `size.pullToRefreshIndicator` (40, the M3 default; other contained indicators are 48) |
| Position  | Below the top app bar, centered                                                                                                                                                        |
| Threshold | Native default                                                                                                                                                                         |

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

| Component                                               | Reason                                                                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Tabs (primary and secondary tab rows)                   | Two or three views use [segmented buttons](#segmented-buttons); no screen has more                                          |
| Carousel, `HorizontalPager`                             | Nothing in Pocket is browsed by swiping; pots and months are lists                                                          |
| Wavy progress (linear and circular)                     | Pocket's progress bars are data; a wave reads as a value                                                                    |
| `LinearProgressIndicator` for data                      | Line and pot progress are Pocket components with pencil/ink and overspend rules                                             |
| Split button (`SplitButtonLayout`)                      | No action in Pocket has a primary choice plus variants                                                                      |
| Connected button groups                                 | Segmented buttons and chips cover grouped choices                                                                           |
| `ElevatedButton`, `ElevatedCard`                        | Shadows don't belong on a flat page ([../05-shape-elevation.md](../05-shape-elevation.md#elevation))                        |
| `OutlinedCard`                                          | Outlines are for inputs, and dashed outlines mean planned; a solid card outline would add a third meaning                   |
| `FilledIconButton`, `OutlinedIconButton`                | Standard and tonal icon buttons cover every case                                                                            |
| Small, medium and large FABs, FAB menu                  | One action, one extended FAB                                                                                                |
| Floating toolbar (`HorizontalFloatingToolbar`)          | No screen needs floating contextual actions; top bars and rows hold them                                                    |
| Navigation drawer (modal or standard)                   | Four bottom destinations on Android; the web has the sidebar                                                                |
| Bottom app bar                                          | The navigation bar and FAB fill the bottom                                                                                  |
| Center-aligned and large flexible top app bars          | Small and medium flexible cover every screen                                                                                |
| Side sheets, standard (non-modal) bottom sheets         | Web medium+ uses menus, dialogs and the list-detail pane instead                                                            |
| `BasicAlertDialog`                                      | Android dialogs are confirmations only (`AlertDialog`); custom content goes in a sheet                                      |
| `OutlinedTextField`, `BasicTextField`                   | One field style, filled, everywhere; the Add amount is the keypad                                                           |
| `DockedSearchBar`                                       | Full-screen search on Android, an inline field on web                                                                       |
| `MultiChoiceSegmentedButtonRow`                         | Multi-select filters are chips                                                                                              |
| `TriStateCheckbox`                                      | No select-all lists in v1                                                                                                   |
| `Slider`, `RangeSlider`                                 | Amounts and days are exact ([Sliders](#sliders))                                                                            |
| `DateTimePicker` (combined)                             | Pocket never asks for a date and a time together                                                                            |
| Extended FAB on the rail, expanded rail                 | The sidebar takes over at 840px                                                                                             |
| Toggle buttons (`IconToggleButton`, toggleable buttons) | The Activity filter toggle is gone and the sidebar collapse control is a standard icon button ([Decisions](#decisions), 13) |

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
10. **One month list for every month choice.** The month switcher title, _À partir de_, _Jusqu’à_, _Compte pour_, overrides and the pot target all open the same list: a bottom sheet on Android and web compact, a popover listbox on web medium+. Each row: month name (with the year when it isn't the current one), dates, 8dp status dot, _Clôturé_ for closed months; the current month carries the highlighter; _Revenir à ce mois-ci_ sits at the top when away. No 3 × 4 grid and no M3 menu: budget months need their status and dates, and a list scrolls through years without a second control.
11. **Account picker.** From Add's account chip and transaction edit: a bottom sheet on Android and web compact, a popover listbox on web medium+, with the [Account row](pocket-components.md#account-row) picker variant. In forms (line editor _Compte par défaut_, transfer _De_ / _Vers_) it is an exposed dropdown whose items show avatar, name and balance.
12. **Pot tiles in one column, no other cards.** Pot tiles stack in one column at every width, `space.3` apart; there is no two-column grid on web. Cards are used for pot tiles only: Setup on web is a reading page, not a card.
13. **Activity bar without a filter toggle.** Activité's top bar holds the sync status, `search` and `more_vert` (_Faire le point_). The filter chips are always visible under the month switcher, in one horizontally scrolling row, so there is no `filter_list` toggle and no dot badge. That leaves no toggle button in v1; the web sidebar collapse control is a standard icon button with `aria-expanded`.
14. **Selected label on the navigation bar and rail.** `onSurface` in every theme: the label sits outside the pill, on the bar, where `onSecondaryContainer` vanishes in high contrast and M3's `secondary` reads lighter than the unselected `onSurfaceVariant` labels. The pill stays `secondaryContainer` and the icon `onSecondaryContainer` `FILL 1`.
15. **Web sync status is offline only.** The web has no offline queue, so its only sync state is offline (including an API silent for more than 10 s): an app-level banner, plus the sidebar item _Synchronisation_ (`cloud_off`, no count) at expanded, an icon-only status above _Réglages_ on the rail at medium, and the banner alone at compact. No sending or failed state on web.
16. **Form dialog buttons.** Confirmation dialogs keep text buttons only. Form dialogs (web medium+: Add and the forms that are sheets on Android) end with an _Annuler_ text button and a filled confirming button, end-aligned. On Android the same forms are sheets with one full-width filled button and no _Annuler_ (drag, back and a scrim tap dismiss).
17. **Back to the current month on Android Home.** A standard icon button `today` (accessible name and tooltip _Revenir à ce mois-ci_) instead of the text button _Ce mois-ci_, which doesn't fit beside the switcher and `settings` at 360dp (about 412dp). Web keeps the text button.
18. **Three-button dialogs.** Stacked full-width text buttons on compact widths, destructive last (M3 behavior); side by side from medium.
19. **Dense text field.** 40px, label inline before the value, only where 04-layout allows it (the weekly check-in's balance on mouse-first web).
20. **The month list is a listbox.** Newest first, opened scrolled to the selected month, dates on every row as in the switcher; months that can't be chosen are disabled, not hidden.
21. **Sheet titles.** The trigger's label, except _Toutes les lignes_ (opened from _Autre…_) and _Choisir un mois_ (opened from the month switcher).
22. **Badge position.** On the icon's top-end corner, as M3: top `space.1` above the icon, start at the icon's end minus `space.3`.
23. **Add's options row scrolls.** Labelled chips are about 128dp (_Compte courant_ about 162dp), so the row is one horizontally scrolling chip group like Activity's filters; the line picker still wraps and never scrolls.
