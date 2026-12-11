// Key envelopes and rotation (local-first design §6.1, §6.6): the data key
// wrapped by the recovery phrase, one envelope per epoch, and the two phases
// of a rotation. The server stores envelopes as opaque bytes.
import { z } from "zod";
import { timestampSchema } from "../domain/common";
import { blobSchema, epochSchema } from "./relay";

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
 */
export const keyEnvelopePutRequestSchema = z.object({
  kind: keyEnvelopeKindSchema,
  epoch: epochSchema,
  blob: blobSchema,
});
export type KeyEnvelopePutRequest = z.infer<typeof keyEnvelopePutRequestSchema>;

/**
 * `POST keys/rotate` (§6.6). `begin` with `epoch` = current + 1: the server
 * then accepts records and envelopes under both epochs. `commit` with the
 * same epoch: it becomes the current one, and the old epoch's records and
 * envelopes are deleted. Any other epoch: 409 `epoch_stale`.
 */
export const KEY_ROTATE_PHASES = ["begin", "commit"] as const;
export const keyRotateRequestSchema = z.object({
  phase: z.enum(KEY_ROTATE_PHASES),
  epoch: epochSchema,
});
export type KeyRotateRequest = z.infer<typeof keyRotateRequestSchema>;

/** The Pocket's epochs after the call. */
export const keyRotateResponseSchema = z.object({
  keyEpoch: epochSchema,
  pendingKeyEpoch: epochSchema.nullable(),
});
export type KeyRotateResponse = z.infer<typeof keyRotateResponseSchema>;
