// The relay's wire shapes (local-first design §5.4, §7.2).
import { describe, expect, it } from "vitest";
import {
  BLOB_MAX_BYTES,
  base64urlBytes,
  base64urlLength,
  CLOCK_SKEW_MAX_MS,
  clockSkewErrorBodySchema,
  hlcMillis,
  hlcWireSchema,
  PUSH_MAX_BYTES,
  PUSH_MAX_RECORDS,
  publicKeySchema,
  sealedRecordWireSchema,
  slotSchema,
  syncPullQuerySchema,
  syncPullResponseSchema,
  syncPushRequestSchema,
  syncPushResponseSchema,
} from "./relay";

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** RFC 4648 base64url, no padding (the package has no Buffer). */
function b64u(bytes: number[], alphabet = ALPHABET): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a = 0, b = 0, c = 0] = bytes.slice(i, i + 3);
    const n = (a << 16) | (b << 8) | c;
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 4) / 3));
    for (let k = 0; k < chars; k++) out += alphabet[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}
/** Standard base64 with padding: what the relay refuses. */
const b64 = (bytes: number[]) => {
  const s = b64u(
    bytes,
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
  );
  return s.padEnd(Math.ceil(s.length / 4) * 4, "=");
};
const SLOT = b64u(Array.from({ length: 16 }, (_, i) => i * 13));
const KEY = b64u(Array.from({ length: 32 }, (_, i) => 255 - i));
const DEVICE = "01938a6e-7c1a-7d3e-9f00-1234567890ab";
const HLC = `1797000000000-0001-${DEVICE}`;
const record = { slot: SLOT, epoch: 1, hlc: HLC, blob: b64u([1, 2, 3, 4, 5]) };

describe("bytes as base64url", () => {
  it("a slot is exactly 16 bytes, a public key exactly 32", () => {
    expect(SLOT).toHaveLength(22);
    expect(slotSchema.safeParse(SLOT).success).toBe(true);
    expect(slotSchema.safeParse(b64u(new Array(15).fill(1))).success).toBe(
      false,
    );
    expect(slotSchema.safeParse(b64u(new Array(17).fill(1))).success).toBe(
      false,
    );
    expect(publicKeySchema.safeParse(KEY).success).toBe(true);
    expect(publicKeySchema.safeParse(SLOT).success).toBe(false);
  });

  it("refuses padding, the standard alphabet and impossible lengths", () => {
    const padded = b64(new Array(16).fill(250));
    expect(padded).toMatch(/[+/=]/);
    expect(slotSchema.safeParse(padded).success).toBe(false);
    expect(slotSchema.safeParse(`${SLOT.slice(0, 21)}+`).success).toBe(false);
    expect(
      sealedRecordWireSchema.safeParse({ ...record, blob: "A" }).success,
    ).toBe(false);
    expect(
      sealedRecordWireSchema.safeParse({ ...record, blob: "" }).success,
    ).toBe(false);
  });

  it("counts bytes and characters both ways", () => {
    expect(base64urlLength(16)).toBe(22);
    expect(base64urlLength(32)).toBe(43);
    expect(base64urlBytes(SLOT)).toBe(16);
    expect(base64urlBytes(b64u(new Array(BLOB_MAX_BYTES).fill(7)))).toBe(
      BLOB_MAX_BYTES,
    );
  });
});

describe("the HLC on the wire", () => {
  it("is millis13-counter4-deviceId, and its millis read back", () => {
    expect(hlcWireSchema.safeParse(HLC).success).toBe(true);
    expect(hlcMillis(HLC)).toBe(1797000000000);
    for (const bad of [
      `179700000000-0001-${DEVICE}`,
      `1797000000000-001-${DEVICE}`,
      `1797000000000-0001-not-a-device`,
      `1797000000000-0001-${DEVICE}x`,
    ]) {
      expect(hlcWireSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("sync/changes", () => {
  it("a push takes a hexadecimal counter only; what is stored is still read", () => {
    const odd = { ...record, hlc: `1797000000000-zzzz-${DEVICE}` };
    expect(syncPushRequestSchema.safeParse({ records: [record] }).success).toBe(
      true,
    );
    expect(syncPushRequestSchema.safeParse({ records: [odd] }).success).toBe(
      false,
    );
    const part = { digest: b64u(new Array(32).fill(1)), index: 0, count: 1 };
    const inPart = (r: typeof record) =>
      syncPushRequestSchema.safeParse({ records: [], part: { ...r, ...part } })
        .success;
    expect(inPart(record)).toBe(true);
    expect(inPart(odd)).toBe(false);
    expect(
      syncPullResponseSchema.safeParse({ records: [odd], seq: 1, more: false })
        .success,
    ).toBe(true);
  });

  it("a record is slot, epoch ≥ 1, hlc and blob", () => {
    expect(sealedRecordWireSchema.parse(record)).toEqual(record);
    expect(
      sealedRecordWireSchema.safeParse({ ...record, epoch: 0 }).success,
    ).toBe(false);
    expect(
      sealedRecordWireSchema.safeParse({ ...record, epoch: 1.5 }).success,
    ).toBe(false);
  });

  it("pull: `after` from the query string or typed; never negative", () => {
    expect(syncPullQuerySchema.parse({ after: "42" })).toEqual({ after: 42 });
    expect(syncPullQuerySchema.parse({ after: 0 })).toEqual({ after: 0 });
    expect(syncPullQuerySchema.safeParse({ after: "-1" }).success).toBe(false);
    expect(syncPullQuerySchema.safeParse({}).success).toBe(false);
    const page = { records: [record], seq: 42, more: false };
    expect(syncPullResponseSchema.parse(page)).toEqual(page);
    // `head`: the Pocket's newest seq, for the first sync's progress; an
    // older relay leaves it out.
    const withHead = { records: [record], seq: 42, more: true, head: 90 };
    expect(syncPullResponseSchema.parse(withHead)).toEqual(withHead);
    expect(
      syncPullResponseSchema.safeParse({ ...withHead, head: -1 }).success,
    ).toBe(false);
    expect(
      syncPullResponseSchema.safeParse({ records: [record], seq: 42 }).success,
    ).toBe(false);
  });

  it("push: at least one record; the answer lists what was superseded", () => {
    expect(syncPushRequestSchema.safeParse({ records: [record] }).success).toBe(
      true,
    );
    expect(syncPushRequestSchema.safeParse({ records: [] }).success).toBe(
      false,
    );
    const answer = { seq: 43, superseded: [{ slot: SLOT, hlc: HLC }] };
    expect(syncPushResponseSchema.parse(answer)).toEqual(answer);
    expect(
      syncPushResponseSchema.safeParse({
        seq: 43,
        superseded: [{ slot: SLOT }],
      }).success,
    ).toBe(false);
  });

  it("the limits are design §5.4's", () => {
    expect(BLOB_MAX_BYTES).toBe(65_536);
    expect(PUSH_MAX_RECORDS).toBe(500);
    expect(PUSH_MAX_BYTES).toBe(1_048_576);
    expect(CLOCK_SKEW_MAX_MS).toBe(300_000);
  });

  it("a clock_skew error carries the server's time", () => {
    const body = {
      error: {
        code: "clock_skew",
        message: "La requête est invalide.",
        serverTime: "2026-12-12T10:00:00.000Z",
      },
    };
    expect(clockSkewErrorBodySchema.parse(body)).toEqual(body);
    expect(
      clockSkewErrorBodySchema.safeParse({
        error: { code: "clock_skew", message: "x" },
      }).success,
    ).toBe(false);
  });
});
