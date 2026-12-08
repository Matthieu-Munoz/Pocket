// Building blocks shared by every entity schema (roadmap §2.2).
import { z } from "zod";
import { idSchema } from "./primitives";

/** The largest amount Pocket accepts: 99 999 999,99 €. */
export const MAX_CENTS = 9_999_999_999;

// Copy from docs/design/09-content.md, Errors.
const AMOUNT_MISSING = "Indique un montant";
const AMOUNT_TOO_LARGE = "Montant trop élevé";

/** Integer cents, any sign. */
export const centsSchema = z
  .int({ error: AMOUNT_MISSING })
  .min(-MAX_CENTS, { message: AMOUNT_TOO_LARGE })
  .max(MAX_CENTS, { message: AMOUNT_TOO_LARGE });
/** Integer cents, more than 0. */
export const positiveCentsSchema = z
  .int({ error: AMOUNT_MISSING })
  .positive({ message: "Le montant doit être supérieur à 0" })
  .max(MAX_CENTS, { message: AMOUNT_TOO_LARGE });

/** A server timestamp, ISO 8601 with a zone (`2026-12-08T20:14:00.000Z`). */
export const timestampSchema = z.iso.datetime({ offset: true });
export type Timestamp = z.infer<typeof timestampSchema>;

/** A day of the month, 1–31 (a day past a month's end falls on its last day). */
export const dayOfMonthSchema = z
  .int({ message: "Choisis un jour entre 1 et 31" })
  .min(1, { message: "Choisis un jour entre 1 et 31" })
  .max(31, { message: "Choisis un jour entre 1 et 31" });

/** `HH:MM`, 24 h. */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Ordering within a list, owner-controlled. */
export const sortOrderSchema = z.int().min(0);

/** Columns every table has (roadmap §2.2). */
export const rowFields = {
  id: idSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
};

/** `{ ok: true }`, the body of routes that only acknowledge. */
export const okSchema = z.object({ ok: z.literal(true) });
