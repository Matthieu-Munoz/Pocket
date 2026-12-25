// The web's side of a key that moved (another device rotated it, this
// browser paired again) and of a rotation resumed after a reload: the words
// this browser keeps must open the Pocket's current envelope.
import {
  bytesToBase64url,
  envelopeForWords,
  type Id,
  newPhrase,
  type RotationState,
  webCryptoProvider,
} from "@pocket/shared";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KeyStore, type LocalStoreHandle, storeDatabaseName } from "@/local";

const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;
const provider = webCryptoProvider(globalThis.crypto);

// One IndexedDB for the file: the page's vault (`phraseVault()`) is built once.
const fake = vi.hoisted(() => ({
  idb: null as IDBFactory | null,
  envelope: null as null | { epoch: number; blob: string },
  pushed: 0,
  commits: 0,
  keyEpoch: 1,
  begun: [] as number[],
  answer: null as Promise<void> | null,
}));

vi.mock("@/local/idb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/local/idb")>()),
  defaultIndexedDb: () => fake.idb,
  deleteDatabase: vi.fn(async () => {}),
}));
vi.mock("@/lib/api", () => ({
  api: {
    me: async () => ({
      pocket: {
        id: "0193a5b2-7c00-7000-8000-000000000001",
        keyEpoch: fake.keyEpoch,
        pendingKeyEpoch: null,
      },
    }),
    keysRotate: async ({
      body,
    }: {
      body: { phase: string; epoch: number };
    }) => {
      if (body.phase === "begin") fake.begun.push(body.epoch);
      if (body.phase === "commit") {
        fake.commits += 1;
        // The commit takes a while: the other tab asks meanwhile.
        await (fake.answer ?? new Promise((r) => setTimeout(r, 20)));
      }
      return {};
    },
    keysEnvelopePut: async () => ({}),
    syncPull: async () => ({ records: [], seq: 0, more: false }),
    devicesKey: async () => ({ confirmed: true }),
    syncPush: async ({ body }: { body: { records: unknown[] } }) => {
      fake.pushed += body.records.length;
      return { seq: fake.pushed, superseded: [] };
    },
    keysEnvelopeGet: async () => ({
      envelope: fake.envelope && {
        kind: "recovery",
        ...fake.envelope,
        createdAt: "2026-12-14T10:00:00.000Z",
      },
    }),
  },
}));

const {
  runWebRotation,
  saveRotation,
  savedRotation,
  unlockWebStore,
  switchWebKey,
  WordsToNoteError,
} = await import("./rotation");
const { moveWebStore } = await import("./move-store");
const { PhraseVault, phraseVault } = await import("./vault");
const { noteRemember } = await import("./remember");
const { pageSession } = await import("@/local/browser-session");

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => void items.delete(k),
    setItem: (k, v) => void items.set(k, v),
  };
}

const reload = vi.fn();
/** The page's vault, as `phraseVault()` builds it, read from a fresh instance. */
const vaultNow = () => new PhraseVault({ indexedDB: fake.idb as IDBFactory });

fake.idb = new IDBFactory();
beforeEach(() => {
  fake.envelope = null;
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
  vi.stubGlobal("window", {
    location: { reload },
    dispatchEvent: () => true,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("moveWebStore", () => {
  const key = { dataKey: new Uint8Array(32).fill(5), epoch: 2 };
  const envelopeOf = async (words: string[]) => ({
    epoch: 2,
    blob: bytesToBase64url(
      await envelopeForWords(provider, words, key.dataKey, 2),
    ),
  });

  it("keeps words that don't open the new key's envelope, then reloads", async () => {
    const held = newPhrase(provider);
    await vaultNow().keep(POCKET, held, { remember: true, noted: true });
    fake.envelope = await envelopeOf(newPhrase(provider));
    await moveWebStore({
      pocketId: POCKET,
      key,
      remember: true,
      read: () => null,
    });
    expect((await vaultNow().read(POCKET))?.words).toEqual(held);
    expect(reload).toHaveBeenCalled();
  });

  it("keeps words that still open it", async () => {
    const words = newPhrase(provider);
    await vaultNow().keep(POCKET, words, { remember: true, noted: true });
    fake.envelope = await envelopeOf(words);
    await moveWebStore({
      pocketId: POCKET,
      key,
      remember: true,
      read: () => null,
    });
    expect(await vaultNow().read(POCKET)).toEqual({ words, noted: true });
  });
});

describe("unlockWebStore (a locked store, the key paired or typed)", () => {
  const key = { dataKey: new Uint8Array(32).fill(7), epoch: 3 };
  const envelopeOf = async (words: string[]) => ({
    epoch: 3,
    blob: bytesToBase64url(
      await envelopeForWords(provider, words, key.dataKey, 3),
    ),
  });

  it("unlocks, and keeps words that don't open the current envelope", async () => {
    const held = newPhrase(provider);
    await vaultNow().keep(POCKET, held, { remember: true });
    fake.envelope = await envelopeOf(newPhrase(provider));
    const unlock = vi.fn(async () => {});
    await unlockWebStore({
      pocketId: POCKET,
      key,
      remember: false,
      unlock,
      letGo: async () => false,
    });
    expect(unlock).toHaveBeenCalledWith(key, { remember: false });
    // Kept for the tab only, as the key, and marked as to check.
    expect(await phraseVault().read(POCKET)).toEqual({
      words: held,
      noted: false,
      doubted: true,
    });
    expect(await vaultNow().read(POCKET)).toBeNull();
    await phraseVault().forget(POCKET);
  });

  it("keeps words that open it", async () => {
    const words = newPhrase(provider);
    await vaultNow().keep(POCKET, words, { remember: true, noted: true });
    fake.envelope = await envelopeOf(words);
    const unlock = vi.fn(async () => {});
    await unlockWebStore({
      pocketId: POCKET,
      key,
      remember: true,
      unlock,
      letGo: async () => false,
    });
    expect(await vaultNow().read(POCKET)).toEqual({ words, noted: true });
  });
});

describe("a saved rotation", () => {
  it("resumes with the new words it made (kept in the vault)", async () => {
    const keys = new KeyStore({ indexedDB: fake.idb as IDBFactory });
    const made = newPhrase(provider);
    await vaultNow().keep(POCKET, made, { remember: true });
    const state: RotationState = {
      pocketId: POCKET,
      epoch: 2,
      dataKey: new Uint8Array(32).fill(9),
      step: "envelope",
      uploaded: 3,
      newWords: made,
    };
    await saveRotation(POCKET, state, keys);
    expect((await savedRotation(POCKET, keys))?.newWords).toEqual(made);
    await saveRotation(POCKET, { ...state, newWords: null }, keys);
    expect((await savedRotation(POCKET, keys))?.newWords).toBeNull();
  });
});

describe("a browser that keeps nothing (Se souvenir unchecked)", () => {
  it("keeps the rotation's key for the tab only", async () => {
    noteRemember(POCKET, false);
    await saveRotation(POCKET, {
      pocketId: POCKET,
      epoch: 5,
      dataKey: new Uint8Array(32).fill(6),
      step: "upload",
      uploaded: 0,
      newWords: null,
    });
    expect((await savedRotation(POCKET))?.epoch).toBe(5);
    const stored = new KeyStore({ indexedDB: fake.idb as IDBFactory });
    expect(await savedRotation(POCKET, stored)).toBeNull();
    await saveRotation(POCKET, null);
  });

  it("keeps the words the rotation makes for the tab only", async () => {
    noteRemember(POCKET, false);
    // No words yet: the rotation makes them.
    await phraseVault().forget(POCKET);
    const run = runWebRotation({
      pocketId: POCKET,
      from: {
        pocketId: POCKET,
        epoch: 6,
        dataKey: new Uint8Array(32).fill(8),
        step: "envelope",
        uploaded: 0,
        newWords: null,
      },
      read: () => null,
      doneNote: null,
    });
    // It waits for them to be noted.
    await expect(run).rejects.toBeInstanceOf(WordsToNoteError);
    expect((await phraseVault().read(POCKET))?.words).toHaveLength(12);
    expect(await vaultNow().read(POCKET)).toBeNull();
    await saveRotation(POCKET, null);
  });
});

/** This tab's store, as the gate and Appareils hand it: only its switch is used. */
const storeStub = () => {
  const switchKey = vi.fn(async (..._: unknown[]) => {});
  return {
    switchKey,
    handle: { switchKey } as unknown as LocalStoreHandle,
  };
};

describe("the switch in place (review nit: a browser not remembered keeps its new key)", () => {
  it("does not erase an unopened store during a resumed switch", async () => {
    const id = "0193a5b2-7c00-7000-8000-000000000022" as Id;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = (fake.idb as IDBFactory).open(storeDatabaseName(id));
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    db.close();
    reload.mockClear();
    await expect(
      switchWebKey(id, { epoch: 2, dataKey: new Uint8Array(32) }, null, {
        remember: true,
        doneNote: "done",
      }),
    ).rejects.toThrow("open the existing store");
    expect(reload).not.toHaveBeenCalled();
    expect(
      (await (fake.idb as IDBFactory).databases()).some(
        (d) => d.name === storeDatabaseName(id),
      ),
    ).toBe(true);
  });

  it("the rotation switches this tab's store under the new key, as this browser keeps its keys, with no reload", async () => {
    noteRemember(POCKET, false);
    reload.mockClear();
    const store = storeStub();
    const dataKey = new Uint8Array(32).fill(3);
    const switched = await runWebRotation({
      pocketId: POCKET,
      from: {
        pocketId: POCKET,
        epoch: 7,
        dataKey,
        step: "commit",
        uploaded: 0,
        newWords: null,
      },
      read: () => null,
      store: () => store.handle,
      doneNote: "Pixel 6 retiré, nouvelle clé en place",
    });
    expect(switched).toBe(true);
    expect(store.switchKey).toHaveBeenCalledWith({ dataKey, epoch: 7 }, null, {
      remember: false,
    });
    expect(reload).not.toHaveBeenCalled();
    // Done: nothing left to resume, no note waiting for a reload.
    expect(await savedRotation(POCKET)).toBeNull();
    expect(sessionStorage.getItem("pocket.rotation.done")).toBeNull();
  });

  it("a stale browser paired again: its records go up, then the store switches in place", async () => {
    reload.mockClear();
    const store = storeStub();
    const key = { dataKey: new Uint8Array(32).fill(2), epoch: 4 };
    await moveWebStore({
      pocketId: POCKET,
      key,
      remember: false,
      read: () => store.handle,
    });
    expect(store.switchKey).toHaveBeenCalledWith(key, null, {
      remember: false,
    });
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("a rotation started while another tab ran one (review nit: no stale epoch)", () => {
  it("reads the Pocket's epoch once the lock is its own, and rotates from it", async () => {
    noteRemember(POCKET, true);
    fake.begun = [];
    // Computed from epoch 1 in Appareils; the other tab's rotation then
    // made epoch 2 the current one before this one got the lock.
    fake.keyEpoch = 2;
    const store = storeStub();
    const meta = {
      pocketId: POCKET,
      epoch: 2,
      lastHlc: "",
      lastPulledAt: null,
    };
    await runWebRotation({
      pocketId: POCKET,
      from: {
        pocketId: POCKET,
        epoch: 2,
        dataKey: new Uint8Array(32).fill(1),
        step: "begin",
        uploaded: 0,
        newWords: null,
      },
      // An empty store, its sync not asked for (not `ready`).
      read: () =>
        ({
          ...store.handle,
          phase: "opening",
          state: { records: () => [] },
          carried: async () => ({ records: [], aside: [], unread: [], meta }),
          heldKey: async () => ({ epoch: 2, proof: "proof" }),
        }) as unknown as LocalStoreHandle,
      store: () => store.handle,
      doneNote: null,
    });
    expect(fake.begun).toEqual([3]);
    const [key] = store.switchKey.mock.calls[0] as unknown as [
      { epoch: number },
    ];
    expect(key.epoch).toBe(3);
    fake.keyEpoch = 1;
  });
});

describe("two tabs resuming the same rotation", () => {
  it("one runs it and switches the store in place; the other waits and finds it done", async () => {
    const keys = new KeyStore({ indexedDB: fake.idb as IDBFactory });
    await saveRotation(
      POCKET,
      {
        pocketId: POCKET,
        epoch: 2,
        dataKey: new Uint8Array(32).fill(4),
        step: "commit",
        uploaded: 0,
        newWords: null,
      },
      keys,
    );
    // Each tab its own module: its own `running`.
    const tabs = [];
    for (let i = 0; i < 2; i++) {
      vi.resetModules();
      tabs.push(await import("./rotation"));
    }
    reload.mockClear();
    fake.commits = 0;
    const store = storeStub();
    await Promise.all(
      tabs.map(async (tab) => {
        const from = await tab.savedRotation(POCKET);
        if (!from) throw new Error("no saved rotation");
        await tab.runWebRotation({
          pocketId: POCKET,
          from,
          read: () => null,
          store: () => store.handle,
          doneNote: null,
          resume: true,
        });
      }),
    );
    expect(fake.commits).toBe(1);
    expect(store.switchKey).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(await savedRotation(POCKET)).toBeNull();
  });
});

describe("a rotation a later one or a sign-out meets", () => {
  const saved = (step: RotationState["step"], fill: number, epoch: number) => ({
    pocketId: POCKET,
    epoch,
    dataKey: new Uint8Array(32).fill(fill),
    step,
    uploaded: 0,
    newWords: null,
  });

  it("one left past its commit ends before a new one begins: its key is never replaced", async () => {
    fake.begun = [];
    fake.keyEpoch = 2;
    await saveRotation(POCKET, saved("switch", 21, 2));
    const store = storeStub();
    let held = 1;
    store.switchKey.mockImplementation(async (key) => {
      held = (key as { epoch: number }).epoch;
    });
    const handle = {
      ...store.handle,
      phase: "opening",
      state: { records: () => [] },
      carried: async () => ({
        records: [],
        aside: [],
        unread: [],
        meta: { epoch: held, lastHlc: "", lastPulledAt: null },
      }),
      heldKey: async () => ({ epoch: held, proof: "proof" }),
    } as unknown as LocalStoreHandle;
    await runWebRotation({
      pocketId: POCKET,
      from: saved("begin", 22, 3),
      read: () => handle,
      doneNote: null,
    });
    const keys = store.switchKey.mock.calls.map(
      ([key]) => key as { epoch: number; dataKey: Uint8Array },
    );
    expect(keys.map((k) => k.epoch)).toEqual([2, 3]);
    expect(keys[0]?.dataKey).toEqual(new Uint8Array(32).fill(21));
    expect(fake.begun).toEqual([3]);
    fake.keyEpoch = 1;
  });

  it("the server at an epoch below this browser's key: nothing begins", async () => {
    fake.begun = [];
    fake.keyEpoch = 1;
    const handle = {
      ...storeStub().handle,
      state: { records: () => [] },
      heldKey: async () => ({ epoch: 2, proof: "proof" }),
    } as unknown as LocalStoreHandle;
    await expect(
      runWebRotation({
        pocketId: POCKET,
        from: saved("begin", 23, 2),
        read: () => handle,
        doneNote: null,
      }),
    ).rejects.toMatchObject({ name: "OlderServerKeyError" });
    expect(fake.begun).toEqual([]);
  });

  it("a sign-out while the commit's answer is awaited: no key is kept or switched to", async () => {
    // Last: this page's session has ended for good.
    const store = storeStub();
    let answer = () => {};
    fake.answer = new Promise((resolve) => {
      answer = resolve;
    });
    fake.commits = 0;
    const run = runWebRotation({
      pocketId: POCKET,
      from: saved("commit", 24, 9),
      read: () => null,
      store: () => store.handle,
      doneNote: null,
    });
    await vi.waitFor(() => expect(fake.commits).toBe(1));
    expect((await savedRotation(POCKET))?.step).toBe("commit");
    pageSession.end(POCKET);
    answer();
    await expect(run).rejects.toThrow();
    expect(store.switchKey).not.toHaveBeenCalled();
    expect(localStorage.getItem(`pocket.rotation.${POCKET}`)).not.toContain(
      "switch",
    );
  });
});
