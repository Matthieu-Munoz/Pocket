import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import type { SealedRecordWire } from "../api/relay";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import {
  deriveKeys,
  keyProofOf,
  openRecord,
  sealRecord,
  slotOf,
} from "../crypto/envelope";
import { node } from "../crypto/test-helpers";
import type { Id } from "../domain/primitives";
import type { StoreSeed } from "../local/seed";
import type {
  CarriedRows,
  LocalRecord,
  RawRecord,
  StoreMeta,
} from "../local/types";
import { keyVerifier } from "./envelope-tag";
import {
  dataKeyFromWords,
  envelopeForWords,
  newRecoveryWords,
} from "./first-key";
import {
  isOvertaken,
  isRotationOf,
  moveToNewKey,
  type RotationApi,
  type RotationDeps,
  RotationOfAnotherPocketError,
  RotationOvertakenError,
  type RotationState,
  RotationStoppedError,
  rotateKey,
  startRotation,
} from "./rotation";
import { OlderKeyError } from "./route";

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

/** The key this device holds before the rotation, epoch 1's. */
const OLD_KEY = new Uint8Array(32).fill(1);
const proofOf = (dataKey: Uint8Array) => keyProofOf(node, dataKey);

/** An open store holding `read()`'s records under epoch 1's key, as the platform hands it. */
function held(
  read: () => readonly LocalRecord[] | null,
  extra: Partial<CarriedRows> = {},
) {
  return {
    records: read,
    carried: async (): Promise<CarriedRows | null> => {
      const all = read();
      return (
        all && {
          records: all as unknown as RawRecord[],
          aside: [],
          unread: [],
          meta: META,
          ...extra,
        }
      );
    },
    held: async () => ({ epoch: 1, proof: await proofOf(OLD_KEY) }),
  };
}

const META: StoreMeta = {
  pocketId: POCKET,
  deviceId: DEVICE,
  epoch: 1,
  lastHlc: `1765620000000-0001-${DEVICE}`,
  clockOffsetMs: 0,
  lastPulledAt: "2026-12-13T09:00:00.000Z",
  tombstonesWipedOn: null,
};

/** The relay as the rotation sees it: proofs checked, the newest row per slot kept. */
function fakeServer(opts: { failPushAt?: number } = {}) {
  const calls: string[] = [];
  const pushed: SealedRecordWire[] = [];
  const rows = new Map<string, SealedRecordWire>();
  let envelope: { epoch: number; blob: string } | null = null;
  const envelopes = new Map<number, string>();
  let keyEpoch = 1;
  let current = proofOf(OLD_KEY).then(keyVerifier);
  let pending: { epoch: number; verifier: string } | null = null;
  let pushes = 0;
  const no = (code: "epoch_stale" | "key_refused") =>
    new ApiError(code === "epoch_stale" ? 409 : 403, code, code);
  const check = async (epoch: number, proof: string | undefined) => {
    const verifier =
      epoch === keyEpoch
        ? await current
        : epoch === pending?.epoch
          ? pending.verifier
          : null;
    if (verifier === null) throw no("epoch_stale");
    if (!proof || keyVerifier(proof) !== verifier) throw no("key_refused");
  };
  const epochs = () => ({ keyEpoch, pendingKeyEpoch: pending?.epoch ?? null });
  const api: RotationApi = {
    async keysRotate({ body }) {
      calls.push(`${body.phase} ${body.epoch}`);
      if (body.phase === "begin") {
        if (body.epoch !== keyEpoch + 1) throw no("epoch_stale");
        await check(keyEpoch, body.proof);
        pending = { epoch: body.epoch, verifier: body.next as string };
      } else {
        await check(body.epoch, body.proof);
        if (pending?.epoch === body.epoch) {
          keyEpoch = body.epoch;
          current = Promise.resolve(pending.verifier);
          pending = null;
        }
      }
      return epochs();
    },
    async syncPush({ body }) {
      pushes++;
      if (opts.failPushAt === pushes) throw new ApiError(0, "network", "down");
      calls.push(`push ${body.records.length}`);
      const superseded: { slot: string; hlc: string }[] = [];
      for (const row of body.records) {
        await check(row.epoch, body.proof);
        const stored = rows.get(row.slot);
        if (stored && stored.hlc > row.hlc)
          superseded.push({ slot: row.slot, hlc: stored.hlc });
        else rows.set(row.slot, row);
      }
      pushed.push(...body.records);
      return { seq: pushed.length, superseded };
    },
    async syncPull() {
      calls.push("pull");
      return { records: [...rows.values()], seq: pushed.length, more: false };
    },
    async devicesKey({ body }) {
      await check(body.epoch, body.proof);
      return { confirmed: true };
    },
    async keysEnvelopePut({ body }) {
      calls.push(`envelope ${body.epoch}`);
      await check(body.epoch, body.proof);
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
      return { pocket: epochs() };
    },
  };
  return {
    api,
    calls,
    pushed,
    rows,
    envelope: () => envelope,
    epoch: () => keyEpoch,
    /** The Pocket as another device left it: `epoch`'s key, and its envelope. */
    async seed(epoch: number, dataKey: Uint8Array, blob?: Uint8Array) {
      keyEpoch = epoch;
      current = Promise.resolve(keyVerifier(await proofOf(dataKey)));
      pending = null;
      if (blob) envelopes.set(epoch, bytesToBase64url(blob));
    },
    /** Another device's rotation, begun and not finished; null: ended by the server. */
    async pend(epoch: number, dataKey: Uint8Array | null) {
      pending = dataKey && {
        epoch,
        verifier: keyVerifier(await proofOf(dataKey)),
      };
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
        ...held(() => all),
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
        ...held(() => records(1)),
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
      ...held(() => all),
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
    const next = keyVerifier(await proofOf(state.dataKey));
    await server.api.keysRotate({
      body: { phase: "begin", epoch: 2, proof: await proofOf(OLD_KEY), next },
    });
    await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        ...held(() => records(1)),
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
        ...held(() => []),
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
        ...held(() =>
          caughtUp < 2
            ? all
            : [edited, ...all.slice(1), ...records(5).slice(4)],
        ),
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
        ...held(() => all),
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
      ...held(() => records(1)),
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
    await server.seed(1, OLD_KEY, theirs.envelope);
    const stale = (await newRecoveryWords(node, oldKey, 1)).words;
    let vault: string[] | null = stale;
    const result = await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        ...held(() => records(1)),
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
    await server.seed(1, OLD_KEY, envelope);
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const result = await rotateKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        ...held(() => records(1)),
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
      ...held(() => null),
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
    await server.seed(2, key.dataKey);
    const order: string[] = [];
    await moveToNewKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        ...held(() => all),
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

  async function move(
    kept: string[] | null,
    envelopeWords: string[],
    opened: string[] | null = null,
  ) {
    const server = fakeServer();
    await server.seed(
      2,
      key.dataKey,
      await envelopeForWords(node, envelopeWords, key.dataKey, 2),
    );
    const order: string[] = [];
    await moveToNewKey(
      {
        provider: node,
        api: server.api,
        pocketId: POCKET,
        ...held(() => records(1)),
        words: async () => kept,
        opened,
        forgetWords: async () => {
          order.push("forget");
        },
        doubtWords: async () => {
          order.push("doubt");
        },
        switchKey: async () => {
          order.push("switch");
        },
      },
      key,
    );
    return order;
  }

  it("marks words that don't open the new key's envelope as to check, never deletes them for it", async () => {
    const kept = (await newRecoveryWords(node, OLD_KEY, 1)).words;
    const theirs = (await newRecoveryWords(node, OLD_KEY, 1)).words;
    expect(await move(kept, theirs)).toEqual(["doubt", "switch"]);
  });

  it("forgets them once other words, just typed, opened that envelope", async () => {
    const kept = (await newRecoveryWords(node, OLD_KEY, 1)).words;
    const typed = (await newRecoveryWords(node, OLD_KEY, 1)).words;
    expect(await move(kept, typed, typed)).toEqual(["forget", "switch"]);
  });

  it("keeps words that still open it", async () => {
    const words = (await newRecoveryWords(node, OLD_KEY, 1)).words;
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
        ...held(() => all),
        words: async () => null,
        forgetWords: async () => {},
        keepWords: async () => {},
        save: async () => {},
        switchKey: async () => {
          atSwitch = server.pushed.length;
        },
      };
      const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
      if (path === "handover") {
        await server.seed(2, state.dataKey);
        await moveToNewKey(deps, state);
      } else await rotateKey(deps, { ...state, step: "switch" });
      expect(atSwitch).toBe(2);
    },
  );
});

describe("the proofs a rotation sends", () => {
  it("begins with the current key's and names the next, then writes with the new key's", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const [current, next] = [
      await proofOf(OLD_KEY),
      await proofOf(state.dataKey),
    ];
    const seen: unknown[] = [];
    const api: RotationApi = {
      ...server.api,
      keysRotate: (input) => {
        seen.push(input.body);
        return server.api.keysRotate(input);
      },
      syncPush: (input) => {
        seen.push(input.body.proof);
        return server.api.syncPush(input);
      },
      keysEnvelopePut: (input) => {
        seen.push(input.body.proof);
        return server.api.keysEnvelopePut(input);
      },
    };
    await rotateKey({ ...quiet(server), api }, state);
    expect(seen).toEqual([
      { phase: "begin", epoch: 2, proof: current, next: keyVerifier(next) },
      next,
      next,
      { phase: "commit", epoch: 2, proof: next },
    ]);
  });
});

/** Deps that note nothing, over an open store of two records. */
function quiet(server: ReturnType<typeof fakeServer>): RotationDeps {
  return {
    provider: node,
    api: server.api,
    pocketId: POCKET,
    ...held(() => records(2)),
    save: async () => {},
    words: async () => null,
    keepWords: async () => {},
    switchKey: async () => {},
  };
}

describe("a record the relay holds a newer row for", () => {
  /** A row in the slot of `record` under `keys`, `body` or bytes nobody opens. */
  async function rowOver(
    dataKey: Uint8Array,
    record: LocalRecord,
    body: "readable" | "unreadable",
  ): Promise<SealedRecordWire> {
    const keys = await deriveKeys(node, dataKey, 2);
    const slot = await slotOf(node, keys, record.kind, record.id);
    const hlc = `1765620005000-0000-${DEVICE}`;
    const blob =
      body === "readable"
        ? await sealRecord(
            node,
            keys,
            { pocketId: POCKET, slot, hlc },
            { ...record, hlc },
          )
        : new Uint8Array(320).fill(3);
    return {
      slot: bytesToBase64url(slot),
      epoch: 2,
      hlc,
      blob: bytesToBase64url(blob),
    };
  }

  it("counts as sent once the row that won is read back", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const first = records(1)[0] as LocalRecord;
    const row = await rowOver(state.dataKey, first, "readable");
    server.rows.set(row.slot, row);
    await rotateKey(quiet(server), state);
    expect(server.calls).toEqual([
      "begin 2",
      "push 2",
      "pull",
      "envelope 2",
      "commit 2",
    ]);
    expect(server.rows.get(row.slot)).toEqual(row);
  });

  it("goes up again above a row that doesn't open", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const first = records(1)[0] as LocalRecord;
    const row = await rowOver(state.dataKey, first, "unreadable");
    server.rows.set(row.slot, row);
    await rotateKey(quiet(server), state);
    const kept = server.rows.get(row.slot) as SealedRecordWire;
    expect(kept.hlc > row.hlc).toBe(true);
    const keys = await deriveKeys(node, state.dataKey, 2);
    expect(
      await openRecord(
        node,
        keys,
        {
          pocketId: POCKET,
          slot: base64urlToBytes(kept.slot),
          hlc: kept.hlc,
        },
        base64urlToBytes(kept.blob),
      ),
    ).toEqual({ ...first, hlc: kept.hlc });
  });

  it("stops before the commit, the store untouched, when the relay's row can't be read at all", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const first = records(1)[0] as LocalRecord;
    const row = await rowOver(state.dataKey, first, "unreadable");
    let switched = false;
    const api: RotationApi = {
      ...server.api,
      syncPush: async (input) => ({
        ...(await server.api.syncPush(input)),
        superseded: [{ slot: row.slot, hlc: row.hlc }],
      }),
      syncPull: async () => ({ records: [row], seq: 1, more: false }),
    };
    await expect(
      rotateKey(
        {
          ...quiet(server),
          api,
          switchKey: async () => {
            switched = true;
          },
        },
        state,
      ),
    ).rejects.toThrow(/can't be read/);
    expect(switched).toBe(false);
    expect(server.epoch()).toBe(1);
  });
});

describe("a rotation that can't go on as saved", () => {
  const saving = () => {
    const saved: (RotationState | null)[] = [];
    return {
      saved,
      save: async (s: RotationState | null) => {
        saved.push(s);
      },
    };
  };
  const state = (step: RotationState["step"]): RotationState => ({
    ...startRotation(node, { pocketId: POCKET, epoch: 1 }),
    step,
  });
  const THEIRS = new Uint8Array(32).fill(5);

  it.each(["begin", "upload", "envelope", "commit", "switch"] as const)(
    "saved at %s, is dropped once another device's key has its epoch",
    async (step) => {
      const server = fakeServer();
      await server.seed(2, THEIRS);
      const { saved, save } = saving();
      await expect(
        rotateKey({ ...quiet(server), save }, state(step)),
      ).rejects.toBeInstanceOf(RotationOvertakenError);
      expect(saved.at(-1)).toBeNull();
    },
  );

  it("is dropped when another device's rotation replaced it at the same epoch", async () => {
    const server = fakeServer();
    await server.pend(2, THEIRS);
    const { saved, save } = saving();
    await expect(
      rotateKey({ ...quiet(server), save }, state("upload")),
    ).rejects.toBeInstanceOf(RotationOvertakenError);
    expect(saved.at(-1)).toBeNull();
    expect(server.pushed).toEqual([]);
  });

  it("begins again when the server ended it and the current key still stands", async () => {
    const server = fakeServer();
    await rotateKey(quiet(server), state("commit"));
    expect(server.calls).toEqual([
      "commit 2",
      "begin 2",
      "push 2",
      "envelope 2",
      "commit 2",
    ]);
    expect(server.epoch()).toBe(2);
  });

  it("never begins from a key older than the Pocket's: the device pairs first", async () => {
    const server = fakeServer();
    await server.seed(2, THEIRS);
    const from = startRotation(node, { pocketId: POCKET, epoch: 2 });
    await expect(rotateKey(quiet(server), from)).rejects.toBeInstanceOf(
      RotationOvertakenError,
    );
    expect(server.calls).toEqual([]);
  });

  it("is never resumed for another Pocket", async () => {
    const server = fakeServer();
    const { saved, save } = saving();
    const other = "0193c7a2-5a1b-7c3d-8e4f-0000000000bb" as Id;
    await expect(
      rotateKey(
        { ...quiet(server), save },
        { ...state("commit"), pocketId: other },
      ),
    ).rejects.toBeInstanceOf(RotationOfAnotherPocketError);
    expect(saved).toEqual([]);
    expect(server.calls).toEqual([]);
  });

  it("saved without its Pocket, is resumed only with a key that fits it", async () => {
    const legacy = { ...state("commit"), pocketId: null };
    const server = fakeServer();
    const deps = { provider: node, api: server.api, pocketId: POCKET };
    const proof = await proofOf(THEIRS);
    expect(await isRotationOf(deps, legacy, { epoch: 1, proof })).toBe(true);
    expect(await isRotationOf(deps, legacy, { epoch: 2, proof })).toBe(false);
    expect(
      await isRotationOf(deps, legacy, {
        epoch: 2,
        proof: await proofOf(legacy.dataKey),
      }),
    ).toBe(true);
    await server.seed(2, legacy.dataKey);
    expect(await isRotationOf(deps, legacy, null)).toBe(true);
    await server.seed(2, THEIRS);
    expect(await isRotationOf(deps, legacy, null)).toBe(false);
  });

  it("stops at once when told to, and saves nothing after", async () => {
    const server = fakeServer();
    const { saved, save } = saving();
    let active = true;
    const api: RotationApi = {
      ...server.api,
      syncPush: async (input) => {
        const answer = await server.api.syncPush(input);
        active = false;
        saved.length = 0;
        return answer;
      },
    };
    await expect(
      rotateKey(
        { ...quiet(server), api, save, active: () => active },
        state("begin"),
      ),
    ).rejects.toBeInstanceOf(RotationStoppedError);
    expect(saved).toEqual([]);
    expect(server.epoch()).toBe(1);
  });
});

describe("isOvertaken", () => {
  const pocket = (keyEpoch: number, pendingKeyEpoch: number | null = null) => ({
    keyEpoch,
    pendingKeyEpoch,
  });
  it("reads the Pocket's epochs and whose key they are", () => {
    const at2 = { epoch: 2 };
    expect(isOvertaken(at2, pocket(3), null)).toBe(true);
    expect(isOvertaken(at2, pocket(2), false)).toBe(true);
    expect(isOvertaken(at2, pocket(2), true)).toBe(false);
    // Nothing says whose: it may hold the only copy of the key.
    expect(isOvertaken(at2, pocket(2), null)).toBe(false);
    expect(isOvertaken(at2, pocket(1, 2), false)).toBe(true);
    expect(isOvertaken(at2, pocket(1, 2), true)).toBe(false);
    expect(isOvertaken(at2, pocket(1), null)).toBe(false);
  });
});

describe("moveToNewKey and an older key", () => {
  it("refuses it before anything is sent or changed", async () => {
    const server = fakeServer();
    let switched = false;
    await expect(
      moveToNewKey(
        {
          provider: node,
          api: server.api,
          pocketId: POCKET,
          ...held(() => records(1)),
          held: async () => ({ epoch: 3, proof: await proofOf(OLD_KEY) }),
          words: async () => null,
          forgetWords: async () => {},
          switchKey: async () => {
            switched = true;
          },
        },
        { dataKey: OLD_KEY, epoch: 1 },
      ),
    ).rejects.toBeInstanceOf(OlderKeyError);
    expect(server.calls).toEqual([]);
    expect(switched).toBe(false);
  });
});

describe("what the new store starts from", () => {
  it("is every record and row kept aside, sealed under the new key, with the old store's clocks", async () => {
    const server = fakeServer();
    const newer = {
      ...(records(4)[3] as unknown as RawRecord),
      v: 9,
      hlc: `1765620001000-0000-${DEVICE}`,
    };
    const unread = {
      slot: new Uint8Array(16).fill(9),
      epoch: 1,
      hlc: newer.hlc,
      blob: new Uint8Array(96),
      reason: "decrypt" as const,
    };
    let seed: StoreSeed | null = null;
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    await rotateKey(
      {
        ...quiet(server),
        ...held(() => records(2), {
          aside: [{ record: newer, reason: "version" }],
          unread: [unread],
        }),
        switchKey: async (_key, s) => {
          seed = s;
        },
      },
      state,
    );
    // The record a newer app wrote goes up with the others.
    expect(server.calls).toContain("push 3");
    const got = seed as unknown as StoreSeed;
    expect(got.rows).toHaveLength(2);
    expect(got.quarantine.map((q) => q.reason)).toEqual(["version", "decrypt"]);
    expect(got.quarantine[1]).toEqual(unread);
    expect(got.meta).toMatchObject({
      epoch: 2,
      lastPulledAt: null,
      pulledOnce: true,
    });
  });
});
