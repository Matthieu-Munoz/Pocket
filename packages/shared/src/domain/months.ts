// Carried entries, month closes and their snapshot (roadmap §2.2
// `carried_entries`, `month_closes`; docs/spec/02-concepts.md#month-close,
// docs/design/screens/month-close.md).
import { z } from "zod";
import { centsSchema, rowFields, timestampSchema } from "./common";
import { lineKindSchema } from "./lines";
import { idSchema, isoDateSchema, monthKeySchema } from "./primitives";

/**
 * rollover: a rollover line's unspent (or overspent) amount at close.
 * leftover: a positive or negative leftover kept for the next month.
 * lateChange: the net change to a closed month after its close.
 */
export const CARRIED_REASONS = ["rollover", "leftover", "lateChange"] as const;
export const carriedReasonSchema = z.enum(CARRIED_REASONS);
export type CarriedReason = z.infer<typeof carriedReasonSchema>;

/** Budget-only: moves left-to-spend between months, never touches a balance. */
export const carriedEntrySchema = z.object({
  ...rowFields,
  intoMonth: monthKeySchema,
  /** Signed. */
  amount: centsSchema,
  reason: carriedReasonSchema,
  fromMonth: monthKeySchema,
  /** The rollover line, for `rollover`. */
  lineId: idSchema.nullable(),
});
export type CarriedEntry = z.infer<typeof carriedEntrySchema>;

/** What to do with the leftover: to a pot (or, negative, from it) or carried into the next month. */
export const leftoverChoiceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("pot"), potId: idSchema }),
  z.object({ kind: z.literal("carry") }),
]);
export type LeftoverChoice = z.infer<typeof leftoverChoiceSchema>;

export const budgetMonthRangeSchema = z.object({
  start: isoDateSchema,
  end: isoDateSchema,
  days: z.int().min(1),
});

/** One line's planned vs actual in a closed month. */
export const snapshotLineSchema = z.object({
  lineId: idSchema,
  kind: lineKindSchema,
  /** Planned for the month, rollover carry in included. */
  planned: centsSchema,
  /** Real total; 0 for a due item skipped or left unresolved. */
  actual: centsSchema,
  /** Rollover lines: what moves to the next month (planned − actual, signed); 0 otherwise. */
  rolloverCarry: centsSchema,
});
export type SnapshotLine = z.infer<typeof snapshotLineSchema>;

/**
 * The figures of a month frozen at close (`month_closes.snapshot`). Real totals
 * per kind, then left to spend on the last day, the rollover carries and the
 * leftover: leftToSpend = income + carriedIn − bills − savings − spending − unplanned,
 * leftover = leftToSpend − rolloverCarried.
 */
export const monthSnapshotSchema = z.object({
  month: monthKeySchema,
  range: budgetMonthRangeSchema,
  income: centsSchema,
  carriedIn: centsSchema,
  /** Bills, minus the part a pot paid. */
  bills: centsSchema,
  savings: centsSchema,
  /** Spending lines (refunds deducted). */
  spending: centsSchema,
  /** Hors plan (refunds deducted). */
  unplanned: centsSchema,
  unplannedCount: z.int().min(0),
  leftToSpend: centsSchema,
  rolloverCarried: centsSchema,
  leftover: centsSchema,
  planned: z.object({
    income: centsSchema,
    bills: centsSchema,
    savings: centsSchema,
    spending: centsSchema,
  }),
  /** Per line, in plan order. Empty in snapshots that only kept totals. */
  lines: z.array(snapshotLineSchema),
});
export type MonthSnapshot = z.infer<typeof monthSnapshotSchema>;

export const monthCloseSchema = z.object({
  ...rowFields,
  month: monthKeySchema,
  closedAt: timestampSchema,
  reopenedAt: timestampSchema.nullable(),
  /** Null when the leftover was 0 (nothing to choose). */
  leftoverChoice: leftoverChoiceSchema.nullable(),
  snapshot: monthSnapshotSchema,
});
export type MonthClose = z.infer<typeof monthCloseSchema>;
