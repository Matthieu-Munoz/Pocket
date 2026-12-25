// A rotation the phone kept, some in the form the released app wrote them
// (no `pocketId`), against a relay that knows one key as its Pocket's.
import {
  ApiError,
  bytesToBase64url,
  type Id,
  keyProofOf,
  type MeResponse,
  ROTATION_STEPS,
  type RotationState,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  createRotationStore,
  ROTATION_ASIDE_ITEM,
  ROTATION_ITEM,
} from "./rotation-store";
import { rotationAtSignOut, settleSavedRotation } from "./saved-rotation";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const OTHER = "0190a000-0000-7000-8000-000000000002" as Id;
const OLD = new Uint8Array(32).fill(1);
const NEW = new Uint8Array(32).fill(2);

type World = {
  /** The Pocket's key on the relay, and its epoch. */
  current: { epoch: number; dataKey: Uint8Array };
  /** A begun rotation's key and epoch there. */
  pending?: { epoch: number; dataKey: Uint8Array };
  /** The key kept on this phone; null: none. */
  held?: { epoch: number; dataKey: Uint8Array } | null;
  offline?: boolean;
};

function world(w: World) {
  const items = new Map<string, string>();
  const rotations = createRotationStore({
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => void items.set(k, v),
    deleteItemAsync: async (k) => void items.delete(k),
  });
  const proofOf = (k: { dataKey: Uint8Array }) =>
    keyProofOf(provider, k.dataKey);
  const held = w.held === undefined ? { epoch: 1, dataKey: OLD } : w.held;
  const shown: number[] = [];
  const api = {
    devicesKey: async ({
      body,
    }: {
      body: { epoch: number; proof: string };
    }) => {
      if (w.offline) throw new ApiError(0, "network", "down");
      shown.push(body.epoch);
      const known = [w.current, w.pending].find((k) => k?.epoch === body.epoch);
      if (!known) throw new ApiError(409, "epoch_stale", "stale");
      if ((await proofOf(known)) !== body.proof)
        throw new ApiError(409, "key_refused", "refused");
      return { confirmed: true };
    },
    me: async () => {
      if (w.offline) throw new ApiError(0, "network", "down");
      return {
        pocket: {
          id: POCKET,
          keyEpoch: w.current.epoch,
          pendingKeyEpoch: w.pending?.epoch ?? null,
        },
      } as MeResponse;
    },
  };
  const deps = {
    provider,
    api: api as never,
    rotations,
    held: async () =>
      held && {
        pocketId: POCKET,
        key: { epoch: held.epoch, proof: await proofOf(held) },
      },
    claim: async () => {
      if (w.offline) throw new ApiError(0, "network", "down");
      if (!held) return "none" as const;
      const mine =
        held.epoch === w.current.epoch &&
        (await proofOf(held)) === (await proofOf(w.current));
      return mine ? ("held" as const) : ("other" as const);
    },
  };
  Object.assign(api, {
    syncPull: async () => ({ records: [], seq: 0, more: false }),
  });
  return { items, rotations, deps, shown };
}

/** As the app released before this one kept it. */
const released = (step: string, dataKey = NEW, epoch = 2) =>
  JSON.stringify({
    epoch,
    step,
    uploaded: 3,
    newWords: null,
    key: bytesToBase64url(dataKey),
  });

const state = (over: Partial<RotationState> = {}): RotationState => ({
  pocketId: POCKET,
  epoch: 2,
  dataKey: NEW,
  step: "upload",
  uploaded: 3,
  newWords: null,
  ...over,
});

describe("a rotation saved here, at launch", () => {
  it("nothing saved: the relay isn't asked", async () => {
    const w = world({ current: { epoch: 1, dataKey: OLD }, offline: true });
    expect(await settleSavedRotation(w.deps)).toBeNull();
  });

  it.each(ROTATION_STEPS)(
    "of the released app at `%s`, its key known to the relay: goes on",
    async (step) => {
      const done = step === "switch";
      const w = world(
        done
          ? { current: { epoch: 2, dataKey: NEW }, held: null }
          : {
              current: { epoch: 1, dataKey: OLD },
              pending: { epoch: 2, dataKey: NEW },
            },
      );
      w.items.set(ROTATION_ITEM, released(step));
      expect(await settleSavedRotation(w.deps)).toMatchObject({ step });
      expect(w.items.has(ROTATION_ITEM)).toBe(true);
    },
  );

  it.each(["begin", "upload", "envelope"])(
    "of the released app at `%s`, unknown to the relay while this phone's key is the Pocket's: its key was never one, it goes",
    async (step) => {
      const w = world({ current: { epoch: 1, dataKey: OLD } });
      w.items.set(ROTATION_ITEM, released(step));
      expect(await settleSavedRotation(w.deps)).toBeNull();
      expect(w.items.size).toBe(0);
    },
  );

  it.each(["commit", "switch"])(
    "of the released app at `%s`, unknown to the relay: set aside with its key, never deleted",
    async (step) => {
      const w = world({ current: { epoch: 1, dataKey: OLD } });
      w.items.set(ROTATION_ITEM, released(step));
      expect(await settleSavedRotation(w.deps)).toBeNull();
      expect(w.items.has(ROTATION_ITEM)).toBe(false);
      expect((await w.rotations.aside())[0]?.dataKey).toEqual(NEW);
    },
  );

  it("another Pocket's: set aside, never resumed here", async () => {
    const w = world({ current: { epoch: 1, dataKey: OLD } });
    await w.rotations.save(state({ pocketId: OTHER }));
    expect(await settleSavedRotation(w.deps)).toBeNull();
    expect(await w.rotations.aside()).toHaveLength(1);
  });

  it("offline: it stays where it is, and the error goes up", async () => {
    const w = world({ current: { epoch: 1, dataKey: OLD }, offline: true });
    w.items.set(ROTATION_ITEM, released("commit"));
    await expect(settleSavedRotation(w.deps)).rejects.toThrow();
    expect(w.items.get(ROTATION_ITEM)).toBe(released("commit"));
  });

  it("one set aside whose key turns out to be the Pocket's: taken back", async () => {
    const w = world({ current: { epoch: 2, dataKey: NEW } });
    w.items.set(ROTATION_ITEM, released("switch"));
    await w.rotations.setAside(state({ step: "switch", pocketId: null }));
    expect(await settleSavedRotation(w.deps)).toMatchObject({
      step: "switch",
      pocketId: POCKET,
    });
    expect(w.items.has(ROTATION_ITEM)).toBe(true);
    expect(w.items.has(ROTATION_ASIDE_ITEM)).toBe(false);
  });
});

describe("a rotation saved here, at a sign-out", () => {
  const at = (w: ReturnType<typeof world>) =>
    rotationAtSignOut({ ...w.deps, timeoutMs: 20 });

  it("this Pocket's: set aside under its name once the budget has gone, not before", async () => {
    const w = world({
      current: { epoch: 1, dataKey: OLD },
      pending: { epoch: 2, dataKey: NEW },
    });
    w.items.set(ROTATION_ITEM, released("upload"));
    const settle = await at(w);
    expect(w.items.has(ROTATION_ITEM)).toBe(true);
    await settle();
    expect(w.items.has(ROTATION_ITEM)).toBe(false);
    expect(await w.rotations.aside()).toMatchObject([{ pocketId: POCKET }]);
  });

  it("offline, or no answer in time: set aside, naming no Pocket", async () => {
    const w = world({ current: { epoch: 1, dataKey: OLD }, offline: true });
    w.items.set(ROTATION_ITEM, released("commit"));
    await (await at(w))();
    expect(await w.rotations.aside()).toMatchObject([
      { pocketId: null, step: "commit" },
    ]);

    const slow = world({ current: { epoch: 1, dataKey: OLD } });
    slow.items.set(ROTATION_ITEM, released("commit"));
    slow.deps.api = { me: () => new Promise(() => {}) } as never;
    await (await at(slow))();
    expect(await slow.rotations.aside()).toHaveLength(1);
  });

  it("nothing saved: nothing to do", async () => {
    const w = world({ current: { epoch: 1, dataKey: OLD }, offline: true });
    await (await at(w))();
    expect(w.items.size).toBe(0);
  });
});

it.each([
  ["the Pocket still at the key before", 1, OLD, false],
  ["the Pocket at its key", 2, NEW, true],
])(
  "a rotation saved at its commit, %s: whether the kept key has been passed",
  async (_when, epoch, dataKey, expected) => {
    const pending = epoch === 1 ? { epoch: 2, dataKey: NEW } : undefined;
    const { rotations, deps } = world({ current: { epoch, dataKey }, pending });
    await rotations.save(state({ step: "commit" }));
    const said: boolean[] = [];
    const savedKeyShown = (shown: boolean) => void said.push(shown);
    const found = await settleSavedRotation({ ...deps, savedKeyShown });
    expect(found?.step).toBe("commit");
    expect(said).toEqual([expected]);
  },
);

it("a rotation whose key this phone keeps already: its own key isn't passed", async () => {
  const now = { epoch: 2, dataKey: NEW };
  const { rotations, deps } = world({ current: now, held: now });
  await rotations.save(state({ step: "switch" }));
  const said: boolean[] = [];
  const savedKeyShown = (shown: boolean) => void said.push(shown);
  await settleSavedRotation({ ...deps, savedKeyShown });
  expect(said).toEqual([false]);
});
