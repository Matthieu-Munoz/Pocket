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
import { KeyStore } from "@/local";

const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;
const provider = webCryptoProvider(globalThis.crypto);

// One IndexedDB for the file: the page's vault (`phraseVault()`) is built once.
const fake = vi.hoisted(() => ({
  idb: null as IDBFactory | null,
  envelope: null as null | { epoch: number; blob: string },
  pushed: 0,
}));

vi.mock("@/local/idb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/local/idb")>()),
  defaultIndexedDb: () => fake.idb,
  deleteDatabase: vi.fn(async () => {}),
}));
vi.mock("@/lib/api", () => ({
  api: {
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

const { moveWebStore, saveRotation, savedRotation, unlockWebStore } =
  await import("./rotation");
const { PhraseVault } = await import("./vault");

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

  it("forgets words that don't open the new key's envelope, then reloads", async () => {
    const held = newPhrase(provider);
    await vaultNow().keep(POCKET, held, { remember: true, noted: true });
    fake.envelope = await envelopeOf(newPhrase(provider));
    await moveWebStore({
      pocketId: POCKET,
      key,
      remember: true,
      read: () => null,
    });
    expect(await vaultNow().read(POCKET)).toBeNull();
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

  it("unlocks, then forgets words kept here that don't open the current envelope", async () => {
    await vaultNow().keep(POCKET, newPhrase(provider), { remember: true });
    fake.envelope = await envelopeOf(newPhrase(provider));
    const unlock = vi.fn(async () => {});
    await unlockWebStore({ pocketId: POCKET, key, remember: false, unlock });
    expect(unlock).toHaveBeenCalledWith(key, { remember: false });
    expect(await vaultNow().read(POCKET)).toBeNull();
  });

  it("keeps words that open it", async () => {
    const words = newPhrase(provider);
    await vaultNow().keep(POCKET, words, { remember: true, noted: true });
    fake.envelope = await envelopeOf(words);
    const unlock = vi.fn(async () => {});
    await unlockWebStore({ pocketId: POCKET, key, remember: true, unlock });
    expect(await vaultNow().read(POCKET)).toEqual({ words, noted: true });
  });
});

describe("a saved rotation", () => {
  it("resumes with the new words it made (kept in the vault)", async () => {
    const keys = new KeyStore({ indexedDB: fake.idb as IDBFactory });
    const made = newPhrase(provider);
    await vaultNow().keep(POCKET, made, { remember: true });
    const state: RotationState = {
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
