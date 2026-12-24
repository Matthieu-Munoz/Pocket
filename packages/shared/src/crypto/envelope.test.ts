import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import {
  bytesToBase64url,
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8Encode,
} from "./bytes";
import {
  deriveKeys,
  keyProofOf,
  openRecord,
  padPlaintext,
  recordAad,
  sealRecord,
  slotOf,
  unpadPlaintext,
} from "./envelope";
import { fixedRandom, flip, node as p } from "./test-helpers";
import { CryptoError, type SealContext } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

const record = JSON.parse(V.record.plaintextJson);
const ctx: SealContext = {
  pocketId: V.pocketId as Id,
  slot: hexToBytes(V.record.slot),
  hlc: V.record.hlc,
};
const keys = () => deriveKeys(p, hexToBytes(V.dataKey), V.epoch);

/** The CryptoError reason a promise rejects with, or null when it resolves. */
async function reason(promise: Promise<unknown>): Promise<string | null> {
  return promise.then(
    () => null,
    (e: unknown) => {
      expect(e).toBeInstanceOf(CryptoError);
      return (e as CryptoError).reason;
    },
  );
}

describe("sealed records, keys and slots", () => {
  it("deriveKeys gives the vectors' record and slot keys", async () => {
    const k = await keys();
    expect(k.epoch).toBe(1);
    // The handles are opaque: the record key opens the vector blob, the slot
    // key gives the vector slot.
    const blob = hexToBytes(V.record.blob);
    const plain = await p.aesGcmOpen(
      k.record,
      blob.slice(0, 12),
      utf8Encode(V.record.aad),
      blob.slice(12),
    );
    expect(plain).toHaveLength(V.record.paddedLength);
    const mac = await p.hmacSha256(
      k.slot,
      utf8Encode(`transaction:${V.record.id}`),
    );
    expect(bytesToHex(mac.slice(0, 16))).toBe(V.record.slot);
  });

  it("slotOf(transaction, vector id) = 5ee2157798927bb43923179a31ce241b", async () => {
    const k = await keys();
    const slot = await slotOf(p, k, "transaction", V.record.id as Id);
    expect(bytesToHex(slot)).toBe("5ee2157798927bb43923179a31ce241b");
    expect(bytesToHex(await slotOf(p, k, "pot", V.record.id as Id))).not.toBe(
      V.record.slot,
    );
  });

  it("the record's AAD is the vectors'", () => {
    expect(new TextDecoder().decode(recordAad(ctx, V.epoch))).toBe(
      V.record.aad,
    );
  });

  it("sealRecord with the vector nonce gives the vector blob; openRecord round trip", async () => {
    const k = await keys();
    const blob = await sealRecord(
      fixedRandom(p, V.record.nonce),
      k,
      ctx,
      record,
    );
    expect(bytesToHex(blob)).toBe(V.record.blob);
    expect(await openRecord(p, k, ctx, blob)).toEqual(record);
    // A fresh random nonce each time.
    const a = await sealRecord(p, k, ctx, record);
    const b = await sealRecord(p, k, ctx, record);
    expect(bytesToHex(a.slice(0, 12))).not.toBe(bytesToHex(b.slice(0, 12)));
    expect(await openRecord(p, k, ctx, a)).toEqual(record);
  });

  it("a changed byte in the ciphertext, tag, nonce or any AAD part throws tampered", async () => {
    const k = await keys();
    const blob = hexToBytes(V.record.blob);
    expect(await reason(openRecord(p, k, ctx, flip(blob, 3)))).toBe("tampered"); // nonce
    expect(await reason(openRecord(p, k, ctx, flip(blob, 40)))).toBe(
      "tampered",
    ); // ciphertext
    expect(
      await reason(openRecord(p, k, ctx, flip(blob, blob.length - 2))),
    ).toBe("tampered"); // tag
    const otherPocket = "0193a5b2-7c00-7000-8000-000000000002" as Id;
    expect(
      await reason(openRecord(p, k, { ...ctx, pocketId: otherPocket }, blob)),
    ).toBe("tampered");
    expect(
      await reason(
        openRecord(p, k, { ...ctx, slot: flip(ctx.slot, 15) }, blob),
      ),
    ).toBe("tampered");
    expect(await reason(openRecord(p, { ...k, epoch: 2 }, ctx, blob))).toBe(
      "tampered",
    );
    const older = V.record.hlc.replace("-0001-", "-0000-");
    expect(await reason(openRecord(p, k, { ...ctx, hlc: older }, blob))).toBe(
      "tampered",
    );
    const otherKeys = await deriveKeys(p, flip(hexToBytes(V.dataKey), 0), 1);
    expect(await reason(openRecord(p, otherKeys, ctx, blob))).toBe("tampered");
  });

  it("a blob too short to hold a record is a format error", async () => {
    const k = await keys();
    const blob = hexToBytes(V.record.blob);
    expect(
      await reason(openRecord(p, k, ctx, blob.slice(0, 12 + 16 + 63))),
    ).toBe("format");
    expect(await reason(openRecord(p, k, ctx, new Uint8Array(0)))).toBe(
      "format",
    );
  });

  it("padding: a 4-byte big-endian length, zeros to a multiple of 64 (the vectors' cases)", () => {
    expect(V.padding.map((c) => c.length)).toEqual([
      0, 1, 59, 60, 61, 124, 125,
    ]);
    for (const { length, padded } of V.padding) {
      const plain = new Uint8Array(length).fill(0x41);
      const out = padPlaintext(plain);
      expect(out).toHaveLength(padded);
      expect(new DataView(out.buffer).getUint32(0)).toBe(length);
      expect(unpadPlaintext(out)).toEqual(plain);
    }
    expect(
      [0, 1, 60, 61, 124, 125].map(
        (n) => padPlaintext(new Uint8Array(n)).length,
      ),
    ).toEqual([64, 64, 64, 128, 128, 192]);
  });

  it("a changed pad byte or length prefix, sealed with the right key, throws format", async () => {
    const k = await keys();
    const padded = padPlaintext(utf8Encode(V.record.plaintextJson));
    const sealWith = async (plain: Uint8Array) => {
      const nonce = p.randomBytes(12);
      const sealed = await p.aesGcmSeal(
        k.record,
        nonce,
        recordAad(ctx, 1),
        plain,
      );
      return concatBytes(nonce, sealed);
    };
    const badPad = padded.slice();
    badPad[padded.length - 1] = 1;
    expect(await reason(openRecord(p, k, ctx, await sealWith(badPad)))).toBe(
      "format",
    );
    const longer = padded.slice();
    new DataView(longer.buffer).setUint32(0, padded.length);
    expect(await reason(openRecord(p, k, ctx, await sealWith(longer)))).toBe(
      "format",
    );
    const shorter = padded.slice();
    new DataView(shorter.buffer).setUint32(0, 3);
    expect(await reason(openRecord(p, k, ctx, await sealWith(shorter)))).toBe(
      "format",
    );
    // Padded beyond the next multiple of 64.
    const extra = new Uint8Array(padded.length + 64);
    extra.set(padded);
    expect(await reason(openRecord(p, k, ctx, await sealWith(extra)))).toBe(
      "format",
    );
    // Not JSON; not UTF-8.
    const notJson = padPlaintext(utf8Encode("{nope"));
    expect(await reason(openRecord(p, k, ctx, await sealWith(notJson)))).toBe(
      "format",
    );
    const notUtf8 = padPlaintext(Uint8Array.of(0xff));
    expect(await reason(openRecord(p, k, ctx, await sealWith(notUtf8)))).toBe(
      "format",
    );
  });

  it("deriveKeys refuses a data key that isn't 32 bytes, or a bad epoch", async () => {
    expect(await reason(deriveKeys(p, new Uint8Array(16), 1))).toBe("format");
    expect(await reason(deriveKeys(p, hexToBytes(V.dataKey), 0))).toBe(
      "format",
    );
    expect(await reason(deriveKeys(p, hexToBytes(V.dataKey), 1.5))).toBe(
      "format",
    );
  });
});

describe("keyProofOf (what the relay checks a writer by)", () => {
  it("is 32 bytes of the data key's own HKDF label: the same for one key at any epoch, another for another key, and none of the other keys", async () => {
    const key = new Uint8Array(32).fill(7);
    const proof = await keyProofOf(p, key);
    expect(proof).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await deriveKeys(p, key, 1)).proof).toBe(proof);
    expect((await deriveKeys(p, key, 9)).proof).toBe(proof);
    expect(await keyProofOf(p, new Uint8Array(32).fill(8))).not.toBe(proof);
    for (const info of ["pocket/record/v1", "pocket/slot/v1"]) {
      const other = await p.hkdfSha256(key, info, 32);
      expect(bytesToBase64url(other)).not.toBe(proof);
    }
  });
});
