// Pots (roadmap §2.2 `pots`, docs/spec/02-concepts.md#pot).
import { z } from "zod";
import {
  centsSchema,
  hasNoNul,
  NO_NUL,
  positiveCentsSchema,
  rowFields,
  sortOrderSchema,
  timestampSchema,
} from "./common";
import { SCHEMA_MESSAGES } from "./messages";
import { idSchema, monthKeySchema } from "./primitives";

const potFields = {
  /** The savings account the pot lives in. */
  accountId: idSchema,
  name: z
    .string()
    .refine(hasNoNul, NO_NUL)
    .trim()
    .min(1, { message: SCHEMA_MESSAGES.potName }),
  /** Material Symbols name. */
  icon: z.string().refine(hasNoNul, NO_NUL).min(1),
  startingBalance: centsSchema.min(0, {
    message: SCHEMA_MESSAGES.amountNegative,
  }),
  targetAmount: positiveCentsSchema.nullable(),
  targetMonth: monthKeySchema.nullable(),
  sortOrder: sortOrderSchema,
};

export const potSchema = z.object({
  ...rowFields,
  ...potFields,
  archivedAt: timestampSchema.nullable(),
});
export type Pot = z.infer<typeof potSchema>;

export const potCreateSchema = z.object({
  id: idSchema.optional(),
  ...potFields,
  targetAmount: potFields.targetAmount.optional(),
  targetMonth: potFields.targetMonth.optional(),
  sortOrder: sortOrderSchema.optional(),
});
export type PotCreate = z.infer<typeof potCreateSchema>;

export const potPatchSchema = z
  .object(potFields)
  .omit({ accountId: true })
  .partial();
export type PotPatch = z.infer<typeof potPatchSchema>;
