// _Sauvegarder maintenant_ (backup.md § Saving): the 12 words first when
// they aren't noted, then the system's folder picker, the file written, the
// date kept for Réglages and the close.
import {
  bytesToBase64url,
  envelopeForWords,
  type IsoDate,
  type LocalRecord,
  newPhrase,
  readFileHeader,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import {
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
} from "@/data/local-store/test-support";
import { openBackup } from "./backup-file";
import { createBackupHistory } from "./backup-history";
import { NeedWordsError, type SaveDeps, saveBackupFile } from "./backup-save";
import { memorySecure } from "./test-secure";

const WORDS = newPhrase(provider);
const KEY: DataKeyEntry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 2,
  dataKey: TEST_DATA_KEY,
};
const RECORD = {
  kind: "account",
  id: "01939a00-0000-7000-8000-000000000001",
  v: 1,
  hlc: `1765000000001-0000-${TEST_DEVICE_ID}`,
  deletedAt: null,
  data: { id: "01939a00-0000-7000-8000-000000000001", name: "Compte" },
} as unknown as LocalRecord;

function deps(over: Partial<SaveDeps> = {}) {
  const written: { folder: string; name: string; bytes: Uint8Array }[] = [];
  const secure = memorySecure();
  const d: SaveDeps = {
    provider,
    key: async () => KEY,
    open: () => ({
      epoch: 2,
      records: [RECORD],
      quarantined: [],
      quarantineCount: 0,
    }),
    words: async () => ({ words: WORDS, noted: true }),
    relayEnvelope: async () => null,
    syncMode: async () => "cloud",
    keepNewWords: async () => {},
    pickFolder: async () => "content://folder",
    write: async (folder, name, bytes) => {
      written.push({ folder, name, bytes });
      return `${folder}/${name}`;
    },
    today: () => "2026-12-11" as IsoDate,
    history: createBackupHistory(secure),
    ...over,
  };
  return { d, written };
}

describe("saving a backup", () => {
  it("writes pocket-[date].pocket in the folder picked, which the 12 words open, and keeps the date", async () => {
    const { d, written } = deps();
    expect(await saveBackupFile(d)).toBe("saved");
    expect(written).toHaveLength(1);
    const file = written[0];
    expect(file?.name).toBe("pocket-2026-12-11.pocket");
    expect(file?.folder).toBe("content://folder");
    const opened = await openBackup(provider, WORDS, file?.bytes as Uint8Array);
    expect(opened.epoch).toBe(2);
    expect(opened.rows).toHaveLength(1);
    expect(await d.history.read(TEST_POCKET_ID)).toBe("2026-12-11");
  });

  it("cancelled in the picker: nothing written, no date", async () => {
    const { d, written } = deps({ pickFolder: async () => null });
    expect(await saveBackupFile(d)).toBe("cancelled");
    expect(written).toEqual([]);
    expect(await d.history.read(TEST_POCKET_ID)).toBeNull();
  });

  it("asks for the 12 words first when they aren't noted yet, before any picker", async () => {
    let picked = false;
    const { d } = deps({
      words: async () => ({ words: WORDS, noted: false }),
      pickFolder: async () => {
        picked = true;
        return "content://folder";
      },
    });
    await expect(saveBackupFile(d)).rejects.toBeInstanceOf(NeedWordsError);
    expect(picked).toBe(false);
  });

  it("without the words on this phone, takes the relay's envelope of this epoch", async () => {
    const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 2);
    const { d, written } = deps({
      words: async () => null,
      relayEnvelope: async () => ({
        epoch: 2,
        blob: bytesToBase64url(envelope),
      }),
    });
    expect(await saveBackupFile(d)).toBe("saved");
    const bytes = written[0]?.bytes as Uint8Array;
    expect(readFileHeader(bytes).envelope).toEqual(envelope);
    expect((await openBackup(provider, WORDS, bytes)).rows).toHaveLength(1);
  });

  it("never with another epoch's envelope (the words would open an older key, not this file)", async () => {
    const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 1);
    const { d, written } = deps({
      words: async () => null,
      relayEnvelope: async () => ({
        epoch: 1,
        blob: bytesToBase64url(envelope),
      }),
    });
    await expect(saveBackupFile(d)).rejects.toBeInstanceOf(NeedWordsError);
    expect(written).toEqual([]);
  });

  it("without words here and the relay unreachable or off: the words first", async () => {
    const { d } = deps({
      words: async () => null,
      relayEnvelope: async () => {
        throw new Error("sync_off");
      },
    });
    await expect(saveBackupFile(d)).rejects.toMatchObject({ kept: false });
  });

  it("sync off with no words on this phone (a Pocket made here, on this phone only): new words for this key are kept, then the words' screen", async () => {
    const kept: { pocketId: string; epoch: number }[] = [];
    const { d, written } = deps({
      words: async () => null,
      relayEnvelope: async () => {
        throw new Error("sync_off");
      },
      syncMode: async () => "local",
      keepNewWords: async (key) => {
        kept.push({ pocketId: key.pocketId, epoch: key.epoch });
      },
    });
    await expect(saveBackupFile(d)).rejects.toMatchObject({ kept: true });
    expect(kept).toEqual([{ pocketId: TEST_POCKET_ID, epoch: 2 }]);
    expect(written).toEqual([]);
  });

  it("sync on, offline, no words here: never new words (they would leave the relay's envelope behind)", async () => {
    let made = false;
    const { d } = deps({
      words: async () => null,
      relayEnvelope: async () => {
        throw new Error("offline");
      },
      keepNewWords: async () => {
        made = true;
      },
    });
    await expect(saveBackupFile(d)).rejects.toMatchObject({ kept: false });
    expect(made).toBe(false);
  });

  it("refuses while the store isn't open, or is open under another epoch than the key", async () => {
    await expect(saveBackupFile(deps({ open: () => null }).d)).rejects.toThrow(
      /not open/,
    );
    await expect(
      saveBackupFile(
        deps({
          open: () => ({
            epoch: 1,
            records: [],
            quarantined: [],
            quarantineCount: 0,
          }),
        }).d,
      ),
    ).rejects.toThrow(/epoch/);
  });

  it("rows in quarantine go into the file as they are (sealed, any epoch): nothing left out", async () => {
    const held = [
      {
        slot: new Uint8Array(16).fill(7),
        epoch: 1,
        hlc: `1765000000002-0000-${TEST_DEVICE_ID}`,
        blob: new Uint8Array([1, 2, 3, 4]),
      },
      {
        slot: new Uint8Array(16).fill(8),
        epoch: 2,
        hlc: `1765000000003-0000-${TEST_DEVICE_ID}`,
        blob: new Uint8Array([5, 6, 7]),
      },
    ];
    const { d, written } = deps({
      open: () => ({
        epoch: 2,
        records: [RECORD],
        quarantined: held,
        quarantineCount: 2,
      }),
    });
    expect(await saveBackupFile(d)).toBe("saved");
    const opened = await openBackup(
      provider,
      WORDS,
      written[0]?.bytes as Uint8Array,
    );
    expect(opened.rows).toHaveLength(3);
    expect(opened.rows.slice(1)).toEqual(held);
  });

  it("refused when the store can't list its quarantine: never a file that leaves rows out unsaid", async () => {
    const { d, written } = deps({
      open: () => ({
        epoch: 2,
        records: [RECORD],
        quarantined: null,
        quarantineCount: 3,
      }),
    });
    await expect(saveBackupFile(d)).rejects.toThrow(/quarantine/);
    expect(written).toEqual([]);
    // With nothing in quarantine, there is nothing to list.
    const empty = deps({
      open: () => ({
        epoch: 2,
        records: [RECORD],
        quarantined: null,
        quarantineCount: 0,
      }),
    });
    expect(await saveBackupFile(empty.d)).toBe("saved");
  });

  it("a failed write keeps no date", async () => {
    const { d } = deps({
      write: async () => {
        throw new Error("disk full");
      },
    });
    await expect(saveBackupFile(d)).rejects.toThrow("disk full");
    expect(await d.history.read(TEST_POCKET_ID)).toBeNull();
  });
});
