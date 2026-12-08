// Pending transfers routes (roadmap §2.4).
import { z } from "zod";
import { transactionSchema } from "../domain/transactions";
import { pendingTransferSchema } from "../domain/transfers";

export const transfersPendingResponseSchema = z.object({
  /** Not done yet, oldest first. */
  transfers: z.array(pendingTransferSchema),
});
export type TransfersPendingResponse = z.infer<
  typeof transfersPendingResponseSchema
>;

/** _C’est fait_: the transfer transaction it created and the updated pending transfer. */
export const transferDoneResponseSchema = z.object({
  pendingTransfer: pendingTransferSchema,
  transaction: transactionSchema,
});
export type TransferDoneResponse = z.infer<typeof transferDoneResponseSchema>;
