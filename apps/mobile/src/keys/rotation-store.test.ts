import {
  bytesToBase64url,
  type Id,
  ROTATION_STEPS,
  type RotationState,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import {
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

describe("a rotation in progress on the phone", () => {
  it("survives the app being closed: saved in SecureStore, read back as it was", async () => {
    const secure = memory();
    const store = createRotationStore(secure);
    expect(await store.read()).toBeNull();
    await store.save(STATE);
    expect(secure.items.has(ROTATION_ITEM)).toBe(true);
    expect(await createRotationStore(secure).read()).toEqual(STATE);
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
    expect(await store.read()).toEqual(STATE);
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
    expect(await store.aside()).toEqual([STATE]);
    await store.takeBack({ state: STATE, aside: [] });
    expect(await store.read()).toEqual(STATE);
    expect(await store.aside()).toEqual([]);
  });
});
