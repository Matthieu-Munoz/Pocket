// The body both apps write and read (backup.ts). The restore itself, into a
// phone's store, is tested in apps/mobile/src/safety/restore.test.ts.
import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import type { LocalRecord, SealedRow } from "../local/types";
import {
  type BackupKey,
  encodeBackupRows,
  readBackupRows,
  sealBackup,
} from "./backup";
import { hexToBytes, utf8Encode } from "./bytes";
import { deriveKeys, openRecord } from "./envelope";
import { openFileWithRecoveryKey, readFileHeader } from "./file";
import { recoveryKeyOf, wrapDataKey } from "./keys";
import { newPhrase, phraseEntropy } from "./phrase";
import { webCryptoProvider } from "./provider";
import { CRYPTO_VECTORS } from "./vectors";

const p = webCryptoProvider(globalThis.crypto);
const DEVICE = "01939a00-0000-7000-8000-0000000000a1";
const KEY: BackupKey = {
  pocketId: CRYPTO_VECTORS.pocketId as Id,
  epoch: 3,
  dataKey: hexToBytes(CRYPTO_VECTORS.dataKey),
};

const record = (n: number, deletedAt: string | null = null): LocalRecord => {
  const id = `01939a00-0000-7000-8000-${String(n).padStart(12, "0")}`;
  return {
    kind: "tag",
    id,
    v: 1,
    hlc: `176562000000${n}-0000-${DEVICE}`,
    deletedAt,
    data: deletedAt ? null : { id, name: "Courses" },
  } as unknown as LocalRecord;
};
const RECORDS = [record(1), record(2, "2026-12-01T00:00:00.000Z")];

async function opened(rows: readonly SealedRow[]) {
  const keys = await deriveKeys(p, KEY.dataKey, KEY.epoch);
  return Promise.all(
    rows.map((r) =>
      openRecord(
        p,
        keys,
        { pocketId: KEY.pocketId, slot: r.slot, hlc: r.hlc },
        r.blob,
      ),
    ),
  );
}

describe("a backup's body", () => {
  it("opens with the 12 words alone and holds every record, tombstones and quarantined rows too", async () => {
    const words = newPhrase(p);
    const recovery = await recoveryKeyOf(p, phraseEntropy(words));
    const envelope = await wrapDataKey(p, recovery, KEY.dataKey, KEY.epoch);
    const aside: SealedRow = {
      slot: new Uint8Array(16).fill(7),
      epoch: 1,
      hlc: `1765620000009-0000-${DEVICE}`,
      blob: Uint8Array.of(0, 255, 9),
    };
    const file = await sealBackup(p, KEY, envelope, RECORDS, [aside]);
    expect(readFileHeader(file)).toMatchObject({
      pocketId: KEY.pocketId,
      epoch: 3,
    });
    const back = await openFileWithRecoveryKey(p, recovery, file);
    const rows = await readBackupRows(p, back, back.plain);
    expect(await opened(rows.slice(0, 2))).toEqual(RECORDS);
    expect(rows.slice(2)).toEqual([aside]);
  });

  it("goes through JSON and back byte for byte", async () => {
    const rows: SealedRow[] = [
      {
        slot: Uint8Array.from({ length: 16 }, (_, i) => i),
        epoch: 3,
        hlc: `1765000000000-0001-${DEVICE}`,
        blob: Uint8Array.of(0, 255, 7, 9),
      },
    ];
    expect(await readBackupRows(p, KEY, encodeBackupRows(rows))).toEqual(rows);
  });

  it("the first web builds' records are read as rows under the file's key", async () => {
    const body = utf8Encode(
      JSON.stringify({
        format: "pocket-backup",
        v: 1,
        pocketId: KEY.pocketId,
        madeAt: "2026-12-13T10:00:00.000Z",
        records: RECORDS,
      }),
    );
    const rows = await readBackupRows(p, KEY, body);
    expect(rows.map((r) => [r.epoch, r.hlc])).toEqual(
      RECORDS.map((r) => [3, r.hlc]),
    );
    expect(await opened(rows)).toEqual(RECORDS);
  });

  it.each([
    "{}",
    "null",
    "[1,2]",
    "pas du json",
    '{"accounts":[]}',
    '{"v":2,"rows":[]}',
    '{"v":1,"rows":[null]}',
    '{"v":1,"rows":[{"slot":"AA","epoch":1,"hlc":"x","blob":"AA"}]}',
    '{"v":1,"records":[]}',
    '{"format":"pocket-backup","v":2,"records":[]}',
    '{"format":"pocket-backup","v":1,"records":[null]}',
    '{"format":"pocket-backup","v":1,"records":[{"kind":"tag","id":"x"}]}',
  ])("refuses %s", async (text) => {
    await expect(
      readBackupRows(p, KEY, utf8Encode(text)),
    ).rejects.toMatchObject({ reason: "format" });
  });
});
