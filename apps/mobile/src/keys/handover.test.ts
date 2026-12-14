import {
  bytesToBase64url,
  envelopeForWords,
  type Id,
  type LocalRecord,
  newPhrase,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { takeHandover } from "./handover";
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
      opts.open ? { pocketId: POCKET, epoch: opts.openEpoch ?? 1 } : null,
    firstEnvelopeRefused: () => opts.refused ?? false,
    openRecords: () => (opts.open ? [tag] : null),
    vault: {
      read: async () => (vault ? { words: vault, noted: true } : null),
      forget: async () => {
        log.push("forget");
        vault = null;
      },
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
  it("moves a stale store under the new key, forgetting words that don't open its envelope, as key work", async () => {
    const w = await world({ held: newPhrase(provider), open: true });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["push 1", "forget", "switch 2"]);
    expect(w.busyDuring).toEqual([true]);
    expect(w.work.busy()).toBe(false);
  });

  it("opens the store with the key, and forgets stale words there too", async () => {
    const w = await world({ held: newPhrase(provider), open: false });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["forget", "start 2"]);
  });

  it("moves a store whose first envelope was refused, at the same epoch: everything it wrote goes up under the Pocket's key", async () => {
    const w = await world({
      held: newPhrase(provider),
      open: true,
      openEpoch: 2,
      refused: true,
    });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["push 1", "forget", "switch 2"]);
  });

  it("keeps words that open the envelope", async () => {
    const w = await world({ held: null, open: true });
    w.deps.vault.read = async () => ({ words: w.envelopeWords, noted: true });
    await takeHandover(w.deps, key);
    expect(w.log).toEqual(["push 1", "switch 2"]);
  });
});
