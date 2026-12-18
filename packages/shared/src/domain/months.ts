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

/**
 * What to do with the leftover: to a pot (or, negative, from it) or carried
 * into the next month. A pot's `amount` is its share (D14, the lock's
 * _Sharing_): positive to the pot, negative covered from it, the same sign as
 * the leftover, the rest carried into the next month. Absent, the pot takes
 * the whole remainder (every close before D14 reads so).
 */
export const leftoverChoiceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("pot"),
    potId: idSchema,
    amount: centsSchema.optional(),
  }),
  z.object({ kind: z.literal("carry") }),
]);

/**
 * A closed month's two amounts, frozen at close (D14): the part to (+) or
 * from (−) the pot, and the part carried into the next month. `pot +
 * nextMonth` is the leftover the close chose for (after `alreadySent`).
 */
export const leftoverSplitSchema = z.object({
  pot: centsSchema,
  nextMonth: centsSchema,
});
export type LeftoverSplit = z.infer<typeof leftoverSplitSchema>;
export type LeftoverChoice = z.infer<typeof leftoverChoiceSchema>;

export const budgetMonthRangeSchema = z.object({
  start: isoDateSchema,
  end: isoDateSchema,
  days: z.int().min(1),
});

/**
 * What the first month starts from (owner round 4, design §1): the balances
 * the person gave on the day Pocket started, or started again. Stored once,
 * never worked out again from balances that move.
 */
export const firstMonthStartSchema = z.object({
  /** The moment: rows typed before it are already in the opening. */
  at: timestampSchema,
  /** Its Europe/Paris day. */
  day: isoDateSchema,
  /** The balances of the current, cash and meal-voucher accounts. Signed. */
  opening: centsSchema,
  /** The dated lines already in the balances, whatever their day. */
  passed: z.array(idSchema),
  /**
   * The rows typed before it that the opening doesn't hold: those that already
   * counted for a later month, which left it, and those deleted then, if ever
   * restored. They alone of the earlier rows count, in whichever month they
   * are now.
   */
  later: z.array(idSchema),
  /**
   * The automatic entries already logged that the opening holds: their
   * `createdAt` is their due date, not the moment they were logged.
   */
  held: z.array(idSchema),
});
export type FirstMonthStart = z.infer<typeof firstMonthStartSchema>;

/** A dated line's payment of a month. */
export const paidOccurrenceSchema = z.object({
  lineId: idSchema,
  month: monthKeySchema,
});
export type PaidOccurrence = z.infer<typeof paidOccurrenceSchema>;

/**
 * The start as stored, `idFor("firstMonth", [])`: one a Pocket, the later
 * write winning, so two restarts leave one. A kind of its own, which an older
 * app keeps sealed and leaves alone.
 */
export const firstMonthSchema = firstMonthStartSchema.extend({
  ...rowFields,
  /** The budget month it starts in, the first one. */
  month: monthKeySchema,
  /** What the start wrote besides itself, for a restart's _Annuler_. */
  made: z.object({
    /** The corrections of balances and the income received early. */
    transactionIds: z.array(idSchema),
    /** The amounts changed for this month, as they were (null: none). */
    overrides: z.array(
      z.object({ lineId: idSchema, previous: centsSchema.nullable() }),
    ),
  }),
});
export type FirstMonth = z.infer<typeof firstMonthSchema>;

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
 * leftover = leftToSpend − rolloverCarried. The first month adds its opening.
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
  /** The first month only: what it started from; part of `leftToSpend`. */
  opening: centsSchema.optional(),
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

/**
 * What a close wrote besides its snapshot and carries, so a reopen can undo it
 * (Phase 5 plan, Decisions): the lines whose unresolved due item it skipped
 * (an override 0 for the month), and the lines and loan accounts it archived.
 * `replacedOverrides`: the user's own overrides for the month that a skip
 * replaced with 0, so the reopen puts their amount back instead of deleting.
 */
export const replacedOverrideSchema = z.object({
  lineId: idSchema,
  amount: centsSchema,
});
export type ReplacedOverride = z.infer<typeof replacedOverrideSchema>;

export const closeEffectsSchema = z.object({
  skippedLineIds: z.array(idSchema).default([]),
  replacedOverrides: z.array(replacedOverrideSchema).default([]),
  archivedLineIds: z.array(idSchema).default([]),
  archivedAccountIds: z.array(idSchema).default([]),
});
export type CloseEffects = z.infer<typeof closeEffectsSchema>;

export const EMPTY_CLOSE_EFFECTS: CloseEffects = {
  skippedLineIds: [],
  replacedOverrides: [],
  archivedLineIds: [],
  archivedAccountIds: [],
};

export const monthCloseSchema = z.object({
  ...rowFields,
  month: monthKeySchema,
  closedAt: timestampSchema,
  reopenedAt: timestampSchema.nullable(),
  /** Null when the leftover was 0 (nothing to choose). */
  leftoverChoice: leftoverChoiceSchema.nullable(),
  /**
   * The two amounts the choice gave (D14), written by every close since.
   * Null when nothing was chosen; absent on a close from before D14 (and on
   * the legacy server's rows), the same as null: `leftoverSplitOf` derives
   * it from the close's transfer and carry. Optional rather than defaulted so
   * a close built by hand before D14 still type-checks.
   */
  leftoverSplit: leftoverSplitSchema.nullable().optional(),
  snapshot: monthSnapshotSchema,
  /** Defaults so a cache from before Phase 5 still parses. */
  effects: closeEffectsSchema.default(EMPTY_CLOSE_EFFECTS),
  /**
   * The late changes this close took in, per closed month they came from
   * (signed cents), frozen at close (local-first design §5.3): a closed
   * month's carry into the first open month is its late change now less what
   * later closes already took in. Defaults to `{}` so a close cached or
   * exported before local-first still parses.
   */
  lateChangesIn: z.record(monthKeySchema, centsSchema).default({}),
});
export type MonthClose = z.infer<typeof monthCloseSchema>;
