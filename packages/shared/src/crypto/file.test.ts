import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import { bytesToHex, concatBytes, hexToBytes, utf8Encode } from "./bytes";
import { deriveKeys } from "./envelope";
import {
  FILE_HEADER_BYTES,
  openFile,
  openFileWithRecoveryKey,
  readFileHeader,
  sealFile,
} from "./file";
import { recoveryKeyOf, wrapDataKey } from "./keys";
import { fixedRandom, flip, node as p } from "./test-helpers";
import { CryptoError } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

const pocketId = V.pocketId as Id;
const keys = (epoch: number = V.epoch) =>
  deriveKeys(p, hexToBytes(V.dataKey), epoch);
const envelope = hexToBytes(V.recovery.envelope);
const header = { pocketId, envelope };
const recoveryKey = () => recoveryKeyOf(p, hexToBytes(V.recovery.entropy));
/** Where the parts sit: magic 8, pocketId 36, epoch 4, envelope 60, then the nonce. */
const AT = { pocketId: 8, epoch: 44, envelope: 48, nonce: 108 } as const;

async function reason(promise: Promise<unknown>): Promise<string | null> {
  return promise.then(
    () => null,
    (e: unknown) => {
      expect(e).toBeInstanceOf(CryptoError);
      return (e as CryptoError).reason;
    },
  );
}

const sync = (run: () => unknown) => reason(Promise.resolve().then(run));

describe("the backup file", () => {
  it("pins the layout: magic, a clear header, then the sealed plaintext bound to it", async () => {
    const nonce = "a1a2a3a4a5a6a7a8a9aaabac";
    const plain = utf8Encode(V.snapshot.plaintextJson);
    const file = await sealFile(
      fixedRandom(p, nonce),
      await keys(),
      header,
      plain,
    );

    // Built from raw WebCrypto and the vectors, not from file.ts.
    const aad = `pocket/file/v1|${V.pocketId}|${V.epoch}|${V.recovery.envelope}`;
    const key = await crypto.subtle.importKey(
      "raw",
      hexToBytes(V.recordKey),
      "AES-GCM",
      false,
      ["encrypt"],
    );
    const sealed = new Uint8Array(
      await crypto.subtle.encrypt(
        {
          name: "AES-GCM",
          iv: hexToBytes(nonce),
          additionalData: utf8Encode(aad),
        },
        key,
        plain,
      ),
    );
    const expected = concatBytes(
      hexToBytes("504f434b45540001"),
      utf8Encode(V.pocketId),
      hexToBytes("00000001"),
      envelope,
      hexToBytes(nonce),
      sealed,
    );
    expect(FILE_HEADER_BYTES).toBe(100);
    expect(bytesToHex(file)).toBe(bytesToHex(expected));
  });

  it("matches the vectors' file byte for byte: sealed, opened, and restored with the 12 words", async () => {
    const plain = utf8Encode(V.file.plaintext);
    const k = await keys();
    expect(V.file.aad).toBe(
      `pocket/file/v1|${V.pocketId}|${V.epoch}|${V.recovery.envelope}`,
    );
    const file = await sealFile(fixedRandom(p, V.file.nonce), k, header, plain);
    expect(bytesToHex(file)).toBe(V.file.file);

    const bytes = hexToBytes(V.file.file);
    // The parts sit where the layout says.
    expect(bytesToHex(bytes.subarray(0, AT.pocketId))).toBe(V.file.magic);
    expect(readFileHeader(bytes)).toEqual({
      pocketId,
      epoch: V.epoch,
      envelope,
    });
    expect(bytesToHex(bytes.subarray(AT.nonce, AT.nonce + 12))).toBe(
      V.file.nonce,
    );
    expect(await openFile(p, k, bytes)).toEqual(plain);
    const restored = await openFileWithRecoveryKey(
      p,
      await recoveryKey(),
      bytes,
    );
    expect(restored.pocketId).toBe(pocketId);
    expect(restored.epoch).toBe(V.epoch);
    expect(bytesToHex(restored.dataKey)).toBe(V.dataKey);
    expect(restored.plain).toEqual(plain);
  });

  it("opens on a new phone with only the file and the 12 words", async () => {
    // Sync off: the envelope exists nowhere but in the file.
    const recovery = await recoveryKey();
    const made = await wrapDataKey(p, recovery, hexToBytes(V.dataKey), 1);
    const plain = utf8Encode(V.snapshot.plaintextJson);
    const file = await sealFile(
      p,
      await keys(),
      { pocketId, envelope: made },
      plain,
    );

    expect(readFileHeader(file)).toEqual({
      pocketId,
      epoch: 1,
      envelope: made,
    });
    const opened = await openFileWithRecoveryKey(p, recovery, file);
    expect(opened.pocketId).toBe(pocketId);
    expect(opened.epoch).toBe(1);
    expect(bytesToHex(opened.dataKey)).toBe(V.dataKey);
    expect(opened.plain).toEqual(plain);
    expect(opened.keys.epoch).toBe(1);
    // The keys it hands back open the device's records too.
    expect(await openFile(p, opened.keys, file)).toEqual(plain);
  });

  it("sealFile then openFile round trip, an empty plaintext too", async () => {
    const k = await keys();
    const plain = utf8Encode(V.snapshot.plaintextJson);
    const file = await sealFile(p, k, header, plain);
    expect(new TextDecoder().decode(file.slice(0, 8))).toBe(
      "POCKET\u0000\u0001",
    );
    expect(await openFile(p, k, file)).toEqual(plain);
    const empty = await sealFile(p, k, header, new Uint8Array(0));
    expect(await openFile(p, k, empty)).toEqual(new Uint8Array(0));
  });

  it("other words throw tampered; so does a changed envelope", async () => {
    const file = await sealFile(p, await keys(), header, utf8Encode("{}"));
    const other = await recoveryKeyOf(
      p,
      flip(hexToBytes(V.recovery.entropy), 0),
    );
    expect(await reason(openFileWithRecoveryKey(p, other, file))).toBe(
      "tampered",
    );
    expect(
      await reason(
        openFileWithRecoveryKey(
          p,
          await recoveryKey(),
          flip(file, AT.envelope + 20),
        ),
      ),
    ).toBe("tampered");
  });

  it("another key or epoch throws tampered; a changed byte of the header or the body too", async () => {
    const k = await keys();
    const file = await sealFile(p, k, header, utf8Encode("{}"));
    const other = await deriveKeys(p, flip(hexToBytes(V.dataKey), 1), 1);
    expect(await reason(openFile(p, other, file))).toBe("tampered");
    expect(await reason(openFile(p, await keys(2), file))).toBe("tampered");
    // Another Pocket: the header's id, still a valid id, bound by the AAD.
    const swapped = file.slice();
    swapped.set(
      utf8Encode("0193a5b2-7c00-7000-8000-000000000002"),
      AT.pocketId,
    );
    expect(await reason(openFile(p, k, swapped))).toBe("tampered");
    for (const at of [
      AT.envelope + 3,
      AT.nonce,
      AT.nonce + 15,
      file.length - 1,
    ]) {
      expect(await reason(openFile(p, k, flip(file, at)))).toBe("tampered");
    }
    // The epoch in clear changed: the keys no longer match the header.
    expect(await reason(openFile(p, k, flip(file, AT.epoch + 2)))).toBe(
      "tampered",
    );
  });

  it("a truncated file, not a Pocket file, or a malformed header throws format", async () => {
    const k = await keys();
    const file = await sealFile(p, k, header, utf8Encode("{}"));
    for (const bad of [
      file.slice(0, AT.nonce + 12 + 15),
      new Uint8Array(0),
      flip(file, 0),
      flip(file, 7),
      flip(file, AT.pocketId + 8), // "-" no longer a dash: not an id
    ]) {
      expect(await reason(openFile(p, k, bad))).toBe("format");
      expect(await sync(() => readFileHeader(bad))).toBe("format");
      expect(
        await reason(openFileWithRecoveryKey(p, await recoveryKey(), bad)),
      ).toBe("format");
    }
    const zeroEpoch = file.slice();
    zeroEpoch.set([0, 0, 0, 0], AT.epoch);
    expect(await sync(() => readFileHeader(zeroEpoch))).toBe("format");
  });

  it("sealFile refuses an epoch its 4-byte header can't hold; the largest one round-trips", async () => {
    const plain = utf8Encode("{}");
    const top = await keys(0xffff_ffff);
    const file = await sealFile(p, top, header, plain);
    expect(readFileHeader(file).epoch).toBe(0xffff_ffff);
    expect(await openFile(p, top, file)).toEqual(plain);
    const over = { ...top, epoch: 0x1_0000_0000 };
    expect(await reason(sealFile(p, over, header, plain))).toBe("format");
    for (const epoch of [0, -1, 1.5, Number.NaN]) {
      expect(await reason(sealFile(p, { ...top, epoch }, header, plain))).toBe(
        "format",
      );
    }
  });

  it("sealFile refuses a header it can't write", async () => {
    const k = await keys();
    const plain = utf8Encode("{}");
    expect(
      await reason(
        sealFile(p, k, { pocketId, envelope: envelope.slice(1) }, plain),
      ),
    ).toBe("format");
    expect(
      await reason(
        sealFile(p, k, { pocketId: "pocket" as Id, envelope }, plain),
      ),
    ).toBe("format");
  });
});
