import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes } from "./bytes";
import { recoveryKeyOf, unwrapDataKey, wrapDataKey } from "./keys";
import { phraseEntropy } from "./phrase";
import { fixedRandom, flip, node as p } from "./test-helpers";
import { CryptoError } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

async function reason(promise: Promise<unknown>): Promise<string | null> {
  return promise.then(
    () => null,
    (e: unknown) => {
      expect(e).toBeInstanceOf(CryptoError);
      return (e as CryptoError).reason;
    },
  );
}

describe("the recovery envelope", () => {
  it("recoveryKeyOf(the vectors' entropy) = the vectors' recovery key", async () => {
    const entropy = phraseEntropy([...V.recovery.words]);
    expect(bytesToHex(await recoveryKeyOf(p, entropy))).toBe(
      V.recovery.recoveryKey,
    );
    expect(await reason(recoveryKeyOf(p, new Uint8Array(32)))).toBe("format");
  });

  it("wrapDataKey with the vector nonce = the vectors' envelope; unwrapDataKey round trip", async () => {
    const rk = hexToBytes(V.recovery.recoveryKey);
    const envelope = await wrapDataKey(
      fixedRandom(p, V.recovery.nonce),
      rk,
      hexToBytes(V.dataKey),
      V.epoch,
    );
    expect(bytesToHex(envelope)).toBe(V.recovery.envelope);
    expect(bytesToHex(await unwrapDataKey(p, rk, envelope, V.epoch))).toBe(
      V.dataKey,
    );
    const fresh = await wrapDataKey(p, rk, hexToBytes(V.dataKey), 3);
    expect(bytesToHex(fresh)).not.toBe(V.recovery.envelope);
    expect(bytesToHex(await unwrapDataKey(p, rk, fresh, 3))).toBe(V.dataKey);
  });

  it("another phrase, or another epoch, throws tampered", async () => {
    const envelope = hexToBytes(V.recovery.envelope);
    // Another phrase: other entropy, so another recovery key.
    const other = await recoveryKeyOf(
      p,
      flip(hexToBytes(V.recovery.entropy), 0),
    );
    expect(await reason(unwrapDataKey(p, other, envelope, V.epoch))).toBe(
      "tampered",
    );
    const rk = hexToBytes(V.recovery.recoveryKey);
    expect(await reason(unwrapDataKey(p, rk, envelope, 2))).toBe("tampered");
    expect(await reason(unwrapDataKey(p, rk, flip(envelope, 20), 1))).toBe(
      "tampered",
    );
  });

  it("an envelope of the wrong size is a format error", async () => {
    const rk = hexToBytes(V.recovery.recoveryKey);
    const envelope = hexToBytes(V.recovery.envelope);
    expect(envelope).toHaveLength(60);
    expect(await reason(unwrapDataKey(p, rk, envelope.slice(0, 59), 1))).toBe(
      "format",
    );
    expect(await reason(wrapDataKey(p, rk, new Uint8Array(16), V.epoch))).toBe(
      "format",
    );
  });
});
