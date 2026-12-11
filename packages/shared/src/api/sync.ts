// GET bootstrap and POST sync (roadmap §2.4): the Android cache bundle and
// the offline operation queue.
import { z } from "zod";
import { timestampSchema } from "../domain/common";
import { groupSchema } from "../domain/groups";
import { checkInSchema, closedMonthEditSchema } from "../domain/habits";
import { lineOverrideSchema, lineSchema } from "../domain/lines";
import { carriedEntrySchema, monthCloseSchema } from "../domain/months";
import { idSchema, isoDateSchema, monthKeySchema } from "../domain/primitives";
import {
  monthStartRuleSchema,
  remindersSchema,
  settingsSchema,
} from "../domain/settings";
import {
  tagSchema,
  transactionSchema,
  transactionUpsertSchema,
} from "../domain/transactions";
import {
  pendingTransferDoneSchema,
  pendingTransferSchema,
} from "../domain/transfers";
import { accountWithBalanceSchema } from "./accounts";
import { checkInDoneRequestSchema } from "./checkin";
import { errorCodeSchema } from "./errors";
import { dueSkipRequestSchema, dueValidateRequestSchema } from "./months";
import { potWithBalanceSchema } from "./pots";

export const bootstrapResponseSchema = z.object({
  today: isoDateSchema,
  serverTime: timestampSchema,
  /** The 13 budget months the transactions cover, oldest first. */
  months: z.array(monthKeySchema),
  settings: settingsSchema,
  rules: z.array(monthStartRuleSchema),
  /** Balances as of `serverTime`; the phone adds its queued operations. */
  accounts: z.array(accountWithBalanceSchema),
  pots: z.array(potWithBalanceSchema),
  groups: z.array(groupSchema),
  lines: z.array(lineSchema),
  overrides: z.array(lineOverrideSchema),
  /** Those of `months`, soft-deleted ones included (undo). */
  transactions: z.array(transactionSchema),
  tags: z.array(tagSchema),
  pendingTransfers: z.array(pendingTransferSchema),
  carried: z.array(carriedEntrySchema),
  closes: z.array(monthCloseSchema),
  /** The last eight weeks' done check-ins (Phase 6). */
  checkIns: z.array(checkInSchema).default([]),
  /** Writes into the closed months among `months` (Phase 6). */
  closedMonthEdits: z.array(closedMonthEditSchema).default([]),
});
export type BootstrapResponse = z.infer<typeof bootstrapResponseSchema>;

export const SYNC_OP_KINDS = [
  "tx.upsert",
  "tx.delete",
  "tx.restore",
  "due.validate",
  "due.skip",
  "transfer.done",
  "checkIn.done",
  "settings.reminders",
] as const;
export const syncOpKindSchema = z.enum(SYNC_OP_KINDS);
export type SyncOpKind = z.infer<typeof syncOpKindSchema>;

const op = { opId: idSchema };

/** One queued operation: the same body as the matching route, plus its path id. */
export const syncOpSchema = z.discriminatedUnion("kind", [
  z.object({
    ...op,
    kind: z.literal("tx.upsert"),
    id: idSchema,
    body: transactionUpsertSchema,
  }),
  z.object({ ...op, kind: z.literal("tx.delete"), id: idSchema }),
  z.object({ ...op, kind: z.literal("tx.restore"), id: idSchema }),
  z.object({
    ...op,
    kind: z.literal("due.validate"),
    body: dueValidateRequestSchema,
  }),
  z.object({ ...op, kind: z.literal("due.skip"), body: dueSkipRequestSchema }),
  z.object({
    ...op,
    kind: z.literal("transfer.done"),
    id: idSchema,
    body: pendingTransferDoneSchema,
  }),
  z.object({
    ...op,
    kind: z.literal("checkIn.done"),
    body: checkInDoneRequestSchema,
  }),
  z.object({
    ...op,
    kind: z.literal("settings.reminders"),
    body: remindersSchema.partial(),
  }),
]);
export type SyncOp = z.infer<typeof syncOpSchema>;

/** The most operations one POST sync carries; the phone splits a longer queue. */
export const SYNC_BATCH_MAX = 100;

export const syncRequestSchema = z.object({
  ops: z.array(syncOpSchema).max(SYNC_BATCH_MAX),
});
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export const SYNC_RESULT_STATUSES = ["ok", "rejected"] as const;

export const syncResultSchema = z.object({
  opId: idSchema,
  status: z.enum(SYNC_RESULT_STATUSES),
  /** Rejected: what went wrong, for the phone to act on (`not_found`: the id isn't on the server). */
  code: errorCodeSchema.optional(),
  /** Rejected: why, in French, for the failed row (_Pas envoyée_). */
  reason: z.string().optional(),
});
export type SyncResult = z.infer<typeof syncResultSchema>;

export const syncResponseSchema = z.object({
  results: z.array(syncResultSchema),
});
export type SyncResponse = z.infer<typeof syncResponseSchema>;
