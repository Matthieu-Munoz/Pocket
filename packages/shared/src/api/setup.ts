// GET/PATCH setup, POST setup/before-pocket (roadmap §2.4;
// docs/design/screens/setup.md, docs/spec/02-concepts.md#first-month-after-setup).
import { z } from "zod";
import { positiveCentsSchema, timestampSchema } from "../domain/common";
import { idSchema } from "../domain/primitives";
import { setupStepSchema } from "../domain/settings";
import { transactionSchema } from "../domain/transactions";

export const setupStateSchema = z.object({
  /** The first unfinished step; null when setup is done. */
  step: setupStepSchema.nullable(),
  doneAt: timestampSchema.nullable(),
});
export type SetupState = z.infer<typeof setupStateSchema>;

/** Move to a step, or finish setup (`done: true`). */
export const setupPatchSchema = z.object({
  step: setupStepSchema.nullable().optional(),
  done: z.literal(true).optional(),
});
export type SetupPatch = z.infer<typeof setupPatchSchema>;

/**
 * Step 6: dated lines that already happened this month (planned amount,
 * editable) and what was already spent day to day, as one total
 * (`lineId: null`, counted as hors plan) or per spending line.
 */
export const beforePocketRequestSchema = z.object({
  lines: z.array(z.object({ lineId: idSchema, amount: positiveCentsSchema })),
  spent: z.array(
    z.object({ lineId: idSchema.nullable(), amount: positiveCentsSchema }),
  ),
});
export type BeforePocketRequest = z.infer<typeof beforePocketRequestSchema>;

/** The before-Pocket entries created (`beforePocket: true`). */
export const beforePocketResponseSchema = z.object({
  transactions: z.array(transactionSchema),
});
export type BeforePocketResponse = z.infer<typeof beforePocketResponseSchema>;
