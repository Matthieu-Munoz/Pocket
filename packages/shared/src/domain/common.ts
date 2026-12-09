// Building blocks shared by every entity schema (roadmap §2.2).
import { z } from "zod";
import { SCHEMA_MESSAGES as M } from "./messages";
import { idSchema } from "./primitives";

/** The largest amount Pocket accepts: 99 999 999,99 €. */
export const MAX_CENTS = 9_999_999_999;

const AMOUNT_MISSING = M.amountMissing;
const AMOUNT_TOO_LARGE = M.amountTooLarge;

/** Integer cents, any sign. */
export const centsSchema = z
  .int({ error: AMOUNT_MISSING })
  .min(-MAX_CENTS, { message: AMOUNT_TOO_LARGE })
  .max(MAX_CENTS, { message: AMOUNT_TOO_LARGE });
/** Integer cents, more than 0. */
export const positiveCentsSchema = z
  .int({ error: AMOUNT_MISSING })
  .positive({ message: M.amountNotPositive })
  .max(MAX_CENTS, { message: AMOUNT_TOO_LARGE });

/** A server timestamp, ISO 8601 with a zone (`2026-12-08T20:14:00.000Z`). */
export const timestampSchema = z.iso.datetime({ offset: true });
export type Timestamp = z.infer<typeof timestampSchema>;

/** A day of the month, 1–31 (a day past a month's end falls on its last day). */
export const dayOfMonthSchema = z
  .int({ message: M.dayOutOfRange })
  .min(1, { message: M.dayOutOfRange })
  .max(31, { message: M.dayOutOfRange });

/** `HH:MM`, 24 h. */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Ordering within a list, owner-controlled (a Postgres `integer`). */
export const sortOrderSchema = z.int().min(0).max(2_147_483_647);

/**
 * Postgres text can't hold U+0000: free text that carries one is refused
 * here, as a 400, instead of failing the write with a 500. Chain it right
 * after `z.string()`: `.refine(hasNoNul, NO_NUL)`.
 */
export const hasNoNul = (s: string): boolean => !s.includes("\u0000");
export const NO_NUL = { message: M.invalidRequest };

/** Columns every table has (roadmap §2.2). */
export const rowFields = {
  id: idSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
};

/** `{ ok: true }`, the body of routes that only acknowledge. */
export const okSchema = z.object({ ok: z.literal(true) });
