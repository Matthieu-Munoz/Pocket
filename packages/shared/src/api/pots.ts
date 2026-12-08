// Pots routes (roadmap §2.4).
import { z } from "zod";
import { centsSchema } from "../domain/common";
import { potSchema } from "../domain/pots";
import { queryBoolSchema } from "./query";

/** A pot with its balance today and what is owed back to the account (pending potRepay). */
export const potWithBalanceSchema = potSchema.extend({
  balance: centsSchema,
  owedBack: centsSchema,
});
export type PotWithBalance = z.infer<typeof potWithBalanceSchema>;

export const potsListQuerySchema = z.object({
  archived: queryBoolSchema.optional(),
});
export type PotsListQuery = z.input<typeof potsListQuerySchema>;

export const potsListResponseSchema = z.object({
  pots: z.array(potWithBalanceSchema),
});
export type PotsListResponse = z.infer<typeof potsListResponseSchema>;
