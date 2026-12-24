// Month close (roadmap §2.4; engine close.ts; docs/design/screens/month-close.md).
import { z } from "zod";
import { centsSchema } from "../domain/common";
import {
  carriedEntrySchema,
  leftoverChoiceSchema,
  monthCloseSchema,
  monthSnapshotSchema,
} from "../domain/months";
import { idSchema, monthKeySchema } from "../domain/primitives";
import { pendingTransferSchema } from "../domain/transfers";
import { dueItemSchema } from "./months";

/** How a due item is counted at close; one left unresolved counts as skipped. */
export const DUE_RESOLUTIONS = ["validated", "skipped"] as const;
export const dueResolutionSchema = z.object({
  lineId: idSchema,
  resolution: z.enum(DUE_RESOLUTIONS),
  /** Validated: the real amount. */
  amount: centsSchema.nullable(),
});
export type DueResolution = z.infer<typeof dueResolutionSchema>;

/**
 * GET months/:month/close: the snapshot the close would store, plus the due
 * items still to resolve (step 1) and the month to close first, if any.
 */
export const closePreviewSchema = monthSnapshotSchema.extend({
  unresolved: z.array(dueItemSchema),
  /**
   * Lines with no date (`isUndated`) whose purchase wasn't made: asked about
   * in step 1; the close skips the ones left (_Pas ce mois-ci_). Absent: none.
   */
  undone: z
    .array(z.object({ lineId: idSchema, planned: centsSchema }))
    .optional(),
  /** _Clôture d’abord [mois]._ Filled by the server; the engine returns null. */
  closeFirst: monthKeySchema.nullable(),
  /**
   * A month closed before and reopened: its leftover transfer already done
   * (_Déjà mis dans la poche [poche] : [montant]_), subtracted before the choice.
   */
  alreadySent: z
    .object({ potId: idSchema, amount: centsSchema })
    .nullable()
    .default(null),
  /** Net change since the stored close (_Modifié après clôture_); 0 if never closed. */
  lateChange: centsSchema.default(0),
});
export type ClosePreview = z.infer<typeof closePreviewSchema>;

/** POST months/:month/close. Null only when the leftover is 0. */
export const closeRequestSchema = z.object({
  leftoverChoice: leftoverChoiceSchema.nullable(),
});
export type CloseRequest = z.infer<typeof closeRequestSchema>;

export const closeResponseSchema = z.object({
  close: monthCloseSchema,
  /** leftoverToPot or coverFromPot when a pot was chosen. */
  pendingTransfer: pendingTransferSchema.nullable(),
  /** Into the next month: rollover carries, and the leftover when kept. */
  carried: z.array(carriedEntrySchema),
});
export type CloseResponse = z.infer<typeof closeResponseSchema>;

export const reopenResponseSchema = z.object({ close: monthCloseSchema });
export type ReopenResponse = z.infer<typeof reopenResponseSchema>;
