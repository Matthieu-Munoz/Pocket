// Lines and month overrides (roadmap §2.2 `lines`, `line_overrides`;
// docs/spec/02-concepts.md#line, docs/design/screens/plan.md#fields-by-kind).
import { z } from "zod";
import {
  centsSchema,
  dayOfMonthSchema,
  hasNoNul,
  NO_NUL,
  positiveCentsSchema,
  rowFields,
  sortOrderSchema,
  timestampSchema,
} from "./common";
import { SCHEMA_MESSAGES as M } from "./messages";
import {
  idSchema,
  isoDateSchema,
  isoWeekdaySchema,
  monthKeySchema,
} from "./primitives";

export const LINE_KINDS = ["income", "bill", "spending", "savings"] as const;
export const lineKindSchema = z.enum(LINE_KINDS);
export type LineKind = z.infer<typeof lineKindSchema>;

export const FREQUENCIES = [
  "monthly",
  "weekly",
  "every2",
  "every3",
  "every6",
  "yearly",
  "once",
] as const;
export const frequencySchema = z.enum(FREQUENCIES);
export type Frequency = z.infer<typeof frequencySchema>;

/** Kinds that are due on a day of the month. */
export const DATED_LINE_KINDS: readonly LineKind[] = [
  "income",
  "bill",
  "savings",
];

/** The most payments a line in instalments can have (the instalment request's own limit). */
export const INSTALMENT_COUNT_MAX = 120;

export const lineFields = {
  groupId: idSchema,
  name: z
    .string()
    .refine(hasNoNul, NO_NUL)
    .trim()
    .min(1, { message: M.lineName }),
  kind: lineKindSchema,
  /** Planned amount per occurrence; per week for a weekly line. */
  amount: positiveCentsSchema,
  frequency: frequencySchema,
  /**
   * Weekly lines only: the ISO weekday (1 Monday … 7 Sunday) it falls on. With
   * a day, the month plans one occurrence per time that day falls in it; with
   * none, weekly × days ÷ 7 (docs/spec/02-concepts.md#weekly-lines).
   */
  weekDay: isoWeekdaySchema.nullable(),
  /** First occurrence (sets the phase of every-N and yearly lines); the month of a `once` line. */
  anchorMonth: monthKeySchema.nullable(),
  /** Required for income, bills and savings. */
  dueDay: dayOfMonthSchema.nullable(),
  startMonth: monthKeySchema,
  endMonth: monthKeySchema.nullable(),
  automatic: z.boolean(),
  subscription: z.boolean(),
  rollover: z.boolean(),
  defaultAccountId: idSchema.nullable(),
  /** Savings line: the pot it feeds. */
  potId: idSchema.nullable(),
  /** Set-aside bill: the pot that pays it. */
  paidFromPotId: idSchema.nullable(),
  /** Loan payment line: the loan account it pays down. */
  loanAccountId: idSchema.nullable(),
  instalmentTotal: positiveCentsSchema.nullable(),
  instalmentCount: z
    .int()
    .min(1, M.instalmentCountMin)
    .max(INSTALMENT_COUNT_MAX)
    .nullable(),
  sortOrder: sortOrderSchema,
};

/**
 * D14's two line fields, outside `lineFields` (the legacy table has no
 * column). Optional rather than defaulted, as `renewalReminder`, so a line
 * built by hand before D14 still type-checks: absent reads as null / false.
 *
 * - `icon`: a Material Symbols name from the group icons, or null for the
 *   group's (`lineIcon`). The commands check it against the curated list.
 * - `catchesUnplanned`: the surprises line. Purchases outside the plan count
 *   against it, so _Reste à dépenser_ starts lower and they are never counted
 *   twice. Only on a monthly spending line with no rollover, and at most one
 *   live line has it (the commands' rules, `surprisesLineRefusal`).
 * - `undated` (24 December 2026, _Sans date fixe_): one purchase, on the day
 *   the person likes (a haircut), planned in full until it is made. Only on a
 *   spending line that isn't weekly, has no rollover and isn't the surprises
 *   line. An app that doesn't know it reads an ordinary spending line, and
 *   drops it when it edits the line, which is then one.
 */
export const lineExtraFields = {
  undated: z.boolean().optional(),
  icon: z.string().refine(hasNoNul, NO_NUL).min(1).nullable().optional(),
  catchesUnplanned: z.boolean().optional(),
};

/**
 * Whether the line is one purchase with no date (_Sans date fixe_). Read
 * through this, never the field alone: a line another app changed can hold
 * the flag beside values it doesn't go with.
 */
export const isUndated = (
  line: Pick<Line, "kind" | "frequency" | "rollover"> & {
    undated?: boolean;
    catchesUnplanned?: boolean;
  },
): boolean =>
  line.undated === true &&
  line.kind === "spending" &&
  line.frequency !== "weekly" &&
  !line.rollover &&
  !line.catchesUnplanned;

type LineRuleInput = {
  kind?: LineKind;
  frequency?: Frequency;
  weekDay?: number | null;
  anchorMonth?: string | null;
  dueDay?: number | null;
  startMonth?: string;
  endMonth?: string | null;
  potId?: string | null;
  instalmentTotal?: number | null;
  instalmentCount?: number | null;
};

/**
 * Cross-field rules from the spec. Exported so the server can check a line
 * after merging a patch into the stored row.
 */
export function checkLineRules(
  line: LineRuleInput,
  ctx: z.RefinementCtx,
): void {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: "custom", path: [path], message });
  if (line.frequency === "weekly" && line.kind !== "spending") {
    issue("frequency", M.weeklyNotSpending);
  }
  if (
    line.weekDay !== null &&
    line.weekDay !== undefined &&
    line.frequency !== "weekly"
  ) {
    issue("weekDay", M.weekDayNotWeekly);
  }
  if (
    line.kind &&
    DATED_LINE_KINDS.includes(line.kind) &&
    (line.dueDay === null || line.dueDay === undefined)
  ) {
    issue("dueDay", M.dayOutOfRange);
  }
  if (line.frequency === "once" && !line.anchorMonth) {
    issue("anchorMonth", M.onceWithoutMonth);
  }
  if (line.startMonth && line.endMonth && line.endMonth < line.startMonth) {
    issue("endMonth", M.endBeforeStart);
  }
  if (line.kind === "savings" && !line.potId) {
    issue("potId", M.savingsWithoutPot);
  }
  const hasTotal =
    line.instalmentTotal !== null && line.instalmentTotal !== undefined;
  const hasCount =
    line.instalmentCount !== null && line.instalmentCount !== undefined;
  if (hasTotal !== hasCount) {
    issue(hasTotal ? "instalmentCount" : "instalmentTotal", M.instalmentHalf);
  }
}

export const lineSchema = z
  .object({
    ...rowFields,
    ...lineFields,
    // Optional on older encrypted records. Kept with the bill across devices.
    /** Original override keys. A deleted key has a tombstone. A missing key may be in the next push. */
    instalmentOverrideIds: z.array(idSchema).min(1).max(120).optional(),
    renewalReminder: z.enum(["week", "month"]).nullable().optional(),
    previousPrice: positiveCentsSchema.optional(),
    priceChangedOn: isoDateSchema.optional(),
    stoppedDebit: z
      .object({ month: monthKeySchema, amount: centsSchema.nullable() })
      .optional(),
    ...lineExtraFields,
    // A line stored before the owner round has no day (a cached bootstrap).
    weekDay: lineFields.weekDay.default(null),
    archivedAt: timestampSchema.nullable(),
  })
  .superRefine(checkLineRules);
export type Line = z.infer<typeof lineSchema>;

/** POST /api/lines. Booleans and links default to off; `id` is the client's when given. */
export const lineCreateSchema = z
  .object({
    id: idSchema.optional(),
    ...lineFields,
    ...lineExtraFields,
    weekDay: lineFields.weekDay.default(null),
    anchorMonth: lineFields.anchorMonth.default(null),
    dueDay: lineFields.dueDay.default(null),
    endMonth: lineFields.endMonth.default(null),
    automatic: z.boolean().default(false),
    subscription: z.boolean().default(false),
    rollover: z.boolean().default(false),
    defaultAccountId: lineFields.defaultAccountId.default(null),
    potId: lineFields.potId.default(null),
    paidFromPotId: lineFields.paidFromPotId.default(null),
    loanAccountId: lineFields.loanAccountId.default(null),
    instalmentTotal: lineFields.instalmentTotal.default(null),
    instalmentCount: lineFields.instalmentCount.default(null),
    sortOrder: sortOrderSchema.optional(),
  })
  .superRefine(checkLineRules);
export type LineCreate = z.infer<typeof lineCreateSchema>;

/**
 * PATCH /api/lines/:id. Field rules only: the server merges the patch into the
 * stored line and validates the result with `lineSchema`.
 */
export const linePatchSchema = z
  .object({ ...lineFields, ...lineExtraFields })
  .partial();
export type LinePatch = z.infer<typeof linePatchSchema>;

/**
 * A different amount for one budget month. Replaces the planned amount; on a
 * weekly line it is an extra on top of its month base (`weeklyBase`), any sign. 0 = skip.
 */
export const lineOverrideSchema = z.object({
  ...rowFields,
  lineId: idSchema,
  month: monthKeySchema,
  amount: centsSchema,
  /** Zero-based payment of a custom split. Older rows may have no index. */
  instalmentIndex: z.int().min(0).max(119).optional(),
  /** Explicit edit or skip, as distinct from the original split. */
  instalmentEdited: z.literal(true).optional(),
});
export type LineOverride = z.infer<typeof lineOverrideSchema>;

/** PUT /api/lines/:id/overrides/:month */
export const lineOverridePutSchema = z.object({ amount: centsSchema });
export type LineOverridePut = z.infer<typeof lineOverridePutSchema>;
