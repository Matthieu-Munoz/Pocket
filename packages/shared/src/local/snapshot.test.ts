import { describe, expect, it, vi } from "vitest";
import { deriveKeys, openRecord, sealRecord, slotOf } from "../crypto/envelope";
import { CryptoError } from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id } from "../domain/primitives";
import { openSnapshot, sealSnapshot } from "./snapshot";
import { bytes, testProvider, toHex } from "./test-support";
import type { LocalRecord } from "./types";

vi.mock("../crypto/envelope", async (importOriginal) =>
  (await import("./test-support")).withFallback(await importOriginal()),
);

const pocketId = V.pocketId as Id;

describe("the store's crypto against the vectors", () => {
  it("keys, slot and a sealed record are the vectors' bytes", async () => {
    const p = testProvider(() => bytes(V.record.nonce));
    const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
    const record = JSON.parse(V.record.plaintextJson) as LocalRecord;
    const slot = await slotOf(p, keys, "transaction", record.id);
    expect(toHex(slot)).toBe(V.record.slot);
    const ctx = { pocketId, slot, hlc: V.record.hlc };
    const blob = await sealRecord(p, keys, ctx, record);
    expect(toHex(blob)).toBe(V.record.blob);
    expect(await openRecord(p, keys, ctx, blob)).toEqual(record);
  });
});

describe("the sealed snapshot", () => {
  const records = JSON.parse(V.snapshot.plaintextJson) as LocalRecord[];

  it("is the vectors' blob, and opens to its records", async () => {
    const p = testProvider(() => bytes(V.snapshot.nonce));
    const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
    const s = await sealSnapshot(
      p,
      keys,
      pocketId,
      V.snapshot.journalSeq,
      records,
    );
    expect(s.journalSeq).toBe(V.snapshot.journalSeq);
    expect(s.epoch).toBe(V.epoch);
    expect(s.recordVersions).toBe(V.snapshot.recordVersions);
    expect(toHex(s.blob)).toBe(V.snapshot.blob);
    expect(await openSnapshot(p, keys, pocketId, s)).toEqual(records);
  });

  it("can't serve another epoch or other record versions, and a changed byte fails its tag", async () => {
    const p = testProvider();
    const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
    const s = await sealSnapshot(p, keys, pocketId, 3, records);
    expect(await openSnapshot(p, keys, pocketId, { ...s, epoch: 2 })).toBe(
      null,
    );
    expect(
      await openSnapshot(p, keys, pocketId, { ...s, recordVersions: "x" }),
    ).toBe(null);
    const blob = s.blob.slice();
    blob[20] = (blob[20] as number) ^ 1;
    await expect(
      openSnapshot(p, keys, pocketId, { ...s, blob }),
    ).rejects.toBeInstanceOf(CryptoError);
    // The journal seq is bound too.
    await expect(
      openSnapshot(p, keys, pocketId, { ...s, journalSeq: 4 }),
    ).rejects.toBeInstanceOf(CryptoError);
  });
});
