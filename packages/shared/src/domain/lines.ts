// Lines and month overrides (roadmap §2.2 `lines`, `line_overrides`;
// docs/spec/02-concepts.md#line, docs/design/screens/plan.md#fields-by-kind).
import { z } from "zod";
import {
  centsSchema,
  dayOfMonthSchema,
  positiveCentsSchema,
  rowFields,
  sortOrderSchema,
  timestampSchema,
} from "./common";
import { idSchema, monthKeySchema } from "./primitives";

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

export const lineFields = {
  groupId: idSchema,
  name: z.string().trim().min(1, { message: "Donne un nom à cette ligne" }),
  kind: lineKindSchema,
  /** Planned amount per occurrence; per week for a weekly line. */
  amount: positiveCentsSchema,
  frequency: frequencySchema,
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
  instalmentCount: z.int().min(1).nullable(),
  sortOrder: sortOrderSchema,
};

type LineRuleInput = {
  kind?: LineKind;
  frequency?: Frequency;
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
    issue(
      "frequency",
      "Seule une dépense courante peut se prévoir par semaine",
    );
  }
  if (
    line.kind &&
    DATED_LINE_KINDS.includes(line.kind) &&
    (line.dueDay === null || line.dueDay === undefined)
  ) {
    issue("dueDay", "Choisis un jour entre 1 et 31");
  }
  if (line.frequency === "once" && !line.anchorMonth) {
    issue("anchorMonth", "Choisis le mois");
  }
  if (line.startMonth && line.endMonth && line.endMonth < line.startMonth) {
    issue("endMonth", "La fin doit être après le début");
  }
  if (line.kind === "savings" && !line.potId) {
    issue("potId", "Choisis la poche");
  }
  const hasTotal =
    line.instalmentTotal !== null && line.instalmentTotal !== undefined;
  const hasCount =
    line.instalmentCount !== null && line.instalmentCount !== undefined;
  if (hasTotal !== hasCount) {
    issue(
      hasTotal ? "instalmentCount" : "instalmentTotal",
      "Indique le montant total et le nombre de mois",
    );
  }
}

export const lineSchema = z
  .object({
    ...rowFields,
    ...lineFields,
    archivedAt: timestampSchema.nullable(),
  })
  .superRefine(checkLineRules);
export type Line = z.infer<typeof lineSchema>;

/** POST /api/lines. Booleans and links default to off; `id` is the client's when given. */
export const lineCreateSchema = z
  .object({
    id: idSchema.optional(),
    ...lineFields,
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
export const linePatchSchema = z.object(lineFields).partial();
export type LinePatch = z.infer<typeof linePatchSchema>;

/**
 * A different amount for one budget month. Replaces the planned amount; on a
 * weekly line it is an extra on top of weekly × days ÷ 7 (any sign). 0 = skip.
 */
export const lineOverrideSchema = z.object({
  ...rowFields,
  lineId: idSchema,
  month: monthKeySchema,
  amount: centsSchema,
});
export type LineOverride = z.infer<typeof lineOverrideSchema>;

/** PUT /api/lines/:id/overrides/:month */
export const lineOverridePutSchema = z.object({ amount: centsSchema });
export type LineOverridePut = z.infer<typeof lineOverridePutSchema>;
