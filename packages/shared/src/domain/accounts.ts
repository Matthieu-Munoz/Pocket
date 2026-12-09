// Accounts (roadmap §2.2 `accounts`, docs/spec/02-concepts.md#account).
import { z } from "zod";
import {
  centsSchema,
  hasNoNul,
  NO_NUL,
  rowFields,
  sortOrderSchema,
  timestampSchema,
} from "./common";
import { SCHEMA_MESSAGES } from "./messages";
import { idSchema, isoDateSchema } from "./primitives";

export const ACCOUNT_KINDS = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
  "loan",
] as const;
export const accountKindSchema = z.enum(ACCOUNT_KINDS);
export type AccountKind = z.infer<typeof accountKindSchema>;

const nameSchema = z
  .string()
  .refine(hasNoNul, NO_NUL)
  .trim()
  .min(1, { message: SCHEMA_MESSAGES.accountName });

const accountFields = {
  name: nameSchema,
  kind: accountKindSchema,
  /** The balance on `startingDate`. For a loan: what is still owed. */
  startingBalance: centsSchema,
  startingDate: isoDateSchema,
  sortOrder: sortOrderSchema,
};

export const accountSchema = z.object({
  ...rowFields,
  ...accountFields,
  archivedAt: timestampSchema.nullable(),
  /**
   * The last day the balance was checked against the bank (_Vérifié le_), set
   * by `POST accounts/:id/correct`. Defaults to null so a phone's cache from
   * before Phase 4 still reads.
   */
  checkedOn: isoDateSchema.nullable().default(null),
});
export type Account = z.infer<typeof accountSchema>;

export const accountCreateSchema = z.object({
  id: idSchema.optional(),
  ...accountFields,
  sortOrder: sortOrderSchema.optional(),
});
export type AccountCreate = z.infer<typeof accountCreateSchema>;

export const accountPatchSchema = z.object(accountFields).partial();
export type AccountPatch = z.infer<typeof accountPatchSchema>;
