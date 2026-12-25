import {
  bytesToBase64url,
  deriveKeys,
  envelopeForWords,
  type Id,
  type LocalRecord,
  newPhrase,
  OlderKeyError,
  type RawRecord,
  sealRecord,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { keysErrorNote } from "./error-note";
import {
  KeptUnreadError,
  keyReadsPocket,
  takeHandover,
  WrongKeyError,
} from "./handover";
import { createKeyWork } from "./key-work";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;
const DEVICE = "0193a5b2-7c00-7000-8000-0000000000aa" as Id;
const key = { dataKey: new Uint8Array(32).fill(4), epoch: 2 };

const tag = {
  kind: "tag",
  id: "0193a5b2-7c00-7000-8000-000000000101",
  v: 1,
  hlc: `1765620000000-0001-${DEVICE}`,
  deletedAt: null,
  data: { id: "0193a5b2-7c00-7000-8000-000000000101", name: "Courses" },
} as unknown as LocalRecord;

async function world(opts: {
  held: string[] | null;
  open: boolean;
  /** The open store's epoch (1: older than the key's). */
  openEpoch?: number;
  refused?: boolean;
  /** The open copy was stopped (sync went off with another home). */
  stopped?: boolean;
}) {
  const envelopeWords = newPhrase(provider);
  const blob = bytesToBase64url(
    await envelopeForWords(provider, envelopeWords, key.dataKey, 2),
  );
  const log: string[] = [];
  let vault = opts.held;
  const work = createKeyWork();
  const busyDuring: boolean[] = [];
  const deps = {
    provider,
    api: {
      syncPush: async ({ body }: { body: { records: unknown[] } }) => {
        log.push(`push ${body.records.length}`);
        return { seq: 1, superseded: [] };
      },
      syncPull: async () => ({ records: [], seq: 1, more: false }),
      keysEnvelopeGet: async () => ({
        envelope: {
          kind: "recovery" as const,
          epoch: 2,
          blob,
          createdAt: "2026-12-14T10:00:00.000Z",
        },
      }),
    },
    work,
    device: async () => ({ pocketId: POCKET, deviceId: DEVICE }),
    currentKey: async () =>
      opts.open
        ? {
            pocketId: POCKET,
            epoch: opts.openEpoch ?? 1,
            dataKey: new Uint8Array(32).fill(3),
          }
        : null,
    carried: async () =>
      opts.open
        ? {
            records: [tag as unknown as RawRecord],
            aside: [],
            unread: [],
            meta: {
              pocketId: POCKET,
              deviceId: DEVICE,
              epoch: opts.openEpoch ?? 1,
              lastHlc: tag.hlc,
              clockOffsetMs: 0,
              lastPulledAt: null,
              tombstonesWipedOn: null,
            },
          }
        : null,
    firstEnvelopeRefused: () => opts.refused ?? false,
    openRecords: () => (opts.open ? [tag] : null),
    vault: {
      read: async () => (vault ? { words: vault, noted: true } : null),
      forget: async () => {
        log.push("forget");
        vault = null;
      },
      doubt: async (_: Id, doubted: boolean) => {
        log.push(`doubt ${doubted}`);
      },
    },
    copyStopped: async () => opts.stopped ?? false,
    setAside: async (e: { epoch: number }) => {
      busyDuring.push(work.busy());
      log.push(`aside ${e.epoch}`);
    },
    switchStore: async (e: { epoch: number }) => {
      busyDuring.push(work.busy());
      log.push(`switch ${e.epoch}`);
    },
    startWithKey: async (e: { epoch: number }) => {
      busyDuring.push(work.busy());
      log.push(`start ${e.epoch}`);
    },
  };
  return { deps, log, envelopeWords, busyDuring, work };
}

describe("takeHandover", () => {
  it("moves a stale store under the new key, keeping words that don't open its envelope as to check, as key work", async () => {
    const w = await world({ held: newPhrase(provider), open: true });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["push 1", "doubt true", "switch 2"]);
    expect(w.busyDuring).toEqual([true]);
    expect(w.work.busy()).toBe(false);
  });

  it("opens the store with the key, and keeps words that don't open the envelope as to check there too", async () => {
    const w = await world({ held: newPhrase(provider), open: false });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["doubt true", "start 2"]);
  });

  it("moves a store whose first envelope was refused, at the same epoch: everything it wrote goes up under the Pocket's key", async () => {
    const w = await world({
      held: newPhrase(provider),
      open: true,
      openEpoch: 2,
      refused: true,
    });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["push 1", "doubt true", "switch 2"]);
  });

  it("keeps words that open the envelope", async () => {
    const w = await world({ held: null, open: true });
    w.deps.vault.read = async () => ({ words: w.envelopeWords, noted: true });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["push 1", "switch 2"]);
  });

  it("never moves a stopped copy under the new key: it goes aside, the new store starts from the relay", async () => {
    const w = await world({
      held: newPhrase(provider),
      open: true,
      stopped: true,
    });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["doubt true", "aside 2"]);
    expect(w.busyDuring).toEqual([true]);
  });

  it("sets a stopped copy aside at the same epoch too (a refused first envelope)", async () => {
    const w = await world({
      held: null,
      open: true,
      openEpoch: 2,
      refused: true,
      stopped: true,
    });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["aside 2"]);
  });

  it("opens a stopped copy's key with no store open as any other (nothing to set aside)", async () => {
    const w = await world({ held: null, open: false, stopped: true });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["start 2"]);
  });

  it("refuses a key older than the one it holds: nothing sent, nothing moved", async () => {
    const w = await world({
      held: null,
      open: true,
      openEpoch: 3,
      refused: true,
    });
    await expect(takeHandover(w.deps, key)).rejects.toBeInstanceOf(
      OlderKeyError,
    );
    expect(w.log).toEqual([]);
  });
});

describe("the key that comes opens a row of the Pocket before it is kept", () => {
  /** A relay page with one row, sealed under `dataKey` at `epoch`. */
  async function pageOf(dataKey: Uint8Array, epoch: number) {
    const slot = new Uint8Array(16).fill(9);
    const blob = await sealRecord(
      provider,
      await deriveKeys(provider, dataKey, epoch),
      { pocketId: POCKET, slot, hlc: tag.hlc },
      tag,
    );
    return {
      syncPull: async () => ({
        records: [
          {
            slot: bytesToBase64url(slot),
            blob: bytesToBase64url(blob),
            hlc: tag.hlc,
            epoch,
            seq: 1,
          },
        ],
        seq: 1,
        more: false,
      }),
    };
  }
  const reads = (api: Awaited<ReturnType<typeof pageOf>>) =>
    keyReadsPocket(provider, api as never, { pocketId: POCKET, ...key });

  it("reads one: it is the Pocket's; none of its epoch: nothing to try", async () => {
    expect(await reads(await pageOf(key.dataKey, 2))).toBe(true);
    expect(await reads(await pageOf(new Uint8Array(32).fill(7), 1))).toBeNull();
  });

  it("nothing to read, over changes another key sealed here: not kept, they stay", async () => {
    const w = await world({ held: null, open: false });
    const taking = (kept: number) =>
      takeHandover(
        { ...w.deps, reads: async () => null, keptUnread: async () => kept },
        key,
      );
    await expect(taking(3)).rejects.toMatchObject({
      name: "KeptUnreadError",
      count: 3,
    });
    expect(w.log).toEqual([]);
    expect(keysErrorNote(new KeptUnreadError(3))).toBe(
      "3 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté.",
    );
    await taking(0);
    expect(w.log).toEqual(["start 2"]);
  });

  it("reads none: not kept, and the phone stays as it was", async () => {
    const api = await pageOf(new Uint8Array(32).fill(7), 2);
    expect(await reads(api)).toBe(false);
    const w = await world({ held: null, open: false });
    await expect(
      takeHandover({ ...w.deps, reads: () => reads(api) }, key),
    ).rejects.toBeInstanceOf(WrongKeyError);
    expect(w.log).toEqual([]);
  });
});
