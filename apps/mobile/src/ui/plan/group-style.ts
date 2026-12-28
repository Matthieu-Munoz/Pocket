// Mirrors apps/web/src/ui/plan/group-style.ts (pure, shared by Plan and setup).
// Group identity: the colors with their French names,
// the starter groups (02-color § Group colors). The curated icon grid and the
// icons' French names are @pocket/shared's (GROUP_ICON_THEMES, groupIconLabel).
import {
  type GroupColor,
  STARTER_GROUPS as SHARED_STARTERS,
} from "@pocket/shared";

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

/** A group as setup and the group editor hold it (the icon is a curated group icon). */
export type GroupLook = { name: string; icon: string; color: GroupColor };

/** The ten setup makes, @pocket/shared's. */
export const STARTER_GROUPS: readonly GroupLook[] = SHARED_STARTERS;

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
