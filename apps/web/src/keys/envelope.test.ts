// The envelope goes up only after the words that open it are kept here.
import {
  ApiError,
  base64urlToBytes,
  dataKeyFromWords,
  envelopeTag,
  type Id,
  keyProofOf,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { pushHeld } from "@/local/first-envelope";
import {
  changeWords,
  checkWordsChangedElsewhere,
  clearRefusedEnvelope,
  type EnvelopeDeps,
  startNewPocket,
  startNewPocketOnce,
  uploadPendingEnvelope,
} from "./envelope";

const provider = webCryptoProvider(crypto);
const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;

function world(opts: { failPut?: boolean } = {}) {
  const order: string[] = [];
  const kept = new Map<
    Id,
    { words: string[]; remember: boolean; doubted: boolean }
  >();
  const keys = new Map<Id, { dataKey: Uint8Array; epoch: number }>();
  const storage = new Map<string, string>();
  let envelope: { epoch: number; blob: string } | null = null;
  let failPut = opts.failPut ?? false;
  const puts: { replaces?: string }[] = [];
  const proofs: (string | undefined)[] = [];
  const d: EnvelopeDeps = {
    provider,
    api: {
      devicesKey: async () => {
        order.push("ask");
        return { confirmed: true, allUpdated: true };
      },
      keysEnvelopePut: async ({ body }) => {
        order.push("put");
        puts.push({ replaces: body.replaces });
        proofs.push(body.proof);
        if (failPut) {
          failPut = false;
          throw new Error("offline");
        }
        // The relay's precondition (PUT keys/envelope's `replaces`).
        if (
          body.replaces !== undefined &&
          (envelope === null || envelopeTag(envelope.blob) !== body.replaces)
        ) {
          throw new ApiError(409, "conflict", "changed");
        }
        envelope = { epoch: body.epoch, blob: body.blob };
        return {
          kind: body.kind,
          epoch: body.epoch,
          blob: body.blob,
          createdAt: "2026-12-14T10:00:00.000Z",
        };
      },
      keysEnvelopeGet: async () => ({
        envelope: envelope && {
          kind: "recovery" as const,
          ...envelope,
          createdAt: "2026-12-14T10:00:00.000Z",
        },
      }),
    },
    vault: {
      read: async (id) => {
        const k = kept.get(id);
        return k ? { words: k.words, noted: false, doubted: k.doubted } : null;
      },
      keep: async (id, words, { remember }) => {
        order.push(`keep ${remember ? "remembered" : "tab only"}`);
        kept.set(id, { words: [...words], remember, doubted: false });
      },
      doubt: async (id, doubted) => {
        const k = kept.get(id);
        if (k) kept.set(id, { ...k, doubted });
      },
      forget: async (id) => {
        kept.delete(id);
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
  return {
    d,
    order,
    kept,
    keys,
    storage,
    puts,
    proofs,
    envelope: () => envelope,
    setEnvelope: (e: { epoch: number; blob: string }) => {
      envelope = e;
    },
  };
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
    // The relay is asked whether it takes them before there are any.
    expect(w.order).toEqual(["ask", "keep tab only", "put"]);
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
      ...w.d.api,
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

  it("a new Pocket's envelope goes up with no precondition; _Changer_ sends the tag of the one it replaces (review: no blind overwrite)", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const first = w.envelope()?.blob as string;
    await changeWords(w.d, POCKET, { remember: true });
    expect(w.puts).toEqual([
      { replaces: undefined },
      { replaces: envelopeTag(first) },
    ]);
  });

  it("another device changed the words meanwhile: 409, this browser's words come back, nothing retried", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const before = w.kept.get(POCKET)?.words;
    const get = w.d.api.keysEnvelopeGet;
    w.d.api = {
      ...w.d.api,
      keysEnvelopeGet: async () => {
        const read = await get();
        // The other device's new words land right after this read.
        w.setEnvelope({ epoch: 1, blob: "b3RoZXItZGV2aWNl" });
        return read;
      },
    };
    await expect(
      changeWords(w.d, POCKET, { remember: true }),
    ).rejects.toMatchObject({ status: 409, code: "conflict" });
    expect(w.envelope()?.blob).toBe("b3RoZXItZGV2aWNl");
    expect(w.kept.get(POCKET)?.words).toEqual(before);
    const puts = w.puts.length;
    await uploadPendingEnvelope(w.d, POCKET);
    expect(w.puts.length).toBe(puts);
  });
});

describe("a new Pocket's first envelope and the push", () => {
  it("the push waits until the first envelope lands", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    expect(pushHeld(w.d.storage, POCKET)).toBe(true);
    await uploadPendingEnvelope(w.d, POCKET);
    expect(pushHeld(w.d.storage, POCKET)).toBe(false);
  });

  it("offline at the upload: still held", async () => {
    const w = world({ failPut: true });
    await startNewPocket(w.d, POCKET, 1);
    await expect(uploadPendingEnvelope(w.d, POCKET)).rejects.toThrow("offline");
    expect(pushHeld(w.d.storage, POCKET)).toBe(true);
  });

  it("refused (another device's first run made the Pocket's key): held, never sent again, every later open told; the move under the Pocket's key lets it go", async () => {
    const w = world();
    w.d.api = {
      ...w.d.api,
      keysEnvelopePut: async () => {
        w.order.push("put");
        throw new ApiError(409, "conflict", "changed");
      },
    };
    await startNewPocket(w.d, POCKET, 1);
    await expect(uploadPendingEnvelope(w.d, POCKET)).rejects.toMatchObject({
      status: 409,
      code: "conflict",
    });
    expect(pushHeld(w.d.storage, POCKET)).toBe(true);
    // The next open: the same answer, no second try.
    await expect(uploadPendingEnvelope(w.d, POCKET)).rejects.toMatchObject({
      status: 409,
      code: "conflict",
    });
    expect(w.order.filter((o) => o === "put")).toHaveLength(1);

    clearRefusedEnvelope(w.d.storage, POCKET);
    expect(pushHeld(w.d.storage, POCKET)).toBe(false);
    await uploadPendingEnvelope(w.d, POCKET);
    expect(w.order.filter((o) => o === "put")).toHaveLength(1);
  });

  it.each(["key_refused", "epoch_stale"] as const)(
    "a Pocket that has a key and no envelope (%s): held and told the same, so this browser asks for that key",
    async (code) => {
      const w = world();
      w.d.api = {
        ...w.d.api,
        keysEnvelopePut: async () => {
          throw new ApiError(code === "key_refused" ? 403 : 409, code, "x");
        },
      };
      await startNewPocket(w.d, POCKET, 1);
      const refused = { status: 409, code: "conflict" };
      await expect(uploadPendingEnvelope(w.d, POCKET)).rejects.toMatchObject(
        refused,
      );
      expect(pushHeld(w.d.storage, POCKET)).toBe(true);
      await expect(uploadPendingEnvelope(w.d, POCKET)).rejects.toMatchObject(
        refused,
      );
    },
  );

  it("new words waiting to go up don't hold the push: the key is the Pocket's", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const put = w.d.api.keysEnvelopePut;
    w.d.api = {
      ...w.d.api,
      keysEnvelopePut: async () => {
        throw new Error("offline");
      },
    };
    await expect(changeWords(w.d, POCKET, { remember: true })).rejects.toThrow(
      "offline",
    );
    expect(pushHeld(w.d.storage, POCKET)).toBe(false);
    w.d.api = { ...w.d.api, keysEnvelopePut: put };
  });

  it("a retry after an upload that landed but lost its answer: no refusal, the new words stay", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const put = w.d.api.keysEnvelopePut;
    let lose = true;
    w.d.api = {
      ...w.d.api,
      keysEnvelopePut: async (input) => {
        const answer = await put(input);
        if (lose) {
          lose = false;
          throw new Error("timeout");
        }
        return answer;
      },
    };
    await expect(changeWords(w.d, POCKET, { remember: true })).rejects.toThrow(
      "timeout",
    );
    const words = w.kept.get(POCKET)?.words as string[];
    // The relay holds the new envelope: the kept tag no longer matches.
    await uploadPendingEnvelope(w.d, POCKET);
    expect(w.kept.get(POCKET)?.words).toEqual(words);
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

describe("words changed on another device (Y5)", () => {
  /** A Pocket whose envelope this browser's words open, then another device's words. */
  async function changedElsewhere() {
    const w = world();
    let changes = 0;
    w.d.changed = () => {
      changes++;
    };
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const key = w.keys.get(POCKET) as { dataKey: Uint8Array; epoch: number };
    const other = world();
    await other.d.keys.keep(POCKET, key, { remember: true });
    await changeWords(other.d, POCKET, { remember: true });
    return { w, other, changes: () => changes };
  }

  it("the kept words no longer open the Pocket's envelope: never deleted for the relay's answer alone", async () => {
    const { w, other, changes } = await changedElsewhere();
    const mine = w.envelope();
    w.setEnvelope(other.envelope() as { epoch: number; blob: string });
    const [before, kept] = [changes(), w.kept.get(POCKET)];
    expect(await checkWordsChangedElsewhere(w.d, POCKET)).toBe(false);
    // Kept, marked as to check: no screen says _Notés_.
    expect(w.kept.get(POCKET)).toEqual({ ...kept, doubted: true });
    expect(changes()).toBe(before + 1);
    // They open it again: good again.
    w.setEnvelope(mine as { epoch: number; blob: string });
    expect(await checkWordsChangedElsewhere(w.d, POCKET)).toBe(true);
    expect(w.kept.get(POCKET)).toEqual(kept);
  });

  it("the kept words still open it: kept, nobody told", async () => {
    const { w, changes } = await changedElsewhere();
    const before = changes();
    expect(await checkWordsChangedElsewhere(w.d, POCKET)).toBe(true);
    expect(w.kept.get(POCKET)).toBeDefined();
    expect(changes()).toBe(before);
  });

  it("this browser's own change pending: no check, its new words kept", async () => {
    const { w, other } = await changedElsewhere();
    w.setEnvelope(other.envelope() as { epoch: number; blob: string });
    const realApi = w.d.api;
    w.d.api = {
      ...realApi,
      keysEnvelopePut: async () => {
        throw new Error("offline");
      },
    };
    // The tag read first is the other device's: the retry would land.
    await expect(changeWords(w.d, POCKET, { remember: true })).rejects.toThrow(
      "offline",
    );
    w.d.api = realApi;
    const mine = w.kept.get(POCKET);
    expect(await checkWordsChangedElsewhere(w.d, POCKET)).toBe(true);
    expect(w.kept.get(POCKET)).toEqual(mine);
  });

  it("offline: nothing forgotten, the error goes up", async () => {
    const { w, other } = await changedElsewhere();
    w.setEnvelope(other.envelope() as { epoch: number; blob: string });
    w.d.api = {
      ...w.d.api,
      keysEnvelopeGet: async () => {
        throw new ApiError(0, "network", "down");
      },
    };
    await expect(checkWordsChangedElsewhere(w.d, POCKET)).rejects.toThrow();
    expect(w.kept.get(POCKET)).toBeDefined();
  });
});

describe("new words the relay doesn't take", () => {
  const refusing = async (code: "key_unconfirmed" | "key_refused") => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const { api } = w.d;
    w.d.api = {
      ...api,
      keysEnvelopePut: async () => {
        w.order.push("put");
        throw new ApiError(409, code, "refused");
      },
    };
    return { w, api };
  };

  it.each(["key_unconfirmed", "key_refused"] as const)(
    "%s: said where it was asked, the words held before back, nothing sent again",
    async (code) => {
      const { w } = await refusing(code);
      const before = w.kept.get(POCKET);
      w.order.length = 0;
      await expect(
        changeWords(w.d, POCKET, { remember: true }),
      ).rejects.toMatchObject({ code });
      expect(w.kept.get(POCKET)).toEqual(before);
      await uploadPendingEnvelope(w.d, POCKET);
      expect(w.order.filter((o) => o === "put")).toHaveLength(1);
    },
  );

  it("the tab closed before the upload: the next open sends them, marked as to check while they can't go", async () => {
    const { w, api } = await refusing("key_unconfirmed");
    const refuse = w.d.api;
    w.d.api = {
      ...api,
      keysEnvelopePut: async () => {
        throw new Error("tab closed");
      },
    };
    await expect(changeWords(w.d, POCKET, { remember: true })).rejects.toThrow(
      "tab closed",
    );
    const words = w.kept.get(POCKET)?.words;
    w.d.api = refuse;
    await expect(uploadPendingEnvelope(w.d, POCKET)).rejects.toThrow();
    expect(w.kept.get(POCKET)).toMatchObject({ words, doubted: true });
    w.d.api = api;
    await uploadPendingEnvelope(w.d, POCKET);
    expect(w.kept.get(POCKET)).toMatchObject({ words, doubted: false });
    expect(await checkWordsChangedElsewhere(w.d, POCKET)).toBe(true);
  });

  it("an envelope older than this browser's key is never replaced", async () => {
    const w = world();
    await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    const before = w.kept.get(POCKET);
    const key = w.keys.get(POCKET) as { dataKey: Uint8Array };
    w.keys.set(POCKET, { ...key, epoch: 2 });
    w.order.length = 0;
    await expect(
      changeWords(w.d, POCKET, { remember: true }),
    ).rejects.toMatchObject({ name: "OlderServerKeyError" });
    expect(w.order).toEqual([]);
    expect(w.kept.get(POCKET)).toEqual(before);
  });

  it("each envelope goes up with the proof of its key", async () => {
    const w = world();
    const key = await startNewPocket(w.d, POCKET, 1);
    await uploadPendingEnvelope(w.d, POCKET);
    expect(w.proofs).toEqual([await keyProofOf(provider, key.dataKey)]);
  });
});
