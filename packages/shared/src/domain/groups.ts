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
