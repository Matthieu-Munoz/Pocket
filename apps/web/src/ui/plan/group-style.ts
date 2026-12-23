// Group identity: the colors with their French names and token classes,
// the starter groups (02-color § Group colors). The curated icon grid and the
// icons' French names are @pocket/shared's (GROUP_ICON_THEMES, groupIconLabel).
import type { GroupColor } from "@pocket/shared";
import type { IconName } from "@/ui/system/icon-names";

/** Table order in 02-color: new groups take the next unused one. */
export const GROUP_COLOR_ORDER: readonly GroupColor[] = [
  "ardoise",
  "bleuet",
  "ciel",
  "lagon",
  "menthe",
  "pistache",
  "olive",
  "mimosa",
  "sable",
  "abricot",
  "cacao",
  "corail",
  "pivoine",
  "orchidee",
  "lilas",
];

/** The names the group editor shows (and speaks) for each swatch (shared with the export). */
export { GROUP_COLOR_LABELS } from "@pocket/shared";

/** Full class names, so Tailwind sees them in the source. */
export const GROUP_COLOR_CLASSES: Record<
  GroupColor,
  {
    accent: string;
    /** Large areas: avatars, pot tiles, chart series (rebrand § Color). */
    fill: string;
    onFill: string;
  }
> = {
  ardoise: {
    accent: "bg-group-ardoise-accent",
    fill: "bg-group-ardoise-fill",
    onFill: "text-group-ardoise-on-fill",
  },
  bleuet: {
    accent: "bg-group-bleuet-accent",
    fill: "bg-group-bleuet-fill",
    onFill: "text-group-bleuet-on-fill",
  },
  lagon: {
    accent: "bg-group-lagon-accent",
    fill: "bg-group-lagon-fill",
    onFill: "text-group-lagon-on-fill",
  },
  menthe: {
    accent: "bg-group-menthe-accent",
    fill: "bg-group-menthe-fill",
    onFill: "text-group-menthe-on-fill",
  },
  olive: {
    accent: "bg-group-olive-accent",
    fill: "bg-group-olive-fill",
    onFill: "text-group-olive-on-fill",
  },
  mimosa: {
    accent: "bg-group-mimosa-accent",
    fill: "bg-group-mimosa-fill",
    onFill: "text-group-mimosa-on-fill",
  },
  abricot: {
    accent: "bg-group-abricot-accent",
    fill: "bg-group-abricot-fill",
    onFill: "text-group-abricot-on-fill",
  },
  cacao: {
    accent: "bg-group-cacao-accent",
    fill: "bg-group-cacao-fill",
    onFill: "text-group-cacao-on-fill",
  },
  pivoine: {
    accent: "bg-group-pivoine-accent",
    fill: "bg-group-pivoine-fill",
    onFill: "text-group-pivoine-on-fill",
  },
  lilas: {
    accent: "bg-group-lilas-accent",
    fill: "bg-group-lilas-fill",
    onFill: "text-group-lilas-on-fill",
  },
  corail: {
    accent: "bg-group-corail-accent",
    fill: "bg-group-corail-fill",
    onFill: "text-group-corail-on-fill",
  },
  sable: {
    accent: "bg-group-sable-accent",
    fill: "bg-group-sable-fill",
    onFill: "text-group-sable-on-fill",
  },
  pistache: {
    accent: "bg-group-pistache-accent",
    fill: "bg-group-pistache-fill",
    onFill: "text-group-pistache-on-fill",
  },
  ciel: {
    accent: "bg-group-ciel-accent",
    fill: "bg-group-ciel-fill",
    onFill: "text-group-ciel-on-fill",
  },
  orchidee: {
    accent: "bg-group-orchidee-accent",
    fill: "bg-group-orchidee-fill",
    onFill: "text-group-orchidee-on-fill",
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
  icon: "account_balance",
};

/**
 * The next unused color in table order; once all are used, the least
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
