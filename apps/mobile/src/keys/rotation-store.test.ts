import type { Id, RotationState } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import { createRotationStore, ROTATION_ITEM } from "./rotation-store";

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
});
