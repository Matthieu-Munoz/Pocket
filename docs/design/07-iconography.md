# 7. Icons, app icon and imagery

[Motion rules and exceptions](06-motion-haptics.md) · [Interaction catalogue](motion/coverage.md)

## Icon set

**Material Symbols Rounded**, the official Android icon set, as a variable font. Rounded matches Google Sans Flex's soft numerals; Outlined would feel colder, Sharp would fight the type.

| Axis   | Value                                                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Style  | Rounded                                                                                                                        |
| `FILL` | 0 by default; 1 for the selected navigation item, active toggles, selected chips' leading icon and a closed month's `task_alt` |
| `wght` | 400 (matches body text); 500 in the navigation dock, rail and web sidebar                                                      |
| `GRAD` | 0 in light theme, −25 in dark theme (light-on-dark looks heavier)                                                              |
| `opsz` | equal to the rendered size (20, 24, 40, 48)                                                                                    |

Sizes: 24dp default, 20dp in dense rows, the web sidebar and the back-to-now accessory, 18dp (`size.iconInline`) for a chip's leading icon and inline with `bodyMedium` text, 14dp for the sync segment in the header's range line, 40dp only inside the empty-state pocket (`size.emptyStateIcon`). Icons take the color of the text they accompany (`onSurface`, `onSurfaceVariant`, `primary` when the icon itself is the action, `pocket.onBrand` on a brand surface, `pocket.onNavIndicator` in the active navigation pill).

On Android, render symbols through `expo-symbols` (Material Symbols on Android) or Expo UI's `Icon`; bundle only the glyphs Pocket uses. On web, load the Material Symbols Rounded variable font subset with `&icon_names=` to the list below.

## Icon vocabulary

One meaning per icon. If a concept below already has an icon, reuse it; don't pick a synonym.

### Navigation

| Destination                                  | Icon                                                   |
| -------------------------------------------- | ------------------------------------------------------ |
| Accueil (Home)                               | `home` (reserved: no group uses it)                    |
| Activité (Activity)                          | `receipt_long`                                         |
| Plan                                         | `edit_note` (a pencil on lines: the plan is in pencil) |
| À venir (Ahead, coming months and year grid) | `calendar_view_month`                                  |
| Comptes (Accounts and pots)                  | `account_balance_wallet`                               |
| Rapports (Reports)                           | `bar_chart`                                            |
| Abonnements (Subscriptions)                  | `autorenew`                                            |
| Réglages (Settings)                          | `settings`                                             |
| App Android (APK download, web sidebar/rail) | `android`                                              |
| Ajouter (the Add button)                     | `add`                                                  |

### Transaction types

| Type                               | Icon                          |
| ---------------------------------- | ----------------------------- |
| Dépense (expense)                  | `north_east` (money leaving)  |
| Revenu (income)                    | `south_west` (money arriving) |
| Remboursement (refund)             | `undo`                        |
| Virement (transfer)                | `swap_horiz`                  |
| Inverser le sens (_De_ and _Vers_) | `swap_vert`                   |
| Ajustement (balance adjustment)    | `tune`                        |
| Avant Pocket (before-Pocket entry) | `history`                     |

### Line kinds

| Kind                              | Icon (used only where a line has no group icon, e.g. kind pickers) |
| --------------------------------- | ------------------------------------------------------------------ |
| Revenu (income)                   | `south_west`                                                       |
| Dépense à date fixe (bill)        | `receipt`                                                          |
| Dépense au fil du mois (spending) | `shopping_basket`                                                  |
| Épargne (savings)                 | `savings`                                                          |

### Accounts

| Account type              | Icon              |
| ------------------------- | ----------------- |
| Compte courant            | `account_balance` |
| Épargne (savings account) | `savings`         |
| Carte titres-restaurant   | `restaurant`      |
| Espèces (cash)            | `payments`        |
| Prêt (loan)               | `account_balance` |

### States and actions

| Meaning                                                                    | Icon                                                                                                                                                            |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Automatic (logs itself)                                                    | `bolt`                                                                                                                                                          |
| Due, waiting for a tap (_à valider_)                                       | `schedule`                                                                                                                                                      |
| Subscription flag                                                          | `autorenew`                                                                                                                                                     |
| Rollover (_report_)                                                        | `redo`                                                                                                                                                          |
| Weekly line                                                                | `view_week`                                                                                                                                                     |
| Pending transfer (_à faire à la banque_)                                   | `pending`                                                                                                                                                       |
| Month to close                                                             | `event_available`                                                                                                                                               |
| Weekly check-in due                                                        | `checklist`                                                                                                                                                     |
| Paid from a pot                                                            | the pocket shape glyph, or `savings` where custom glyphs can't render                                                                                           |
| Counts for another month (_compte pour_)                                   | `event_repeat`                                                                                                                                                  |
| Changed after close                                                        | `edit_calendar`                                                                                                                                                 |
| Instalment purchase                                                        | `splitscreen` (split over months)                                                                                                                               |
| Tag                                                                        | `sell`                                                                                                                                                          |
| Description / note                                                         | `notes`                                                                                                                                                         |
| Date                                                                       | `calendar_today`                                                                                                                                                |
| Account (in forms)                                                         | `account_balance_wallet`                                                                                                                                        |
| Move money between lines                                                   | `swap_vert`                                                                                                                                                     |
| Testing a purchase (_Tester un achat_)                                     | `shopping_bag`                                                                                                                                                  |
| Search                                                                     | `search`                                                                                                                                                        |
| Edit                                                                       | `edit`                                                                                                                                                          |
| Delete                                                                     | `delete`                                                                                                                                                        |
| Archive / unarchive                                                        | `archive` / `unarchive`                                                                                                                                         |
| More actions                                                               | `more_vert`                                                                                                                                                     |
| Close                                                                      | `close`                                                                                                                                                         |
| Back                                                                       | `arrow_back`                                                                                                                                                    |
| Confirm, saved                                                             | `check`                                                                                                                                                         |
| Keypad backspace                                                           | `backspace`                                                                                                                                                     |
| Expand / collapse                                                          | `expand_more` / `expand_less` (group headers rotate `expand_more` 180° instead)                                                                                 |
| Previous / next month                                                      | `chevron_left` / `chevron_right`                                                                                                                                |
| Closed month (after its name in the month heading or strip)                | `task_alt`, filled, 18dp                                                                                                                                        |
| Back to the current month (the back-to-now accessory, another month shown) | `undo`, as in the [bars spec](../superpowers/specs/2026-12-09-bars-design.md#back-to-now-accessory); it is also the refund icon, the one icon with two meanings |
| Offline, and the web's unexpected-error page                               | `cloud_off`                                                                                                                                                     |
| Web page not found                                                         | `search_off`                                                                                                                                                    |
| Syncing                                                                    | `sync`                                                                                                                                                          |
| Sync failed                                                                | `sync_problem`                                                                                                                                                  |
| Export                                                                     | `download`                                                                                                                                                      |
| Reminder / notification                                                    | `notifications`                                                                                                                                                 |
| Help text, more info                                                       | `info`                                                                                                                                                          |
| Collapse / expand the web sidebar                                          | `left_panel_close` / `left_panel_open`                                                                                                                          |

`warning` and `error` icons appear only next to system errors (sync failed, invalid field). Never next to an amount.

### Account, keys and sync (local-first)

From the local-first screens ([sign-in.md](screens/sign-in.md), [recovery-phrase.md](screens/recovery-phrase.md), [pairing.md](screens/pairing.md), [devices.md](screens/devices.md), [sync.md](screens/sync.md), [backup.md](screens/backup.md), [app-lock.md](screens/app-lock.md), [settings.md](screens/settings.md#compte-google)). None sits next to an amount; none is red.

| Meaning                                                                      | Icon                                                                                |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The Google account (no picture)                                              | `account_circle`                                                                    |
| Sign in again (Home's _Reconnecte-toi pour synchroniser_)                    | `login`                                                                             |
| Sign out                                                                     | `logout`                                                                            |
| Sign out everywhere; _Appareils_                                             | `devices`                                                                           |
| Delete the account                                                           | `person_remove`                                                                     |
| The 12 words (Home's slip, _Mots de récupération_), a key change in progress | `key`                                                                               |
| The care line and the warning of the 12 words                                | `shield`                                                                            |
| Print the recovery kit                                                       | `print`                                                                             |
| Show the QR code (web, _Scanner avec mon téléphone_)                         | `qr_code_2`                                                                         |
| A phone, in a device row and when the code was scanned                       | `smartphone` (device rows on Android may use `phone_android`, the web `laptop_mac`) |
| A pairing code expired; a new one                                            | `timer_off`; `refresh`                                                              |
| Remove a device; a phone that is no longer the data home                     | `phonelink_erase`                                                                   |
| Sync on and up to date (_à jour_)                                            | `cloud_done`                                                                        |
| The encrypted upload (turning Cloud Sync on)                                 | `cloud_upload`                                                                      |
| A file only the 12 words open (the backup file, the sign-in's lock)          | `lock`                                                                              |
| Save a backup                                                                | `save`                                                                              |
| A plain file anyone can read (the export's line)                             | `visibility`                                                                        |
| The migration's figures checked                                              | `verified`                                                                          |

The kits add each symbol when a screen first uses it (`icon-names.ts` on the web, `symbol-points.ts` on Android), so this table may list some before they ship.

## Group icons

Groups pick an icon from this curated list (shown in the group editor as a grid, grouped by theme). A short list makes the picker fast and keeps the app's look consistent.

Each theme has a French title (_Titre_), shown above its icons in the picker (`titleSmall`). Each icon has a short French name (_Nom_): the picker uses it as the icon's visible name and accessible label (_Maison, sélectionnée_). Both apps read the titles and the names from `@pocket/shared` (`GROUP_ICON_THEMES` and `groupIconLabel(icon)`), never from the ligature, and this table is the source for both.

Only _Maison_ is both a title and a name, on purpose: `cottage` is the Home theme's own icon. No other name repeats its theme's title (`payments` is _Paiements_, not _Argent_).

| Theme                  | Titre                 | Icon                  | Nom              |
| ---------------------- | --------------------- | --------------------- | ---------------- |
| Home                   | _Maison_              | `cottage`             | _Maison_         |
|                        |                       | `bolt`                | _Énergie_        |
|                        |                       | `water_drop`          | _Eau_            |
|                        |                       | `wifi`                | _Internet_       |
|                        |                       | `chair`               | _Meubles_        |
|                        |                       | `cleaning_services`   | _Ménage_         |
|                        |                       | `home_repair_service` | _Travaux_        |
| Food                   | _Alimentation_        | `shopping_cart`       | _Courses_        |
|                        |                       | `shopping_basket`     | _Épicerie_       |
|                        |                       | `restaurant`          | _Restaurant_     |
|                        |                       | `local_cafe`          | _Café_           |
|                        |                       | `local_bar`           | _Bar_            |
|                        |                       | `bakery_dining`       | _Boulangerie_    |
| Transport              | _Transport_           | `directions_car`      | _Voiture_        |
|                        |                       | `local_gas_station`   | _Carburant_      |
|                        |                       | `train`               | _Train_          |
|                        |                       | `directions_bus`      | _Bus_            |
|                        |                       | `pedal_bike`          | _Vélo_           |
|                        |                       | `local_parking`       | _Parking_        |
|                        |                       | `flight`              | _Avion_          |
| Health and care        | _Santé et soins_      | `medical_services`    | _Santé_          |
|                        |                       | `medication`          | _Médicaments_    |
|                        |                       | `spa`                 | _Bien-être_      |
|                        |                       | `content_cut`         | _Coiffeur_       |
|                        |                       | `fitness_center`      | _Sport_          |
|                        |                       | `shield`              | _Assurance_      |
| Life                   | _Vie_                 | `pets`                | _Animaux_        |
|                        |                       | `child_care`          | _Enfants_        |
|                        |                       | `school`              | _École_          |
|                        |                       | `checkroom`           | _Vêtements_      |
|                        |                       | `redeem`              | _Cadeaux_        |
|                        |                       | `celebration`         | _Fête_           |
|                        |                       | `favorite`            | _Cœur_           |
| Leisure                | _Loisirs_             | `movie`               | _Cinéma_         |
|                        |                       | `sports_esports`      | _Jeux vidéo_     |
|                        |                       | `menu_book`           | _Livres_         |
|                        |                       | `music_note`          | _Musique_        |
|                        |                       | `beach_access`        | _Vacances_       |
|                        |                       | `park`                | _Nature_         |
|                        |                       | `local_activity`      | _Billets_        |
| Money                  | _Argent_              | `payments`            | _Paiements_      |
|                        |                       | `savings`             | _Épargne_        |
|                        |                       | `account_balance`     | _Banque_         |
|                        |                       | `credit_card`         | _Carte bancaire_ |
|                        |                       | `receipt_long`        | _Factures_       |
|                        |                       | `work`                | _Travail_        |
|                        |                       | `volunteer_activism`  | _Dons_           |
| Tech and subscriptions | _Tech et abonnements_ | `smartphone`          | _Téléphone_      |
|                        |                       | `subscriptions`       | _Abonnements_    |
|                        |                       | `cloud`               | _Cloud_          |
|                        |                       | `computer`            | _Ordinateur_     |
|                        |                       | `headphones`          | _Casque_         |

The Home theme uses `cottage`, not `home`: `home` is the Accueil destination, and a group avatar with the same glyph would read as a link back to it.

A line shows its group's icon unless it has its own (D14.6, 18 December 2026; supersedes D3 for this field). Loyer and Électricité both show Logement's `cottage` until one of them picks another. The line editor's _Icône_ field offers the same curated icons, with _Celle du groupe_ first to go back to the group's; the field is empty in the data (`icon: null`) while the group's icon is used. Every tile that draws a line reads `lineIcon(line, group)` from `@pocket/shared`, so a line's icon is the same on Home, Plan, Activité, Ajouter, Clôture and Point. Pots pick their own icon too.

`bolt` appears twice (energy group icon and the _automatic_ status). It's acceptable because the status icon always sits small next to an amount or in a row's meta, never in an avatar. If it ever causes confusion, the group icon changes to `electric_bolt`.

## Avatars

| Avatar                     | Shape                                                                                            | Size                                                                                  | Content                                                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Group / line               | circle                                                                                           | 40dp; 32dp in dense web lists (`size.avatarDense`); 24dp in chips (`size.avatarChip`) | the line's icon, else its group's (24dp; 20dp at 32; 18dp at 24), `onFill` on the group's `fill` (the stronger tone since the rebrand)                                                         |
| Pot                        | the brand pocket (`pocketPath`, [05-shape-elevation.md](05-shape-elevation.md#the-pocket-shape)) | 40dp, 32dp, 24dp, as group avatars                                                    | pot's own icon, `onFill` on the pot's group `fill`                                                                                                                                             |
| Account                    | circle                                                                                           | 40dp                                                                                  | account type icon, `onSecondaryContainer` on `secondaryContainer`; on a selected row (`secondaryContainer` fill) the container becomes `surface` and the icon `onSurface`, so neither vanishes |
| Unplanned expense          | circle with 1.5dp dashed `pocket.pencilLine` border                                              | 40dp                                                                                  | `more_horiz`, `onSurfaceVariant` on `surface` (`pocket.onUnplanned` on `pocket.unplannedContainer`, all four modes)                                                                            |
| Transfer / adjustment rows | circle                                                                                           | 40dp                                                                                  | type icon, `onSurfaceVariant` on `surfaceContainerHigh`                                                                                                                                        |

## The pocket with a star

The [Comptes redesign](screens/accounts.md#an-accounts-page) retired the star on 16 December 2026. Choose _Visible à l’accueil_ in the account menu. A check shows the current choice. The main account is always on Home.

## App icon

Android adaptive icon (108 × 108dp canvas, 66dp safe circle in the middle).

- **Background layer:** solid _Encre_ `#3A47E7`.
- **Foreground layer:** the pocket shape in white (`#FFFFFF`), 36dp wide, with a _Surligneur_ `#FFE255` bar across its top edge, 36 × 6dp with fully round ends, slightly tilted (−4°) as if drawn with a highlighter. The bar is exactly as long as the pocket is wide: its round ends make it look shorter than it is, and the pocket's round bottom makes the pocket look narrower, so a longer bar reads as a lid hanging over the sides. The pocket's top is cut parallel to the bar, and both of its top corners are rounded 2.5dp, so the two sides match. The mark is centred horizontally and placed vertically by its weight, not its box: the round bottom narrows and the bar sits on top, so the ink is top-heavy and a box-centred mark looks high. Its ink centroid sits 1.6dp below the canvas centre (set by eye). At 36dp it leaves blue all around it in a round launcher mask; larger, the bar's ends crowd the circle (D36). Nothing else: no letters, no coin, no euro sign.
- **Monochrome layer** (themed icons, Android 13+): the pocket glyph in one color: bar, 2dp seam, pocket, so the silhouette still reads.
- **Color versions** keep the same 2dp seam as the monochrome layer: the white pocket stops 2dp under the bar, with the background showing between them, so the two never touch.

Shapes are drawn once, in code, and exported to every file listed in [Asset files](#asset-files).

**Web favicon:** the mark on a rounded square. At tab sizes (16 and 32px: the SVG favicon and the `favicon.ico` 16 and 32px images) it is redrawn on the 16px pixel grid, so every edge lands on a whole pixel: a flat 2px bar, a 1px seam, a 10px pocket with its round bottom. At 16px the full mark's 2dp seam is under half a pixel and its −4° tilt only blurs the bar. The SVG favicon switches the background to `#BEC2FF` and the pocket to the dark page `#0D102E` in dark mode. The full mark, tilt included, is used from 48px up: `favicon.ico` 48px and the 180 × 180 Apple touch icon (for when the web app is pinned), on a rounded square with a 22% corner.

## Splash screen

Android 12+ splash screen API (configured through `expo-splash-screen`):

- Background: _Encre_ `#3A47E7` (`pocket.brand`, light) / the deep ink page `#0D102E` (`surface`, dark). In light the splash is a brand surface (D24, D27); in dark it is the page color, so the first screen doesn't flash.
- Icon: the app icon's mark, open: the white pocket without its _Surligneur_ bar (the animated splash draws the bar in), in the full mark's box so the pocket sits where it does on the app icon, the same image in light and dark, on no icon background, 96dp wide (the size the launcher icon's mark has on a default splash), well inside the 192dp safe circle of the 288dp splash icon canvas.
- No branding image. Both images come from `pnpm brand`; `app.json` sets the two background colors.
- The native splash goes as soon as the app starts: the app window's background draws the same picture (`apps/mobile/plugins/splash-handoff.js`), so Android never shows an empty window while the app's code loads.
- Then the animated splash takes over, drawing the same picture: the coin drops into the pocket and the bar closes over it, once on every launch and then in a loop until the app is ready, then the splash cross-fades out (or shrinks into Home's hero once it exists). The Add shortcut skips it; reduced motion shows the open pocket still. See the rebrand spec, [The animated splash (Android)](../superpowers/specs/2026-12-08-rebrand-design.md#the-animated-splash-android), and `apps/mobile/src/ui/splash/`.

## Wordmark

"pocket", lowercase, Google Sans Flex wght 650, `ROND 100`, `wdth 105`, tracking −1%. Used in the web sidebar header (20px tall, `size.wordmarkSidebar`) and the export file header. The drawing doesn't change; it is used more, and in color (D32):

| Where                                          | Wordmark color           | Beside it                                              |
| ---------------------------------------------- | ------------------------ | ------------------------------------------------------ |
| On the page (web sidebar header, page headers) | _Encre_ (`primary`)      | the pocket mark in _Encre_ with its _Surligneur_ bar   |
| On a brand surface                             | white (`pocket.onBrand`) | the pocket mark in white, keeping its _Surligneur_ bar |
| Export file header (plain text)                | none                     |                                                        |

~~Color: `onSurface`; never in _Encre_ (blue means tappable).~~ Superseded by D32: blue no longer means only "tappable", and a wordmark is clearly not a button.

## Imagery and illustration

Pocket has no illustrations, photos or mascots. Empty states use a **pocket composition** instead of a drawing: a 96dp brand pocket (`size.pocketOutline`) filled with the context's color (a group `fill`, or `pocket.brand` where no group applies) and one Material Symbol inside it at 40dp (`size.emptyStateIcon`) in that color's on-color (`onFill`, or `pocket.onBrand`), then a `headlineSmall` sentence and an action ([Empty state](components/pocket-components.md#empty-state)). This keeps the app light, brings the signature shape to every empty screen and avoids an illustration style that would have to be maintained.

## Asset files

Every brand file is generated by `scripts/brand/build.py` (`pnpm brand`; needs `python3`, `rsvg-convert` and ImageMagick: `brew install librsvg imagemagick`). Change the geometry or a color there (colors are read from [tokens.json](tokens.json)), rebuild, and commit the outputs. Never edit an output by hand.

| File                                                                                   | What it is                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/mobile/assets/brand/*.svg`                                                       | SVG masters: `pocket-shape` (100 unit box), `pocket-outline` (96dp, 2dp stroke; kept, no longer used by the empty states), `pocket-glyph` (single color: bar, 2dp seam, pocket), `app-icon*` (108dp adaptive layers and the full icon), `splash-icon*`, `notification-icon`, `favicon*` (`favicon-small`: the 16px pixel-grid drawing), `apple-icon`, `shortcut-add-foreground`, `wordmark` |
| `packages/shared/src/brand.ts`                                                         | `POCKET_SHAPE`, `POCKET_GLYPH` and `WORDMARK` as `{ viewBox, d }`, for both apps to draw inline (`react-native-svg` on Android, installed with the rebrand; `<svg>` on web) in any theme color. Pocket shapes at any size and proportion (cards, the Add button, avatars) use `pocketPath` from `@pocket/shared` ([05-shape-elevation.md](05-shape-elevation.md#drawing-it))                |
| `apps/mobile/assets/images/icon.png`                                                   | 1024px full icon (Encre square with the mark); Expo's fallback and the iOS icon                                                                                                                                                                                                                                                                                                             |
| `apps/mobile/assets/images/android-icon-foreground.png`, `android-icon-monochrome.png` | Adaptive icon layers, 1024px for the 108dp canvas; the background is the color `#3A47E7` in `app.json`                                                                                                                                                                                                                                                                                      |
| `apps/mobile/assets/images/splash-icon.png`, `splash-icon-dark.png`                    | Splash mark, open (white pocket, no bar), the same image for light and dark                                                                                                                                                                                                                                                                                                                 |
| `apps/mobile/assets/images/notification-icon.png`                                      | 96px white glyph for the notification small icon, drawn with a seam twice as wide so it stays open at 24dp. Wire it with `expo-notifications`' `icon` option and `color` `#3A47E7` when notifications are added                                                                                                                                                                             |
| `apps/mobile/assets/images/shortcut-add-foreground.png`                                | Quick-add shortcut foreground (`add`, white, 108dp canvas) to pair with an Encre background in the shortcut's adaptive icon. Needs the launcher shortcut config plugin ([11-platforms.md](11-platforms.md#system-integration))                                                                                                                                                              |
| `apps/mobile/assets/images/favicon.png`                                                | 48px tile for Expo's web output                                                                                                                                                                                                                                                                                                                                                             |
| `apps/mobile/assets/fonts/*.ttf`, `OFL.txt`                                            | The eleven static Google Sans Flex instances (`PocketDisplay-Round` in place of `PocketDisplay-Medium` since the rebrand) ([03-typography.md](03-typography.md#font-files)), embedded by the `expo-font` config plugin                                                                                                                                                                      |
| `apps/web/src/app/icon.svg`                                                            | SVG favicon with the dark-mode variant                                                                                                                                                                                                                                                                                                                                                      |
| `apps/web/src/app/favicon.ico`                                                         | 16, 32 and 48px for browsers without SVG favicons                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/src/app/apple-icon.png`                                                      | 180px Apple touch icon, full bleed and opaque (iOS rounds it)                                                                                                                                                                                                                                                                                                                               |
