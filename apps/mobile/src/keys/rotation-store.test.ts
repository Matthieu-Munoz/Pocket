import {
  bytesToBase64url,
  type Id,
  ROTATION_STEPS,
  type RotationState,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import {
  ASIDE_NEVER_ASKED_MAX,
  createRotationStore,
  ROTATION_ASIDE_ITEM,
  ROTATION_ITEM,
} from "./rotation-store";

function memory(): SecureStoreLike & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

const STATE: RotationState = {
  pocketId: "0193c7a2-5a1b-7c3d-8e4f-123456789abc" as Id,
  epoch: 2,
  dataKey: new Uint8Array(32).fill(5),
  step: "upload",
  uploaded: 400,
  newWords: null,
};

/** Its commit was never sent. */
const NEVER = { ...STATE, asked: false };

describe("a rotation in progress on the phone", () => {
  it("survives the app being closed: saved in SecureStore, read back as it was", async () => {
    const secure = memory();
    const store = createRotationStore(secure);
    expect(await store.read()).toBeNull();
    await store.save(STATE);
    expect(secure.items.has(ROTATION_ITEM)).toBe(true);
    expect(await createRotationStore(secure).read()).toEqual(NEVER);
  });

  it("is removed once done (null)", async () => {
    const secure = memory();
    const store = createRotationStore(secure);
    await store.save(STATE);
    await store.save(null);
    expect(secure.items.has(ROTATION_ITEM)).toBe(false);
  });

  it("an unreadable item reads as none", async () => {
    const secure = memory();
    secure.items.set(ROTATION_ITEM, "{");
    expect(await createRotationStore(secure).read()).toBeNull();
  });

  it("an unreadable item stays kept when another rotation begins", async () => {
    const secure = memory();
    secure.items.set(ROTATION_ITEM, "{");
    const store = createRotationStore(secure);
    await store.save(STATE);
    expect(await store.read()).toEqual(NEVER);
    expect(JSON.parse(secure.items.get(ROTATION_ASIDE_ITEM) ?? "")).toEqual([
      "{",
    ]);
    expect(await store.aside()).toEqual([]);
  });

  it.each(ROTATION_STEPS)(
    "reads what the released app saved at `%s`, naming no Pocket",
    async (step) => {
      const secure = memory();
      const { pocketId: _, dataKey, ...rest } = { ...STATE, step };
      secure.items.set(
        ROTATION_ITEM,
        JSON.stringify({ ...rest, key: bytesToBase64url(dataKey) }),
      );
      expect(await createRotationStore(secure).read()).toEqual({
        ...STATE,
        step,
        pocketId: null,
        // Before its commit, that app didn't say whether it was sent once.
        ...(step === "commit" || step === "switch" ? { asked: true } : {}),
      });
    },
  );

  it("set aside: in its own item before it stops being under way, and back again", async () => {
    const secure = memory();
    const store = createRotationStore(secure);
    await store.save({ ...STATE, pocketId: null });
    const order: string[] = [];
    const [set, del] = [secure.setItemAsync, secure.deleteItemAsync];
    secure.setItemAsync = async (k, v) => {
      order.push(`set ${k}`);
      await set(k, v);
    };
    secure.deleteItemAsync = async (k) => {
      order.push(`delete ${k}`);
      await del(k);
    };
    await store.setAside(
      { ...STATE, pocketId: null },
      { pocketId: STATE.pocketId },
    );
    expect(order).toEqual([
      `set ${ROTATION_ASIDE_ITEM}`,
      `delete ${ROTATION_ITEM}`,
    ]);
    expect(await store.read()).toBeNull();
    expect(await store.aside()).toEqual([NEVER]);
    await store.takeBack({ state: NEVER });
    expect(await store.read()).toEqual(NEVER);
    expect(await store.aside()).toEqual([]);
  });

  it("one goes back under way: only that one leaves the list, those set aside meanwhile stay", async () => {
    const store = createRotationStore(memory());
    const other = { ...STATE, dataKey: new Uint8Array(32).fill(9) };
    await store.setAside(STATE);
    await store.setAside(other);
    // The same one twice is kept once, as it is now.
    await store.setAside({ ...other, step: "commit" });
    expect(await store.aside()).toHaveLength(2);
    await store.takeBack({ state: STATE });
    expect(await store.aside()).toEqual([
      { ...other, step: "commit", asked: true },
    ]);
  });

  it("once at its commit, it may have been sent, whatever step it goes back to; another key starts over", async () => {
    const store = createRotationStore(memory());
    await store.save({ ...STATE, step: "begin" });
    expect((await store.read())?.asked).toBe(false);
    await store.save({ ...STATE, step: "commit" });
    await store.save({ ...STATE, step: "upload" });
    expect((await store.read())?.asked).toBe(true);
    await store.save({ ...STATE, dataKey: new Uint8Array(32).fill(8) });
    expect((await store.read())?.asked).toBe(false);
  });

  it("the list keeps every key that may be a Pocket's, and the last few that never were", async () => {
    const secure = memory();
    const store = createRotationStore(secure);
    const one = (n: number, step: RotationState["step"]) => ({
      ...STATE,
      dataKey: new Uint8Array(32).fill(n),
      step,
    });
    // As the released app kept it: nothing says whether it was sent.
    const { dataKey, ...rest } = one(200, "upload");
    secure.items.set(
      ROTATION_ITEM,
      JSON.stringify({ ...rest, key: bytesToBase64url(dataKey) }),
    );
    const old = await store.read();
    if (!old) throw new Error("not read");
    await store.setAside(old);
    for (let n = 0; n < 8; n++) {
      for (const state of [one(n, "envelope"), one(100 + n, "commit")]) {
        await store.save(state);
        await store.setAside(state);
      }
    }
    const kept = (await store.aside()).map((s) => s.dataKey[0]);
    expect(kept).toHaveLength(1 + 8 + ASIDE_NEVER_ASKED_MAX);
    expect(kept).toContain(200);
    for (let n = 0; n < 8; n++) expect(kept).toContain(100 + n);
    expect(kept).toContain(7);
    expect(kept).not.toContain(0);
  });

  it("an item this version can't read goes to the list once, whatever stopped in between", async () => {
    const secure = memory();
    await secure.setItemAsync(ROTATION_ITEM, "another version's");
    const { setItemAsync } = secure;
    // Closed once the list is written, before the new state is.
    secure.setItemAsync = async (k, v) => {
      if (k === ROTATION_ITEM) throw new Error("closed");
      await setItemAsync(k, v);
    };
    await expect(createRotationStore(secure).save(STATE)).rejects.toThrow();
    secure.setItemAsync = setItemAsync;
    await createRotationStore(secure).save(STATE);
    const list = await secure.getItemAsync(ROTATION_ASIDE_ITEM);
    expect(JSON.parse(list ?? "")).toEqual(["another version's"]);
  });
});
