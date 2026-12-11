// Pairing by QR code (local-first design §6.4): the new device opens a
// pairing, the approving device puts the wrapped key in it, the new device
// polls it once. 5 minutes, read once, then deleted. The optical secret `S`
// and the new device's public key travel in the QR code only, never here.
import { z } from "zod";
import { timestampSchema } from "../domain/common";
import { idSchema } from "../domain/primitives";
import { blobSchema } from "./relay";

/** A pairing lives 5 minutes (_Valable 5 minutes_). */
export const PAIRING_TTL_MS = 5 * 60 * 1000;

/** `POST pairings` (no body): the id the QR code carries. */
export const pairingCreatedSchema = z.object({
  id: idSchema,
  expiresAt: timestampSchema,
});
export type PairingCreated = z.infer<typeof pairingCreatedSchema>;

/**
 * `PUT pairings/[id]`: the approving device's handover, sealed for the new
 * device (its ephemeral public key and the sealed data key, epoch and roster,
 * laid out by `crypto/`). Once only: a second approval is a 409 `conflict`.
 */
export const pairingApproveRequestSchema = z.object({ payload: blobSchema });
export type PairingApproveRequest = z.infer<typeof pairingApproveRequestSchema>;

/**
 * `GET pairings/[id]`: `waiting` until approved; `approved` hands the payload
 * over once and deletes the pairing. Expired or already read: 404.
 */
export const pairingPollResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("waiting"), expiresAt: timestampSchema }),
  z.object({ status: z.literal("approved"), payload: blobSchema }),
]);
export type PairingPollResponse = z.infer<typeof pairingPollResponseSchema>;
