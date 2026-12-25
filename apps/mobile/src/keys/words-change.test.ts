import {
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  CONFLICT_MESSAGES,
  dataKeyFromWords,
  ERROR_MESSAGES,
  envelopeForWords,
  envelopeTag,
  type Id,
  newPhrase,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import { createPhraseVault } from "./phrase-vault";
import {
  checkKeptWords,
  createPendingWords,
  noteWordsChange,
  resumeWordsChange,
  startWordsChange,
  uploadPendingWords,
  type WordsChangeDeps,
  WordsChangedElsewhereError,
  WordsUnsureError,
} from "./words-change";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const key = { pocketId: POCKET, dataKey: new Uint8Array(32).fill(5), epoch: 1 };

function memory(): SecureStoreLike {
  const items = new Map<string, string>();
  return {
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

type Put = { epoch: number; blob: string; replaces?: string };

/** The relay's envelope rule: its writer replaces it, anyone else with its tag. */
async function world(opts: { writtenHere?: boolean } = {}) {
  const old = newPhrase(provider);
  let stored = {
    epoch: 1,
    blob: bytesToBase64url(
      await envelopeForWords(provider, old, key.dataKey, 1),
    ),
    here: opts.writtenHere ?? false,
  };
  const puts: Put[] = [];
  let offline = false;
  let confirmed = true;
  /** Lands on the relay, but the answer is lost (a timeout). */
  let lostAnswer = false;
  const secure = memory();
  const vault = createPhraseVault(secure);
  await vault.keep(POCKET, old, { noted: true });
  const deps = {
    provider,
    key: async () => key,
    vault,
    pending: createPendingWords(secure),
    api: {
      devicesKey: async () => {
        if (offline) throw new ApiError(0, "network", "down");
        return { confirmed, allUpdated: true };
      },
      keysEnvelopeGet: async () => {
        if (offline) throw new ApiError(0, "network", "down");
        return {
          envelope: { kind: "recovery" as const, ...stored, createdAt: "" },
        };
      },
      keysEnvelopePut: async ({ body }: { body: Put }) => {
        if (offline) throw new ApiError(0, "network", "down");
        puts.push(body);
        const allowed =
          body.replaces !== undefined
            ? body.replaces === envelopeTag(stored.blob)
            : stored.here;
        if (!allowed) {
          throw new ApiError(
            409,
            "conflict",
            CONFLICT_MESSAGES.envelopeChanged,
          );
        }
        stored = { epoch: body.epoch, blob: body.blob, here: true };
        if (lostAnswer) {
          lostAnswer = false;
          throw new ApiError(0, "network", "timeout");
        }
        return { kind: "recovery" as const, ...stored, createdAt: "" };
      },
    },
  };
  return {
    deps,
    old,
    puts,
    stored: () => stored,
    /** Another device changes the words. */
    changeElsewhere: async () => {
      stored = {
        epoch: 1,
        blob: bytesToBase64url(
          await envelopeForWords(provider, newPhrase(provider), key.dataKey, 1),
        ),
        here: false,
      };
    },
    setOffline: (v: boolean) => {
      offline = v;
    },
    unconfirm: () => {
      confirmed = false;
    },
    loseAnswer: () => {
      lostAnswer = true;
    },
  };
}

const opens = async (words: string[], blob: string) =>
  dataKeyFromWords(provider, words, base64urlToBytes(blob), 1);

/** The change as the app before this one began it: the new words kept at once, then sent. */
async function releasedChange(d: WordsChangeDeps): Promise<string[]> {
  const { envelope } = await d.api.keysEnvelopeGet();
  const previous = await d.vault.read(POCKET);
  const words = newPhrase(provider);
  await d.pending.save({
    pocketId: POCKET,
    replaces: envelope && envelopeTag(envelope.blob),
    previous,
  });
  await d.vault.keep(POCKET, words);
  await uploadPendingWords(d);
  return words;
}

/** The new words, shown. */
async function started(d: WordsChangeDeps): Promise<string[]> {
  const words = await startWordsChange(d);
  if (!words) throw new Error("no words made");
  return words;
}

describe("Changer mes mots de récupération (the phone)", () => {
  /** What the person can count on: the kept words open the Pocket's envelope. */
  const keptOpen = async (w: Awaited<ReturnType<typeof world>>) => {
    const kept = await w.deps.vault.read(POCKET);
    expect(await opens(kept?.words as string[], w.stored().blob)).toEqual(
      key.dataKey,
    );
    expect(kept?.noted).toBe(true);
    return kept?.words;
  };

  it("nothing is sent before _C’est noté_; left there, the words are the ones before; then the new ones", async () => {
    const w = await world();
    const before = w.stored().blob;
    const words = await started(w.deps);
    expect(w.puts).toEqual([]);
    expect(await keptOpen(w)).toEqual(w.old);
    await resumeWordsChange(w.deps);
    expect(w.puts).toEqual([]);
    // Asked again: the same ones, which may be on paper already.
    expect(await startWordsChange(w.deps)).toEqual(words);
    await noteWordsChange(w.deps, words);
    expect(w.puts).toHaveLength(1);
    expect(w.puts[0]?.replaces).toBe(envelopeTag(before));
    expect(await keptOpen(w)).toEqual(words);
    expect(await w.deps.pending.change(POCKET)).toBeNull();
  });

  it("offline, or a Pocket whose key isn't confirmed: no words are made", async () => {
    const w = await world();
    w.setOffline(true);
    await expect(startWordsChange(w.deps)).rejects.toMatchObject({
      code: "network",
    });
    w.setOffline(false);
    w.unconfirm();
    await expect(startWordsChange(w.deps)).rejects.toMatchObject({
      code: "key_unconfirmed",
    });
    expect(await w.deps.pending.change(POCKET)).toBeNull();
    expect(await keptOpen(w)).toEqual(w.old);
  });

  for (const [status, code] of [
    [409, "key_unconfirmed"],
    [403, "key_refused"],
    [400, "invalid"],
  ] as const)
    it(`the server says no (${code}): nothing changed, nothing goes by itself, and the same new ones are sent the next time`, async () => {
      const w = await world();
      const words = await started(w.deps);
      const put = w.deps.api.keysEnvelopePut;
      w.deps.api.keysEnvelopePut = async () => {
        throw new ApiError(status, code, "Réessaie plus tard.");
      };
      await expect(noteWordsChange(w.deps, words)).rejects.toMatchObject({
        code,
      });
      expect(await keptOpen(w)).toEqual(w.old);
      expect((await w.deps.pending.change(POCKET))?.noted).toBe(false);
      w.deps.api.keysEnvelopePut = put;
      await resumeWordsChange(w.deps);
      expect(w.puts).toEqual([]);
      await noteWordsChange(w.deps, words);
      expect(await keptOpen(w)).toEqual(words);
    });

  for (const [how, error] of [
    ["no answer", new ApiError(0, "network", "down")],
    ["a 503", new ApiError(503, "internal", "Réessaie.")],
    ["a 429", new ApiError(429, "rate_limited", "Réessaie.")],
    // As the client reads a page that isn't Pocket's own answer.
    ["a proxy's 403", new ApiError(403, "server", ERROR_MESSAGES.network)],
    ["a proxy's 409", new ApiError(409, "conflict", ERROR_MESSAGES.network)],
    ["a code this app doesn't know", new ApiError(400, "teapot", "Non.")],
  ] as const)
    it(`${how}, and the old envelope still there: nobody knows, and the send can still land later`, async () => {
      const w = await world();
      const words = await started(w.deps);
      const put = w.deps.api.keysEnvelopePut;
      let late = () => Promise.resolve<unknown>(null);
      w.deps.api.keysEnvelopePut = async (args) => {
        late = () => put(args);
        throw error;
      };
      const unsure = async () => {
        await expect(noteWordsChange(w.deps, words)).rejects.toBeInstanceOf(
          WordsUnsureError,
        );
        expect((await w.deps.pending.change(POCKET))?.noted).toBe(true);
      };
      await unsure();
      // A later no is about that try only: the first may still land.
      const first = late;
      w.deps.api.keysEnvelopePut = async () => {
        throw new ApiError(409, "key_unconfirmed", "Réessaie plus tard.");
      };
      await unsure();
      w.deps.api.keysEnvelopePut = put;
      await first();
      const puts = w.puts.length;
      expect(await resumeWordsChange(w.deps)).toBe(true);
      expect(w.puts).toHaveLength(puts);
      expect(await keptOpen(w)).toEqual(words);
      expect(await w.deps.pending.change(POCKET)).toBeNull();
    });

  it("asked again once words noted before are in place: said, and no others are made", async () => {
    const w = await world();
    const words = await started(w.deps);
    const put = w.deps.api.keysEnvelopePut;
    w.deps.api.keysEnvelopePut = async () => {
      throw new ApiError(0, "network", "down");
    };
    await expect(noteWordsChange(w.deps, words)).rejects.toBeInstanceOf(
      WordsUnsureError,
    );
    w.deps.api.keysEnvelopePut = put;
    expect(await startWordsChange(w.deps)).toBeNull();
    expect(await keptOpen(w)).toEqual(words);
  });

  it("its answer lost: the relay is asked, and the new words are the ones", async () => {
    const w = await world();
    const words = await started(w.deps);
    w.loseAnswer();
    await noteWordsChange(w.deps, words);
    expect(await keptOpen(w)).toEqual(words);
  });

  for (const reached of [true, false])
    it(`no answer to anything (${reached ? "it landed" : "it didn't"}): both are to keep, and the next launch ends it`, async () => {
      const w = await world();
      const words = await started(w.deps);
      const put = w.deps.api.keysEnvelopePut;
      w.deps.api.keysEnvelopePut = async (args) => {
        if (reached) await put(args);
        w.setOffline(true);
        throw new ApiError(0, "network", "down");
      };
      await expect(noteWordsChange(w.deps, words)).rejects.toBeInstanceOf(
        WordsUnsureError,
      );
      expect((await w.deps.vault.read(POCKET))?.words).toEqual(w.old);
      // Not marked as to check meanwhile.
      expect(await checkKeptWords(w.deps)).toBe(false);
      w.setOffline(false);
      // A launch the relay refuses for now leaves it for the one after.
      if (!reached) {
        w.deps.api.keysEnvelopePut = async () => {
          throw new ApiError(503, "internal", "Réessaie.");
        };
        await expect(resumeWordsChange(w.deps)).rejects.toBeInstanceOf(
          WordsUnsureError,
        );
      }
      w.deps.api.keysEnvelopePut = put;
      expect(await resumeWordsChange(w.deps)).toBe(true);
      expect(await keptOpen(w)).toEqual(words);
      expect(await w.deps.pending.change(POCKET)).toBeNull();
      // The page still there: _C’est noté_ again has nothing left to do.
      const puts = w.puts.length;
      await noteWordsChange(w.deps, words);
      expect(w.puts).toHaveLength(puts);
    });

  it("changed on another device meanwhile: the new words go, never tried again", async () => {
    const w = await world();
    const words = await started(w.deps);
    await w.changeElsewhere();
    await expect(noteWordsChange(w.deps, words)).rejects.toBeInstanceOf(
      WordsChangedElsewhereError,
    );
    expect(await w.deps.pending.change(POCKET)).toBeNull();
    await resumeWordsChange(w.deps);
    expect(w.puts).toHaveLength(1);
    // The kept ones are to check, as ever.
    expect(await checkKeptWords(w.deps)).toBe(true);
  });

  it("the key changed meanwhile: the words made for the one before go", async () => {
    const w = await world();
    const words = await started(w.deps);
    w.deps.key = async () => ({ ...key, epoch: 2 });
    await expect(noteWordsChange(w.deps, words)).rejects.toBeInstanceOf(
      WordsChangedElsewhereError,
    );
    expect(w.puts).toEqual([]);
    expect((await w.deps.vault.read(POCKET))?.words).toEqual(w.old);
  });
});

describe("a change the app before this one left", () => {
  it("over an envelope another device wrote: sent with its tag, the new words kept and not noted", async () => {
    const w = await world();
    const before = w.stored().blob;
    const words = await releasedChange(w.deps);
    expect(w.puts).toHaveLength(1);
    expect(w.puts[0]?.replaces).toBe(envelopeTag(before));
    expect(await opens(words, w.stored().blob)).toEqual(key.dataKey);
    expect(await w.deps.vault.read(POCKET)).toEqual({ words, noted: false });
    expect(await w.deps.pending.read(POCKET)).toBeNull();
  });

  it("offline before anything: nothing changes", async () => {
    const w = await world();
    w.setOffline(true);
    await expect(releasedChange(w.deps)).rejects.toMatchObject({
      code: "network",
    });
    expect((await w.deps.vault.read(POCKET))?.words).toEqual(w.old);
    expect(await w.deps.pending.read(POCKET)).toBeNull();
  });

  it("offline at the upload: the tag stays with the pending upload, and the retry sends it", async () => {
    const w = await world();
    const tag = envelopeTag(w.stored().blob);
    const realPut = w.deps.api.keysEnvelopePut;
    w.deps.api.keysEnvelopePut = async () => {
      throw new ApiError(0, "network", "down");
    };
    await expect(releasedChange(w.deps)).rejects.toMatchObject({
      code: "network",
    });
    expect((await w.deps.pending.read(POCKET))?.replaces).toBe(tag);
    w.deps.api.keysEnvelopePut = realPut;

    expect(await uploadPendingWords(w.deps)).toBe("sent");
    expect(w.puts.at(-1)?.replaces).toBe(tag);
    const kept = await w.deps.vault.read(POCKET);
    expect(await opens(kept?.words as string[], w.stored().blob)).toEqual(
      key.dataKey,
    );
    expect(await w.deps.pending.read(POCKET)).toBeNull();
  });

  it("changed on another device meanwhile (409 conflict): the previous words come back, nothing pending, never tried again", async () => {
    const w = await world();
    const realPut = w.deps.api.keysEnvelopePut;
    w.deps.api.keysEnvelopePut = async (args) => {
      await w.changeElsewhere();
      return realPut(args);
    };
    const error = await releasedChange(w.deps).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WordsChangedElsewhereError);
    expect((error as Error).message).toBe(CONFLICT_MESSAGES.envelopeChanged);
    expect(w.puts).toHaveLength(1);
    expect(await w.deps.vault.read(POCKET)).toEqual({
      words: w.old,
      noted: true,
    });
    expect(await w.deps.pending.read(POCKET)).toBeNull();
    expect(await uploadPendingWords(w.deps)).toBe("none");
    expect(w.puts).toHaveLength(1);
  });

  for (const [status, code] of [
    [409, "key_unconfirmed"],
    [403, "key_refused"],
  ] as const)
    it(`refused for now (${code}): the words before are back as they were, and it says why`, async () => {
      const w = await world();
      const put = w.deps.api.keysEnvelopePut;
      w.deps.api.keysEnvelopePut = async () => {
        throw new ApiError(status, code, "Réessaie plus tard.");
      };
      await expect(releasedChange(w.deps)).rejects.toMatchObject({ code });
      expect(await w.deps.vault.read(POCKET)).toEqual({
        words: w.old,
        noted: true,
      });
      expect(await w.deps.pending.read(POCKET)).toBeNull();
      // Nothing goes up by itself later.
      w.deps.api.keysEnvelopePut = put;
      expect(await uploadPendingWords(w.deps)).toBe("none");
    });

  it("a retry after an upload that landed but lost its answer: done, the new words stay", async () => {
    const w = await world();
    w.loseAnswer();
    await expect(releasedChange(w.deps)).rejects.toMatchObject({
      code: "network",
    });
    // The tag no longer matches (the relay holds the new envelope): 409,
    // yet the new words open it, so it landed.
    expect(await uploadPendingWords(w.deps)).toBe("sent");
    const kept = await w.deps.vault.read(POCKET);
    expect(kept?.words).not.toEqual(w.old);
    expect(await opens(kept?.words as string[], w.stored().blob)).toEqual(
      key.dataKey,
    );
    expect(await w.deps.pending.read(POCKET)).toBeNull();
  });
});

describe("words changed on another device (Y5)", () => {
  it("the kept words no longer open the Pocket's envelope: kept, marked as to check", async () => {
    const w = await world();
    await w.changeElsewhere();
    expect(await checkKeptWords(w.deps)).toBe(true);
    expect(await w.deps.vault.read(POCKET)).toEqual({
      words: w.old,
      noted: true,
      doubted: true,
    });
    // Asked again, the same answer changes nothing.
    expect(await checkKeptWords(w.deps)).toBe(false);
  });

  it("marked words that open the envelope again are as they were", async () => {
    const w = await world();
    await w.deps.vault.doubt(POCKET, true);
    expect(await checkKeptWords(w.deps)).toBe(true);
    expect((await w.deps.vault.read(POCKET))?.doubted).not.toBe(true);
  });

  it("the kept words still open it: kept, noted as they were", async () => {
    const w = await world();
    expect(await checkKeptWords(w.deps)).toBe(false);
    expect(await w.deps.vault.read(POCKET)).toEqual({
      words: w.old,
      noted: true,
    });
  });

  it("this phone's own change pending: no check, the new words kept", async () => {
    const w = await world();
    const realPut = w.deps.api.keysEnvelopePut;
    w.deps.api.keysEnvelopePut = async () => {
      throw new ApiError(0, "network", "down");
    };
    await expect(releasedChange(w.deps)).rejects.toMatchObject({
      code: "network",
    });
    w.deps.api.keysEnvelopePut = realPut;
    const mine = await w.deps.vault.read(POCKET);
    let reads = 0;
    const realGet = w.deps.api.keysEnvelopeGet;
    w.deps.api.keysEnvelopeGet = async () => {
      reads++;
      return realGet();
    };
    expect(await checkKeptWords(w.deps)).toBe(false);
    expect(reads).toBe(0);
    expect(await w.deps.vault.read(POCKET)).toEqual(mine);
  });

  it("offline: nothing marked, the error goes up", async () => {
    const w = await world();
    await w.changeElsewhere();
    w.setOffline(true);
    await expect(checkKeptWords(w.deps)).rejects.toMatchObject({
      code: "network",
    });
    expect((await w.deps.vault.read(POCKET))?.words).toEqual(w.old);
  });

  it("this phone changes its words during the check (C-4): the new ones aren't marked", async () => {
    const w = await world();
    await w.changeElsewhere();
    const realGet = w.deps.api.keysEnvelopeGet;
    const fresh = newPhrase(provider);
    w.deps.api.keysEnvelopeGet = async () => {
      const answer = await realGet();
      // While the GET is out: this phone keeps new words (a change).
      await w.deps.pending.save({
        pocketId: POCKET,
        replaces: null,
        previous: null,
      });
      await w.deps.vault.keep(POCKET, fresh);
      return answer;
    };
    expect(await checkKeptWords(w.deps)).toBe(false);
    expect(await w.deps.vault.read(POCKET)).toEqual({
      words: fresh,
      noted: false,
    });
  });

  it("other words kept during the check, nothing pending: the new ones aren't marked", async () => {
    const w = await world();
    await w.changeElsewhere();
    const realGet = w.deps.api.keysEnvelopeGet;
    const fresh = newPhrase(provider);
    w.deps.api.keysEnvelopeGet = async () => {
      const answer = await realGet();
      await w.deps.vault.keep(POCKET, fresh);
      return answer;
    };
    expect(await checkKeptWords(w.deps)).toBe(false);
    expect(await w.deps.vault.read(POCKET)).toEqual({
      words: fresh,
      noted: false,
    });
  });

  it("no words kept: nothing to check", async () => {
    const w = await world();
    await w.deps.vault.forget();
    expect(await checkKeptWords(w.deps)).toBe(false);
  });
});
