// Sign-out and deletion wipe this browser's copy (design §8.5): the store's
// database and the remembered key, nothing of another Pocket's.
import { ApiError, hexToBytes, type Id } from "@pocket/shared";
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
  askSignOut,
  outboxRevision,
  StoreKeptError,
  unsentInBrowser,
  wipeBrowserStore,
} from "./wipe";
import { budgetUsed, finishWipe, wipeNoted } from "./wipe-mark";

// The page's vault, made anew for each browser of these tests.
vi.mock("@/keys/vault", async (original) => {
  const vault = await original<typeof import("@/keys/vault")>();
  return { ...vault, phraseVault: () => new vault.PhraseVault() };
});

const POCKET = CRYPTO_VECTORS.pocketId as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000ff" as Id;
const key = { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 };

const row = (n: number) => ({
  slot: Uint8Array.of(n),
  hlc: `0000000000000-000${n}-x`,
  epoch: 1,
  blob: Uint8Array.of(n),
});

/** The browser's locks, for one name: shared holders keep an `ifAvailable` one out. */
function oneLock() {
  let held = 0;
  return {
    request: async (
      name: string,
      options: { ifAvailable?: boolean } | (() => unknown),
      run?: (lock: object | null) => unknown,
    ) => {
      const work = run ?? (options as () => unknown);
      if (!name.startsWith("pocket-leaving")) return work({});
      if (typeof options === "object" && options.ifAvailable && held)
        return work(null);
      held++;
      try {
        return await work({});
      } finally {
        held--;
      }
    },
  };
}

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

  it.each([
    ["a tab that lets go of it a moment later: it goes", 300],
    ["a tab that never does: it stays, and that is said", null],
  ])("the store held by %s", async (_, letsGo) => {
    const idb = new IDBFactory();
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    adapter.close();
    // Unlike the app's own connections, deaf to `versionchange`.
    const held = await new Promise<IDBDatabase>((resolve) => {
      const request = idb.open(storeDatabaseName(POCKET));
      request.onsuccess = () => resolve(request.result);
    });
    if (letsGo !== null) setTimeout(() => held.close(), letsGo);
    const wiped = wipeBrowserStore(POCKET, idb, null, { through: 0 });
    if (letsGo === null)
      await expect(wiped).rejects.toBeInstanceOf(StoreKeptError);
    else await wiped;
    held.close();
    // Given up on, it isn't deleted later behind the person's back.
    await new Promise((r) => setTimeout(r, 200));
    const names = (await idb.databases()).map((d) => d.name);
    expect(names.includes(storeDatabaseName(POCKET))).toBe(letsGo === null);
  });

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

  const said = (status: number, body: unknown) => async () =>
    Response.json(body as object, { status });
  const refused = (code: string, status = 401) =>
    said(status, { error: { code, message: "" } });
  const ended = refused("unauthorized");
  const silent = async () => new Response("", { status: 503 });
  /** What `GET me` answers from now on. */
  const session = (answer: () => Promise<Response>) =>
    vi.stubGlobal("fetch", vi.fn(answer));
  const me = (pocketId: Id, deviceId: string) =>
    said(200, { pocket: { id: pocketId }, deviceId });
  const lost = () => Promise.reject(new ApiError(0, "network", ""));

  /** A browser whose sign-out got no answer, with its key, its words and `unsent` changes confirmed. */
  const asked = async (unsent = 0) => {
    const b = await browser(unsent ? [row(1)] : []);
    b.items.set(
      "pocket.keys.here",
      JSON.stringify({ pocketId: POCKET, deviceId: "mine" }),
    );
    const keys = new KeyStore({ indexedDB: b.idb });
    await keys.keep(POCKET, key, { remember: true });
    keys.close();
    const words = Array.from({ length: 12 }, (_, i) => `mot${i}`);
    await new PhraseVault({ indexedDB: b.idb }).keep(POCKET, words, {
      remember: true,
    });
    const told = new Map<string, string>();
    vi.stubGlobal("window", {
      dispatchEvent: () => true,
      sessionStorage: { setItem: (k: string, v: string) => told.set(k, v) },
    });
    session(silent);
    const through = unsent ? await outboxRevision(POCKET, b.idb) : 0;
    await expect(askSignOut(POCKET, through, lost)).rejects.toMatchObject({
      status: 0,
    });
    const edit = async () => {
      const adapter = new IndexedDbAdapter(POCKET, {
        indexedDB: b.idb,
        keyRange: IDBKeyRange,
      });
      await adapter.open();
      await adapter.commit({ outboxPut: [row(2)] } as never);
      adapter.close();
    };
    const left = async () => {
      const after = new KeyStore({ indexedDB: b.idb });
      const kept = {
        store: await b.stored(),
        key: (await after.recall(POCKET)) !== null,
        words:
          (await new PhraseVault({ indexedDB: b.idb }).read(POCKET)) !== null,
        here: b.items.has("pocket.keys.here"),
      };
      after.close();
      return kept;
    };
    const marked = () => b.items.has("pocket.wiping");
    expect(marked()).toBe(true);
    return { ...b, edit, left, marked, told };
  };
  const ALL = { store: true, key: true, words: true, here: true };
  const NONE = { store: false, key: false, words: false, here: false };

  it.each([
    ["over", 0, ended],
    ["over, its unsent change confirmed", 1, ended],
    ["another Pocket's now", 0, me(OTHER, "other")],
  ])(
    "asked, its answer lost, nothing done since, the session %s: the next page empties the browser",
    async (_, unsent, answer) => {
      const { left, marked } = await asked(unsent);
      session(answer);
      await finishWipe();
      expect(await left()).toEqual(NONE);
      expect(marked()).toBe(false);
    },
  );

  it.each([
    ["never reached the server", me(POCKET, "mine")],
    ["was followed by a sign-in", me(POCKET, "new")],
    ["met a browser removed elsewhere", refused("device_revoked")],
  ])("asked, and it %s: nothing goes, and the note does", async (_, answer) => {
    const { left, marked } = await asked();
    session(answer);
    await finishWipe();
    expect(await left()).toEqual(ALL);
    expect(marked()).toBe(false);
    session(ended);
    expect(finishWipe()).toBeNull();
  });

  it.each([
    ["offline", () => Promise.reject(new TypeError("offline"))],
    ["a 503", silent],
    ["a 401 that isn't Pocket's", said(401, { login: "wifi" })],
  ])(
    "asked, and nobody can say (%s): nothing goes, the next page asks again",
    async (_, answer) => {
      const { left } = await asked();
      session(answer);
      await finishWipe();
      expect(await left()).toEqual(ALL);
      session(ended);
      await finishWipe();
      expect(await left()).toEqual(NONE);
    },
  );

  it("the budget used since, in any tab: the note goes, and an expired session empties nothing", async () => {
    const { left, marked } = await asked();
    await budgetUsed(OTHER);
    expect(marked()).toBe(true);
    await budgetUsed(POCKET);
    expect(marked()).toBe(false);
    session(ended);
    expect(finishWipe()).toBeNull();
    expect(await left()).toEqual(ALL);
  });

  it("its store gone since, nobody knows how: the key and the words stay, and the budget isn't said to", async () => {
    const { left, marked, told, idb } = await asked();
    for (const { name } of await idb.databases())
      if (name === storeDatabaseName(POCKET)) idb.deleteDatabase(name);
    session(ended);
    await finishWipe();
    expect(await left()).toEqual({ ...ALL, store: false });
    expect(marked()).toBe(false);
    expect(told.get("pocket.wipe.failed")).toBe("part");
  });

  it("closed once the store is gone, before the key: the next page ends it", async () => {
    const { left, told, idb } = await asked();
    session(ended);
    // This page stops at the key's deletion; the next one has its own.
    const open = idb.open.bind(idb);
    const seen: string[] = [];
    idb.open = (name: string, version?: number) => {
      const gone = seen.includes("deleted");
      if (gone && name !== storeDatabaseName(POCKET)) {
        seen.push("held");
        return {} as IDBOpenDBRequest;
      }
      return version === undefined ? open(name) : open(name, version);
    };
    const remove = idb.deleteDatabase.bind(idb);
    idb.deleteDatabase = (name: string) => {
      seen.push("deleted");
      return remove(name);
    };
    void finishWipe();
    await vi.waitFor(() => expect(seen).toContain("held"));
    idb.open = open;
    idb.deleteDatabase = remove;
    await finishWipe();
    expect(await left()).toEqual(NONE);
    expect(told.size).toBe(0);
  });

  it("while a page asks whether the session is over, the tab that signed out empties the browser without waiting", async () => {
    const { idb } = await asked();
    const queues = new Map<string, Promise<unknown>>();
    vi.stubGlobal("navigator", {
      locks: {
        request: (name: string, ...rest: unknown[]) => {
          const run = rest.at(-1) as (lock: object) => unknown;
          const turn = (queues.get(name) ?? Promise.resolve()).then(() =>
            run({}),
          );
          queues.set(name, turn);
          return turn;
        },
      },
    });
    let asking = false;
    session(() => {
      asking = true;
      return new Promise(() => {});
    });
    void finishWipe();
    await vi.waitFor(() => expect(asking).toBe(true));
    await wipeNoted(
      { pocketId: POCKET, through: 0, confirmed: false },
      async () => {},
    );
    expect((await idb.databases()).map(({ name }) => name)).not.toContain(
      storeDatabaseName(POCKET),
    );
  });

  it("used while the sign-out is still on its way: the note stays, and no other page settles it", async () => {
    const { idb, items } = await browser();
    vi.stubGlobal("navigator", { locks: oneLock() });
    let answer = () => {};
    const out = askSignOut(
      POCKET,
      0,
      () =>
        new Promise<void>((r) => {
          answer = r;
        }),
    );
    await vi.waitFor(() => expect(items.has("pocket.wiping")).toBe(true));
    await budgetUsed(POCKET);
    session(me(POCKET, "mine"));
    await finishWipe();
    expect(items.has("pocket.wiping")).toBe(true);
    expect((await idb.databases()).length).toBeGreaterThan(0);
    answer();
    await out;
    await budgetUsed(POCKET);
    expect(items.has("pocket.wiping")).toBe(false);
  });

  it.each([0, 1])(
    "an edit written since, nobody having heard of it (%s confirmed): key, words and store all stay, and that is said",
    async (unsent) => {
      const { edit, left, marked, told, idb } = await asked(unsent);
      await edit();
      session(ended);
      await finishWipe();
      expect(await left()).toEqual(ALL);
      expect(await unsentInBrowser(POCKET, idb)).toBe(unsent + 1);
      expect(marked()).toBe(false);
      expect(told.get("pocket.wipe.failed")).toBe("kept");
    },
  );

  it("a store that can't go: key and words stay with it, and that is said", async () => {
    const { left, told, idb } = await asked();
    idb.deleteDatabase = () => {
      throw new Error("refused");
    };
    session(ended);
    await finishWipe();
    expect(await left()).toEqual(ALL);
    expect(told.get("pocket.wipe.failed")).toBe("kept");
  });

  it("asked so long ago that the session may only have expired: nothing goes, and that is said", async () => {
    const { left, marked, told } = await asked();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 29 * 86_400_000);
    session(ended);
    await finishWipe();
    vi.restoreAllMocks();
    expect(await left()).toEqual(ALL);
    expect(marked()).toBe(false);
    expect(told.get("pocket.wipe.failed")).toBe("kept");
  });

  it.each([
    ["out", 401, new ApiError(401, "unauthorized", ""), silent],
    ["out", 0, new ApiError(0, "network", ""), ended],
    ["in", 503, new ApiError(503, "server", ""), me(POCKET, "mine")],
  ])("its own tab signed %s, on a %s", async (end, _, error, answer) => {
    const { items } = await browser();
    session(answer);
    const out = await askSignOut(POCKET, 0, () => Promise.reject(error)).then(
      () => "out",
      () => "in",
    );
    expect(out).toBe(end);
    if (end === "in") expect(items.has("pocket.wiping")).toBe(false);
  });

  it("keeps a change written since the person confirmed", async () => {
    const { items, stored, idb } = await browser([row(1)]);
    const told = new Map<string, string>();
    vi.stubGlobal("window", {
      dispatchEvent: () => true,
      sessionStorage: { setItem: (k: string, v: string) => told.set(k, v) },
    });
    void wipeNoted(
      { pocketId: POCKET, through: 0, confirmed: true },
      () => new Promise(() => {}),
    );
    await finishWipe();
    expect(await stored()).toBe(true);
    expect(await unsentInBrowser(POCKET, idb)).toBe(1);
    expect(items.has("pocket.wiping")).toBe(false);
    expect(told.get("pocket.wipe.failed")).toBe("part");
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
