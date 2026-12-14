// The envelope goes up only after the words that open it are kept here.
import {
  base64urlToBytes,
  dataKeyFromWords,
  type Id,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  changeWords,
  type EnvelopeDeps,
  startNewPocket,
  startNewPocketOnce,
  uploadPendingEnvelope,
} from "./envelope";

const provider = webCryptoProvider(crypto);
const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;

function world(opts: { failPut?: boolean } = {}) {
  const order: string[] = [];
  const kept = new Map<Id, { words: string[]; remember: boolean }>();
  const keys = new Map<Id, { dataKey: Uint8Array; epoch: number }>();
  const storage = new Map<string, string>();
  let envelope: { epoch: number; blob: string } | null = null;
  let failPut = opts.failPut ?? false;
  const d: EnvelopeDeps = {
    provider,
    api: {
      keysEnvelopePut: async ({ body }) => {
        order.push("put");
        if (failPut) {
          failPut = false;
          throw new Error("offline");
        }
        envelope = { epoch: body.epoch, blob: body.blob };
        return { ...body, createdAt: "2026-12-14T10:00:00.000Z" };
      },
    },
    vault: {
      read: async (id) => {
        const k = kept.get(id);
        return k ? { words: k.words, noted: false } : null;
      },
      keep: async (id, words, { remember }) => {
        order.push(`keep ${remember ? "remembered" : "tab only"}`);
        kept.set(id, { words: [...words], remember });
      },
    },
    keys: {
      recall: async (id) => keys.get(id) ?? null,
      keep: async (id, key) => {
        keys.set(id, key);
      },
    },
    storage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => void storage.set(k, v),
      removeItem: (k) => void storage.delete(k),
    },
    changed: () => {},
  };
  return { d, order, kept, keys, envelope: () => envelope };
}

describe("startNewPocketOnce", () => {
  it("two tabs of a new Pocket make one key: the second takes the first's", async () => {
    const w = world();
    const [a, b] = await Promise.all([
      startNewPocketOnce(w.d, POCKET, 1),
      startNewPocketOnce(w.d, POCKET, 1),
    ]);
    expect(b.dataKey).toEqual(a.dataKey);
    expect(w.keys.get(POCKET)?.dataKey).toEqual(a.dataKey);
    expect(w.order.filter((o) => o.startsWith("keep"))).toHaveLength(1);
  });
});

describe("changeWords", () => {
  it("keeps the new words before their envelope goes up, as this browser keeps its key", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    w.order.length = 0;
    await changeWords(w.d, POCKET, { remember: false });
    expect(w.order).toEqual(["keep tab only", "put"]);
    const words = w.kept.get(POCKET)?.words as string[];
    const env = w.envelope();
    expect(
      await dataKeyFromWords(
        provider,
        words,
        base64urlToBytes(env?.blob as string),
        1,
      ),
    ).toEqual(w.keys.get(POCKET)?.dataKey);
  });

  it("an upload that fails is done at the next open, with the kept words", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const first = w.envelope();
    let fail = true;
    const put = w.d.api.keysEnvelopePut;
    w.d.api = {
      keysEnvelopePut: async (input) => {
        if (fail) {
          fail = false;
          throw new Error("offline");
        }
        return put(input);
      },
    };
    await expect(changeWords(w.d, POCKET, { remember: true })).rejects.toThrow(
      "offline",
    );
    expect(w.envelope()).toEqual(first);
    await uploadPendingEnvelope(w.d, POCKET);
    const words = w.kept.get(POCKET)?.words as string[];
    expect(
      await dataKeyFromWords(
        provider,
        words,
        base64urlToBytes(w.envelope()?.blob as string),
        1,
      ),
    ).toEqual(w.keys.get(POCKET)?.dataKey);
  });
});
