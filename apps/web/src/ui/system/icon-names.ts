// The Material Symbols Rounded glyphs the web app uses (07-iconography § Icon
// vocabulary and § Group icons). The root layout serves a subset of the font
// with only these (`material-symbols/`, fetched from Google Fonts'
// `icon_names` by its `fetch.mjs`; ledger S6), so a glyph missing here
// renders as its name: add new icons to this list, then fetch the subset
// again (icon-names.test.ts fails until then).
export const ICON_NAMES = [
  // Navigation
  "home",
  "receipt_long",
  "edit_note",
  "calendar_view_month",
  "account_balance_wallet",
  "bar_chart",
  "autorenew",
  "settings",
  "android", // App Android: the APK download, sidebar and rail
  "add",
  "remove", // − beside +: Prévoir, the close's sharing
  // Transaction types and line kinds
  "north_east",
  "south_west",
  "undo",
  "swap_horiz",
  "tune",
  "history",
  "receipt",
  "shopping_basket",
  "savings",
  "shopping_bag", // Tester un achat: the second action behind Add
  // Accounts
  "account_balance",
  "restaurant",
  "payments",
  "request_quote",
  // States and actions
  "bolt",
  "schedule",
  "redo",
  "view_week",
  "pending",
  "event_available",
  "event_busy",
  "checklist",
  "event_repeat",
  "edit_calendar",
  "task_alt", // a closed month, after its name (bars spec § Month states)
  "splitscreen",
  "sell",
  "notes",
  "calendar_today",
  "swap_vert",
  "search",
  "search_off",
  "edit",
  "delete",
  "archive",
  "unarchive",
  "more_vert",
  "more_horiz",
  "close",
  "arrow_back",
  "add_reaction", // Add: Sans nom, hors plan's avatar button with no emoji yet (D14.7)
  "arrow_forward", // Add: the keypad's Suivant (quick add); a pending transfer's source → destination
  "check",
  "backspace",
  "expand_more",
  "expand_less",
  "chevron_left",
  "chevron_right",
  "today",
  "cloud_off",
  "sync",
  "sync_problem",
  "download",
  "notifications",
  "logout",
  "devices", // Se déconnecter partout (settings.md § Compte Google)
  "person_remove", // Supprimer mon compte
  "info",
  "visibility",
  "visibility_off",
  "left_panel_close",
  "left_panel_open",
  "warning",
  "error",
  // Group icons
  "cottage",
  "water_drop",
  "wifi",
  "chair",
  "cleaning_services",
  "home_repair_service",
  "shopping_cart",
  "local_grocery_store",
  "local_cafe",
  "local_bar",
  "bakery_dining",
  "directions_car",
  "local_gas_station",
  "train",
  "directions_bus",
  "pedal_bike",
  "local_parking",
  "flight",
  "medical_services",
  "medication",
  "spa",
  "content_cut",
  "fitness_center",
  "pets",
  "child_care",
  "school",
  "checkroom",
  "redeem",
  "celebration",
  "favorite",
  "movie",
  "sports_esports",
  "menu_book",
  "music_note",
  "beach_access",
  "park",
  "local_activity",
  "credit_card",
  "work",
  "volunteer_activism",
  "smartphone",
  "subscriptions",
  "cloud",
  "computer",
  "headphones",
  // Cloud Sync off (sync.md): the data-home screen's way out, the backup's file
  "install_mobile",
  "lock",
  // The polish round (AUDIT, web-kit): Plan's split and its group icons,
  // Lignes archivées, the recovery kit's Imprimer, the keys' safety line
  "call_split",
  "umbrella",
  "category",
  "inventory_2",
  "print",
  "shield",
  // The onboarding round: Découvrir Pocket's rows and _Refaire le tour_
  "calendar_month",
  "replay",
  "key",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/**
 * The Google Fonts stylesheet for Material Symbols Rounded with the axes
 * Pocket uses (opsz 20–48, wght 400–500, FILL 0–1, GRAD −25–0) and only the
 * listed glyphs. Google requires `icon_names` sorted.
 */
export function materialSymbolsHref(names: readonly string[] = ICON_NAMES) {
  const sorted = [...new Set(names)].sort();
  return `https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400..500,0..1,-25..0&icon_names=${sorted.join(",")}&display=block`;
}
