// Lines routes (roadmap §2.4): CRUD, archive, month overrides, instalment
// purchases and set-asides (docs/design/screens/plan.md).
import { z } from "zod";
import {
  dayOfMonthSchema,
  hasNoNul,
  NO_NUL,
  positiveCentsSchema,
} from "../domain/common";
import {
  frequencySchema,
  INSTALMENT_COUNT_MAX,
  lineOverrideSchema,
  lineSchema,
} from "../domain/lines";
import { SCHEMA_MESSAGES } from "../domain/messages";
import { potCreateSchema, potSchema } from "../domain/pots";
import { idSchema, monthKeySchema } from "../domain/primitives";
import { queryBoolSchema } from "./query";

export const linesListQuerySchema = z.object({
  /** Archived lines only (default: active only). */
  archived: queryBoolSchema.optional(),
});
export type LinesListQuery = z.input<typeof linesListQuerySchema>;

export const linesListResponseSchema = z.object({
  lines: z.array(lineSchema),
  overrides: z.array(lineOverrideSchema),
});
export type LinesListResponse = z.infer<typeof linesListResponseSchema>;

/**
 * _Paiement en plusieurs fois_: a total paid in `count` equal monthly payments
 * (the last takes the remainder) or in the given `payments`, whose sum is the
 * total. Creates a bill line, automatic, with overrides for uneven payments.
 */
export const instalmentRequestSchema = z
  .object({
    id: idSchema.optional(),
    name: z
      .string()
      .refine(hasNoNul, NO_NUL)
      .trim()
      .min(1, { message: SCHEMA_MESSAGES.lineName }),
    groupId: idSchema,
    total: positiveCentsSchema,
    count: z.int().min(2).max(INSTALMENT_COUNT_MAX).optional(),
    payments: z
      .array(positiveCentsSchema)
      .min(2)
      .max(INSTALMENT_COUNT_MAX)
      .optional(),
    firstMonth: monthKeySchema,
    dueDay: dayOfMonthSchema,
    accountId: idSchema.nullable(),
  })
  .superRefine((r, ctx) => {
    if ((r.count === undefined) === (r.payments === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["count"],
        message: SCHEMA_MESSAGES.instalmentNeither,
      });
    }
    if (r.payments && r.payments.reduce((s, p) => s + p, 0) !== r.total) {
      ctx.addIssue({
        code: "custom",
        path: ["payments"],
        message: SCHEMA_MESSAGES.instalmentSum,
      });
    }
  });
export type InstalmentRequest = z.infer<typeof instalmentRequestSchema>;

export const instalmentResponseSchema = z.object({
  line: lineSchema,
  overrides: z.array(lineOverrideSchema),
});
export type InstalmentResponse = z.infer<typeof instalmentResponseSchema>;

/** The pot a set-aside feeds: an existing one, or one created with it. */
export const setAsidePotSchema = z.union([
  z.object({ potId: idSchema }),
  z.object({ newPot: potCreateSchema }),
]);

/**
 * _Provision_: a non-monthly bill paid from a pot, and the savings line that
 * fills the pot (`monthlyAmount` from `fromMonth`, proposed by the engine's
 * `setAsideMonthly`).
 *
 * Idempotent by the client's `billId` (with `savingsLineId` and a new pot's
 * `newPot.id`), like `POST lines/instalment` by `id`: the same ids again
 * return the stored set-aside without writing. `replacesLineId` (the bill's
 * own line, _Mettre de côté chaque mois_) is archived in the same
 * transaction, so the set-aside and the archive land together or not at all.
 */
export const setAsideRequestSchema = z.object({
  /** The bill line's id, chosen by the client. */
  billId: idSchema.optional(),
  /** The savings line's id, chosen by the client. */
  savingsLineId: idSchema.optional(),
  /** The line the set-aside's bill replaces: archived with it. */
  replacesLineId: idSchema.optional(),
  billName: z
    .string()
    .refine(hasNoNul, NO_NUL)
    .trim()
    .min(1, { message: SCHEMA_MESSAGES.lineName }),
  billAmount: positiveCentsSchema,
  frequency: frequencySchema.extract(["every2", "every3", "every6", "yearly"]),
  /** The bill's next occurrence. */
  billMonth: monthKeySchema,
  billDueDay: dayOfMonthSchema,
  billGroupId: idSchema,
  savingsGroupId: idSchema,
  /** The account the savings transfer leaves from. */
  accountId: idSchema.nullable(),
  pot: setAsidePotSchema,
  monthlyAmount: positiveCentsSchema,
  fromMonth: monthKeySchema,
  savingsDueDay: dayOfMonthSchema,
});
export type SetAsideRequest = z.infer<typeof setAsideRequestSchema>;

export const setAsideResponseSchema = z.object({
  bill: lineSchema,
  savings: lineSchema,
  pot: potSchema,
});
export type SetAsideResponse = z.infer<typeof setAsideResponseSchema>;
