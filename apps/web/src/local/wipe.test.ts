// Sign-out and deletion wipe this browser's copy (design §8.5): the store's
// database and the remembered key, nothing of another Pocket's.
import { hexToBytes, type Id } from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetfulKey } from "@/keys/remember";
import { rotationKeyId, rotationStateItem } from "@/keys/rotation-key";
import { PhraseVault } from "@/keys/vault";
import { IndexedDbAdapter, storeDatabaseName } from "./adapter";
import { pendingEnvelopeItem } from "./first-envelope";
import { KeyStore } from "./key";
import { storedKeyMark } from "./store-info";
import {
  asideInBrowser,
  markAsked,
  outboxRevision,
  StoreKeptError,
  unsentInBrowser,
  wipeBrowserStore,
} from "./wipe";
import { finishWipe, wipeNoted } from "./wipe-mark";

const POCKET = CRYPTO_VECTORS.pocketId as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000ff" as Id;
const key = { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 };

const row = (n: number) => ({
  slot: Uint8Array.of(n),
  hlc: `0000000000000-000${n}-x`,
  epoch: 1,
  blob: Uint8Array.of(n),
});

describe("wipeBrowserStore", () => {
  it("deletes the Pocket's store and forgets its key, and only its own", async () => {
    const idb = new IDBFactory();
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(POCKET, key, { remember: true });
    await keys.keep(OTHER, key, { remember: true });
    keys.close();

    // The open connection closes when the deletion asks (another tab's).
    await wipeBrowserStore(POCKET, idb);

    const names = (await idb.databases()).map((d) => d.name);
    expect(names).not.toContain(storeDatabaseName(POCKET));
    const after = new KeyStore({ indexedDB: idb });
    expect(await after.recall(POCKET)).toBeNull();
    expect(await after.recall(OTHER)).not.toBeNull();
    after.close();
  });

  it("forgets the words made here, an unfinished rotation and the Pocket's marks, and only its own", async () => {
    const idb = new IDBFactory();
    const words = Array.from({ length: 12 }, (_, i) => `mot${i}`);
    const vault = new PhraseVault({ indexedDB: idb });
    await vault.keep(POCKET, words, { remember: true });
    await vault.keep(OTHER, words, { remember: true });
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(rotationKeyId(POCKET), key, { remember: true });
    await keys.keep(rotationKeyId(OTHER), key, { remember: true });
    keys.close();
    const items = new Map<string, string>();
    const storage = {
      getItem: (k: string) => items.get(k) ?? null,
      removeItem: (k: string) => void items.delete(k),
    };
    for (const id of [POCKET, OTHER]) {
      items.set(rotationStateItem(id), "{}");
      items.set(pendingEnvelopeItem(id), "1");
      items.set(`pocket.turnedOffHere.${id}`, "{}");
      items.set(forgetfulKey(id), "1");
    }

    await wipeBrowserStore(POCKET, idb, storage);

    const read = new PhraseVault({ indexedDB: idb });
    expect(await read.read(POCKET)).toBeNull();
    expect((await read.read(OTHER))?.words).toEqual(words);
    const after = new KeyStore({ indexedDB: idb });
    expect(await after.recall(rotationKeyId(POCKET))).toBeNull();
    expect(await after.recall(rotationKeyId(OTHER))).not.toBeNull();
    after.close();
    // A browser that keeps nothing still keeps nothing.
    expect([...items.keys()].sort()).toEqual(
      [
        forgetfulKey(POCKET),
        ...[OTHER].flatMap((id) => [
          rotationStateItem(id),
          pendingEnvelopeItem(id),
          `pocket.turnedOffHere.${id}`,
          forgetfulKey(id),
        ]),
      ].sort(),
    );
  });
});

describe("unsentInBrowser", () => {
  it.each(["kept", "replaced", "sent"] as const)(
    "checks the typed confirmation against a %s outbox slot",
    async (action) => {
      const idb = new IDBFactory();
      const adapter = new IndexedDbAdapter(POCKET, {
        indexedDB: idb,
        keyRange: IDBKeyRange,
      });
      await adapter.open();
      const keys = new KeyStore({ indexedDB: idb });
      await keys.keep(POCKET, key, { remember: true });
      keys.close();
      await adapter.commit({ outboxPut: [row(1)] } as never);
      const through = await outboxRevision(POCKET, idb);
      expect(through).toBe(1);
      if (action !== "kept")
        await adapter.commit({
          outboxPut: [{ ...row(2), slot: row(1).slot }],
        } as never);
      if (action === "sent")
        await adapter.commit({ outboxDelete: [row(1).slot] } as never);
      const wiped = wipeBrowserStore(POCKET, idb, null, { through });
      // An edit made after the confirmation stays, and that is said.
      if (action === "replaced")
        await expect(wiped).rejects.toBeInstanceOf(StoreKeptError);
      else await wiped;
      const after = new KeyStore({ indexedDB: idb });
      expect(await after.recall(POCKET)).toBeNull();
      after.close();
      const database = (await idb.databases()).find(
        (db) => db.name === storeDatabaseName(POCKET),
      );
      if (action === "replaced") {
        expect(database?.version).toBe(1);
        expect(await unsentInBrowser(POCKET, idb)).toBe(1);
        expect(await outboxRevision(POCKET, idb)).toBe(2);
      } else expect(database).toBeUndefined();
    },
  );

  it("counts the store's outbox, what no relay has yet", async () => {
    const idb = new IDBFactory();
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    expect(await unsentInBrowser(POCKET, idb)).toBe(0);
    await adapter.commit({ outboxPut: [row(1), row(2)] as never });
    // Counted while the leader holds the store open.
    expect(await unsentInBrowser(POCKET, idb)).toBe(2);
    adapter.close();
  });

  it("counts the rows it keeps aside under an older key, on no relay any more", async () => {
    const idb = new IDBFactory();
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    await adapter.commit({
      outboxPut: [row(1)],
      quarantinePut: [
        { ...row(2), epoch: 1, reason: "decrypt" },
        { ...row(3), epoch: 2, reason: "decrypt" },
        { ...row(4), epoch: 3, reason: "decrypt" },
      ],
      meta: { epoch: 2 },
    } as never);
    expect(await unsentInBrowser(POCKET, idb)).toBe(2);
    expect(await asideInBrowser(POCKET, idb)).toBe(1);
    expect((await storedKeyMark(POCKET, idb)) as object).toMatchObject({
      unsent: 2,
    });
    adapter.close();
  });

  it("is 0 for a Pocket this browser never opened, and creates nothing", async () => {
    const idb = new IDBFactory();
    expect(await unsentInBrowser(OTHER, idb)).toBe(0);
    const names = (await idb.databases()).map((d) => d.name);
    expect(names).not.toContain(storeDatabaseName(OTHER));
  });
});

describe("a sign-out whose tab closes before the store is gone", () => {
  afterEach(() => vi.unstubAllGlobals());

  async function browser(rows: ReturnType<typeof row>[] = []) {
    const idb = new IDBFactory();
    const items = new Map<string, string>();
    vi.stubGlobal("indexedDB", idb);
    // A closed tab's lock is free: here its page never closes, so no locks.
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    });
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    await adapter.commit({ outboxPut: rows as never });
    adapter.close();
    const stored = async () =>
      (await idb.databases()).some((d) => d.name === storeDatabaseName(POCKET));
    return { idb, items, stored };
  }

  it("is finished by the next page, and only once", async () => {
    const { items, stored } = await browser();
    // The tab goes in the middle: nothing after this runs.
    void wipeNoted(
      { pocketId: POCKET, confirmed: false },
      () => new Promise(() => {}),
    );
    expect(items.has("pocket.wiping")).toBe(true);
    expect(await stored()).toBe(true);
    await finishWipe();
    expect(await stored()).toBe(false);
    expect(items.has("pocket.wiping")).toBe(false);
    expect(finishWipe()).toBeNull();
  });

  /** What the server says of the session as the next page asks. */
  const session = (answer: () => Promise<Response>) =>
    vi.stubGlobal("fetch", vi.fn(answer));
  const mine = "0193a5b2-7c00-7000-8000-0000000000d1";
  const asked = async () => {
    const b = await browser();
    b.items.set(
      "pocket.keys.here",
      JSON.stringify({ pocketId: POCKET, deviceId: mine }),
    );
    await markAsked(POCKET, 0);
    expect(b.items.has("pocket.wiping")).toBe(true);
    return b;
  };

  it.each([
    ["ended", async () => new Response("{}", { status: 401 })],
    ["another one's now", async () => Response.json({ deviceId: "other" })],
  ])(
    "asked, then its answer never seen: the session %s, the next page empties the browser",
    async (_, answer) => {
      const { items, stored } = await asked();
      session(answer);
      await finishWipe();
      expect(await stored()).toBe(false);
      expect(items.has("pocket.wiping")).toBe(false);
      expect(items.has("pocket.keys.here")).toBe(false);
    },
  );

  it("asked, and it never reached the server: nothing is erased, and the note goes", async () => {
    const { items, stored } = await asked();
    session(async () => Response.json({ deviceId: mine }));
    await finishWipe();
    expect(await stored()).toBe(true);
    expect(items.has("pocket.wiping")).toBe(false);
    expect(items.has("pocket.keys.here")).toBe(true);
  });

  it.each([
    ["offline", async () => Promise.reject(new TypeError("offline"))],
    ["on a 503", async () => new Response("", { status: 503 })],
  ])(
    "asked, and nobody can say %s: nothing is erased, the next page asks again",
    async (_, answer) => {
      const { stored } = await asked();
      session(answer);
      await finishWipe();
      expect(await stored()).toBe(true);
      session(async () => new Response("{}", { status: 401 }));
      await finishWipe();
      expect(await stored()).toBe(false);
    },
  );

  it("the next page that can't empty it says so", async () => {
    const { idb } = await browser();
    const told = new Map<string, string>();
    const heard = vi.fn();
    vi.stubGlobal("window", {
      dispatchEvent: heard,
      sessionStorage: { setItem: (k: string, v: string) => told.set(k, v) },
    });
    void wipeNoted(
      { pocketId: POCKET, confirmed: false },
      () => new Promise(() => {}),
    );
    idb.deleteDatabase = () => {
      throw new Error("refused");
    };
    await finishWipe();
    expect(told.get("pocket.wipe.failed")).toBe("1");
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("keeps a change written since the person confirmed", async () => {
    const { items, stored, idb } = await browser([row(1)]);
    void wipeNoted(
      { pocketId: POCKET, through: 0, confirmed: true },
      () => new Promise(() => {}),
    );
    await finishWipe();
    expect(await stored()).toBe(true);
    expect(await unsentInBrowser(POCKET, idb)).toBe(1);
    expect(items.has("pocket.wiping")).toBe(false);
  });

  it("done or refused in its own tab, leaves nothing to finish", async () => {
    const { stored } = await browser();
    await expect(
      wipeNoted({ pocketId: POCKET, confirmed: false }, async () => {
        throw new Error("kept");
      }),
    ).rejects.toThrow("kept");
    expect(finishWipe()).toBeNull();
    expect(await stored()).toBe(true);
    await wipeNoted({ pocketId: POCKET, confirmed: false }, async () => {});
    expect(await stored()).toBe(false);
    expect(finishWipe()).toBeNull();
  });
});
