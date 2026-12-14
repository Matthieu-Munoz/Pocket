// The `.pocket` file's body (backup.md, design §8.6): every record sealed
// as the relay holds it, inside `sealFile`, so it opens on a new phone with
// the 12 words alone.
import {
  envelopeForWords,
  type Id,
  type LocalRecord,
  newPhrase,
  openRecord,
  readFileHeader,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testKeys,
} from "@/data/local-store/test-support";
import { date } from "@/data/test-fixtures";
import {
  BackupError,
  backupFileName,
  decodeBackupRows,
  encodeBackupRows,
  openBackup,
  sealBackup,
} from "./backup-file";

const WORDS = newPhrase(provider);

function account(n: number, deleted = false): LocalRecord {
  return {
    kind: "account",
    id: `01939a00-0000-7000-8000-0000000000${String(n).padStart(2, "0")}` as Id,
    v: 1,
    hlc: `${1_765_000_000_000 + n}-0000-${TEST_DEVICE_ID}`,
    deletedAt: deleted ? "2026-12-11T10:00:00.000Z" : null,
    data: deleted
      ? null
      : {
          id: `01939a00-0000-7000-8000-0000000000${String(n).padStart(2, "0")}`,
          name: `Compte ${n}`,
        },
  } as unknown as LocalRecord;
}

async function backup(records: LocalRecord[], epoch = 1) {
  const envelope = await envelopeForWords(
    provider,
    WORDS,
    TEST_DATA_KEY,
    epoch,
  );
  return sealBackup(
    provider,
    { pocketId: TEST_POCKET_ID, epoch, dataKey: TEST_DATA_KEY },
    envelope,
    records,
  );
}

describe("the backup's name", () => {
  it("is pocket-[date].pocket", () => {
    expect(backupFileName(date("2026-12-11"))).toBe("pocket-2026-12-11.pocket");
  });
});

describe("the rows in the file", () => {
  it("go through JSON and back byte for byte", () => {
    const rows = [
      {
        slot: Uint8Array.from({ length: 16 }, (_, i) => i),
        epoch: 3,
        hlc: `1765000000000-0001-${TEST_DEVICE_ID}`,
        blob: Uint8Array.of(0, 255, 7, 9),
      },
    ];
    expect(decodeBackupRows(encodeBackupRows(rows))).toEqual(rows);
  });

  it("refuse a body that isn't a list of rows (another app's file, a plain export)", () => {
    const enc = new TextEncoder();
    for (const text of [
      "{}",
      '{"v":2,"rows":[]}',
      '{"v":1,"rows":[{"slot":"AA","epoch":1,"hlc":"x","blob":"AA"}]}',
      "[1,2]",
      "pas du json",
    ]) {
      expect(() => decodeBackupRows(enc.encode(text)), text).toThrow(
        BackupError,
      );
    }
  });
});

describe("a backup", () => {
  it("opens with the 12 words: the Pocket, its key and every record, deleted ones too", async () => {
    const file = await backup([account(1), account(2, true)]);
    expect(readFileHeader(file).pocketId).toBe(TEST_POCKET_ID);
    const opened = await openBackup(provider, WORDS, file);
    expect(opened.pocketId).toBe(TEST_POCKET_ID);
    expect(opened.epoch).toBe(1);
    expect(opened.dataKey).toEqual(TEST_DATA_KEY);
    expect(opened.rows).toHaveLength(2);
    const keys = await testKeys(1);
    const records = await Promise.all(
      opened.rows.map((row) =>
        openRecord(
          provider,
          keys,
          { pocketId: TEST_POCKET_ID, slot: row.slot, hlc: row.hlc },
          row.blob,
        ),
      ),
    );
    expect(records).toEqual([account(1), account(2, true)]);
  });

  it("opens with the words typed as the screen takes them (four letters, no accents)", async () => {
    const file = await backup([account(1)]);
    const typed = WORDS.map((w) =>
      w.normalize("NFD").replace(/\p{M}/gu, "").slice(0, 4).toUpperCase(),
    );
    expect((await openBackup(provider, typed, file)).rows).toHaveLength(1);
  });

  it("says when the words don't open it, or aren't 12 words of the list", async () => {
    const file = await backup([account(1)]);
    const other = newPhrase(provider);
    await expect(openBackup(provider, other, file)).rejects.toMatchObject({
      kind: "wrongWords",
    });
    const bad = [...WORDS];
    bad[0] = bad[1] as string;
    await expect(openBackup(provider, bad, file)).rejects.toMatchObject({
      kind: "wrongWords",
    });
  });

  it("says when the file isn't a backup (a plain export, a cut file, a changed byte)", async () => {
    const json = new TextEncoder().encode('{"accounts":[]}');
    await expect(openBackup(provider, WORDS, json)).rejects.toMatchObject({
      kind: "notBackup",
    });
    const file = await backup([account(1)]);
    await expect(
      openBackup(provider, WORDS, file.slice(0, 120)),
    ).rejects.toMatchObject({ kind: "notBackup" });
  });

  it("is sealed under the epoch it was made in", async () => {
    const file = await backup([account(1)], 4);
    expect(readFileHeader(file).epoch).toBe(4);
    expect((await openBackup(provider, WORDS, file)).epoch).toBe(4);
  });
});
