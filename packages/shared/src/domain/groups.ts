// Groups (roadmap §2.2 `groups`, docs/design/02-color.md#group-colors).
import { z } from "zod";
import {
  hasNoNul,
  NO_NUL,
  rowFields,
  sortOrderSchema,
  timestampSchema,
} from "./common";
import { SCHEMA_MESSAGES } from "./messages";
import { idSchema } from "./primitives";

export const GROUP_COLORS = [
  "ardoise",
  "menthe",
  "bleuet",
  "lilas",
  "abricot",
  "lagon",
  "cacao",
  "pivoine",
  "mimosa",
  "olive",
  // Added 23 December 2026. Appended: the database enum only grows. A Pocket
  // from before keeps a group in one of these aside until it updates.
  "corail",
  "sable",
  "pistache",
  "ciel",
  "orchidee",
] as const;
export const groupColorSchema = z.enum(GROUP_COLORS);
export type GroupColor = z.infer<typeof groupColorSchema>;

const groupFields = {
  name: z
    .string()
    .refine(hasNoNul, NO_NUL)
    .trim()
    .min(1, { message: SCHEMA_MESSAGES.groupName }),
  /** Material Symbols name. */
  icon: z.string().refine(hasNoNul, NO_NUL).min(1),
  /** Not unique: Prêts shares Ardoise. */
  color: groupColorSchema,
  sortOrder: sortOrderSchema,
};

export const groupSchema = z.object({
  ...rowFields,
  ...groupFields,
  archivedAt: timestampSchema.nullable(),
});
export type Group = z.infer<typeof groupSchema>;

export const groupCreateSchema = z.object({
  id: idSchema.optional(),
  ...groupFields,
  sortOrder: sortOrderSchema.optional(),
});
export type GroupCreate = z.infer<typeof groupCreateSchema>;

export const groupPatchSchema = z.object(groupFields).partial();
export type GroupPatch = z.infer<typeof groupPatchSchema>;

/** A group as the editor needs it to mark the colors already taken. */
export type ColorUser = { name: string; icon: string; color: GroupColor };

/** The groups on each color, in the order given; a free color has no entry. */
export function groupColorUsers<T extends ColorUser>(
  groups: readonly T[],
): Partial<Record<GroupColor, T[]>> {
  const users: Partial<Record<GroupColor, T[]>> = {};
  for (const group of groups) {
    users[group.color] = [...(users[group.color] ?? []), group];
  }
  return users;
}

/** _déjà utilisée par Logement et Prêts_: said of a color, so feminine. */
export function colorUsedBy(users: readonly ColorUser[]): string {
  const [first, second] = users;
  const who =
    users.length > 2
      ? `${users.length} groupes`
      : second
        ? `${first?.name} et ${second.name}`
        : `${first?.name}`;
  return `déjà utilisée par ${who}`;
}

/**
 * The line under the swatches: who has the chosen color, else what the icons
 * on the others mean; null while no color is taken.
 */
export function colorUseNote(
  users: Partial<Record<GroupColor, readonly ColorUser[]>>,
  chosen: GroupColor,
): string | null {
  const taken = users[chosen];
  if (taken?.length) {
    const said = colorUsedBy(taken);
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;
  }
  return Object.keys(users).length > 0
    ? "Une icône marque une couleur déjà prise."
    : null;
}
