# Pocket controls

[Required motion workflow](../motion/README.md) · [Component index](../06-motion-haptics.md#component-index) · [Play the references](../motion-library.html)

Everything you type into or press, built by Pocket on both platforms (principle 6, [../01-direction.md](../01-direction.md#visual-principles); D28). Each control is built once per app in `ui/system` and used by every screen; no screen builds its own button, field or chip. The native containers these controls sit in (dialogs, sheets, menus, pickers, snackbars, app bars, navigation) are in [system-components.md](system-components.md); Pocket's money components (hero amount, rows, keypad, pot tiles…) are in [pocket-components.md](pocket-components.md).

How the two apps render them:

- **Android:** React Native views (`Pressable`, `TextInput`, `react-native-svg` for pocket shapes) in `apps/mobile/src/ui/system`, themed from `@pocket/tokens`. They replace the Expo UI (Compose) buttons, fields, chips, segmented buttons and selection controls, and expose the same accessibility roles, states and labels as the native ones they replace ([../10-accessibility.md](../10-accessibility.md#forms)).
- **Web:** React + Tailwind in `apps/web/src/ui/system`, from the same tokens, with native HTML underneath wherever it carries behaviour (`<button>`, `<input>`, `<select>`, `<input type="date">`, `<textarea>`).
- **Shared logic:** what a control looks like in each state is decided by pure functions in `@pocket/shared`, so the two apps can't drift: `pressLook` for anything with a press base, `fieldLook` for the text field family, `pocketPath` for pocket shapes ([../11-platforms.md](../11-platforms.md#shared-visual-logic-pocketshared-ui)). They return token names; each app maps them to its theme.

Token names are defined in the foundations: colors in [../02-color.md](../02-color.md) (the Pocket layer in [The Pocket layer](../02-color.md#the-pocket-layer)), type in [../03-typography.md](../03-typography.md), sizes in [../04-layout.md](../04-layout.md#fixed-sizes), corners and the press base in [../05-shape-elevation.md](../05-shape-elevation.md), motion and haptics in [../06-motion-haptics.md](../06-motion-haptics.md#touch-reactions), French strings in [../09-content.md](../09-content.md#controls-fields-and-spoken-labels).

## Summary

| Control                                   | Android (`ui/system`)                                                               | Web (`ui/system`)                                                                               | Where Pocket uses it                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Press base](#press-base)                 | `PressBase`                                                                         | `press` utility layer, `pressClasses`                                                           | Under primary and secondary buttons, the Add button, keys (keypad, month) |
| [Buttons](#buttons)                       | `Button` (`primary`, `secondary`, `tonal`, `text`)                                  | `Button` (same variants)                                                                        | Forms, flows, empty states, rows                                          |
| [Icon buttons](#icon-buttons)             | `IconButton`                                                                        | `IconButton`                                                                                    | Top app bars, rows, fields                                                |
| [Add button](#add-button)                 | `AddButton`, beside the navigation dock                                             | `AddButton` beside the dock (compact), in the rail, and in the sidebar (`placement: "sidebar"`) | All four tabs; the web rail and sidebar                                   |
| [Text field family](#text-field-family)   | `TextField`, `AmountField`, `SelectField`, `DateField`, `SearchField`, `NotesField` | `TextField`, `MoneyField`, `Select`, `DateField`, `SearchField`, `NotesField`                   | Every form, Activity search                                               |
| [Chips](#chips)                           | `Chip`                                                                              | `Chip`                                                                                          | Add (lines, options, tags), Activity filters                              |
| [Segmented buttons](#segmented-buttons)   | `SegmentedButtons`                                                                  | `SegmentedButtons`                                                                              | Add (type), Plan / À venir, Reports, instalment form                      |
| [Selection controls](#selection-controls) | `Checkbox`, `RadioGroup`, `Switch`                                                  | `Checkbox`, `RadioGroup`, `Switch`                                                              | Setup, month close, line editor, settings                                 |
| [Choice card](#choice-card)               | `ChoiceCard` (`ChoiceParts`)                                                        | The leftover choice's tiles (`ui/close/leftover-choice.tsx`)                                    | Clôture: the pots and _En [mois suivant]_                                 |
| [Tone tile](#tone-tile)                   | `ToneTile` (`ChoiceParts`)                                                          | Point's _Ranger dans_ tiles (`ui/checkin/checkin-screen.tsx`)                                   | Point de la semaine: _Ranger dans_                                        |

The keypad is a Pocket component of the Add screen built on the same press base ([Keypad](pocket-components.md#keypad)). The empty-state pocket composition is in [Empty state](pocket-components.md#empty-state).

## Press base

### What and where

Things you press sit on a solid base and press down into it (D29). It is the only hard edge in Pocket ([../05-shape-elevation.md](../05-shape-elevation.md#press-base)): primary and secondary buttons, the Add button, the keypad keys and the month keys ([Month switcher](pocket-components.md#month-switcher), D40). Tonal and text buttons, icon buttons, chips, segments, selection controls, cards, sheets, dialogs and brand surfaces never have one.

### Anatomy

```
 ╭──────────────────────╮   the object (button, key, month key, Add button), at rest
 │       Continuer      │
 ╰──────────────────────╯
 ╰━━━━━━━━━━━━━━━━━━━━━━╯   its base: same shape and size, 3dp lower (size.pressDepth)
```

- The base is a solid copy of the object's shape, offset `size.pressDepth` (3dp) straight down. No blur, no spread, no sideways offset.
- The base is part of the control's box: the control is its height plus 3dp, so pressing never moves anything around it.
- Implementation is the builder's (a sibling view under the object on Android, a pseudo-element on web), as long as it reads from `pressLook`.

### States (`pressLook`)

`pressLook({ variant, pressed, disabled, reducedMotion })` returns `{ offset, base, animate }`. `offset` is how far the object has moved down (0 or 3), `base` the token under it, `animate` whether the move is animated.

| Variant (`PressVariant`)          | Base at rest                | Pressed             | Disabled                                                            |
| --------------------------------- | --------------------------- | ------------------- | ------------------------------------------------------------------- |
| `primary`                         | `pocket.pressBasePrimary`   | offset 3, same base | offset 0, no base, flat                                             |
| `secondary`                       | `pocket.pressBaseSecondary` | offset 3, same base | offset 0, no base, flat                                             |
| `add` (the Add button)            | `pocket.pressBasePrimary`   | offset 3, same base | offset 0, no base, flat (only without a place to go; never offline) |
| `key` (keypad digits, month keys) | `pocket.pressBaseKey`       | offset 3, same base | offset 0, no base, flat                                             |
| `keySave` (keypad save key)       | `pocket.pressBasePrimary`   | offset 3, same base | offset 0, no base, flat                                             |
| `tonal`, `text`                   | none                        | offset 0            | offset 0                                                            |

`animate` is false when `reducedMotion` is on (the pressed position shows at once) and when the control is disabled. The base colors per scheme, including high contrast, are in [../02-color.md](../02-color.md#the-pocket-layer).

### Motion and haptics

- **Press:** the object moves down 3dp onto its base; the base stays put and disappears under it. **Release:** it springs back with `spring.standard.spatial.fast` (no overshoot); web `standard-spatial-fast` ([Press-down](../06-motion-haptics.md#touch-reactions)).
- **The action fires on release**, with no delay and never after the animation. **Sliding off cancels**: the object rises back and nothing happens.
- **Haptic** (Android) on press-in: `VIRTUAL_KEY` for buttons with a base and the Add button, `KEYBOARD_TAP` for keypad keys ([../06-motion-haptics.md](../06-motion-haptics.md#haptics-android)). The month keys have no press-in haptic: they keep the month switch's `SEGMENT_TICK`. The action's own haptic (`CONFIRM`, `REJECT`) comes when it completes.
- **Reduced motion:** the pressed position shows instantly, with no travel; the haptic stays.
- **Disabled or offline-disabled:** flat, no base, no travel, no haptic.

### Accessibility

- The press-down is feedback only: the role, name and state of the control don't change while it is held.
- Activation on release (and cancel on slide-off) is the platform's standard pointer behaviour, kept on purpose (WCAG 2.5.2). Keyboard activation (`Enter`, `Space`) on web triggers the action once, with the same pressed look while the key is down.
- The touch target includes the base: a 40dp button with its 3dp base inside a 48dp target.

### Do / don't

| Do                                                                     | Don't                                              |
| ---------------------------------------------------------------------- | -------------------------------------------------- |
| Put a base only under primary, secondary, Add and keys (keypad, month) | Give a card, a chip or a brand surface a hard edge |
| Fire the action on release                                             | Fire on press-in, or wait for the spring to finish |
| Keep the base the object's exact shape, straight down                  | Offset it sideways, blur it, or make it a shadow   |
| Take the base and travel from `pressLook`                              | Hard-code a color or a 3px offset in a component   |

## Buttons

### What and where

Text-labelled actions. One primary button per view, the rest quieter.

| Variant   | Pocket uses it for                                                                                                                                                                                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary   | The one primary action of a form or flow: _Enregistrer_ (edit forms), _Continuer_ and _Commencer_ (Setup), _Clôturer juillet_ (Month close), _Faire le point_ (Weekly check-in entry), _Corriger le solde_ (sheet)                                                                                                                                                                    |
| Secondary | Two equal alternatives side by side: _Exporter en CSV_ / _Exporter en JSON_ (Settings)                                                                                                                                                                                                                                                                                                |
| Tonal     | Secondary emphasis next to content: _Créer une poche_ (Accounts empty state), _Corriger le solde_ (account detail's first action); the web skip link _Aller au contenu_                                                                                                                                                                                                               |
| Text      | Dismissive and low-emphasis actions: _Annuler_, _Passer_, _Effacer la recherche_, _Ajouter une ligne_ (end of each group in Plan), _Prendre sur une autre ligne_, _Réessayer_; inline row actions: _Valider_ on a due row ([Upcoming row](pocket-components.md#upcoming-row)), _C’est fait_ on a pending transfer ([Pending transfer row](pocket-components.md#pending-transfer-row)) |

A native dialog's actions are not Pocket buttons: they stay the `AlertDialog`'s own text buttons, destructive ones in `error` text, and web confirmation dialogs match them. A form sheet (Android, web compact) and a web form dialog end with one Pocket primary button (D31, [Bottom sheets](system-components.md#bottom-sheets), [Dialogs](system-components.md#dialogs)). So a confirmation that needs a field (_Écris SUPPRIMER pour confirmer_) is never an `AlertDialog` on Android: it is a form sheet with Pocket's field and one primary button, as Android's sign-out with unsent changes or on the data home (_Phase 7, decided 15 December on the owner's delegation_, audit item 16; [settings.md](../screens/settings.md#compte-google)). The Add button has its own section ([Add button](#add-button)).

_Ajouter une ligne_ at the end of a Plan group is a quiet text button: its icon and label are `onSurfaceVariant`, not `primary`, so that eleven of them don't outshout the figures; brand color stays for the page's one primary action ([screens/README.md](../screens/README.md#decisions), 11).

Not used: elevated buttons, split buttons, connected button groups (segmented buttons cover that job), a danger pill.

### Sizes

| Size            | Height                                                                              | Padding (start/end)                    | Icon                | Label                                             | Pocket use                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------- | -------------------------------------- | ------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Small (default) | 40dp (`size.button`), plus the 3dp base on primary and secondary; 48dp touch target | `space.4`                              | 20dp, gap `space.2` | `labelLarge` 500                                  | Everything except below                                                                                                          |
| Object          | 40dp, plus the 3dp base on a primary; 48dp touch target                             | 18dp, 10dp for a text button           | none                | 15 / 20 weight 550                                | On [objects](pocket-objects.md): slips, opened bars, and their sheets                                                            |
| First run       | 48dp, plus the 3dp base on a primary                                                | `space.6`, `space.3` for a text button | none                | 16 / 24 weight 550; in a sheet 15 / 20 weight 550 | The foot of the tour and of setup's steps, and the primary button of the sheets the lock draws (_Tester un achat_, a usual line) |
| Medium          | 56dp (`size.buttonMedium`), plus the 3dp base                                       | `space.6`                              | 24dp, gap `space.2` | `titleMedium`                                     | The single primary action at the bottom of a full-screen flow on Android: Month close, Weekly check-in                           |

### Tokens

| Part           | Primary                   | Secondary                              | Tonal                | Text                        |
| -------------- | ------------------------- | -------------------------------------- | -------------------- | --------------------------- |
| Container      | `primary` (_Encre_)       | `pocket.field`, 1.5dp `primary` border | `primaryContainer`   | none                        |
| Label and icon | `onPrimary`               | `primary`                              | `onPrimaryContainer` | `primary`                   |
| Base           | `pocket.pressBasePrimary` | `pocket.pressBaseSecondary`            | none                 | none                        |
| Shape          | `corner.full` (pill)      | `corner.full`                          | `corner.full`        | `corner.full` (state layer) |
| Destructive    | not allowed               | not allowed                            | not allowed          | label `error` (dialogs¹)    |
| Elevation      | 0                         | 0                                      | 0                    | 0                           |

¹ Dialogs, and the data home's delete actions on a screen that replaces the app (sync.md: _Supprimer les données de cet appareil_, _Les supprimer_).

The shape never morphs on press: the press-down replaces the M3 Expressive morph (D29).

Layout:

- Android full-screen forms and sheets: the primary button is full width (minus `space.4` margins), pinned at the bottom above the IME inset, in thumb reach ([../04-layout.md](../04-layout.md#android-compact-window)). A dismissive text button, when there is one, sits to its left or above it, never below.
- Android sheets have no _Annuler_: drag, back and a scrim tap dismiss them ([Bottom sheets](system-components.md#bottom-sheets)).
- Web forms and form dialogs: buttons end-aligned, dismissive text button first then the primary button (left to right), `space.2` apart.
- Labels are verbs from [../09-content.md](../09-content.md#buttons-and-actions), sentence case, no trailing arrow, 40 characters max.

### On a brand surface

A brand surface (`pocket.brand`: the Home hero card) holds only **text buttons**, recoloured for it: label, icon and state layer in `pocket.onBrand` (6.5:1 light, 7.2:1 dark), web focus ring 2px `pocket.onBrand` (a `primary` ring would vanish on the blue). Never a primary, secondary or tonal button there: the primary's _Encre_ pill and the default text label (`primary`) match `pocket.brand` in light (1:1), and a pill on the brand surface is the "blue everywhere" the rebrand rules out (D24, [../02-color.md](../02-color.md#brand-surfaces)). Used by the hero states: _Prendre sur une autre ligne_, _Voir la clôture_, _Clôturer novembre_, _Voir les mois à venir_ ([Hero amount](pocket-components.md#hero-amount)). In code it is the text variant with an on-brand tone option, not a fifth variant; `pressLook` is unchanged (`text`: no base).

### States

| State              | Treatment                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default            | As above                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Hover (web, mouse) | 8% state layer of the label color on the container                                                                                                                                                                                                                                                                                                                                                                                  |
| Focus              | 10% state layer; web adds the focus ring ([../10-accessibility.md](../10-accessibility.md#keyboard-web)): 2px `primary`, 2px offset outside, following `corner.full` around the button and its base                                                                                                                                                                                                                                 |
| Pressed            | 10% state layer; primary and secondary press down onto their base ([Press base](#press-base)); tonal and text show the state layer only                                                                                                                                                                                                                                                                                             |
| Disabled           | Container `onSurface` 12% (secondary: border `onSurface` 12%), label `onSurface` 38%, no base. Avoid it: prefer an enabled button that explains the problem on press (field error + `REJECT` haptic). Disabled is used only when the action makes no sense yet (_Continuer_ before a required Setup choice) and for the actions that need the server, offline                                                                       |
| Loading            | When a server save takes over 300ms (web, and Android's server saves: [../patterns.md](../patterns.md#saving-states)): the icon (or the start of the label) is replaced by an 18px (`size.buttonProgress`) circular indicator in the label color; width doesn't change; the button stays on its base; `aria-busy="true"`, `aria-disabled="true"`. Expense logging on Android saves optimistically and closes, so it never shows one |

### Accessibility

- Role button (link when it navigates). The accessible name starts with the visible label (WCAG 2.5.3, label in name); it may add the object after it, never replace the words: _Valider Électricité_ for a row's _Valider_, _Clôturer novembre_ for the banner's _Clôturer_.
- Touch target 48 × 48dp minimum on Android and touch web; 40px on mouse-first web.
- Web: `Enter` and `Space` activate. The confirming button of a form is its submit button, so `Enter` in a field submits.
- Android: `accessibilityRole="button"`, `accessibilityState` `{ disabled, busy }`, exactly as the Compose button announced it.

### Do / don't

| Do                                                           | Don't                                                                       |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| One primary button per view                                  | Two primary buttons side by side                                            |
| _Supprimer_ as a text button with `error` label in a dialog  | A red pill                                                                  |
| _Clôturer juillet_ (verb + object from 09-content)           | _OK_ outside a picker, _Valider_ for anything but a due item, _Continuer →_ |
| Keep the button enabled and show why it can't proceed        | Grey out _Enregistrer_ with no explanation                                  |
| Keep buttons pills, so a blue area can be told from a button | Square off a button, or put a brand surface on a base                       |

## Icon buttons

### What and where

Icon-only actions, mostly in top app bars, rows and fields. Same M3 anatomy as before the rebrand, themed; no base.

| Variant  | Pocket uses it for                                                                                                                                                                                                                                                                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard | Top bar actions (`search`, `settings`, `more_vert`, `autorenew`, `edit`, `close`, `arrow_back`), clearing a field (`close`), row trailing actions (`more_vert`), the date field's `calendar_today`, `info` next to a computed figure, the web sidebar collapse control (`left_panel_close` / `left_panel_open`) |
| Tonal    | Inline confirm on compact rows where a text button doesn't fit: `check` beside a due bill in dense web lists only                                                                                                                                                                                               |

The month's `chevron_left` and `chevron_right` are not icon buttons since owner round 2: they are keys on a press base ([Press base](#press-base), [Month switcher](pocket-components.md#month-switcher)).

Pocket has no toggleable icon button in v1: the web sidebar collapse control is a standard icon button with `aria-expanded` and `aria-controls`. If a later view option needs one: on = `primaryContainer` container, `onPrimaryContainer` icon `FILL 1`, `corner.medium`.

### Tokens

| Part       | Value                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Size       | 40dp container (`size.button`), 24dp icon, 48dp touch target. Web mouse-first: 40px container and target.                                       |
| Icon color | Standard: `onSurfaceVariant`; in a top app bar, the bar's action color (`onSurfaceVariant`). Tonal: `onPrimaryContainer` on `primaryContainer`. |
| Shape      | `corner.full`; no morph, no base                                                                                                                |
| Icon axes  | `FILL 0`, `wght 400`, `GRAD 0` light / `−25` dark ([../07-iconography.md](../07-iconography.md#icon-set))                                       |

### States

Hover 8%, focus 10% + web focus ring (2px `primary`, 2px offset, circular; [../10-accessibility.md](../10-accessibility.md#keyboard-web)), pressed 10% (+ ripple on Android), disabled icon `onSurface` 38%.

### Accessibility

Every icon button has a content description (Android `accessibilityLabel`) / `aria-label` (web), in French:

| Icon                                          | Label                                                      |
| --------------------------------------------- | ---------------------------------------------------------- |
| `arrow_back`                                  | _Retour_                                                   |
| `close` (screen)                              | _Fermer_                                                   |
| `close` (clear a field)                       | _Effacer_                                                  |
| `search`                                      | _Rechercher_                                               |
| `settings`                                    | _Réglages_                                                 |
| `more_vert`                                   | _Plus d’actions_                                           |
| `chevron_left` / `chevron_right` (month keys) | _Mois précédent_ / _Mois suivant_                          |
| `check` (due bill)                            | _Valider_                                                  |
| `edit`                                        | _Modifier_                                                 |
| `delete`                                      | _Supprimer_                                                |
| `autorenew` (Plan)                            | _Abonnements_                                              |
| `calendar_today` (date field)                 | _Choisir une date_                                         |
| `info` (next to a computed figure)            | _D’où vient ce chiffre_                                    |
| `left_panel_close` / `left_panel_open`        | _Masquer la barre latérale_ / _Afficher la barre latérale_ |

Web: a plain tooltip on hover and focus repeats the label ([Tooltips](system-components.md#tooltips)). Android: long-press shows the same tooltip. The date and time pickers' own input-mode toggles are native and keep their labels ([Date and time pickers](system-components.md#date-and-time-pickers)).

### Do / don't

| Do                                                           | Don't                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------ |
| Use the icon from the vocabulary in 07-iconography           | Pick a synonym icon for an existing meaning            |
| Put a third or fourth top bar action in the `more_vert` menu | Show more than two action icons in a small top app bar |
| Give every icon button a French label                        | Rely on the icon alone for TalkBack                    |

## Add button

### What and where

The one action that sits with the navigation: add an expense. It is the app icon as a button: an _Encre_ pocket with the _Surligneur_ bar across its top and a white `add` (D27). On Android and web compact it sits beside the [navigation dock](system-components.md#add-beside-the-dock) on **all four tabs** (Accueil, Activité, Plan, Comptes) and always opens Add for a new expense, on Plan and Comptes too (D9, D38, [bars spec](../../superpowers/specs/2026-12-09-bars-design.md#add)). It is hidden on pushed screens (details, flows, forms). On web medium and up it lives in the navigation.

| Platform      | Form                                                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android       | `AddButton`, the 56dp brand pocket with `add` only, `space.2` after the dock, on all four tabs. Never extended (D38)                               |
| Web compact   | The same 56dp pocket beside the dock, fixed; hidden where Add is already open (`/add`) and in full-screen forms                                    |
| Web medium    | The [navigation rail](system-components.md#navigation-rail)'s button: the 56px brand pocket, icon only, at the top of the rail                     |
| Web expanded+ | `AddButton placement="sidebar"`: the wide pocket, 224 × 48px, `add` + _Ajouter_, at the top of the [web sidebar](system-components.md#web-sidebar) |

### Anatomy

```
 ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔        Surligneur bar across the top edge
 │  +   Ajouter     │       add 24dp + label, onPrimary on primary (sidebar)
  ╲________________╱        the pocket's shallow bottom arc
  ╲━━━━━━━━━━━━━━━━╱        the press base, 3dp lower
```

| Part        | Value                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shape       | Drawn with `pocketPath` ([../05-shape-elevation.md](../05-shape-elevation.md#drawing-it)). Beside the dock and on the rail: the brand pocket, 56 × 56dp. Sidebar: the pocket card proportion, `topRadius` 12, `depth` a quarter of the height                                                                                                                                              |
| Container   | `primary` (_Encre_ light, `#BEC2FF` dark): it is a button, so it takes the action color, not `pocket.brand`                                                                                                                                                                                                                                                                                |
| Bar         | `pocket.heroSwipe` (the fixed _Surligneur_, the same yellow in light and dark), across the top edge between the top corners, tilted slightly as on the app icon ([../07-iconography.md](../07-iconography.md#app-icon)); decorative                                                                                                                                                        |
| Icon, label | `add` 24dp in `onPrimary`; the sidebar adds _Ajouter_ (`labelLarge` 500)                                                                                                                                                                                                                                                                                                                   |
| Height      | 56dp beside the dock and on the rail, 48px in the sidebar, plus the 3dp base                                                                                                                                                                                                                                                                                                               |
| Padding     | Sidebar: `space.4` start/end, `space.3` icon-to-label; content sits above the arc, never in its corners                                                                                                                                                                                                                                                                                    |
| Base        | `pocket.pressBasePrimary` (`pressLook` variant `add`)                                                                                                                                                                                                                                                                                                                                      |
| Elevation   | 0 everywhere: its base is its edge, no shadow ([../05-shape-elevation.md](../05-shape-elevation.md#elevation))                                                                                                                                                                                                                                                                             |
| Position    | Beside the dock (Android, web compact): `space.2` after the dock, `space.4` from the screen's end edge, its face centred vertically on the dock's centre line. The scroll content's bottom padding clears the dock and Add ([Navigation dock](system-components.md#navigation-dock)). Rail: `space.10` above the first item. Sidebar: `space.4` below the wordmark row and above the items |

It is not a brand surface (D24): it is on a base and acts. The Home hero card above it is the screen's brand surface; the two are told apart by size, shape and the base.

### Behaviour

- **Scroll (Android, web compact):** none. It stays the 56dp pocket beside the dock while content scrolls under the scroll-edge fade; it no longer extends or collapses (D38).
- **Open Add:** container transform, the button grows into the Add screen (`spring.spatial.slow`); saving reverses it ([../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens)). Web: Add opens as a dialog at medium and up, a full-screen page at compact.
- **Snackbar:** snackbars stack above the back-to-now accessory, or above the dock when the accessory is hidden; the Add button stays where it is.
- **Hidden:** on pushed screens (Android: the tabs sit under the root stack), while the IME is open, while Activity's full-screen search is open, and while a sheet or dialog covers the screen.
- **Hold, hover, arrow up:** _Revenu_, _Virement_ and _Tester un achat_ come out of the button ([Second action](pocket-objects.md#second-action), D48). A plain tap is never delayed by them.
- **Press:** press-down onto its base; `VIRTUAL_KEY` on press-in; the screen opens on release ([Press base](#press-base)).

### States

Hover 8% (web, mouse), focus 10% + focus ring (2px `primary`, 2px offset, following the pocket and its base), pressed: press-down + 10%. Never disabled offline, on either app: offline it still opens Add and the save is kept on the device ([../patterns.md](../patterns.md#offline-and-sync)). Disabled only without a place to go (no `href`, no action): flat, no base, `onSurface` 12% container and 38% content, the bar in `onSurface` 12%. Until local-first the web disabled it while offline, focusable (`aria-disabled`) with the plain tooltip _Disponible en ligne_; wave LD's fixes removed that, and the intercepted `/add` reads its query in the browser so the route's prefetch opens Add offline (a full reload offline still needs the network).

### Accessibility

- The accessible name is always _Ajouter une dépense_ (09-content), beside the dock, on the rail or in the sidebar: _Ajouter_ alone is too short out of context, and the name starts with the visible label's meaning.
- Beside the dock, on the rail and in the sidebar, a hold (touch), a hover (mouse) or arrow up (keyboard) shows its [second action](pocket-objects.md#second-action), _Tester un achat_. There is no tooltip: it would repeat the name. TalkBack finds _Tester un achat_ in the button's actions.
- Focus order: beside the dock (Android, web compact) it comes after the main content and the dock's tabs; in the web rail and sidebar it is first in the navigation landmark, before the destinations ([Structure](../10-accessibility.md#structure)).
- Target 56dp (48px in the sidebar), at or above the 48dp minimum.

### Do / don't

| Do                                                    | Don't                                                            |
| ----------------------------------------------------- | ---------------------------------------------------------------- |
| One Add button on every tab, always for a new expense | An Add button on Plan or Comptes for "new line" or "new account" |
| Keep it the 56dp pocket beside the dock               | Extend it with a label, or hide it on scroll                     |
| Keep the yellow bar and the base                      | Give it a shadow, or draw it as a round FAB                      |
| Stack snackbars above the dock and the accessory      | Let a snackbar cover the dock or the Add button                  |

## Text field family

### What and where

Every typed input except the Add amount (Pocket's keypad, [Keypad](pocket-components.md#keypad)), and the triggers that open a choice. One anatomy for all of them (D30).

| Member         | Android               | Web                                 | Use                                                                                                                                                                              |
| -------------- | --------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text           | `TextField`           | `TextField`                         | Names (line, pot, account), tags, _Solde affiché par ta banque_ label-led fields                                                                                                 |
| Amount         | `AmountField`         | `MoneyField`                        | Amounts in forms: line amount, pot target, starting balances, _Solde affiché par ta banque_                                                                                      |
| Day            | `TextField` (numeric) | `TextField` (`inputmode="numeric"`) | _Prélevé le_ / _Reçu le_, 1 to 31                                                                                                                                                |
| Select trigger | `SelectField`         | `Select`                            | _Fréquence_, start day, group in the line editor; _Compte par défaut_, transfer _De_ / _Vers_. Opens a native menu ([Menus and selects](system-components.md#menus-and-selects)) |
| Date trigger   | `DateField`           | `DateField`                         | Transaction date (edit), _Autre date…_ on Add. Opens the native date picker ([Date and time pickers](system-components.md#date-and-time-pickers))                                |
| Search         | `SearchField`         | `SearchField`                       | Activity search; _Rechercher une ligne_ in the line picker sheet                                                                                                                 |
| Notes          | `NotesField`          | `NotesField`                        | Description (multi-line, max 4 lines visible)                                                                                                                                    |

### Anatomy

```
Montant prévu (facultatif)            label above: labelLarge 500, onSurface
╭──────────────────────────────────╮  52dp, corner.medium, pocket.field fill
│                         64,30 €  │  1.5dp pocket.fieldBorder
╰──────────────────────────────────╯
Le montant d’un mois normal.          supporting text, bodySmall onSurfaceVariant

Focused:
Montant prévu                         label turns primary
 ┌────────────────────────────────┐   4dp pocket.focusHalo ring, outside
 │╭──────────────────────────────╮│   2dp primary border
 ││                      64,30 € ││   caret primary
 │╰──────────────────────────────╯│
 └────────────────────────────────┘
```

The label never moves and never sits inside the field. Placeholder text is only a hint inside a labelled field while it is empty and focused (_Description_ field: _Ajouter une description_), never instead of a label; setup's per-line fields show their line's plan, _sur 155 €_, at rest too (audit S9); search is the one exception.

### Tokens

| Part            | Value                                                                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Label           | `labelLarge` 500 `onSurface`, `space.2` above the field; an optional _(facultatif)_ after it in `onSurfaceVariant`. It wraps rather than truncates at large text sizes                                                                                      |
| Field           | `pocket.field` fill, `corner.medium` (12dp), 52dp tall (`size.textField`) single line, 48dp minimum touch target; grows with text size, never a fixed height                                                                                                |
| Border          | 1.5dp `pocket.fieldBorder` at rest (4.5:1 against the field, 4.1:1 against the page in light: [../10-accessibility.md](../10-accessibility.md#color-and-contrast))                                                                                          |
| Padding         | `space.4` start/end                                                                                                                                                                                                                                         |
| Value           | `bodyLarge` `onSurface`; amounts in the amount style: a form's main amount at `headlineSmall` size, other amounts at `titleLarge` size ([../03-typography.md](../03-typography.md#amount-styles)), right aligned, tabular, `€` suffix in `onSurfaceVariant` |
| Supporting text | `bodySmall` `onSurfaceVariant`, `space.1` below                                                                                                                                                                                                             |
| Caret           | `primary`                                                                                                                                                                                                                                                   |
| Trailing        | Clear (`close`, _Effacer_) in search; `expand_more` on select triggers (turns 180° when open, `spring.spatial.fast`); `calendar_today` on date triggers; the `error` icon in error                                                                          |
| Spacing         | Fields stacked `space.4` apart within a group (label to previous field's supporting text), `space.6` between groups ([../04-layout.md](../04-layout.md#spacing-scale))                                                                                      |
| Width           | Full width on Android; on web, max `68ch` and 360px for short fields (amount, day)                                                                                                                                                                          |

Member differences:

- **Amount:** numeric keyboard with decimal comma (`inputmode="decimal"`), value upright even when the amount is planned (slanted text under a caret is hard to edit; the saved value is shown in pencil everywhere else).
- **Select and date triggers:** read-only fields that open a native container on tap or `Enter`/`Space`; the value is the chosen option, empty until one is chosen (the label says what to choose). A date shows as dd/mm/yyyy (_07/12/2026_) on both platforms; the long form (_lundi 7 décembre_) appears only in the picker's headline ([Dates and time](../03-typography.md#dates-and-time)). On web the select is a native `<select>` styled with this anatomy (`appearance: base-select` where supported), and the date is a native `<input type="date">` with `max`, whose browser picker is the container.
- **Search:** a pill (`corner.full`), 52dp, `search` 24dp leading in `onSurfaceVariant`, placeholder _Rechercher une opération_ (or _Rechercher une ligne_) in `onSurfaceVariant` with the same words as its accessible name, no visible label. On Android, Activity's `search` icon button opens a full-screen search view (a React Native screen) with this field at the top, `arrow_back` before it, the filter chips under it and results grouped by day below. On web it sits at the top of Activity's list at every width. Matches in results are highlighted with `pocket.highlight` / `pocket.onHighlight` on the matched characters only, `corner.extraSmall` ([../02-color.md](../02-color.md#the-highlighter-where-its-allowed)).
- **Notes:** multi-line, grows to 4 lines then scrolls; same border, halo and label.
- **Dense:** the 40px field (`size.textFieldDense`) only where [../04-layout.md](../04-layout.md#fixed-sizes) allows it (a field inline in a web row on mouse-first web, today only the weekly check-in's balance). Its label sits inline before the value, on the same line, in `bodyMedium` `onSurfaceVariant`.
- **In a row** (web, `inRow`): an amount at the end of a list row that already shows its name, today only setup's balances. 130 × 46px, `space.3` start/end, the value in `amount.account` and its `€` in `amount.body`; the label is out of sight but still names the field, and the line under it takes room only when it has something to say.

### States (`fieldLook`)

`fieldLook({ focused, hovered?, error, disabled })` returns `{ border, borderWidth, halo, label }`. Both apps map it to tokens; neither decides a state's look on its own.

| State             | Border               | Width | Halo                    | Label                      | Notes                                                                                                      |
| ----------------- | -------------------- | ----- | ----------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Rest              | `pocket.fieldBorder` | 1.5   | none                    | `onSurface`                |                                                                                                            |
| Hover (web)       | `onSurfaceVariant`   | 1.5   | none                    | `onSurface`                |                                                                                                            |
| Focus             | `primary`            | 2     | `pocket.focusHalo`, 4dp | `primary`                  | Border and halo fade in over `spring.effects.fast` ([Text field](../06-motion-haptics.md#touch-reactions)) |
| Error             | `error`              | 2     | none                    | `onSurface`                | `error` icon at the end; message below in `error` with the icon (never color alone)                        |
| Error and focused | `error`              | 2     | `errorContainer`, 4dp   | `onSurface`                |                                                                                                            |
| Disabled          | none                 | 0     | none                    | disabled (`onSurface` 38%) | Fill `surfaceContainer`, text 38%. Read-only data is shown as text, not as a disabled field                |

In high contrast the halo is removed (`pocket.focusHalo` maps to `surface`): the 2dp border carries focus alone. The 2dp `primary` border is the focus indicator on web too; no extra focus ring.

Error messages come from [../09-content.md](../09-content.md#errors) (_Indique un montant_, _Donne un nom à cette ligne_, _Choisis un jour entre 1 et 31_, _La fin doit être après le début_). Haptic `REJECT` on the save attempt that triggers it. Validation runs on save and on leaving a field that was already in error, never on every keystroke of a fresh field. The first field in error receives focus.

### Accessibility

- The label is the accessible name (`accessibilityLabel` equal to the label on Android, `<label for>` on web); supporting and error text are linked (`aria-describedby` on web, read after the label on Android). Errors are announced: `aria-invalid="true"` + the message in a polite live region on web, `accessibilityLiveRegion` on Android ; all field errors are polite.
- Labels are always visible above the field; never placeholder-only, search excepted (placeholder + `aria-label` with the same words).
- Android: `returnKeyType` _next_ between fields and _done_ on the last; the IME inset keeps the field and the primary button visible.
- Web: `inputmode="decimal"` on amounts, `inputmode="numeric"` on days; search is `<input type="search">` in a `role="search"` landmark, the result count in a polite live region (_12 opérations_); `Escape` clears, then blurs. Android: TalkBack announces the result count after typing stops.
- Select and date triggers announce as buttons that open a list or a picker (_Fréquence, Tous les mois, menu déroulant_), with their current value.

### Do / don't

| Do                                                          | Don't                                                 |
| ----------------------------------------------------------- | ----------------------------------------------------- |
| Label above every field, Android and web                    | Float a label inside the field, or use a filled field |
| Put the error message under the field, in the field's words | Show a dialog or a red banner for a field error       |
| Let the 2dp border carry focus; the halo is extra           | Rely on the halo alone, or remove the border on focus |
| Use the keypad for the Add amount                           | Open the system keyboard for the main amount          |
| Let amounts be searched as typed (_12,40_)                  | Require a filter to search by amount                  |

## Chips

### What and where

Compact choices and entries, one look for every job (Android no longer uses Material's four chip types; the jobs stay).

| Job        | Pocket uses it for                                                                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filter     | **Line picker** on Add (single select; specified in [Line picker](pocket-components.md#line-picker), this section is its base); Activity filters, in this order: _Ligne_ (with _Hors plan_ as a choice inside it), _Étiquette_, _Compte_, _Type_ (no _Période_ since D38: the header's month sets the period) |
| Option     | Add's quick fields ([Entry options](pocket-components.md#entry-options)): account (`account_balance_wallet` + account name), date (`calendar_today` + _Aujourd’hui_), description (`notes`) and tags (`sell`), which are icon-only until set, and _Poche Voyage_ when a pot is chosen                         |
| Input      | Tags already added to a transaction (Add, transaction edit), each with a `close` trailing icon                                                                                                                                                                                                                |
| Suggestion | Recent tags offered under the tag field                                                                                                                                                                                                                                                                       |

Layout: Add's line picker wraps (at most two rows, never scrolled: [Line picker](pocket-components.md#line-picker)). Add's options row and Activity's filter chips are each one horizontally scrolling row: their labelled chips are about 128dp each (_Compte courant_ about 162dp), so they don't fit 328dp in one row.

### Tokens

| Part              | Value                                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height            | 32dp (`size.chip`), more when a label wraps in a drawer; 48dp touch target (padding extends the hit area, not the chip)                                                                                                                           |
| Shape             | `corner.small` (8)                                                                                                                                                                                                                                |
| Label             | `labelLarge`, one line, ellipsis after 24 characters; in a sheet or a dialog (Add’s tags and recent tags) the whole label, wrapped: the chip grows, its `close` with it ([No drawer cuts its text](system-components.md#no-drawer-cuts-its-text)) |
| Leading content   | 18dp icon, or a 24dp group avatar (`size.avatarChip`, 18dp icon inside) for line chips ([Avatars](pocket-components.md#avatars))                                                                                                                  |
| Padding           | Start `space.2` with leading content, `space.4` without; end `space.4`, or `space.2` with a trailing icon; `space.1` icon-to-label. Icon-only option chips (unset _Description_, _Étiquettes_) are 32 × 32dp                                      |
| Gap between chips | `space.2` horizontal, `space.2` vertical (wrap)                                                                                                                                                                                                   |
| Unselected        | `pocket.field` fill, 1.5dp `outlineVariant` border, label `onSurfaceVariant`, icon `primary` (option chips) or `onSurfaceVariant`                                                                                                                 |
| Selected          | `primaryContainer` fill, no border, label `onPrimaryContainer`, leading `check` (`FILL 1`) replaces the icon; on a line chip the avatar stays and its icon becomes `check`, so the group color stays visible                                      |
| Input chip        | Unselected look, trailing `close` 18dp. Targets on Android: the label part is at least 48dp wide; the `close` face is 38dp, centered in its own 48dp target                                                                                       |
| Base, elevation   | None: chips select, they don't press down                                                                                                                                                                                                         |

Group colors appear only inside the 24dp avatar, never as the chip's fill ([../02-color.md](../02-color.md#group-colors)). The highlighter never appears on a chip.

Activity filter chips open a picker and carry a trailing `expand_more` while unset. Once set they become selected, show the filter and its value (_Ligne : Courses_, _Compte : Livret A_) and the trailing icon becomes `close`, which clears that filter; tapping the chip body reopens its picker. _Effacer les filtres_ (text button) ends the row once two or more filters are set ([../patterns.md](../patterns.md#filters)).

### States

| State       | Treatment                                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover (web) | 8% state layer                                                                                                                                      |
| Focus       | 10% + focus ring (2px `primary`, 2px offset outside, `corner.small`)                                                                                |
| Pressed     | 10% on the visible face, on both platforms; no ripple on Android (the ripple would fill the 48dp layout target, not the 32dp chip)                  |
| Selected    | Fill `spring.effects.fast`, the leading icon cross-fades to `check` ([Chip select](../06-motion-haptics.md#touch-reactions)); haptic `SEGMENT_TICK` |
| Disabled    | Label `onSurface` 38%, border `onSurface` 12%. Not used in v1.                                                                                      |

### Accessibility

- Filter chips: TalkBack announces "sélectionné" (`accessibilityState.selected`); web `aria-pressed`. A set Activity filter announces _Ligne : Courses, filtre actif_; its `close` is a separate button labelled _Effacer_. The line picker is a single-select group: `role="radiogroup"` with chips as `role="radio"` on web, `accessibilityRole="radiogroup"` / `"radio"` on Android ([Line picker](pocket-components.md#line-picker)).
- Input chips: the remove button's label is _Retirer « [étiquette] »_. Web: `Backspace` in the empty tag field removes the last chip.
- Chips are in reading order; arrow keys are not required (each chip is a tab stop), except in the line picker radiogroup.
- Selected is never color only: the check marks it.

### Do / don't

| Do                                                 | Don't                                               |
| -------------------------------------------------- | --------------------------------------------------- |
| Use the chip for the jobs above                    | Use filter chips as buttons that trigger actions    |
| Show the group avatar inside a line chip           | Fill a chip with the group color                    |
| Keep chips to one line on a screen                 | Cut a chip’s label in a sheet or a dialog: it wraps |
| Mark selection with `primaryContainer` and a check | Use _Encre_ fill (that reads as a primary button)   |

## Segmented buttons

### What and where

Two or three mutually exclusive options or views. Pocket has no tabs component; segmented buttons do that job.

| Where                  | Segments                             | Kind                                                                                                                                          |
| ---------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Add                    | _Dépense_ / _Revenu_ / _Virement_    | Form choice. _Remboursement_ is a switch in the expense's options, not a fourth segment ([Entry options](pocket-components.md#entry-options)) |
| Plan (Android)         | _Lignes_ / _À venir_                 | View switch (shared axis X, [../06-motion-haptics.md](../06-motion-haptics.md#transitions-between-screens))                                   |
| À venir (web)          | _Les mois à venir_ / _Vue année_     | View switch                                                                                                                                   |
| Reports                | _Par mois_ / _Par groupe_            | View switch                                                                                                                                   |
| Instalment form (Plan) | _Nombre de mois_ / _Chaque paiement_ | Form choice ([../screens/plan.md](../screens/plan.md#instalment-purchase))                                                                    |

Four or more options use radio buttons ([Selection controls](#selection-controls)) or a select ([Text field family](#text-field-family)), never a 4-segment row. Multi-select filters are chips.

### Tokens

| Part       | Value                                                                                                                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Height     | 40dp (`size.button`), 48dp touch target                                                                                                                                                                                                                    |
| Width      | Full width on Android: equal segments, or sized to their content where a label and the check don’t fit an equal share (Add at 360dp, G-25); intrinsic on web, minimum 96px per segment; on web, segments that don't fit side by side stack, 48px tall each |
| Shape      | Row `corner.full` (outer ends), inner edges square                                                                                                                                                                                                         |
| Unselected | `pocket.field` fill, 1.5dp `outlineVariant` border shared between segments, label `onSurface`                                                                                                                                                              |
| Selected   | `primaryContainer` fill, label and `check` (18dp, `FILL 1`) `onPrimaryContainer`                                                                                                                                                                           |
| Label      | `labelLarge`, one line                                                                                                                                                                                                                                     |
| Base       | None                                                                                                                                                                                                                                                       |
| `plain`    | In an object's sheet (_Tester un achat_): full width, 44dp, 15 / 20 weight 500, the selected one 600 on `primaryContainer`, no check and no inner border                                                                                                   |
| Spacing    | Sits `space.3` below the top app bar (Android) or the page title (web), `space.6` above content                                                                                                                                                            |

### States

Hover 8%, focus 10% + web focus ring (inset 2px, following the segment's shape: `primary`, or `onPrimaryContainer` on the selected segment), pressed 10%. Selection change: the fill with `spring.effects.fast`; on Android the check fades and scales in and the label shifts inside an equal segment, or widens one sized to its content; on web, where segments are as wide as their content, the check enters by widening the segment (`spring.spatial.fast`, [Selected segment](../06-motion-haptics.md#touch-reactions)). Pressed is a 10% layer on the visible face, no ripple on Android, as for chips. Haptic `SEGMENT_TICK`. Disabled segments are not used.

### Accessibility

- Form choice: `role="radiogroup"` with `role="radio"` segments on web, `accessibilityRole="radiogroup"` / `"radio"` on Android, labelled by the group: Add's type row _Type_, the instalment form's row _Paiement en plusieurs fois_. TalkBack announces each segment with its selected state and "1 sur 3".
- View switch on web: `role="tablist"` / `role="tab"` / `role="tabpanel"`, automatic activation (content is local), `Home`/`End` jump. On Android it announces as a radio group, as before the rebrand.
- Web radiogroup: `Tab` enters the group on the selected segment, arrow keys move and select, wrapping from last to first.
- Selected is never color only: the check marks it; on a `plain` strip, the weight does.

### Do / don't

| Do                                      | Don't                                      |
| --------------------------------------- | ------------------------------------------ |
| Two or three short labels               | Four segments, or labels that wrap         |
| Use it to switch views on the same data | Use it for navigation between destinations |
| Keep the check on the selected segment  | Add icons and drop the check               |

## Selection controls

Checkbox, radio and switch are Pocket controls on both platforms, themed in _Encre_: checked is an _Encre_ fill with a white mark; the switch track is _Encre_ when on, with a white thumb. No base: they toggle, they don't press down.

### Checkbox

|            |                                                                                                                                                                                                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**  | Setup's _Ce qui reste à venir ce mois-ci_ step (the dated lines still to come, each checked or not, with an editable amount); Weekly check-in's optional balance check.                                        |
| **Build**  | Android `Checkbox` in a row's leading or trailing slot, the whole row toggles it. Web `<input type="checkbox">` restyled: 18px box, 2px radius, inside a 40px target.                                          |
| **Tokens** | Unchecked: 2dp `onSurfaceVariant` border on `pocket.field`. Checked: `primary` fill, `onPrimary` check. Error: `error` border (and fill when checked). Disabled: `onSurface` 38%.                              |
| **States** | Hover 8% circular state layer (40dp), focus 10% + ring (web, circular), pressed 10%; the box fills and the check draws in with `spring.effects.default` ([Checkbox](../06-motion-haptics.md#touch-reactions)). |
| **A11y**   | Row is the target (min 56dp). Label is the row text. Android `accessibilityRole="checkbox"` with `accessibilityState.checked`: TalkBack "case cochée / non cochée". Web `Space` toggles.                       |

No tri-state checkbox (no select-all in v1).

### Radio button

|            |                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Where**  | Month close: _Mettre dans une poche_ / _Garder pour [mois suivant]_ (positive leftover), _Garder pour [mois suivant]_ / _Couvrir avec une poche_ (negative); line kind in the line editor (a group labelled _Genre_: _Revenu_, _Dépense_, _Épargne_; then for a _Dépense_ a group labelled _Quand ?_: _À date fixe_, _Au fil du mois_, each with a helper under its label; not selects); budget month start day options in Setup when shown as a short list. |
| **Build**  | Android `RadioGroup` of rows, each with the radio in the leading slot. Web `<input type="radio">` in a `<fieldset>` with a `<legend>`; restyled 20px circle.                                                                                                                                                                                                                                                                                                 |
| **Rows**   | Setup's first step (Découverte, locked): 56 high, a `pocket.rule` line between them, the ring on the text's edge, 12 before the words, no visible group label. The chosen row may hold a small control at its end (the day, 1.5dp `outlineVariant`, `corner.medium`), outside the radio; it fades in. A label only: no description, no icon. Android: `RadioGroup variant="rows"`.                                                                           |
| **Tokens** | Unselected: 2dp `onSurfaceVariant` ring on `pocket.field`. Selected: `primary` ring and dot. Disabled: `onSurface` 38%.                                                                                                                                                                                                                                                                                                                                      |
| **States** | Hover 8%, focus 10% + web ring, pressed 10%; dot scales in with `spring.spatial.fast`. Haptic `SEGMENT_TICK` on Android.                                                                                                                                                                                                                                                                                                                                     |
| **A11y**   | Group label (`fieldset`/`legend` on web; `accessibilityRole="radiogroup"` with the group's label on Android). Arrow keys move selection on web. TalkBack "1 sur 2".                                                                                                                                                                                                                                                                                          |

### Switch

|             |                                                                                                                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**   | Line editor: _Automatique_ (helper _Enregistré tout seul le jour prévu._), _Abonnement_, _Reporter le reste au mois suivant_. Add: _Payé avec la poche…_. Settings (Android): _Rappel du soir_, _Point de la semaine_, _Clôture du mois_. |
| **Build**   | Android `Switch` (`accessibilityRole="switch"`). Web `<button role="switch" aria-checked>` (or `<input type="checkbox" switch>` where supported), same anatomy.                                                                           |
| **Anatomy** | Track 52 × 32dp (`size.switchTrackWidth` × `size.chip`), `corner.full`. Thumb 16dp off, 24dp on, 28dp pressed. A `check` icon in the thumb when on; none when off.                                                                        |
| **Tokens**  | On: track `primary`, thumb `onPrimary`, icon `primary` 16dp (≥ 4.5:1 on the thumb by construction). Off: track `surfaceContainerHighest`, 2dp `outline` border, thumb `outline`. Disabled: track and thumb `onSurface` at 12% / 38%.      |
| **States**  | Hover 8% on the thumb's 40dp state layer, focus 10% + web ring around the track, pressed thumb grows to 28dp. Thumb moves with `spring.spatial.fast`. Haptic `TOGGLE_ON` / `TOGGLE_OFF`.                                                  |
| **A11y**    | The row is the target; the switch sits trailing in a row with the label as headline and the helper as supporting text. TalkBack "activé / désactivé". Web `Space` toggles. The `check` icon means state isn't color only.                 |

Switches apply immediately in Settings (no save button); in the line editor they are part of the form and saved with _Enregistrer_.

### Do / don't

| Do                                                                                        | Don't                                           |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Switch for on/off flags and settings                                                      | Checkbox for a setting that applies immediately |
| Radio for one choice among 4 or more listed options, or when each option needs a sentence | Segmented buttons for the four line kinds       |
| Make the whole row the target                                                             | Make users hit the 20dp control                 |

### Choice card

A radio drawn as a card, for a choice the cloture-point lock draws with a picture rather than a ring (`close.radio.choose-what-happens-to-the-leftover`).

|            |                                                                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Where**  | Clôture's _Où vont les [montant] ?_ / _Comment couvrir ces [montant] ?_: each pot (Comptes' filled pot, its name, its balance after) and _En [mois suivant]_. Nothing is chosen in advance.                                                                                                |
| **Build**  | Android `ChoiceCard` in `ui/system/ChoiceParts.tsx`, on `RingPressable`; the screen lays the cards out and owns what is inside. Web: the leftover choice's tiles in `ui/close/leftover-choice.tsx`, `role="radio"` buttons in a `role="radiogroup"`.                                       |
| **Tokens** | Resting border transparent unless the lock draws one (`size.fieldBorder`). Chosen: `primary` border at the focused field's width (`size.fieldBorderFocus`). Corner from the caller (`corner.slip` on Clôture). Pressed: the platform ripple in `onSurface` at `motion.stateLayer.pressed`. |
| **States** | No press-down and no motion of its own: the chosen pot's level and the balance move (their screen owns that motion, `LEVEL_MS` in `ui/close/CloseParts.tsx`), so a tap never waits on the card. Focus: Pocket's ring inside the card.                                                      |
| **A11y**   | `accessibilityRole="radio"` with `accessibilityState.checked`, inside a `radiogroup` named by the question (_Où vont les [montant] ?_). Each card says its name and its balance after. Clôturer with no choice moves focus to the first card.                                              |

### Tone tile

A button in a line's group colour (`check-in.chip.assign-a-line-to-an-unplanned-transaction`).

|            |                                                                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where**  | Point de la semaine's _Ranger dans_: every everyday line, with what it has left this month. Two a row; one a row from `lock.ratio.twoARowAt` (1.6) font scale, as Clôture's cards.                                                                                           |
| **Build**  | Android `ToneTile` in `ui/system/ChoiceParts.tsx`, on `RingPressable`; the line's icon, its name and _reste [montant]_ inside. Web: the _Ranger dans_ tiles in `ui/checkin/checkin-screen.tsx`.                                                                              |
| **Tokens** | The group's `container` fill, its content in `onContainer` (02-color § Group colors). `corner.medium`; at least `size.touchTarget` + `space["1half"]` tall; `space[2]` between icon and words. Pressed: the platform ripple in `onContainer` at `motion.stateLayer.pressed`. |
| **States** | No press-down: the purchase's slip falls into the pocket and the figure counts (the screen owns that motion). Focus: Pocket's ring inside the tile.                                                                                                                          |
| **A11y**   | `accessibilityRole="button"`, labelled with the line and what it has left (_Courses, reste 78 euros 20_), in a group named _Ranger dans_.                                                                                                                                    |

## Strings

Every label, content description and tooltip this file uses is in [../09-content.md](../09-content.md#controls-fields-and-spoken-labels).

## Decisions

Settled December 2026 with the rebrand ([../01-direction.md](../01-direction.md#design-decisions-log), D28 to D31).

1. **Pocket's own controls on both platforms.** Buttons, fields, chips, segmented buttons and selection controls are built by Pocket on Android too, so the press-down, the field anatomy and the _Encre_ selection look the same on both platforms. Containers stay native ([system-components.md](system-components.md)).
2. **Press-down replaces the shape morph** on buttons with a base and on keypad keys: morph and press-down together read as two gestures (D29).
3. **Selected chips and segments use `primaryContainer`,** lighter than _Encre_, so a selection is never mistaken for a primary button or a brand surface.
4. ~~**The Add button stays extended** on Android and web compact (wide pocket with _Dépense_), collapsing to the 56dp brand pocket on scroll, as the FAB did: the label and the scroll behaviour are unchanged, only the shape and color are new.~~ Superseded by D38: on Android and web compact the Add button is always the 56dp brand pocket beside the navigation dock, on all four tabs; `AddButton`'s `extended` and `collapsed` props stay in the kit until a later cleanup.
5. **Search on Android** is a Pocket full-screen view with the search field, replacing the native full-screen search bar, so the field looks like every other Pocket field.
