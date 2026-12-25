import {
  bytesToBase64url,
  dataKeyFromWords,
  deriveKeys,
  envelopeForWords,
  type Id,
  type LocalRecord,
  type LocalState,
  newPhrase,
  openFile,
  RECORD_KINDS,
  readBackupRows,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { allRecords, backupEnvelope, backupFile } from "./backup";

describe("what the web's backup file holds", () => {
  it("is every record of every kind, tombstones included", () => {
    const held = new Map(
      RECORD_KINDS.map((kind) => [
        kind,
        [
          { kind, id: `${kind}-1`, deletedAt: null },
          { kind, id: `${kind}-2`, deletedAt: "2026-12-01T00:00:00.000Z" },
        ] as unknown as LocalRecord[],
      ]),
    );
    const state = {
      records: (kind: LocalRecord["kind"]) => held.get(kind) ?? [],
    } as unknown as LocalState;
    expect(allRecords(state)).toEqual([...held.values()].flat());
  });
});

describe("the envelope the file carries", () => {
  const provider = webCryptoProvider(globalThis.crypto);
  const key = { dataKey: new Uint8Array(32).fill(7), epoch: 2 };
  const mine = newPhrase(provider);
  const theirs = newPhrase(provider);
  const relay = async (words: string[] | null, dataKey = key.dataKey) => {
    const blob =
      words &&
      bytesToBase64url(await envelopeForWords(provider, words, dataKey, 2));
    return {
      keysEnvelopeGet: async () => ({
        envelope: blob
          ? { kind: "recovery" as const, epoch: 2, blob, createdAt: "" }
          : null,
      }),
    };
  };
  const held = (words: string[]) => ({ words, noted: true });
  const opens = async (answer: unknown, words: string[]) =>
    expect(
      await dataKeyFromWords(provider, words, answer as Uint8Array, 2),
    ).toEqual(key.dataKey);

  it("the words kept here, while they open the Pocket", async () => {
    const d = { provider, api: await relay(mine), held: held(mine) };
    await opens(await backupEnvelope(d, key, null), mine);
  });

  it("changed on another device, or none here: asked for, then checked", async () => {
    const api = await relay(theirs);
    for (const kept of [held(mine), null]) {
      const d = { provider, api, held: kept };
      expect(await backupEnvelope(d, key, null)).toBe("ask");
      expect(await backupEnvelope(d, key, newPhrase(provider))).toBe("wrong");
      await opens(await backupEnvelope(d, key, theirs), theirs);
    }
  });

  it("an envelope of another key never goes in, whatever it says", async () => {
    const api = await relay(theirs, new Uint8Array(32).fill(8));
    const d = { provider, api, held: null };
    expect(await backupEnvelope(d, key, null)).toBe("ask");
    expect(await backupEnvelope(d, key, theirs)).toBe("wrong");
    // Those kept here were made for this budget: typed again, they do.
    await opens(
      await backupEnvelope({ ...d, held: held(mine) }, key, mine),
      mine,
    );
  });

  it("the relay's envelope is of a later key: its words are the right ones, and the file opens with them", async () => {
    const later = new Uint8Array(32).fill(9);
    const blob = bytesToBase64url(
      await envelopeForWords(provider, theirs, later, 3),
    );
    const api = {
      keysEnvelopeGet: async () => ({
        envelope: { kind: "recovery" as const, epoch: 3, blob, createdAt: "" },
      }),
    };
    const d = { provider, api, held: held(mine) };
    expect(await backupEnvelope(d, key, null)).toBe("ask");
    expect(await backupEnvelope(d, key, newPhrase(provider))).toBe("wrong");
    await opens(await backupEnvelope(d, key, theirs), theirs);
    // The older ones kept here, typed: made for the key the file is under.
    await opens(await backupEnvelope(d, key, mine), mine);
  });

  it("no envelope to check typed words against: never called wrong", async () => {
    const d = { provider, api: await relay(null), held: null };
    expect(await backupEnvelope(d, key, mine)).toBe("none");
  });

  it("no words yet: said", async () => {
    const d = { provider, api: await relay(null), held: null };
    expect(await backupEnvelope(d, key, null)).toBe("none");
  });

  it("the file holds the rows this browser can't read, as they are", async () => {
    const pocketId = "0193a5b2-7c00-7000-8000-000000000001" as Id;
    const envelope = await envelopeForWords(provider, mine, key.dataKey, 2);
    const row = {
      slot: new Uint8Array(16).fill(1),
      epoch: 2,
      hlc: "1797000000000-0000-0193a5b2-7c00-7000-8000-0000000000d1",
      blob: new Uint8Array(40).fill(3),
    };
    const file = await backupFile(
      provider,
      pocketId,
      key,
      envelope,
      { records: () => [] } as unknown as LocalState,
      [row],
    );
    const plain = await openFile(
      provider,
      await deriveKeys(provider, key.dataKey, 2),
      file,
    );
    expect(await readBackupRows(provider, { ...key, pocketId }, plain)).toEqual(
      [row],
    );
  });
});
