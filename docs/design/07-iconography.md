# 7. Icons, app icon and imagery

## Icon set

**Material Symbols Rounded**, the official Android icon set, as a variable font. Rounded matches Google Sans Flex's soft numerals; Outlined would feel colder, Sharp would fight the type.

| Axis   | Value                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------- |
| Style  | Rounded                                                                                           |
| `FILL` | 0 by default; 1 for the selected navigation item, active toggles and selected chips' leading icon |
| `wght` | 400 (matches body text); 500 in the navigation bar                                                |
| `GRAD` | 0 in light theme, −25 in dark theme (light-on-dark looks heavier)                                 |
| `opsz` | equal to the rendered size (20, 24, 40, 48)                                                       |

Sizes: 24dp default, 20dp in dense rows, chips and the web sidebar, 18dp inline with `bodyMedium` text, 40dp only inside empty states. Icons take the color of the text they accompany (`onSurface`, `onSurfaceVariant`, or `primary` when the icon itself is the action).

On Android, render symbols through `expo-symbols` (Material Symbols on Android) or Expo UI's `Icon`; bundle only the glyphs Pocket uses. On web, load the Material Symbols Rounded variable font subset with `&icon_names=` to the list below.

## Icon vocabulary

One meaning per icon. If a concept below already has an icon, reuse it; don't pick a synonym.

### Navigation

| Destination                                  | Icon                                                   |
| -------------------------------------------- | ------------------------------------------------------ |
| Accueil (Home)                               | `home`                                                 |
| Activité (Activity)                          | `receipt_long`                                         |
| Plan                                         | `edit_note` (a pencil on lines: the plan is in pencil) |
| À venir (Ahead, coming months and year grid) | `calendar_view_month`                                  |
| Comptes (Accounts and pots)                  | `account_balance_wallet`                               |
| Rapports (Reports)                           | `bar_chart`                                            |
| Abonnements (Subscriptions)                  | `autorenew`                                            |
| Réglages (Settings)                          | `settings`                                             |
| Ajouter (Add, FAB)                           | `add`                                                  |

### Transaction types

| Type                               | Icon                          |
| ---------------------------------- | ----------------------------- |
| Dépense (expense)                  | `north_east` (money leaving)  |
| Revenu (income)                    | `south_west` (money arriving) |
| Remboursement (refund)             | `undo`                        |
| Virement (transfer)                | `swap_horiz`                  |
| Ajustement (balance adjustment)    | `tune`                        |
| Avant Pocket (before-Pocket entry) | `history`                     |

### Line kinds

| Kind                        | Icon (used only where a line has no group icon, e.g. kind pickers) |
| --------------------------- | ------------------------------------------------------------------ |
| Revenu (income)             | `south_west`                                                       |
| Charge (bill)               | `receipt`                                                          |
| Dépense courante (spending) | `shopping_basket`                                                  |
| Épargne (savings)           | `savings`                                                          |

### Accounts

| Account type              | Icon              |
| ------------------------- | ----------------- |
| Compte courant            | `account_balance` |
| Épargne (savings account) | `savings`         |
| Carte titres-restaurant   | `restaurant`      |
| Espèces (cash)            | `payments`        |
| Prêt (loan)               | `request_quote`   |

### States and actions

| Meaning                                  | Icon                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------- |
| Automatic (logs itself)                  | `bolt`                                                                |
| Due, waiting for a tap (_à valider_)     | `schedule`                                                            |
| Subscription flag                        | `autorenew`                                                           |
| Rollover (_report_)                      | `redo`                                                                |
| Weekly line                              | `view_week`                                                           |
| Pending transfer (_à faire à la banque_) | `pending`                                                             |
| Month to close (Home banner)             | `event_available`                                                     |
| Weekly check-in due (Home banner)        | `checklist`                                                           |
| Paid from a pot                          | the pocket shape glyph, or `savings` where custom glyphs can't render |
| Counts for another month (_compte pour_) | `event_repeat`                                                        |
| Changed after close                      | `edit_calendar`                                                       |
| Instalment purchase                      | `splitscreen` (split over months)                                     |
| Tag                                      | `sell`                                                                |
| Description / note                       | `notes`                                                               |
| Date                                     | `calendar_today`                                                      |
| Account (in forms)                       | `account_balance_wallet`                                              |
| Move money between lines                 | `swap_vert`                                                           |
| Search                                   | `search`                                                              |
| Filter                                   | `filter_list`                                                         |
| Edit                                     | `edit`                                                                |
| Delete                                   | `delete`                                                              |
| Archive / unarchive                      | `archive` / `unarchive`                                               |
| More actions                             | `more_vert`                                                           |
| Close                                    | `close`                                                               |
| Back                                     | `arrow_back`                                                          |
| Confirm, saved                           | `check`                                                               |
| Keypad backspace                         | `backspace`                                                           |
| Expand / collapse                        | `expand_more` / `expand_less`                                         |
| Previous / next month                    | `chevron_left` / `chevron_right`                                      |
| Offline                                  | `cloud_off`                                                           |
| Syncing                                  | `sync`                                                                |
| Sync failed                              | `sync_problem`                                                        |
| Export                                   | `download`                                                            |
| Reminder / notification                  | `notifications`                                                       |
| Log out                                  | `logout`                                                              |
| Help text, more info                     | `info`                                                                |
| Show / hide password                     | `visibility` / `visibility_off`                                       |
| Collapse / expand the web sidebar        | `left_panel_close` / `left_panel_open`                                |

`warning` and `error` icons appear only next to system errors (sync failed, invalid field). Never next to an amount.

## Group icons

Groups pick an icon from this curated list (shown in the group editor as a grid, grouped by theme). A short list makes the picker fast and keeps the app's look consistent.

| Theme                  | Icons                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Home                   | `home`, `bolt` (energy), `water_drop`, `wifi`, `chair`, `cleaning_services`, `home_repair_service`                     |
| Food                   | `shopping_cart`, `local_grocery_store`, `restaurant`, `local_cafe`, `local_bar`, `bakery_dining`                       |
| Transport              | `directions_car`, `local_gas_station`, `train`, `directions_bus`, `pedal_bike`, `local_parking`, `flight`              |
| Health and care        | `medical_services`, `medication`, `spa`, `content_cut`, `fitness_center`                                               |
| Life                   | `pets`, `child_care`, `school`, `checkroom`, `redeem` (gifts), `celebration`, `favorite`                               |
| Leisure                | `movie`, `sports_esports`, `menu_book`, `music_note`, `beach_access`, `park`, `local_activity`                         |
| Money                  | `payments`, `savings`, `account_balance`, `credit_card`, `request_quote`, `receipt_long`, `work`, `volunteer_activism` |
| Tech and subscriptions | `smartphone`, `subscriptions`, `cloud`, `computer`, `headphones`                                                       |

`bolt` appears twice (energy group icon and the _automatic_ status). It's acceptable because the status icon always sits small next to an amount, never in an avatar. If it ever causes confusion, the group icon changes to `electric_bolt`.

## Avatars

| Avatar                     | Shape                                               | Size                                          | Content                                                           |
| -------------------------- | --------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------- |
| Group / line               | circle                                              | 40dp (32dp in dense web lists, 24dp in chips) | group icon 24dp, `onContainer` on the group's `container`         |
| Pot                        | pocket shape (arch rotated 180°)                    | 40dp                                          | pot's icon, group colors of the pot                               |
| Account                    | circle                                              | 40dp                                          | account type icon, `onSecondaryContainer` on `secondaryContainer` |
| Unplanned expense          | circle with 1.5dp dashed `pocket.pencilLine` border | 40dp                                          | `more_horiz`, `onSurfaceVariant` on `surface`                     |
| Transfer / adjustment rows | circle                                              | 40dp                                          | type icon, `onSurfaceVariant` on `surfaceContainerHigh`           |

## App icon

Android adaptive icon (108 × 108dp canvas, 66dp safe circle in the middle).

- **Background layer:** solid _Encre_ `#3A47E7`.
- **Foreground layer:** the pocket shape in white (`#FFFFFF`), 44dp wide, centered, with a _Surligneur_ `#FFE255` bar across its top edge, 44 × 9dp, corner 4dp, slightly tilted (−4°) as if drawn with a highlighter. Nothing else: no letters, no coin, no euro sign.
- **Monochrome layer** (themed icons, Android 13+): the pocket shape alone, single color; the highlighter bar is cut out as a 2dp gap so the silhouette still reads.
- The current Expo placeholders (`#E6F4FE` background, Expo logo) are to be replaced.

Shapes are drawn once as vector (SVG master in a future `apps/mobile/assets/brand/`), exported to the adaptive icon PNGs at all densities.

**Web favicon:** the same mark on a rounded square (corner 22%), 32 × 32 and 180 × 180 (Apple touch icon, for when the web app is pinned), plus an SVG favicon that switches the background to `#BEC2FF` and the pocket to `#121414` in dark mode.

## Splash screen

Android 12+ splash screen API (configured through `expo-splash-screen`):

- Background: `#FAF9F9` light / `#121414` dark (the page color, so the first screen doesn't flash).
- Icon: the pocket glyph in _Encre_ (light) / `#BEC2FF` (dark), on no icon background, 160dp area.
- No branding image, no animation beyond the system's default.
- Replaces the current placeholder (`#208AEF`).

## Wordmark

"pocket", lowercase, Google Sans Flex wght 650, `ROND 100`, `wdth 105`, tracking −1%. Used in the web sidebar header, the login screen and the export file header. Color: `onSurface`; never in _Encre_ (blue means tappable).

## Imagery and illustration

Pocket has no illustrations, photos or mascots. Empty states use one Material Symbol at 40dp in `onSurfaceVariant` (or the 96dp outlined pocket shape for Home before setup), a `headlineSmall` sentence and an action. This keeps the app light and avoids an illustration style that would have to be maintained.
