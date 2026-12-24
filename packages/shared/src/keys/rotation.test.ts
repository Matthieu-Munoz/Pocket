import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import type { SealedRecordWire } from "../api/relay";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import { deriveKeys, openRecord, slotOf } from "../crypto/envelope";
import { node } from "../crypto/test-helpers";
import type { Id } from "../domain/primitives";
import type { LocalRecord } from "../local/types";
import {
  dataKeyFromWords,
  envelopeForWords,
  newRecoveryWords,
} from "./first-key";
import {
  moveToNewKey,
  type RotationApi,
  type RotationDeps,
  type RotationState,
  rotateKey,
  startRotation,
} from "./rotation";

const POCKET = "0193c7a2-5a1b-7c3d-8e4f-123456789abc" as Id;
const DEVICE = "0193c7a2-5a1b-7c3d-8e4f-0000000000aa" as Id;

const records = (n: number): LocalRecord[] =>
  Array.from({ length: n }, (_, i) => ({
    kind: "tag",
    id: `0193c7a2-5a1b-7c3d-8e4f-${String(i).padStart(12, "0")}` as Id,
    v: 1,
    hlc: `1765620000000-0001-${DEVICE}`,
    deletedAt: null,
    data: {
      id: `0193c7a2-5a1b-7c3d-8e4f-${String(i).padStart(12, "0")}`,
      name: `tag ${i}`,
    },
  })) as unknown as LocalRecord[];

function fakeServer(opts: { failPushAt?: number } = {}) {
  const calls: string[] = [];
  const pushed: SealedRecordWire[] = [];
  let envelope: { epoch: number; blob: string } | null = null;
  const envelopes = new Map<number, string>();
  let keyEpoch = 1;
  let pending: number | null = null;
  let pushes = 0;
  const api: RotationApi = {
    async keysRotate({ body }) {
      calls.push(`${body.phase} ${body.epoch}`);
      if (body.phase === "begin") {
        if (body.epoch !== keyEpoch + 1)
          throw new ApiError(409, "epoch_stale", "stale");
        pending = body.epoch;
      } else {
        if (pending !== body.epoch)
          throw new ApiError(409, "epoch_stale", "stale");
        keyEpoch = body.epoch;
        pending = null;
      }
      return { keyEpoch, pendingKeyEpoch: pending };
    },
    async syncPush({ body }) {
      pushes++;
      if (opts.failPushAt === pushes) throw new ApiError(0, "network", "down");
      calls.push(`push ${body.records.length}`);
      pushed.push(...body.records);
      return { seq: pushed.length, superseded: [] };
    },
    async keysEnvelopePut({ body }) {
      calls.push(`envelope ${body.epoch}`);
      envelope = { epoch: body.epoch, blob: body.blob };
      envelopes.set(body.epoch, body.blob);
      return { ...body, createdAt: "2026-12-13T10:00:00.000Z" };
    },
    // The current epoch's envelope, as the relay answers it.
    async keysEnvelopeGet() {
      const blob = envelopes.get(keyEpoch);
      return {
        envelope:
          blob === undefined
            ? null
            : {
                kind: "recovery" as const,
                epoch: keyEpoch,
                blob,
                createdAt: "2026-12-13T10:00:00.000Z",
              },
      };
    },
    async me() {
      return { pocket: { keyEpoch, pendingKeyEpoch: pending } };
    },
  };
  return {
    api,
    calls,
    pushed,
    envelope: () => envelope,
    epoch: () => keyEpoch,
    /** The Pocket as another device left it: at `epoch`, its envelope sealed for `blob`. */
    seed(epoch: number, blob: Uint8Array) {
      keyEpoch = epoch;
      envelopes.set(epoch, bytesToBase64url(blob));
    },
  };
}

describe("rotateKey", () => {
  it("re-seals every record under the next epoch, rewraps the words, commits, then switches", async () => {
    const server = fakeServer();
    const all = records(5);
    const oldKey = new Uint8Array(32).fill(1);
    const { words } = await newRecoveryWords(node, oldKey, 1);
    let saved: RotationState | null = null;
    const switched: number[] = [];
    const progress: number[] = [];
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    expect(state.epoch).toBe(2);
    const result = await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => all,
        save: async (s) => {
          saved = s;
        },
        words: async () => words,
        keepWords: async () => {},
        switchKey: async (key) => {
          switched.push(key.epoch);
        },
        onProgress: (f) => progress.push(f),
        batchSize: 2,
      },
      state,
    );
    expect(result).toEqual({ newWords: null });
    expect(server.calls).toEqual([
      "begin 2",
      "push 2",
      "push 2",
      "push 1",
      "envelope 2",
      "commit 2",
    ]);
    expect(switched).toEqual([2]);
    expect(saved).toBeNull();
    expect(progress.at(-1)).toBe(1);
    // Each pushed row opens with the new keys in its new slot.
    const keys = await deriveKeys(node, state.dataKey, 2);
    for (const [i, row] of server.pushed.entries()) {
      const r = all[i] as LocalRecord;
      expect(row.epoch).toBe(2);
      expect(row.hlc).toBe(r.hlc);
      const slot = await slotOf(node, keys, r.kind, r.id);
      const opened = await openRecord(
        node,
        keys,
        { pocketId: POCKET, slot, hlc: row.hlc },
        base64urlToBytes(row.blob),
      );
      expect(opened).toEqual(r);
    }
    // The same words open the new epoch's key.
    const env = server.envelope();
    expect(env?.epoch).toBe(2);
    const opened = await dataKeyFromWords(
      node,
      words,
      base64urlToBytes(env?.blob as string),
      2,
    );
    expect(opened).toEqual(state.dataKey);
  });

  it("makes new words when this device doesn't hold the old ones", async () => {
    const server = fakeServer();
    const result = await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => records(1),
        save: async () => {},
        words: async () => null,
        keepWords: async () => {},
        switchKey: async () => {},
      },
      startRotation(node, { pocketId: POCKET, epoch: 1 }),
    );
    expect(result.newWords).toHaveLength(12);
    const env = server.envelope();
    const opened = await dataKeyFromWords(
      node,
      result.newWords as string[],
      base64urlToBytes(env?.blob as string),
      2,
    );
    expect(opened).toHaveLength(32);
  });

  it("resumes from the step it stopped in after a failure", async () => {
    const server = fakeServer({ failPushAt: 2 });
    const all = records(5);
    let saved: RotationState | null = null;
    const deps = {
      provider: node,
      api: server.api,
      pocketId: POCKET,
      records: () => all,
      save: async (s: RotationState | null) => {
        saved = s;
      },
      words: async () => null,
      keepWords: async () => {},
      switchKey: async () => {},
      batchSize: 2,
    };
    await expect(
      rotateKey(deps, startRotation(node, { pocketId: POCKET, epoch: 1 })),
    ).rejects.toMatchObject({ code: "network" });
    const resumed = saved as unknown as RotationState;
    expect(resumed.step).toBe("upload");
    expect(resumed.uploaded).toBe(2);
    await rotateKey(deps, resumed);
    // Resumed, every record is sealed again: the relay keeps one per slot.
    expect(server.calls).toEqual([
      "begin 2",
      "push 2",
      "push 2",
      "push 2",
      "push 1",
      "envelope 2",
      "commit 2",
    ]);
    expect(server.epoch()).toBe(2);
    expect(saved).toBeNull();
  });

  it("goes on when a resumed begin or commit already reached the server", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    await server.api.keysRotate({ body: { phase: "begin", epoch: 2 } });
    await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => records(1),
        save: async () => {},
        words: async () => null,
        keepWords: async () => {},
        switchKey: async () => {},
      },
      state,
    );
    expect(server.epoch()).toBe(2);
    const done = { ...state, step: "commit" as const };
    let switched = false;
    await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => [],
        save: async () => {},
        words: async () => null,
        keepWords: async () => {},
        switchKey: async () => {
          switched = true;
        },
      },
      done,
    );
    expect(switched).toBe(true);
  });

  it("seals again a write made during the upload, after catching up", async () => {
    const server = fakeServer();
    const all = records(4);
    let caughtUp = 0;
    const edited = {
      ...(all[0] as LocalRecord),
      hlc: `1765620009999-0000-${DEVICE}`,
    } as LocalRecord;
    await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        // The person edits a tag and adds one while the bar shows 50 %.
        records: () =>
          caughtUp < 2
            ? all
            : [edited, ...all.slice(1), ...records(5).slice(4)],
        catchUp: async () => {
          caughtUp++;
        },
        save: async () => {},
        words: async () => null,
        keepWords: async () => {},
        switchKey: async () => {},
        batchSize: 2,
      },
      startRotation(node, { pocketId: POCKET, epoch: 1 }),
    );
    expect(server.calls).toEqual([
      "begin 2",
      "push 2",
      "push 2",
      "push 2",
      "envelope 2",
      "commit 2",
    ]);
    const last = server.pushed.slice(-2).map((r) => r.hlc);
    expect(last).toContain(edited.hlc);
  });

  it("sends a write made after the last pass under the new key before the switch", async () => {
    const server = fakeServer();
    let all = records(2);
    const api: RotationApi = {
      ...server.api,
      keysRotate: async (input) => {
        const out = await server.api.keysRotate(input);
        // A transaction added while the commit was on its way.
        if (input.body.phase === "commit") all = records(3);
        return out;
      },
    };
    const order: string[] = [];
    await rotateKey(
      {
        provider: node,
        api,
        pocketId: POCKET,
        records: () => all,
        save: async () => {},
        words: async () => null,
        keepWords: async () => {},
        switchKey: async () => {
          order.push(`switch after ${server.pushed.length}`);
        },
      },
      startRotation(node, { pocketId: POCKET, epoch: 1 }),
    );
    expect(server.calls.slice(-2)).toEqual(["commit 2", "push 1"]);
    expect(server.pushed.at(-1)?.epoch).toBe(2);
    expect(order).toEqual(["switch after 3"]);
  });

  it("keeps new words before their envelope goes up, and resumes with them", async () => {
    const server = fakeServer();
    const order: string[] = [];
    let vault: string[] | null = null;
    let saved: RotationState | null = null;
    let failPut = true;
    const api: RotationApi = {
      ...server.api,
      keysEnvelopePut: async (input) => {
        order.push("put");
        if (failPut) {
          failPut = false;
          throw new ApiError(0, "network", "down");
        }
        return server.api.keysEnvelopePut(input);
      },
    };
    const deps: RotationDeps = {
      provider: node,
      api,
      pocketId: POCKET,
      records: () => records(1),
      save: async (s) => {
        saved = s;
      },
      words: async () => vault,
      keepWords: async (w) => {
        order.push("keep");
        vault = w;
      },
      switchKey: async () => {},
    };
    await expect(
      rotateKey(deps, startRotation(node, { pocketId: POCKET, epoch: 1 })),
    ).rejects.toMatchObject({ code: "network" });
    expect(order).toEqual(["keep", "put"]);
    const resumed = saved as unknown as RotationState;
    expect(resumed.step).toBe("envelope");
    const result = await rotateKey(deps, resumed);
    expect(result.newWords).toEqual(vault);
    const env = server.envelope();
    const opened = await dataKeyFromWords(
      node,
      vault as unknown as string[],
      base64urlToBytes(env?.blob as string),
      2,
    );
    expect(opened).toEqual(resumed.dataKey);
  });

  it("never wraps the new key with words that don't open the current envelope", async () => {
    // Another device rotated earlier with new words: the Pocket's envelope
    // for epoch 1 is theirs; this device still holds older words.
    const server = fakeServer();
    const oldKey = new Uint8Array(32).fill(1);
    const theirs = await newRecoveryWords(node, oldKey, 1);
    server.seed(1, theirs.envelope);
    const stale = (await newRecoveryWords(node, oldKey, 1)).words;
    let vault: string[] | null = stale;
    const result = await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => records(1),
        save: async () => {},
        words: async () => vault,
        keepWords: async (w) => {
          vault = w;
        },
        switchKey: async () => {},
      },
      startRotation(node, { pocketId: POCKET, epoch: 1 }),
    );
    expect(result.newWords).toHaveLength(12);
    expect(result.newWords).not.toEqual(stale);
    expect(vault).toEqual(result.newWords);
    const env = server.envelope();
    expect(env?.epoch).toBe(2);
    await expect(
      dataKeyFromWords(node, stale, base64urlToBytes(env?.blob as string), 2),
    ).rejects.toThrow();
  });

  it("wraps the new key with this device's words when they open the current envelope", async () => {
    const server = fakeServer();
    const oldKey = new Uint8Array(32).fill(1);
    const { words, envelope } = await newRecoveryWords(node, oldKey, 1);
    server.seed(1, envelope);
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const result = await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => records(1),
        save: async () => {},
        words: async () => words,
        keepWords: async () => {},
        switchKey: async () => {},
      },
      state,
    );
    expect(result.newWords).toBeNull();
    const env = server.envelope();
    expect(
      await dataKeyFromWords(
        node,
        words,
        base64urlToBytes(env?.blob as string),
        2,
      ),
    ).toEqual(state.dataKey);
  });

  it("refuses to upload when the store isn't open; at the switch, a store gone sends nothing", async () => {
    const server = fakeServer();
    const deps: RotationDeps = {
      provider: node,
      api: server.api,
      pocketId: POCKET,
      records: () => null,
      save: async () => {},
      words: async () => null,
      keepWords: async () => {},
      switchKey: async () => {},
    };
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    await expect(rotateKey(deps, state)).rejects.toThrow(/isn't open/);
    expect(server.calls).toEqual(["begin 2"]);
    let switched = 0;
    await rotateKey(
      { ...deps, switchKey: async () => void switched++ },
      { ...state, step: "switch" },
    );
    expect(switched).toBe(1);
    expect(server.pushed).toEqual([]);
  });
});

describe("moveToNewKey", () => {
  it("offers every record a stale device holds under the new key, then switches", async () => {
    const server = fakeServer();
    const all = records(3);
    const key = { dataKey: new Uint8Array(32).fill(7), epoch: 2 };
    const order: string[] = [];
    await moveToNewKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => all,
        words: async () => null,
        forgetWords: async () => {},
        switchKey: async (k) => {
          order.push(`switch ${k.epoch} after ${server.pushed.length}`);
        },
      },
      key,
    );
    expect(order).toEqual(["switch 2 after 3"]);
    const keys = await deriveKeys(node, key.dataKey, 2);
    for (const [i, row] of server.pushed.entries()) {
      const r = all[i] as LocalRecord;
      expect(row.epoch).toBe(2);
      const slot = await slotOf(node, keys, r.kind, r.id);
      expect(
        await openRecord(
          node,
          keys,
          { pocketId: POCKET, slot, hlc: row.hlc },
          base64urlToBytes(row.blob),
        ),
      ).toEqual(r);
    }
  });
});

describe("moveToNewKey and the words this device holds", () => {
  const key = { dataKey: new Uint8Array(32).fill(7), epoch: 2 };

  async function move(held: string[] | null, envelopeWords: string[]) {
    const server = fakeServer();
    server.seed(2, await envelopeForWords(node, envelopeWords, key.dataKey, 2));
    const order: string[] = [];
    await moveToNewKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => records(1),
        words: async () => held,
        forgetWords: async () => {
          order.push("forget");
        },
        switchKey: async () => {
          order.push("switch");
        },
      },
      key,
    );
    return order;
  }

  it("forgets words that don't open the new key's envelope, before the switch", async () => {
    const oldKey = new Uint8Array(32).fill(1);
    const held = (await newRecoveryWords(node, oldKey, 1)).words;
    const theirs = (await newRecoveryWords(node, oldKey, 1)).words;
    expect(await move(held, theirs)).toEqual(["forget", "switch"]);
  });

  it("keeps words that still open it", async () => {
    const oldKey = new Uint8Array(32).fill(1);
    const words = (await newRecoveryWords(node, oldKey, 1)).words;
    expect(await move(words, words)).toEqual(["switch"]);
    expect(await move(null, words)).toEqual(["switch"]);
  });
});

describe("writes during the final upload", () => {
  it.each(["handover", "switch"])(
    "offers a late edit before %s",
    async (path) => {
      const server = fakeServer();
      let all = records(1);
      const api: RotationApi = {
        ...server.api,
        syncPush: async (input) => {
          const answer = await server.api.syncPush(input);
          if (all.length === 1) all = records(2);
          return answer;
        },
      };
      let atSwitch = 0;
      const deps = {
        provider: node,
        api,
        pocketId: POCKET,
        records: () => all,
        words: async () => null,
        forgetWords: async () => {},
        keepWords: async () => {},
        save: async () => {},
        switchKey: async () => {
          atSwitch = server.pushed.length;
        },
      };
      const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
      if (path === "handover") await moveToNewKey(deps, state);
      else await rotateKey(deps, { ...state, step: "switch" });
      expect(atSwitch).toBe(2);
    },
  );
});
