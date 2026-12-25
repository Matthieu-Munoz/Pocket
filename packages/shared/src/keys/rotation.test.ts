import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import { type SealedRecordWire, syncPushRequestSchema } from "../api/relay";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import {
  deriveKeys,
  keyProofOf,
  openRecord,
  sealRecord,
  slotOf,
} from "../crypto/envelope";
import { node } from "../crypto/test-helpers";
import type { Id, IsoDate } from "../domain/primitives";
import type { StoreSeed } from "../local/seed";
import { LocalStore } from "../local/store";
import { MemoryAdapter } from "../local/test-support";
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
  type HeldKey,
  moveToNewKey,
  type RotationApi,
  type RotationDeps,
  RotationOfAnotherPocketError,
  RotationOvertakenError,
  type RotationState,
  RotationStoppedError,
  RotationUnsureError,
  recognisedRotation,
  restartRotation,
  rotateKey,
  rotationPocket,
  savedRotationAction,
  setRotationAside,
  showSavedKey,
  startRotation,
} from "./rotation";
import { OlderKeyError } from "./route";

const POCKET = "0193c7a2-5a1b-7c3d-8e4f-123456789abc" as Id;
const DEVICE = "0193c7a2-5a1b-7c3d-8e4f-0000000000aa" as Id;
const OTHER_DEVICE = "0193c7a2-5a1b-7c3d-8e4f-0000000000bb" as Id;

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
  let confirmed = true;
  let pushes = 0;
  /** The keys it was shown, in order: the last is this device's claim. */
  const shown: string[] = [];
  const no = (code: "epoch_stale" | "key_refused" | "key_unconfirmed") =>
    new ApiError(code === "key_refused" ? 403 : 409, code, code);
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
        if (!confirmed) throw no("key_unconfirmed");
        await check(keyEpoch, body.proof);
        pending = { epoch: body.epoch, verifier: body.next as string };
      } else {
        if (!confirmed && body.epoch === keyEpoch) throw no("key_unconfirmed");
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
      // As the client and the server both check it.
      if (!syncPushRequestSchema.safeParse(body).success)
        throw new ApiError(0, "invalid", "invalid");
      calls.push(`push ${body.records.length}`);
      const superseded: { slot: string; hlc: string }[] = [];
      for (const row of body.records) {
        if (confirmed || row.epoch !== keyEpoch)
          await check(row.epoch, body.proof);
        shown.push(body.proof as string);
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
      shown.push(body.proof);
      if (confirmed || body.epoch !== keyEpoch)
        await check(body.epoch, body.proof);
      return { confirmed, allUpdated: true };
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
    shown,
    envelope: () => envelope,
    epoch: () => keyEpoch,
    /** The Pocket as another device left it: `epoch`'s key, and its envelope. */
    async seed(epoch: number, dataKey: Uint8Array, blob?: Uint8Array) {
      keyEpoch = epoch;
      current = Promise.resolve(keyVerifier(await proofOf(dataKey)));
      pending = null;
      if (blob) envelopes.set(epoch, bytesToBase64url(blob));
    },
    /** Whether the Pocket's key is on record. */
    confirm(is: boolean) {
      confirmed = is;
    },
    /** A rotation begun before a begin named its key: every key is refused for it. */
    pendUnnamed(epoch: number) {
      pending = { epoch, verifier: "" };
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
    let saved: RotationState | null = state;
    const deps = {
      ...quiet(server),
      ...held(() => records(2), { fromMemory: [] }),
      deviceId: OTHER_DEVICE,
      save: async (s: RotationState | null) => {
        saved = s;
      },
    };
    // The launch that sees it first keeps it with the rotation and stops,
    // however often it tries.
    for (let i = 0; i < 2; i++)
      await expect(
        rotateKey({ ...deps, launch: "first" }, saved as RotationState),
      ).rejects.toThrow(/can't be read/);
    expect(server.rows.get(row.slot)).toEqual(row);
    expect(server.epoch()).toBe(1);
    await rotateKey({ ...deps, launch: "second" }, saved as RotationState);
    expect(server.epoch()).toBe(2);
    const kept = server.rows.get(row.slot) as SealedRecordWire;
    expect(kept.hlc > row.hlc).toBe(true);
    // The clock names the device that sent it again, the origin the edit's.
    expect(kept.hlc.slice(19)).toBe(OTHER_DEVICE);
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
    ).toEqual({ ...first, hlc: kept.hlc, origin: first.hlc });
  });

  it("begins again under a new key when a row it can't answer stays from one launch to the next", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const first = records(1)[0] as LocalRecord;
    const row = await rowOver(state.dataKey, first, "unreadable");
    server.rows.set(row.slot, row);
    let saved: RotationState | null = state;
    const deps = {
      ...quiet(server),
      // This device's own stored row doesn't open either.
      ...held(() => records(2), { fromMemory: [`${first.kind}:${first.id}`] }),
      save: async (s: RotationState | null) => {
        saved = s;
      },
    };
    await expect(
      rotateKey({ ...deps, launch: "first" }, saved as RotationState),
    ).rejects.toThrow(/can't be read/);
    expect((saved as RotationState).dataKey).toEqual(state.dataKey);
    await rotateKey({ ...deps, launch: "second" }, saved as RotationState);
    expect(server.epoch()).toBe(2);
    expect(saved).toBeNull();
    const proof = await proofOf(state.dataKey);
    await expect(
      server.api.devicesKey({ body: { epoch: 2, proof } }),
    ).rejects.toMatchObject({ code: "key_refused" });
  });

  it("begins again under a new key only before its commit", () => {
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const unread = { slot: { hlc: "x", launch: "first" } };
    for (const step of ["begin", "upload", "envelope"] as const) {
      const again = restartRotation(node, {
        ...state,
        step,
        uploaded: 4,
        unread,
      });
      expect(again).toEqual({ ...state, dataKey: again.dataKey });
      expect(again.dataKey).not.toEqual(state.dataKey);
    }
    for (const step of ["commit", "switch"] as const)
      expect(() => restartRotation(node, { ...state, step })).toThrow();
  });

  it("a device that takes the new key keeps its record under a row that doesn't open, and an unsent edit still to send", async () => {
    const server = fakeServer();
    const dataKey = new Uint8Array(32).fill(7);
    await server.seed(2, dataKey);
    const all = records(2);
    const over = await Promise.all(
      all.map((r) => rowOver(dataKey, r, "unreadable")),
    );
    for (const row of over) server.rows.set(row.slot, row);
    let seed: StoreSeed | null = null;
    await moveToNewKey(
      {
        ...quiet(server),
        ...held(() => all, { unsent: [`tag:${all[0]?.id}`] }),
        forgetWords: async () => {},
        switchKey: async (_key, s) => {
          seed = s;
        },
      },
      { dataKey, epoch: 2 },
    );
    for (const row of over) expect(server.rows.get(row.slot)).toEqual(row);
    const got = seed as unknown as StoreSeed;
    expect(got.rows).toHaveLength(2);
    expect(got.outbox).toEqual([got.rows[0]]);
  });

  it.each(["its own stored row doesn't open", "it opens"])(
    "finishes past its commit over a row that doesn't open, the record left to send in the new store (%s)",
    async (own) => {
      const server = fakeServer();
      const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
      await server.seed(2, state.dataKey);
      const all = records(3);
      const [first, second] = all as [LocalRecord, LocalRecord];
      const over = [
        await rowOver(state.dataKey, first, "unreadable"),
        await rowOver(state.dataKey, second, "unreadable"),
      ];
      for (const row of over) server.rows.set(row.slot, row);
      // The second record has a later version, kept aside for a newer app.
      const aside = {
        ...second,
        v: 99,
        hlc: `1765620001000-0000-${DEVICE}`,
      } as unknown as RawRecord;
      let seed: StoreSeed | null = null;
      let key: Uint8Array | null = null;
      let saved: RotationState | null = state;
      await rotateKey(
        {
          ...quiet(server),
          ...held(() => all, {
            aside: [{ record: aside, reason: "version" }],
            fromMemory: own === "it opens" ? [] : [`tag:${first.id}`],
          }),
          save: async (s) => {
            saved = s;
          },
          switchKey: async (k, s) => {
            key = k.dataKey;
            seed = s;
          },
        },
        { ...state, step: "switch" },
      );
      expect(key).toEqual(state.dataKey);
      expect(saved).toBeNull();
      for (const row of over) expect(server.rows.get(row.slot)).toEqual(row);
      const got = seed as unknown as StoreSeed;
      expect(got.rows).toHaveLength(3);
      // Counted as unsent, and the later one as kept aside.
      expect(got.outbox).toEqual([got.rows[0]]);
      expect(got.quarantine.map((q) => q.hlc)).toEqual([aside.hlc]);
    },
  );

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

describe("a row of the relay that holds an earlier edit", () => {
  it("is sent over again, whatever its clock", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const first = records(1)[0] as LocalRecord;
    const keys = await deriveKeys(node, state.dataKey, 2);
    const slot = await slotOf(node, keys, first.kind, first.id);
    const hlc = `1765620005000-0000-${DEVICE}`;
    const early = { ...first, hlc, origin: `1765610000000-0000-${DEVICE}` };
    const blob = await sealRecord(
      node,
      keys,
      { pocketId: POCKET, slot, hlc },
      early,
    );
    const wire = bytesToBase64url(slot);
    server.rows.set(wire, {
      slot: wire,
      epoch: 2,
      hlc,
      blob: bytesToBase64url(blob),
    });
    await rotateKey(quiet(server), state);
    const kept = server.rows.get(wire) as SealedRecordWire;
    expect(kept.hlc > hlc).toBe(true);
    expect(
      await openRecord(
        node,
        keys,
        { pocketId: POCKET, slot, hlc: kept.hlc },
        base64urlToBytes(kept.blob),
      ),
    ).toMatchObject({ data: first.data, origin: first.hlc });
  });

  it("isn't answered when only one read of it failed", async () => {
    const server = fakeServer();
    const state = startRotation(node, { pocketId: POCKET, epoch: 1 });
    const first = records(1)[0] as LocalRecord;
    const keys = await deriveKeys(node, state.dataKey, 2);
    const slot = await slotOf(node, keys, first.kind, first.id);
    const hlc = `1765620005000-0000-${DEVICE}`;
    const blob = await sealRecord(
      node,
      keys,
      { pocketId: POCKET, slot, hlc },
      { ...first, hlc },
    );
    const row: SealedRecordWire = {
      slot: bytesToBase64url(slot),
      epoch: 2,
      hlc,
      blob: bytesToBase64url(blob),
    };
    server.rows.set(row.slot, row);
    let pulls = 0;
    const api: RotationApi = {
      ...server.api,
      syncPull: async (input) => {
        const page = await server.api.syncPull(input);
        if (++pulls > 1) return page;
        const garbled = bytesToBase64url(new Uint8Array(320).fill(3));
        return {
          ...page,
          records: page.records.map((r) => ({ ...r, blob: garbled })),
        };
      },
    };
    await rotateKey({ ...quiet(server), api }, state);
    expect(server.rows.get(row.slot)).toEqual(row);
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
      rotateKey(
        { ...quiet(server), save },
        { ...state("upload"), uploaded: 2 },
      ),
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

  it("saved without its Pocket, is this one's only by proof", async () => {
    const legacy = { ...state("commit"), pocketId: null };
    const server = fakeServer();
    const whose = async (dataKey: Uint8Array | null, epoch = 1) =>
      rotationPocket(
        { provider: node, api: server.api, pocketId: POCKET },
        legacy,
        dataKey && { epoch, proof: await proofOf(dataKey) },
      );
    // A fitting epoch says nothing: every Pocket counts from 1.
    expect(await whose(OLD_KEY)).toBe("unsure");
    expect(await whose(THEIRS, 2)).toBe("unsure");
    expect(await whose(null)).toBe("unsure");
    expect(await whose(legacy.dataKey, 2)).toBe("this");
    await server.seed(2, legacy.dataKey);
    expect(await whose(null)).toBe("this");
    server.confirm(false);
    expect(await whose(null)).toBe("unsure");
    server.confirm(true);
    await server.seed(2, THEIRS);
    expect(await whose(null)).toBe("unsure");
  });

  it("saved without its Pocket and unproven, is left as it was and starts nothing", async () => {
    const server = fakeServer();
    const { saved, save } = saving();
    let switched = false;
    await expect(
      rotateKey(
        {
          ...quiet(server),
          save,
          switchKey: async () => {
            switched = true;
          },
        },
        { ...state("commit"), pocketId: null },
      ),
    ).rejects.toBeInstanceOf(RotationUnsureError);
    expect([saved, server.calls, switched]).toEqual([[], [], false]);
  });

  it.each(["upload", "envelope", "commit", "switch"] as const)(
    "saved at %s, is kept while the Pocket's key isn't confirmed",
    async (step) => {
      const server = fakeServer();
      await server.seed(2, THEIRS);
      server.confirm(false);
      const api: RotationApi = {
        ...server.api,
        syncPush: async () => {
          throw new ApiError(409, "epoch_stale", "epoch_stale");
        },
        keysEnvelopePut: async () => {
          throw new ApiError(409, "epoch_stale", "epoch_stale");
        },
        keysRotate: async () => {
          throw new ApiError(409, "epoch_stale", "epoch_stale");
        },
      };
      const { saved, save } = saving();
      await expect(
        rotateKey({ ...quiet(server), api, save }, state(step)),
      ).rejects.toBeInstanceOf(RotationUnsureError);
      expect(saved).not.toContain(null);
    },
  );

  it("waits, still saved, when the Pocket's key must be confirmed before it begins", async () => {
    const server = fakeServer();
    const api: RotationApi = {
      ...server.api,
      keysRotate: async () => {
        throw new ApiError(409, "key_unconfirmed", "key_unconfirmed");
      },
    };
    const { saved, save } = saving();
    await expect(
      rotateKey({ ...quiet(server), api, save }, state("begin")),
    ).rejects.toMatchObject({ code: "key_unconfirmed" });
    expect(saved).not.toContain(null);
  });

  it("saved at the switch, uploads nothing once another key took over", async () => {
    const server = fakeServer();
    await server.seed(3, THEIRS);
    await expect(
      rotateKey(quiet(server), state("switch")),
    ).rejects.toBeInstanceOf(RotationOvertakenError);
    expect(server.calls).toEqual([]);
  });

  it("begun before a begin named its key, begins again", async () => {
    const server = fakeServer();
    const from = { ...state("upload"), uploaded: 1 };
    const keys = await deriveKeys(node, from.dataKey, 2);
    const [first] = records(1) as [LocalRecord];
    const slot = await slotOf(node, keys, first.kind, first.id);
    const { hlc } = first;
    const blob = await sealRecord(
      node,
      keys,
      { pocketId: POCKET, slot, hlc },
      first,
    );
    server.rows.set(bytesToBase64url(slot), {
      slot: bytesToBase64url(slot),
      epoch: 2,
      hlc,
      blob: bytesToBase64url(blob),
    });
    server.pendUnnamed(2);
    await rotateKey(quiet(server), from);
    expect(server.calls.filter((c) => c === "begin 2")).toHaveLength(1);
    expect(server.epoch()).toBe(2);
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

it("a record kept aside whose clock no push takes stays here, and the key still changes", async () => {
  const server = fakeServer();
  const [first, second] = records(2) as [LocalRecord, LocalRecord];
  // One has no version here that can be read, the other an older one.
  const odd = [first, records(3)[2] as LocalRecord].map((r) => ({
    record: {
      ...r,
      hlc: `1765620001000-zzzz-${DEVICE}`,
    } as unknown as RawRecord,
    reason: "schema" as const,
  }));
  let seed: StoreSeed | null = null;
  await rotateKey(
    {
      ...quiet(server),
      ...held(() => [first, second], { aside: odd }),
      switchKey: async (_key, s) => {
        seed = s;
      },
    },
    startRotation(node, { pocketId: POCKET, epoch: 1 }),
  );
  expect(server.calls).toContain("push 2");
  expect([...server.rows.values()].map((r) => r.hlc)).toEqual([
    first.hlc,
    second.hlc,
  ]);
  const got = seed as unknown as StoreSeed;
  expect(got.rows).toHaveLength(2);
  expect(got.quarantine.map((q) => q.hlc)).toEqual(
    odd.map((o) => o.record.hlc),
  );
});

it("a pass goes on after a sync brought back the rows it sent under the next key", async () => {
  const server = fakeServer();
  const keys = await deriveKeys(node, OLD_KEY, 1);
  const store = await LocalStore.open(new MemoryAdapter(), node, keys, {
    pocketId: POCKET,
    deviceId: DEVICE,
    wallMs: () => 1765620100000,
    today: () => "2026-12-12" as IsoDate,
    newId: () => DEVICE,
  });
  const at = "2026-12-13T09:00:00.000Z";
  const tags = records(3).map((r) => ({
    ...r,
    data: { ...r.data, createdAt: at, updatedAt: at },
  })) as unknown as LocalRecord[];
  for (const record of tags) {
    const slot = await slotOf(node, keys, record.kind, record.id);
    const { hlc } = record;
    const ctx = { pocketId: POCKET, slot, hlc };
    server.rows.set(bytesToBase64url(slot), {
      slot: bytesToBase64url(slot),
      epoch: 1,
      hlc,
      blob: bytesToBase64url(await sealRecord(node, keys, ctx, record)),
    });
  }
  // The relay answers both epochs' rows while the rotation is under way.
  const catchUp = async () => {
    const { records: rows, seq } = await server.api.syncPull({
      query: { after: 0 },
    });
    await store.applyPulled(
      rows.map((r) => ({
        ...r,
        slot: base64urlToBytes(r.slot),
        blob: base64urlToBytes(r.blob),
      })),
      seq,
      { complete: true },
    );
  };
  await catchUp();
  expect(store.state.records("tag")).toHaveLength(3);
  let seed: StoreSeed | null = null;
  await rotateKey(
    {
      ...quiet(server),
      records: () => store.state.records("tag"),
      carried: async () => {
        const carried = await store.carried();
        expect(carried.unread).toEqual([]);
        expect(store.quarantineCount).toBe(0);
        return carried;
      },
      catchUp,
      switchKey: async (_key, s) => {
        seed = s;
      },
    },
    startRotation(node, { pocketId: POCKET, epoch: 1 }),
  );
  expect(server.epoch()).toBe(2);
  const got = seed as unknown as StoreSeed;
  expect([got.rows.length, got.quarantine.length]).toEqual([3, 0]);
  store.close();
});

describe("a saved rotation at launch", () => {
  const THEIRS = new Uint8Array(32).fill(5);
  const state = (
    step: RotationState["step"],
    pocketId: Id | null = null,
  ): RotationState => ({
    ...startRotation(node, { pocketId: POCKET, epoch: 1 }),
    pocketId,
    step,
  });
  const action = async (
    server: ReturnType<typeof fakeServer>,
    saved: RotationState,
    dataKey: Uint8Array | null = OLD_KEY,
  ) =>
    savedRotationAction(
      { provider: node, api: server.api, pocketId: POCKET },
      saved,
      dataKey && { epoch: 1, proof: await proofOf(dataKey) },
    );

  it("is resumed when it names this Pocket, set aside when it names another", async () => {
    const server = fakeServer();
    expect(await action(server, state("upload", POCKET))).toBe("resume");
    expect(await action(server, state("commit", POCKET))).toBe("resume");
    expect(await action(server, state("begin", OTHER_DEVICE))).toBe("setAside");
  });

  it.each(["begin", "upload", "envelope"] as const)(
    "naming no Pocket, at %s, goes once the relay knows this device's key",
    async (step) => {
      const server = fakeServer();
      expect(await action(server, state(step))).toBe("drop");
      expect(await action(server, state(step), THEIRS)).toBe("setAside");
      expect(await action(server, state(step), null)).toBe("setAside");
      server.confirm(false);
      expect(await action(server, state(step))).toBe("setAside");
    },
  );

  it.each(["commit", "switch"] as const)(
    "naming no Pocket, at %s, is never dropped",
    async (step) => {
      const server = fakeServer();
      const saved = state(step);
      expect(await action(server, saved)).toBe("setAside");
      await server.seed(2, saved.dataKey);
      expect(await action(server, saved, null)).toBe("resume");
    },
  );

  /** The keys shown to the relay, in order; the first one a waiting home shows becomes its budget's. */
  const showing = (server: ReturnType<typeof fakeServer>) => {
    const shown: string[] = [];
    const api: RotationApi = {
      ...server.api,
      devicesKey: async (input) => {
        shown.push(input.body.proof);
        return server.api.devicesKey(input);
      },
    };
    return { server: { ...server, api }, shown };
  };

  it.each(["begin", "commit", "switch"] as const)(
    "at %s, shows the relay the key this device holds first, and last",
    async (step) => {
      const { server, shown } = showing(fakeServer());
      const saved = { ...state(step), epoch: 1 };
      await action(server, saved, THEIRS);
      const held = await proofOf(THEIRS);
      expect(shown).toEqual([held, await proofOf(saved.dataKey), held]);
    },
  );

  it.each(["begin", "upload", "envelope"] as const)(
    "at %s, with no key on this device, shows none",
    async (step) => {
      const { server, shown } = showing(fakeServer());
      const saved = { ...state(step), epoch: 1 };
      expect(await action(server, saved, null)).toBe("setAside");
      expect(shown).toEqual([]);
    },
  );

  /**
   * The server took the commit, this device never heard: the Pocket is at the
   * saved rotation's epoch, holds `row`, and its key isn't confirmed.
   */
  const committed = async (
    saved: RotationState,
    row: "opens" | "doesn't open" | "none",
  ) => {
    const server = fakeServer();
    await server.seed(2, saved.dataKey);
    server.confirm(false);
    const [first] = records(1) as [LocalRecord];
    const keys = await deriveKeys(node, saved.dataKey, 2);
    const slot = await slotOf(node, keys, first.kind, first.id);
    const { hlc } = first;
    const blob =
      row === "opens"
        ? await sealRecord(node, keys, { pocketId: POCKET, slot, hlc }, first)
        : new Uint8Array(320).fill(3);
    const wire = bytesToBase64url(slot);
    if (row !== "none")
      server.rows.set(wire, {
        slot: wire,
        epoch: 2,
        hlc,
        blob: bytesToBase64url(blob),
      });
    return server;
  };
  const oldHeld = async () => ({ epoch: 1, proof: await proofOf(OLD_KEY) });

  describe.each(["commit", "switch"] as const)(
    "at %s, the Pocket at its epoch and its key not confirmed",
    (step) => {
      it.each([null, POCKET])(
        "is resumed, its key shown last, once it opens a row (Pocket named: %s)",
        async (pocketId) => {
          const saved = state(step, pocketId);
          const server = await committed(saved, "opens");
          expect(await action(server, saved)).toBe("resume");
          expect(server.shown).toEqual([
            await proofOf(OLD_KEY),
            await proofOf(saved.dataKey),
          ]);
        },
      );

      it.each(["doesn't open", "none"] as const)(
        "keeps everything, the held key last, when a row %s",
        async (row) => {
          const saved = state(step);
          const server = await committed(saved, row);
          expect(await action(server, saved)).toBe("setAside");
          expect(server.shown.at(-1)).toBe(await proofOf(OLD_KEY));
          const named = state(step, POCKET);
          const other = await committed(named, row);
          expect(await action(other, named)).toBe("resume");
          expect(other.shown).toEqual([]);
        },
      );

      it("goes on to the new key, which is then the one shown", async () => {
        const saved = state(step, POCKET);
        const server = await committed(saved, "opens");
        let key: Uint8Array | null = null;
        const states: (RotationState | null)[] = [];
        await rotateKey(
          {
            ...quiet(server),
            save: async (s) => {
              states.push(s);
            },
            switchKey: async (k) => {
              key = k.dataKey;
            },
          },
          saved,
        );
        expect(key).toEqual(saved.dataKey);
        expect(states.at(-1)).toBeNull();
        expect(server.shown.at(-1)).toBe(await proofOf(saved.dataKey));
      });

      it.each(["doesn't open", "none"] as const)(
        "waits, still saved, when a row %s",
        async (row) => {
          const saved = state(step, POCKET);
          const server = await committed(saved, row);
          const states: (RotationState | null)[] = [];
          let switched = false;
          await expect(
            rotateKey(
              {
                ...quiet(server),
                save: async (s) => {
                  states.push(s);
                },
                switchKey: async () => {
                  switched = true;
                },
              },
              saved,
            ),
          ).rejects.toThrow();
          expect(states).not.toContain(null);
          expect(switched).toBe(false);
          expect(server.pushed).toEqual([]);
        },
      );
    },
  );

  it("says why a saved key can't be told from the relay's rows", async () => {
    const saved = state("commit", POCKET);
    const ask = async (
      server: ReturnType<typeof fakeServer>,
      provider = node,
      s = saved,
      held: HeldKey | null = null,
    ) => showSavedKey({ provider, api: server.api, pocketId: POCKET }, s, held);
    expect(await ask(await committed(saved, "opens"))).toBe("shown");
    expect(await ask(await committed(saved, "none"))).toBe("noRows");
    expect(await ask(await committed(saved, "doesn't open"))).toBe("cantTell");
    expect(await ask(fakeServer())).toBe("notAtEpoch");
    // Before its commit, its key is nobody's.
    const early = { ...saved, step: "envelope" as const };
    expect(await ask(await committed(saved, "opens"), node, early)).toBe(
      "notAtEpoch",
    );
    // This device can't open anything just now, whatever the way it fails.
    const broken = {
      ...node,
      aesGcmOpen: () => Promise.reject(new Error("fault")),
    };
    const server = await committed(saved, "opens");
    expect(await ask(server, broken)).toBe("cantTell");
    expect(server.shown).toEqual([]);
    // It was given another key of that epoch since: nothing is claimed.
    const paired = { epoch: 2, proof: await proofOf(THEIRS) };
    expect(await ask(server, node, saved, paired)).toBe("cantTell");
    expect(server.shown).toEqual([]);
  });

  it("a row it opens counts for nothing once the relay knows another key", async () => {
    const saved = state("commit");
    const server = await committed(saved, "opens");
    await server.seed(2, THEIRS);
    server.confirm(true);
    const deps = { provider: node, api: server.api, pocketId: POCKET };
    const held = await oldHeld();
    expect(await showSavedKey(deps, saved, held)).toBe("refused");
    expect(server.shown.at(-1)).toBe(held.proof);
    expect(await action(server, saved)).toBe("setAside");
  });

  it("set aside, comes back once its key opens a row, before the Pocket's is confirmed", async () => {
    const saved = state("switch");
    const server = await committed(saved, "opens");
    const deps = { provider: node, api: server.api, pocketId: POCKET };
    const early = state("envelope");
    expect(
      await recognisedRotation(deps, [early, saved], await oldHeld()),
    ).toEqual({ state: { ...saved, pocketId: POCKET }, aside: [early] });
    expect(server.shown.at(-1)).toBe(await proofOf(saved.dataKey));
  });

  it("a rotation that names its Pocket is resumed with no relay to ask", async () => {
    const server = fakeServer();
    const down = async () => {
      throw new ApiError(0, "network", "down");
    };
    const api: RotationApi = { ...server.api, me: down, syncPull: down };
    expect(await action({ ...server, api }, state("commit", POCKET))).toBe(
      "resume",
    );
  });

  it("a saved key of an epoch the Pocket isn't at is never shown", async () => {
    const { server, shown } = showing(fakeServer());
    expect(await action(server, state("commit"), null)).toBe("setAside");
    expect(await action(server, state("switch"), null)).toBe("setAside");
    expect(shown).toEqual([]);
  });

  it("set aside, is asked about after the key this device holds", async () => {
    const { server, shown } = showing(fakeServer());
    const [early, late] = [
      { ...state("envelope"), epoch: 1 },
      { ...state("commit"), epoch: 1 },
    ];
    const held = { epoch: 1, proof: await proofOf(THEIRS) };
    const deps = { provider: node, api: server.api, pocketId: POCKET };
    expect(await recognisedRotation(deps, [early, late], held)).toBeNull();
    expect(shown).toEqual([
      held.proof,
      await proofOf(late.dataKey),
      held.proof,
    ]);
  });

  it("stays where it is when the relay can't be asked", async () => {
    const server = fakeServer();
    const api: RotationApi = {
      ...server.api,
      devicesKey: async () => {
        throw new ApiError(0, "network", "down");
      },
    };
    await expect(
      action({ ...server, api }, state("commit")),
    ).rejects.toMatchObject({
      code: "network",
    });
  });

  it("set aside, is kept beside the others and comes back once its key is the Pocket's", async () => {
    const [a, b, other] = [
      state("commit"),
      state("switch"),
      state("switch", OTHER_DEVICE),
    ] as const;
    let aside: RotationState[] = [];
    for (const s of [a, b, other, { ...a, step: "switch" as const }])
      aside = setRotationAside(aside, s);
    expect(aside).toEqual([b, other, { ...a, step: "switch" }]);
    const server = fakeServer();
    const deps = { provider: node, api: server.api, pocketId: POCKET };
    expect(await recognisedRotation(deps, aside, null)).toBeNull();
    await server.seed(2, other.dataKey);
    expect(await recognisedRotation(deps, aside, null)).toBeNull();
    await server.seed(2, b.dataKey);
    expect(await recognisedRotation(deps, aside, null)).toEqual({
      state: { ...b, pocketId: POCKET },
      aside: [other, { ...a, step: "switch" }],
    });
  });
});
