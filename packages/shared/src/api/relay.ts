// The encrypted relay (local-first design §5.4, §7.2): GET and POST
// sync/changes. The server keeps one sealed row per slot, the newest by HLC,
// and never parses a blob. Bytes travel as base64url strings without padding
// (RFC 4648 §5); the record and crypto types themselves live in `local/` and
// `crypto/`, this file only says what crosses the wire.
import { z } from "zod";
// Installs the French default message (only a broken client fails these).
import "../domain/messages";
import { REQUEST_BODY_MAX_BYTES } from "./errors";
import { queryIntSchema } from "./query";

const BASE64URL = /^[A-Za-z0-9_-]*$/;

/** How many base64url characters (no padding) `bytes` bytes take. */
export const base64urlLength = (bytes: number): number =>
  Math.ceil((bytes * 4) / 3);

/** How many bytes a well-formed base64url string (no padding) holds. */
export const base64urlBytes = (text: string): number =>
  Math.floor((text.length * 3) / 4);

/**
 * Bytes as base64url without padding. `bytes` pins an exact length (a slot,
 * a public key); otherwise any non-empty value. Size limits that answer 413
 * (`too_large`) are the route's to check, not the schema's: a schema failure
 * would be a 400.
 */
export function base64urlSchema(options: { bytes?: number } = {}) {
  return z
    .string()
    .min(1)
    .regex(BASE64URL)
    .refine((s) => s.length % 4 !== 1)
    .refine(
      (s) =>
        options.bytes === undefined ||
        s.length === base64urlLength(options.bytes),
    );
}

/** A record's slot: `HMAC-SHA-256(slotKey, kind ‖ ":" ‖ id)[0..16]`, 16 bytes. */
export const SLOT_BYTES = 16;
export const slotSchema = base64urlSchema({ bytes: SLOT_BYTES });

/** An X25519 public key, 32 bytes. */
export const X25519_PUBLIC_KEY_BYTES = 32;
export const publicKeySchema = base64urlSchema({
  bytes: X25519_PUBLIC_KEY_BYTES,
});

/** A sealed value (`nonce ‖ ciphertext ‖ tag`): opaque to the server. */
export const blobSchema = base64urlSchema();

/**
 * Shows the caller holds a data key without telling the server the key
 * (`PocketKeys.proof`). Optional on the wire: a Pocket from before proofs
 * has none on record until its key is confirmed, and an older client sends
 * none. The server decides (403 `key_refused`, 409 `key_unconfirmed`).
 */
export const keyProofSchema = base64urlSchema({ bytes: 32 });
/** SHA-256 of a proof, base64url: what the server keeps. */
export const keyVerifierSchema = base64urlSchema({ bytes: 32 });

/** The data key's epoch: 1 for a new Pocket, +1 at each rotation. */
export const epochSchema = z.int().min(1).max(2_147_483_647);

/**
 * `${millis13}-${counter4}-${deviceId}` (local/types.ts `Hlc`): compares as
 * a string. The server reads only its first 13 digits (the clock-skew check)
 * and compares whole strings (the newest wins).
 */
export const HLC_PATTERN =
  /^\d{13}-[0-9A-Za-z]{4}-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
export const hlcWireSchema = z.string().regex(HLC_PATTERN);

/** The wall-clock milliseconds of a well-formed HLC. */
export const hlcMillis = (hlc: string): number => Number(hlc.slice(0, 13));

/** The relay's limits (design §5.4): past any of them, 413 `too_large`. */
export const BLOB_MAX_BYTES = 64 * 1024;
export const PUSH_MAX_RECORDS = 500;
export const PUSH_MAX_BYTES = REQUEST_BODY_MAX_BYTES;
/** An HLC more than this ahead of the server's clock: 409 `clock_skew`. */
export const CLOCK_SKEW_MAX_MS = 5 * 60 * 1000;

/** One sealed record on the wire (the store's `SealedRow`, bytes as base64url). */
export const sealedRecordWireSchema = z.object({
  slot: slotSchema,
  epoch: epochSchema,
  hlc: hlcWireSchema,
  blob: blobSchema,
});
export type SealedRecordWire = z.infer<typeof sealedRecordWireSchema>;

/** A clock sent up: its counter is hexadecimal, as every client writes it. Pulls also read what is stored already. */
export const hlcPushSchema = hlcWireSchema.regex(/^\d{13}-[0-9a-fA-F]{4}-/);
const sealedRecordPushSchema = sealedRecordWireSchema.extend({
  hlc: hlcPushSchema,
});

/** The relay's cursor: the Pocket's `last_seq` when a page was read. */
export const seqSchema = z.int().min(0);

const receiptSchema = z.union([z.literal("initial"), z.uuid()]).optional();

/** `GET sync/changes?after=<seq>`: the rows changed after that cursor. */
export const syncPullQuerySchema = z.object({
  after: queryIntSchema.pipe(seqSchema),
  // Opt in. A client upgrading with a non-zero cursor needs one full replay.
  receipt: receiptSchema,
});
export type SyncPullQuery = z.input<typeof syncPullQuerySchema>;

/**
 * One page; `more` until the cursor reaches the Pocket's newest `seq`.
 * `head`: that newest `seq` as the page was read, so a long pull can show
 * how far it is (the first sync's bar); optional, an older relay leaves it
 * out and the client shows no figure.
 */
export const syncPullResponseSchema = z.object({
  records: z.array(sealedRecordWireSchema),
  seq: seqSchema,
  more: z.boolean(),
  head: seqSchema.optional(),
  receipt: z.uuid().optional(),
  replay: z.literal(true).optional(),
});
export type SyncPullResponse = z.infer<typeof syncPullResponseSchema>;

/** Recovery only. Old relays reject the empty records array and cannot
 * accidentally publish a fragment as a complete sealed row. */
export const PART_BYTES = 512 * 1024;
export const MAX_PARTS = 128;
const uploadPartSchema = sealedRecordPushSchema.extend({
  digest: base64urlSchema({ bytes: 32 }),
  index: z
    .int()
    .min(0)
    .max(MAX_PARTS - 1),
  count: z.int().min(1).max(MAX_PARTS),
});
export type UploadPart = z.infer<typeof uploadPartSchema>;
export const syncPushRequestSchema = z
  .object({
    records: z.array(sealedRecordPushSchema),
    part: uploadPartSchema.optional(),
    receipt: receiptSchema,
    /** Of the key that sealed these rows: one push, one epoch. */
    proof: keyProofSchema.optional(),
  })
  .refine(({ records, part }) =>
    part ? !records.length && part.index < part.count : records.length > 0,
  );
export type SyncPushRequest = z.infer<typeof syncPushRequestSchema>;

/**
 * The Pocket's `seq` after the push, and the pushed slots the server kept
 * its own newer row for (`hlc` is the stored one): the client pulls them.
 */
export const syncPushResponseSchema = z.object({
  seq: seqSchema,
  /** Only a final, verified upload returns its digest. */
  receipt: z.uuid().optional(),
  staged: z.int().min(0).optional(),
  verified: z.string().optional(),
  superseded: z.array(z.object({ slot: slotSchema, hlc: hlcWireSchema })),
});
export type SyncPushResponse = z.infer<typeof syncPushResponseSchema>;

/** 409 `clock_skew`: the error body carries the server's time. */
export const clockSkewErrorBodySchema = z.object({
  error: z.object({
    code: z.literal("clock_skew"),
    message: z.string(),
    serverTime: z.iso.datetime({ offset: true }),
  }),
});
export type ClockSkewErrorBody = z.infer<typeof clockSkewErrorBodySchema>;
