// Key envelopes and rotation (local-first design §6.1, §6.6): the data key
// wrapped by the recovery phrase, one envelope per epoch, and the two phases
// of a rotation. The server stores envelopes as opaque bytes.
import { z } from "zod";
import { timestampSchema } from "../domain/common";
import {
  blobSchema,
  epochSchema,
  keyProofSchema,
  keyVerifierSchema,
} from "./relay";

/** Only the recovery phrase wraps the data key on the server. */
export const KEY_ENVELOPE_KINDS = ["recovery"] as const;
export const keyEnvelopeKindSchema = z.enum(KEY_ENVELOPE_KINDS);
export type KeyEnvelopeKind = z.infer<typeof keyEnvelopeKindSchema>;

export const keyEnvelopeSchema = z.object({
  kind: keyEnvelopeKindSchema,
  epoch: epochSchema,
  blob: blobSchema,
  createdAt: timestampSchema,
});
export type KeyEnvelope = z.infer<typeof keyEnvelopeSchema>;

/** `GET keys/envelope`: the current epoch's recovery envelope, null before the phrase exists. */
export const keyEnvelopeResponseSchema = z.object({
  envelope: keyEnvelopeSchema.nullable(),
});
export type KeyEnvelopeResponse = z.infer<typeof keyEnvelopeResponseSchema>;

/**
 * `PUT keys/envelope`: stores (or replaces) the envelope of `kind` for
 * `epoch`, which must be the Pocket's current or pending epoch (else 409
 * `epoch_stale`). A new phrase only rewraps: same epoch, new blob.
 *
 * An epoch's envelope is replaced only by the device that wrote it, or
 * with `replaces`: the tag (`envelopeTag`) of the envelope stored now, as
 * the device read it. Else 409 `conflict`, the stored one kept: two first
 * runs at once never both write, and a new phrase never overwrites one
 * another device put up meanwhile. `replaces` with no envelope stored for
 * the epoch: 409 `conflict` too. Optional: a client that leaves it out
 * replaces only its own.
 */
export const keyEnvelopePutRequestSchema = z.object({
  kind: keyEnvelopeKindSchema,
  epoch: epochSchema,
  blob: blobSchema,
  replaces: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
  /** Of the key the envelope wraps (`epoch`'s). */
  proof: keyProofSchema.optional(),
});
export type KeyEnvelopePutRequest = z.infer<typeof keyEnvelopePutRequestSchema>;

/**
 * `POST keys/rotate` (§6.6). `begin` with `epoch` = current + 1: the server
 * then accepts records and envelopes under both epochs. `commit` with the
 * same epoch: it becomes the current one, and the old epoch's records and
 * envelopes are deleted. Any other epoch: 409 `epoch_stale`.
 *
 * `begin` proves the current key and names the next one by its verifier,
 * which also tells one rotation from another at the same epoch. Another
 * verifier at the same epoch replaces a rotation that didn't finish: its
 * envelope and records go. `commit` proves the next key, needs that key's
 * recovery envelope stored (else 409 `conflict`), and answers "done" again
 * only to the key that became current.
 */
export const KEY_ROTATE_PHASES = ["begin", "commit"] as const;
export const keyRotateRequestSchema = z.object({
  phase: z.enum(KEY_ROTATE_PHASES),
  epoch: epochSchema,
  /** `begin`: of the current key. `commit`: of the next one. */
  proof: keyProofSchema.optional(),
  /** `begin`: the next key's verifier (`keyVerifier` of its proof). */
  next: keyVerifierSchema.optional(),
});
export type KeyRotateRequest = z.infer<typeof keyRotateRequestSchema>;

/** The Pocket's epochs after the call. */
export const keyRotateResponseSchema = z.object({
  keyEpoch: epochSchema,
  pendingKeyEpoch: epochSchema.nullable(),
});
export type KeyRotateResponse = z.infer<typeof keyRotateResponseSchema>;

/**
 * `POST devices/key`: this device says it holds the key of `epoch`. A device
 * can be named the data home only once it has (`POST pocket/sync-mode`).
 * `restart`: its copy froze when sync went off (`stoppedAt`), it deleted
 * that copy and starts a new one: the mark goes. Only this clears it, never
 * a pull. In a Pocket whose key isn't confirmed yet (one from before
 * proofs) the claim waits for the operator (`scripts/confirm-key.ts`).
 */
export const deviceKeyRequestSchema = z.object({
  epoch: epochSchema,
  proof: keyProofSchema,
  restart: z.literal(true).optional(),
});
export type DeviceKeyRequest = z.infer<typeof deviceKeyRequestSchema>;
/**
 * `confirmed`: the Pocket has its key on record. `allUpdated`: every device
 * not removed has shown a key; one that hasn't runs an older app, or hasn't
 * been seen since. Unreadable rows are repaired only when both are true.
 */
export const deviceKeyResponseSchema = z.object({
  confirmed: z.boolean(),
  allUpdated: z.boolean(),
});
export type DeviceKeyResponse = z.infer<typeof deviceKeyResponseSchema>;
