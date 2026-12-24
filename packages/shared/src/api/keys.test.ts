// Key envelopes, rotation, pairing and the legacy export (local-first design
// §6.4, §6.6, §11).
import { describe, expect, it } from "vitest";
import { exportJsonSchema } from "./export";
import {
  deviceKeyResponseSchema,
  keyEnvelopePutRequestSchema,
  keyEnvelopeResponseSchema,
  keyRotateRequestSchema,
  keyRotateResponseSchema,
} from "./keys";
import { legacyExportResponseSchema } from "./legacy";
import {
  PAIRING_TTL_MS,
  pairingApproveRequestSchema,
  pairingCreatedSchema,
  pairingPollResponseSchema,
} from "./pairing";

const ID = "01938a6e-7c1a-7d3e-9f00-1234567890ab";
const BLOB = "c2VhbGVkLWVudmVsb3Bl";

describe("key envelopes", () => {
  const envelope = {
    kind: "recovery",
    epoch: 1,
    blob: BLOB,
    createdAt: "2026-12-12T10:00:00.000Z",
  };

  it("GET answers the envelope, or null before the phrase exists", () => {
    expect(keyEnvelopeResponseSchema.parse({ envelope })).toEqual({ envelope });
    expect(keyEnvelopeResponseSchema.parse({ envelope: null })).toEqual({
      envelope: null,
    });
    expect(
      keyEnvelopeResponseSchema.safeParse({
        envelope: { ...envelope, kind: "passkey" },
      }).success,
    ).toBe(false);
  });

  it("PUT: kind recovery, an epoch ≥ 1 and a blob", () => {
    const put = { kind: "recovery", epoch: 2, blob: BLOB };
    expect(keyEnvelopePutRequestSchema.parse(put)).toEqual(put);
    expect(
      keyEnvelopePutRequestSchema.safeParse({ ...put, epoch: 0 }).success,
    ).toBe(false);
    expect(
      keyEnvelopePutRequestSchema.safeParse({
        ...put,
        blob: "pas/du+base64url=",
      }).success,
    ).toBe(false);
    // `replaces`: the current envelope's tag (envelopeTag), optional.
    const replacing = { ...put, replaces: "A".repeat(43) };
    expect(keyEnvelopePutRequestSchema.parse(replacing)).toEqual(replacing);
    expect(
      keyEnvelopePutRequestSchema.safeParse({ ...put, replaces: "court" })
        .success,
    ).toBe(false);
  });

  it("rotate: begin or commit an epoch; the answer gives both epochs", () => {
    expect(keyRotateRequestSchema.parse({ phase: "begin", epoch: 2 })).toEqual({
      phase: "begin",
      epoch: 2,
    });
    expect(
      keyRotateRequestSchema.safeParse({ phase: "abort", epoch: 2 }).success,
    ).toBe(false);
    expect(keyRotateRequestSchema.safeParse({ phase: "commit" }).success).toBe(
      false,
    );
    expect(
      keyRotateResponseSchema.parse({ keyEpoch: 1, pendingKeyEpoch: 2 }),
    ).toEqual({ keyEpoch: 1, pendingKeyEpoch: 2 });
    expect(keyRotateResponseSchema.safeParse({ keyEpoch: 2 }).success).toBe(
      false,
    );
  });
});

describe("pairing", () => {
  it("lives 5 minutes", () => {
    expect(PAIRING_TTL_MS).toBe(300_000);
  });

  it("created: an id and its end", () => {
    const created = { id: ID, expiresAt: "2026-12-12T10:05:00.000Z" };
    expect(pairingCreatedSchema.parse(created)).toEqual(created);
    expect(pairingCreatedSchema.safeParse({ id: ID }).success).toBe(false);
  });

  it("approve: one opaque payload", () => {
    expect(pairingApproveRequestSchema.parse({ payload: BLOB })).toEqual({
      payload: BLOB,
    });
    expect(pairingApproveRequestSchema.safeParse({ payload: "" }).success).toBe(
      false,
    );
  });

  it("poll: waiting with its end, or approved with the payload", () => {
    const waiting = {
      status: "waiting",
      expiresAt: "2026-12-12T10:05:00.000Z",
    };
    expect(pairingPollResponseSchema.parse(waiting)).toEqual(waiting);
    const approved = { status: "approved", payload: BLOB };
    expect(pairingPollResponseSchema.parse(approved)).toEqual(approved);
    expect(
      pairingPollResponseSchema.safeParse({ status: "approved" }).success,
    ).toBe(false);
    expect(
      pairingPollResponseSchema.safeParse({ status: "expired" }).success,
    ).toBe(false);
  });
});

describe("devices/key", () => {
  it("answers both facts, each required", () => {
    const answer = { confirmed: true, allUpdated: false };
    expect(deviceKeyResponseSchema.parse(answer)).toEqual(answer);
    expect(deviceKeyResponseSchema.safeParse({ confirmed: true }).success).toBe(
      false,
    );
  });
});

describe("legacy export", () => {
  it("is Phase 6's export, unchanged", () => {
    expect(legacyExportResponseSchema).toBe(exportJsonSchema);
  });
});
