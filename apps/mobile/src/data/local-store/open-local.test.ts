import { DatabaseSync } from "node:sqlite";
import type { Id, IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import { openLocal, opensAside } from "./open-local";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "./test-support";

function memorySecure(): SecureStoreLike & { items: Map<string, string> } {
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

const entry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  dataKey: TEST_DATA_KEY,
};

function deps(raw: DatabaseSync, secure: SecureStoreLike) {
  let ms = 1_765_600_000_000;
  let n = 0;
  return {
    adapter: createSqliteAdapter(testDb(raw)),
    keys: createKeyStore(secure),
    provider,
    wallMs: () => ms++,
    today: () => "2026-12-13" as IsoDate,
    newId: () =>
      `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id,
  };
}

const account = {
  type: "account.create" as const,
  body: {
    name: "Compte courant",
    kind: "current" as const,
    startingBalance: 12_345,
    startingDate: "2026-12-01",
    sortOrder: 0,
  },
};

describe("opening the phone's store", () => {
  it("with no key and no store: nothing to open yet (first run)", async () => {
    const opened = await openLocal(
      deps(new DatabaseSync(":memory:"), memorySecure()),
    );
    expect(opened).toEqual({ status: "noKey" });
  });

  it("with its key: opens, and measures the cold start", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    await first.store.background();
    first.store.close();

    const again = await openLocal(deps(raw, secure));
    if (again.status !== "ready") throw new Error(again.status);
    expect(again.store.state.all("account").map((a) => a.name)).toEqual([
      "Compte courant",
    ]);
    expect(again.entry.pocketId).toBe(TEST_POCKET_ID);
    expect(again.coldMs).toBeGreaterThanOrEqual(0);
    again.store.close();
  });

  it("store present, key missing: the store is moved aside, never deleted, and the app goes to restore", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    first.store.close();

    secure.items.clear(); // a phone transfer that copied the store, not the Keystore
    const opened = await openLocal(deps(raw, secure));
    expect(opened).toEqual({ status: "keyMissing", aside: "aside_1" });
    const kept = raw
      .prepare("SELECT COUNT(*) AS n FROM aside_1_journal")
      .get() as { n: number };
    expect(kept.n).toBeGreaterThan(0);
    // Every later launch goes to restore again, until a key opens a store.
    expect(await openLocal(deps(raw, secure))).toEqual({
      status: "keyMissing",
      aside: "aside_1",
    });
    expect(await openLocal(deps(raw, secure))).toEqual({
      status: "keyMissing",
      aside: "aside_1",
    });
  });

  it("restored with the same key: the aside comes back, its records and unsent outbox with it", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    const unsent = first.store.pending(100).length;
    expect(unsent).toBeGreaterThan(0);
    first.store.close();

    secure.items.clear();
    expect((await openLocal(deps(raw, secure))).status).toBe("keyMissing");
    await createKeyStore(secure).save(entry); // the 12 words give the same key
    const restored = await openLocal(deps(raw, secure));
    if (restored.status !== "ready") throw new Error(restored.status);
    expect(restored.restored).toBe("aside_1");
    expect(restored.store.pending(100).length).toBe(unsent);
    expect(restored.store.state.all("account").map((a) => a.name)).toEqual([
      "Compte courant",
    ]);
    restored.store.close();

    // Opened again: nothing left to restore.
    const again = await openLocal(deps(raw, secure));
    if (again.status !== "ready") throw new Error(again.status);
    expect(again.restored).toBeUndefined();
    again.store.close();
  });

  it("a stopped copy's aside is never resumed, even once the store's mark is gone: the key's store opens empty", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    first.store.close();
    const a = createSqliteAdapter(testDb(raw));
    await a.moveAside("stopped");

    const next = await openLocal(deps(raw, secure));
    if (next.status !== "ready") throw new Error(next.status);
    expect(next.restored).toBeUndefined();
    expect(next.fresh).toBe(true);
    expect(next.store.state.all("account")).toEqual([]);
    next.store.close();
    expect((await a.asides()).map((x) => x.reason)).toEqual(["stopped"]);
  });

  it("another key of the same Pocket after key missing: the copy stays aside, whole; its own key still brings it back", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    const unsent = first.store.pending(100).length;
    first.store.close();
    secure.items.clear();
    await openLocal(deps(raw, secure));

    // The same epoch or a later one: only what the key opens tells.
    for (const epoch of [1, 2]) {
      const other = { ...entry, epoch, dataKey: new Uint8Array(32).fill(9) };
      await createKeyStore(secure).save(other);
      const opened = await openLocal(deps(raw, secure));
      if (opened.status !== "ready") throw new Error(opened.status);
      expect(opened.restored).toBeUndefined();
      expect(opened.store.quarantineCount).toBe(0);
      opened.store.close();
      const adapter = createSqliteAdapter(testDb(raw));
      const [aside] = await adapter.asides();
      expect(aside).toMatchObject({ restoredAt: null, outbox: unsent });
      expect(await opensAside({ adapter, provider }, other, "aside_1")).toBe(
        false,
      );
      expect(await opensAside({ adapter, provider }, entry, "aside_1")).toBe(
        true,
      );
      await adapter.removeStore();
    }
  });

  it("another Pocket's key after key missing: the aside stays, listed, and restore is over", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    first.store.close();

    secure.items.clear();
    await openLocal(deps(raw, secure));
    const other = {
      ...entry,
      pocketId: "01939a00-0000-7000-8000-0000000000ff" as Id,
    };
    await createKeyStore(secure).save(other);
    const opened = await openLocal(deps(raw, secure));
    if (opened.status !== "ready") throw new Error(opened.status);
    expect(opened.restored).toBeUndefined();
    expect(opened.store.state.all("account")).toEqual([]);
    opened.store.close();
    const adapter = createSqliteAdapter(testDb(raw));
    const [aside] = await adapter.asides();
    expect(aside).toMatchObject({ name: "aside_1", restoredAt: null });
    expect(aside?.settledAt).not.toBeNull();
    expect(aside?.outbox).toBeGreaterThan(0);
  });

  it("a key that can't be read right now leaves the store alone", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    first.store.close();

    const broken: SecureStoreLike = {
      ...secure,
      getItemAsync: () => Promise.reject(new Error("keystore")),
    };
    await expect(openLocal(deps(raw, broken))).rejects.toThrow("keystore");
    const again = await openLocal(deps(raw, secure));
    expect(again.status).toBe("ready");
  });

  it("a store of another Pocket is moved aside, and this key's store opens empty", async () => {
    const raw = new DatabaseSync(":memory:");
    const secure = memorySecure();
    await createKeyStore(secure).save(entry);
    const first = await openLocal(deps(raw, secure));
    if (first.status !== "ready") throw new Error(first.status);
    await first.store.run(account);
    first.store.close();

    const other = "01939a00-0000-7000-8000-0000000000ff" as Id;
    await createKeyStore(secure).save({ ...entry, pocketId: other });
    const opened = await openLocal(deps(raw, secure));
    if (opened.status !== "ready") throw new Error(opened.status);
    expect(opened.aside).toBe("aside_1");
    expect(opened.store.state.all("account")).toEqual([]);
    expect(opened.store.meta.pocketId).toBe(other);
    opened.store.close();
  });
});
