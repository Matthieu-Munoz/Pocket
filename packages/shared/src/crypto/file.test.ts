import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import { hexToBytes, utf8Encode } from "./bytes";
import { deriveKeys } from "./envelope";
import { openFile, sealFile } from "./file";
import { flip, node as p } from "./test-helpers";
import { CryptoError } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

const pocketId = V.pocketId as Id;
const keys = (epoch: number = V.epoch) =>
  deriveKeys(p, hexToBytes(V.dataKey), epoch);

async function reason(promise: Promise<unknown>): Promise<string | null> {
  return promise.then(
    () => null,
    (e: unknown) => {
      expect(e).toBeInstanceOf(CryptoError);
      return (e as CryptoError).reason;
    },
  );
}

describe("the backup file", () => {
  it("sealFile then openFile round trip, starting with the file's magic", async () => {
    const k = await keys();
    const plain = utf8Encode(V.snapshot.plaintextJson);
    const file = await sealFile(p, k, pocketId, plain);
    expect(new TextDecoder().decode(file.slice(0, 8))).toBe(
      "POCKET\u0000\u0001",
    );
    expect(await openFile(p, k, pocketId, file)).toEqual(plain);
    expect(
      await openFile(
        p,
        k,
        pocketId,
        await sealFile(p, k, pocketId, new Uint8Array(0)),
      ),
    ).toEqual(new Uint8Array(0));
  });

  it("another key, epoch or Pocket throws tampered; a changed byte too", async () => {
    const k = await keys();
    const file = await sealFile(p, k, pocketId, utf8Encode("{}"));
    const other = await deriveKeys(p, flip(hexToBytes(V.dataKey), 1), 1);
    expect(await reason(openFile(p, other, pocketId, file))).toBe("tampered");
    expect(await reason(openFile(p, await keys(2), pocketId, file))).toBe(
      "tampered",
    );
    const otherPocket = "0193a5b2-7c00-7000-8000-000000000002" as Id;
    expect(await reason(openFile(p, k, otherPocket, file))).toBe("tampered");
    expect(await reason(openFile(p, k, pocketId, flip(file, 25)))).toBe(
      "tampered",
    );
  });

  it("a truncated file, or not a Pocket file, throws format", async () => {
    const k = await keys();
    const file = await sealFile(p, k, pocketId, utf8Encode("{}"));
    expect(await reason(openFile(p, k, pocketId, file.slice(0, 35)))).toBe(
      "format",
    );
    expect(await reason(openFile(p, k, pocketId, new Uint8Array(0)))).toBe(
      "format",
    );
    expect(await reason(openFile(p, k, pocketId, flip(file, 0)))).toBe(
      "format",
    );
  });
});
