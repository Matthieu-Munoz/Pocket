// GET export.json and GET export.zip (roadmap §2.4). The zip (CSV files,
// French spreadsheet format) is binary: the client returns the raw response.
import { z } from "zod";
import { accountSchema } from "../domain/accounts";
import { timestampSchema } from "../domain/common";
import { groupSchema } from "../domain/groups";
import {
  checkInSchema,
  closedMonthEditSchema,
  unplannedKeptSchema,
} from "../domain/habits";
import { lineOverrideSchema, lineSchema } from "../domain/lines";
import { carriedEntrySchema, monthCloseSchema } from "../domain/months";
import { potSchema } from "../domain/pots";
import { monthStartRuleSchema, settingsSchema } from "../domain/settings";
import { tagSchema, transactionSchema } from "../domain/transactions";
import { pendingTransferSchema } from "../domain/transfers";

/** Everything, amounts in cents, dates ISO, ids kept. */
export const exportJsonSchema = z.object({
  version: z.literal(1),
  exportedAt: timestampSchema,
  settings: settingsSchema,
  rules: z.array(monthStartRuleSchema),
  accounts: z.array(accountSchema),
  pots: z.array(potSchema),
  groups: z.array(groupSchema),
  lines: z.array(lineSchema),
  overrides: z.array(lineOverrideSchema),
  transactions: z.array(transactionSchema),
  tags: z.array(tagSchema),
  pendingTransfers: z.array(pendingTransferSchema),
  carried: z.array(carriedEntrySchema),
  closes: z.array(monthCloseSchema),
  /** Phase 6: done check-ins and the writes into closed months. */
  checkIns: z.array(checkInSchema),
  closedMonthEdits: z.array(closedMonthEditSchema),
  /** D14: the purchases left out of the plan on purpose (JSON only). */
  unplannedKept: z.array(unplannedKeptSchema).default([]),
});
export type ExportJson = z.infer<typeof exportJsonSchema>;
