// The curated group icons (07-iconography § Group icons) with their French
// names (R15): the icon picker shows them as a grid by theme and uses the
// names as labels and accessible names, on both apps.
import type { GroupColor } from "../domain/groups";

/** Each theme and its icons, in the book's order; `label` and the icon names are French UI copy. */
export const GROUP_ICON_THEMES = [
  {
    theme: "home",
    label: "Maison",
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
    theme: "food",
    label: "Alimentation",
    icons: [
      "shopping_cart",
      // Not local_grocery_store: Material Symbols draws it as shopping_cart (AM16).
      "shopping_basket",
      "restaurant",
      "local_cafe",
      "local_bar",
      "bakery_dining",
    ],
  },
  {
    theme: "transport",
    label: "Transport",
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
    theme: "health",
    label: "Santé et soins",
    icons: [
      "medical_services",
      "medication",
      "spa",
      "content_cut",
      "fitness_center",
      "shield",
    ],
  },
  {
    theme: "life",
    label: "Vie",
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
    theme: "leisure",
    label: "Loisirs",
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
    theme: "money",
    label: "Argent",
    icons: [
      "payments",
      "savings",
      "account_balance",
      "credit_card",
      "receipt_long",
      "work",
      "volunteer_activism",
    ],
  },
  {
    theme: "tech",
    label: "Tech et abonnements",
    icons: ["smartphone", "subscriptions", "cloud", "computer", "headphones"],
  },
] as const;

/** A Material Symbols name from the curated list. */
export type GroupIcon = (typeof GROUP_ICON_THEMES)[number]["icons"][number];

/** Every curated icon, theme by theme. */
export const GROUP_ICONS: readonly GroupIcon[] = GROUP_ICON_THEMES.flatMap(
  (t) => t.icons,
);

/** French names (R15; to be listed in 07-iconography § Group icons). */
const LABELS: Record<GroupIcon, string> = {
  cottage: "Maison",
  bolt: "Énergie",
  water_drop: "Eau",
  wifi: "Internet",
  chair: "Meubles",
  cleaning_services: "Ménage",
  home_repair_service: "Travaux",
  shopping_cart: "Courses",
  shopping_basket: "Épicerie",
  restaurant: "Restaurant",
  local_cafe: "Café",
  local_bar: "Bar",
  bakery_dining: "Boulangerie",
  directions_car: "Voiture",
  local_gas_station: "Carburant",
  train: "Train",
  directions_bus: "Bus",
  pedal_bike: "Vélo",
  local_parking: "Parking",
  flight: "Avion",
  medical_services: "Santé",
  medication: "Médicaments",
  spa: "Bien-être",
  content_cut: "Coiffeur",
  fitness_center: "Sport",
  shield: "Assurance",
  pets: "Animaux",
  child_care: "Enfants",
  school: "École",
  checkroom: "Vêtements",
  redeem: "Cadeaux",
  celebration: "Fête",
  favorite: "Cœur",
  movie: "Cinéma",
  sports_esports: "Jeux vidéo",
  menu_book: "Livres",
  music_note: "Musique",
  beach_access: "Vacances",
  park: "Nature",
  local_activity: "Billets",
  payments: "Paiements",
  savings: "Épargne",
  account_balance: "Banque",
  credit_card: "Carte bancaire",
  receipt_long: "Factures",
  work: "Travail",
  volunteer_activism: "Dons",
  smartphone: "Téléphone",
  subscriptions: "Abonnements",
  cloud: "Cloud",
  computer: "Ordinateur",
  headphones: "Casque",
};

const ICONS: ReadonlySet<string> = new Set(GROUP_ICONS);

export function isGroupIcon(icon: string): icon is GroupIcon {
  return ICONS.has(icon);
}

/**
 * Names the curated list no longer offers, for groups saved with them:
 * `local_grocery_store` left for `shopping_basket` (AM16).
 */
const RETIRED_LABELS: Readonly<Record<string, string>> = {
  local_grocery_store: "Épicerie",
};

/**
 * The icon a line shows (D14): its own, else (a savings line) its pot's, as
 * the locks draw it (FY-04), else its group's. Every tile that draws a
 * line's icon reads it here; `pots` is what the caller has at hand.
 */
export function lineIcon(
  line: { icon?: string | null; potId?: string | null } | null | undefined,
  group: { icon: string },
  pots?: readonly { id: string; icon: string }[],
): string {
  if (line?.icon) return line.icon;
  const pot = line?.potId ? pots?.find((p) => p.id === line.potId) : undefined;
  return pot?.icon ?? group.icon;
}

/** _Maison_ for `cottage`; _Icône_ for a name outside the curated list. */
export function groupIconLabel(icon: string): string {
  if (isGroupIcon(icon)) return LABELS[icon];
  return RETIRED_LABELS[icon] ?? "Icône";
}

/** The group colors' French names (02-color § Group colors): the group editor's swatches and the export. */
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
  corail: "Corail",
  sable: "Sable",
  pistache: "Pistache",
  ciel: "Ciel",
  orchidee: "Orchidée",
};
