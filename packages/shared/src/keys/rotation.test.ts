import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import type { SealedRecordWire } from "../api/relay";
import { base64urlToBytes } from "../crypto/bytes";
import { deriveKeys, openRecord, slotOf } from "../crypto/envelope";
import { node } from "../crypto/test-helpers";
import type { Id } from "../domain/primitives";
import type { LocalRecord } from "../local/types";
import { dataKeyFromWords, newRecoveryWords } from "./first-key";
import {
  type RotationApi,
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
      return { ...body, createdAt: "2026-12-13T10:00:00.000Z" };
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
    const state = startRotation(node, { epoch: 1 });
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
        switchKey: async () => {},
      },
      startRotation(node, { epoch: 1 }),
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
      switchKey: async () => {},
      batchSize: 2,
    };
    await expect(
      rotateKey(deps, startRotation(node, { epoch: 1 })),
    ).rejects.toMatchObject({ code: "network" });
    const resumed = saved as unknown as RotationState;
    expect(resumed.step).toBe("upload");
    expect(resumed.uploaded).toBe(2);
    await rotateKey(deps, resumed);
    expect(server.calls).toEqual([
      "begin 2",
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
    const state = startRotation(node, { epoch: 1 });
    await server.api.keysRotate({ body: { phase: "begin", epoch: 2 } });
    await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        records: () => records(1),
        save: async () => {},
        words: async () => null,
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
        switchKey: async () => {
          switched = true;
        },
      },
      done,
    );
    expect(switched).toBe(true);
  });
});
