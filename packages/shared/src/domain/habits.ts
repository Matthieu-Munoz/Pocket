// Weekly check-ins done and the log of writes into closed months (Phase 6
// plan, Decisions; docs/design/screens/weekly-check-in.md,
// docs/design/screens/month-close.md § Late transactions).
import { z } from "zod";
import { rowFields, timestampSchema } from "./common";
import { idSchema, isoDateSchema, monthKeySchema } from "./primitives";

/** A week's check-in marked done (_Terminer_). One row per week. */
export const checkInSchema = z.object({
  ...rowFields,
  /** The week's Monday. */
  week: isoDateSchema,
  /** When _Terminer_ was first tapped (_Fait dimanche à 19:05_). */
  doneAt: timestampSchema,
});
export type CheckIn = z.infer<typeof checkInSchema>;

/**
 * _Laisser hors plan_, remembered per purchase (D14): the check-in doesn't
 * ask about it again. `idFor("unplannedKept", [transactionId])`, so two
 * devices keeping the same purchase write one record; undo is a tombstone.
 * A record of its own, not a transaction field, so it never clashes with an
 * edit of the purchase nor logs a closed month's edit.
 */
export const unplannedKeptSchema = z.object({
  ...rowFields,
  transactionId: idSchema,
});
export type UnplannedKept = z.infer<typeof unplannedKeptSchema>;

/**
 * added: a new operation counted in the closed month.
 * edited: an operation of the month changed (and still counted in it).
 * movedOut: an operation re-dated or re-counted out of the month.
 * deleted / restored: an operation of the month deleted or brought back.
 */
export const CLOSED_MONTH_EDIT_KINDS = [
  "added",
  "edited",
  "movedOut",
  "deleted",
  "restored",
] as const;
export const closedMonthEditKindSchema = z.enum(CLOSED_MONTH_EDIT_KINDS);
export type ClosedMonthEditKind = z.infer<typeof closedMonthEditKindSchema>;

/**
 * One write into a closed month, kept so _Ajoutée après clôture_ can list an
 * operation that left the month (Phase 5's carried limit). `createdAt` is when
 * it happened. A reopen deletes the month's rows.
 */
export const closedMonthEditSchema = z.object({
  ...rowFields,
  month: monthKeySchema,
  /** Null once the transaction is purged. */
  transactionId: idSchema.nullable(),
  kind: closedMonthEditKindSchema,
});
export type ClosedMonthEdit = z.infer<typeof closedMonthEditSchema>;
