import { describe, expect, it } from "vitest";
import {
  createKeyStore,
  DATA_KEY_ITEM,
  type SecureStoreLike,
} from "./key-store";
import { TEST_DATA_KEY, TEST_DEVICE_ID, TEST_POCKET_ID } from "./test-support";

function fakeSecureStore(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const calls: { op: string; key: string; options: unknown }[] = [];
  const store: SecureStoreLike = {
    async getItemAsync(key, options) {
      calls.push({ op: "get", key, options });
      return items.get(key) ?? null;
    },
    async setItemAsync(key, value, options) {
      calls.push({ op: "set", key, options });
      items.set(key, value);
    },
    async deleteItemAsync(key, options) {
      calls.push({ op: "delete", key, options });
      items.delete(key);
    },
  };
  return { store, items, calls };
}

const entry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  dataKey: TEST_DATA_KEY,
};

describe("the data key in SecureStore", () => {
  it("saves without requireAuthentication and reads it back", async () => {
    const fake = fakeSecureStore();
    const keys = createKeyStore(fake.store);
    await keys.save(entry);
    expect(fake.calls).toEqual([
      {
        op: "set",
        key: DATA_KEY_ITEM,
        options: { requireAuthentication: false },
      },
    ]);
    // The value holds no plain key bytes as hex or decimal lists.
    const raw = fake.items.get(DATA_KEY_ITEM) ?? "";
    expect(raw).not.toContain("01080f16");
    const again = createKeyStore(fake.store);
    expect(await again.read()).toEqual(entry);
  });

  it("is read once at launch, then from memory", async () => {
    const fake = fakeSecureStore();
    await createKeyStore(fake.store).save(entry);
    fake.calls.length = 0;
    const keys = createKeyStore(fake.store);
    const [a, b] = await Promise.all([keys.read(), keys.read()]);
    await keys.read();
    expect(a).toEqual(entry);
    expect(b).toEqual(entry);
    expect(fake.calls.filter((c) => c.op === "get")).toEqual([
      {
        op: "get",
        key: DATA_KEY_ITEM,
        options: { requireAuthentication: false },
      },
    ]);
  });

  it("reads null when there is no key", async () => {
    expect(await createKeyStore(fakeSecureStore().store).read()).toBeNull();
  });

  it("reads a value it can't parse as missing, and leaves it in place", async () => {
    const fake = fakeSecureStore({ [DATA_KEY_ITEM]: "{not json" });
    expect(await createKeyStore(fake.store).read()).toBeNull();
    expect(fake.items.get(DATA_KEY_ITEM)).toBe("{not json");
  });

  it("saving updates the remembered key; remove forgets it", async () => {
    const fake = fakeSecureStore();
    const keys = createKeyStore(fake.store);
    expect(await keys.read()).toBeNull();
    await keys.save({ ...entry, epoch: 2 });
    expect((await keys.read())?.epoch).toBe(2);
    await keys.remove();
    expect(await keys.read()).toBeNull();
    expect(fake.items.has(DATA_KEY_ITEM)).toBe(false);
  });

  it("refuses a data key that isn't 32 bytes", async () => {
    const keys = createKeyStore(fakeSecureStore().store);
    await expect(
      keys.save({ ...entry, dataKey: new Uint8Array(16) }),
    ).rejects.toThrow();
  });

  it("a read that fails (the Keystore busy) throws and is tried again next time", async () => {
    const fake = fakeSecureStore();
    await createKeyStore(fake.store).save(entry);
    let fail = true;
    const flaky: SecureStoreLike = {
      ...fake.store,
      getItemAsync: (key, options) => {
        if (fail) {
          fail = false;
          return Promise.reject(new Error("keystore"));
        }
        return fake.store.getItemAsync(key, options);
      },
    };
    const keys = createKeyStore(flaky);
    await expect(keys.read()).rejects.toThrow("keystore");
    expect(await keys.read()).toEqual(entry);
  });
});
