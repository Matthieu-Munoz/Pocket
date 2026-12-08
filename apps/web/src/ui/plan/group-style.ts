// Group identity: the ten colors with their French names and token classes,
// the starter groups, the curated icon grid (02-color § Group colors,
// 07-iconography § Group icons).
import type { Group, GroupColor, LineKind } from "@pocket/shared";
import type { IconName } from "@/ui/system/icon-names";

/** Table order in 02-color: new groups take the next unused one. */
export const GROUP_COLOR_ORDER: readonly GroupColor[] = [
  "ardoise",
  "bleuet",
  "lagon",
  "menthe",
  "olive",
  "mimosa",
  "abricot",
  "cacao",
  "pivoine",
  "lilas",
];

/** The names the group editor shows (and speaks) for each swatch. */
export const GROUP_COLOR_LABELS: Record<GroupColor, string> = {
  ardoise: "Ardoise",
  bleuet: "Bleuet",
  lagon: "Lagon",
  menthe: "Menthe",
  olive: "Olive",
  mimosa: "Mimosa",
  abricot: "Abricot",
  cacao: "Cacao",
  pivoine: "Pivoine",
  lilas: "Lilas",
};

/** Full class names, so Tailwind sees them in the source. */
export const GROUP_COLOR_CLASSES: Record<
  GroupColor,
  {
    container: string;
    onContainer: string;
    accent: string;
    /** Large areas: avatars, pot tiles, chart series (rebrand § Color). */
    fill: string;
    onFill: string;
  }
> = {
  ardoise: {
    container: "bg-group-ardoise-container",
    onContainer: "text-group-ardoise-on-container",
    accent: "bg-group-ardoise-accent",
    fill: "bg-group-ardoise-fill",
    onFill: "text-group-ardoise-on-fill",
  },
  bleuet: {
    container: "bg-group-bleuet-container",
    onContainer: "text-group-bleuet-on-container",
    accent: "bg-group-bleuet-accent",
    fill: "bg-group-bleuet-fill",
    onFill: "text-group-bleuet-on-fill",
  },
  lagon: {
    container: "bg-group-lagon-container",
    onContainer: "text-group-lagon-on-container",
    accent: "bg-group-lagon-accent",
    fill: "bg-group-lagon-fill",
    onFill: "text-group-lagon-on-fill",
  },
  menthe: {
    container: "bg-group-menthe-container",
    onContainer: "text-group-menthe-on-container",
    accent: "bg-group-menthe-accent",
    fill: "bg-group-menthe-fill",
    onFill: "text-group-menthe-on-fill",
  },
  olive: {
    container: "bg-group-olive-container",
    onContainer: "text-group-olive-on-container",
    accent: "bg-group-olive-accent",
    fill: "bg-group-olive-fill",
    onFill: "text-group-olive-on-fill",
  },
  mimosa: {
    container: "bg-group-mimosa-container",
    onContainer: "text-group-mimosa-on-container",
    accent: "bg-group-mimosa-accent",
    fill: "bg-group-mimosa-fill",
    onFill: "text-group-mimosa-on-fill",
  },
  abricot: {
    container: "bg-group-abricot-container",
    onContainer: "text-group-abricot-on-container",
    accent: "bg-group-abricot-accent",
    fill: "bg-group-abricot-fill",
    onFill: "text-group-abricot-on-fill",
  },
  cacao: {
    container: "bg-group-cacao-container",
    onContainer: "text-group-cacao-on-container",
    accent: "bg-group-cacao-accent",
    fill: "bg-group-cacao-fill",
    onFill: "text-group-cacao-on-fill",
  },
  pivoine: {
    container: "bg-group-pivoine-container",
    onContainer: "text-group-pivoine-on-container",
    accent: "bg-group-pivoine-accent",
    fill: "bg-group-pivoine-fill",
    onFill: "text-group-pivoine-on-fill",
  },
  lilas: {
    container: "bg-group-lilas-container",
    onContainer: "text-group-lilas-on-container",
    accent: "bg-group-lilas-accent",
    fill: "bg-group-lilas-fill",
    onFill: "text-group-lilas-on-fill",
  },
};

export type GroupLook = { name: string; icon: IconName; color: GroupColor };

/** setup.md § Step 4, with the fixed starter colors and the example's icons. */
export const STARTER_GROUPS: readonly GroupLook[] = [
  { name: "Logement", color: "ardoise", icon: "cottage" },
  { name: "Courses", color: "menthe", icon: "shopping_cart" },
  { name: "Transport", color: "bleuet", icon: "directions_car" },
  { name: "Abonnements", color: "lilas", icon: "subscriptions" },
  { name: "Sorties", color: "abricot", icon: "local_bar" },
  { name: "Santé", color: "lagon", icon: "medical_services" },
  { name: "Animaux", color: "cacao", icon: "pets" },
  { name: "Cadeaux", color: "pivoine", icon: "redeem" },
  { name: "Épargne", color: "mimosa", icon: "savings" },
  { name: "Revenus", color: "olive", icon: "payments" },
];

/** Created with the first loan at step 2; shares Ardoise with Logement. */
export const LOANS_GROUP: GroupLook = {
  name: "Prêts",
  color: "ardoise",
  icon: "request_quote",
};

/** 07-iconography § Group icons, by theme. */
export const GROUP_ICON_THEMES: readonly { icons: readonly IconName[] }[] = [
  {
    icons: [
      "cottage",
      "bolt",
      "water_drop",
      "wifi",
      "chair",
      "cleaning_services",
      "home_repair_service",
    ],
  },
  {
    icons: [
      "shopping_cart",
      "local_grocery_store",
      "restaurant",
      "local_cafe",
      "local_bar",
      "bakery_dining",
    ],
  },
  {
    icons: [
      "directions_car",
      "local_gas_station",
      "train",
      "directions_bus",
      "pedal_bike",
      "local_parking",
      "flight",
    ],
  },
  {
    icons: [
      "medical_services",
      "medication",
      "spa",
      "content_cut",
      "fitness_center",
    ],
  },
  {
    icons: [
      "pets",
      "child_care",
      "school",
      "checkroom",
      "redeem",
      "celebration",
      "favorite",
    ],
  },
  {
    icons: [
      "movie",
      "sports_esports",
      "menu_book",
      "music_note",
      "beach_access",
      "park",
      "local_activity",
    ],
  },
  {
    icons: [
      "payments",
      "savings",
      "account_balance",
      "credit_card",
      "request_quote",
      "receipt_long",
      "work",
      "volunteer_activism",
    ],
  },
  {
    icons: ["smartphone", "subscriptions", "cloud", "computer", "headphones"],
  },
];

/**
 * The next unused color in table order; once all ten are used, the least
 * used one (table order breaks ties).
 */
export function nextGroupColor(used: readonly GroupColor[]): GroupColor {
  const counts = new Map<GroupColor, number>(
    GROUP_COLOR_ORDER.map((c) => [c, 0]),
  );
  for (const c of used) counts.set(c, (counts.get(c) ?? 0) + 1);
  let best: GroupColor = "ardoise";
  let bestCount = Number.POSITIVE_INFINITY;
  for (const color of GROUP_COLOR_ORDER) {
    const n = counts.get(color) ?? 0;
    if (n < bestCount) {
      best = color;
      bestCount = n;
    }
  }
  return best;
}

const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/**
 * _Genre_ pre-set from the group (plan.md): _Revenus_ → Revenu, _Épargne_ →
 * Épargne, otherwise Dépense courante.
 */
export function kindForGroup(group: Pick<Group, "name" | "icon">): LineKind {
  const name = normalize(group.name);
  if (name === "revenus") return "income";
  if (name === "epargne") return "savings";
  return "spending";
}
