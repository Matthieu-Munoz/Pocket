// A key change's words, through the shared rotation: at every step the app
// can be closed at, words the person has seen open the Pocket's envelope.
import {
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  dataKeyFromWords,
  envelopeForWords,
  type Id,
  keyProofOf,
  newPhrase,
  type RotationState,
  type RotationStep,
  rotateKey,
  startRotation,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { createPhraseVault } from "./phrase-vault";
import { createRotationStore } from "./rotation-store";
import {
  noteShownWords,
  onlyNoted,
  shownWords,
  WordsToNoteError,
  waitingWords,
  withWords,
} from "./rotation-words";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;
const oldKey = new Uint8Array(32).fill(4);

class Killed extends Error {}

/** A Pocket at epoch 1 whose envelope opens with `paper`, words the person has; and this phone. */
async function world(holds: "paper" | "others" | "none") {
  const paper = newPhrase(provider);
  const items = new Map<string, string>();
  const secure = {
    getItemAsync: async (k: string) => items.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void items.set(k, v),
    deleteItemAsync: async (k: string) => void items.delete(k),
  };
  const vault = createPhraseVault(secure);
  const rotations = createRotationStore(secure);
  if (holds !== "none")
    await vault.keep(POCKET, holds === "paper" ? paper : newPhrase(provider), {
      noted: true,
    });
  const server = {
    epoch: 1,
    pending: null as number | null,
    envelopes: new Map([
      [1, bytesToBase64url(await envelopeForWords(provider, paper, oldKey, 1))],
    ]),
    calls: [] as string[],
    unconfirmed: false,
  };
  const api = {
    me: async () => ({
      pocket: { keyEpoch: server.epoch, pendingKeyEpoch: server.pending },
    }),
    devicesKey: async () => ({ confirmed: true, allUpdated: true }),
    keysEnvelopeGet: async () => ({
      envelope: {
        kind: "recovery",
        epoch: server.epoch,
        blob: server.envelopes.get(server.epoch) ?? "",
        createdAt: "2026-12-24T10:00:00.000Z",
      },
    }),
    keysEnvelopePut: async ({
      body,
    }: {
      body: { epoch: number; blob: string };
    }) => {
      server.calls.push("envelope");
      server.envelopes.set(body.epoch, body.blob);
      return {};
    },
    keysRotate: async ({
      body,
    }: {
      body: { phase: string; epoch: number };
    }) => {
      if (server.unconfirmed)
        throw new ApiError(409, "key_unconfirmed", "not yet");
      server.calls.push(body.phase);
      if (body.phase === "begin") server.pending = body.epoch;
      else {
        if (!server.envelopes.has(body.epoch))
          throw new ApiError(409, "conflict", "no envelope");
        server.epoch = body.epoch;
        server.pending = null;
      }
      return {};
    },
    syncPush: async () => ({ seq: 1, superseded: [] }),
    syncPull: async () => ({ records: [], seq: 1, more: false }),
  };
  /** The words on paper: the first ones, and any shown then noted. */
  const seen = [paper];
  /** Whether words the person has open the Pocket's current envelope. */
  const opens = async () => {
    const blob = base64urlToBytes(server.envelopes.get(server.epoch) ?? "");
    for (const words of seen)
      if (
        await dataKeyFromWords(provider, words, blob, server.epoch).then(
          () => true,
          () => false,
        )
      )
        return true;
    return false;
  };
  const shown = () => shownWords({ rotations, vault, pocketId: POCKET });
  const note = async () => {
    const words = (await shown())?.words;
    if (words) seen.push(words);
    await noteShownWords({ rotations, vault, pocketId: POCKET });
  };
  let switched = false;
  /** One run of the app: a new change, or the saved one; `kill` counts its saves down. */
  const run = async (kill = Number.POSITIVE_INFINITY) => {
    let left = kill;
    const saved = await rotations.read();
    if (!saved && switched) return;
    const from: RotationState =
      saved ?? startRotation(provider, { pocketId: POCKET, epoch: 1 });
    const save = async (state: RotationState | null) => {
      await rotations.save(state);
      if (--left <= 0) throw new Killed();
    };
    const held = async () => ({
      epoch: 1,
      proof: await keyProofOf(provider, oldKey),
    });
    const deps = {
      provider,
      api: api as never,
      vault,
      rotations: { save },
      held,
    };
    const state = await withWords(deps, from, POCKET);
    await rotateKey(
      {
        provider,
        api: api as never,
        pocketId: POCKET,
        records: () => (switched ? null : []),
        carried: async () => ({
          records: [],
          aside: [],
          unread: [],
          meta: {
            pocketId: POCKET,
            deviceId: POCKET,
            epoch: 1,
            lastHlc: `1765620000000-0001-${POCKET}`,
            clockOffsetMs: 0,
            lastPulledAt: null,
            tombstonesWipedOn: null,
          },
        }),
        held,
        save,
        words: async () => (await vault.read(POCKET))?.words ?? null,
        keepWords: (words) => onlyNoted(vault, POCKET, words),
        switchKey: async () => {
          switched = true;
        },
      },
      state,
    );
  };
  return {
    paper,
    vault,
    rotations,
    server,
    opens,
    shown,
    note,
    run,
    waiting: () => waitingWords({ rotations, vault, pocketId: POCKET }),
  };
}

describe("a key change's words", () => {
  it("kept words that open the envelope stay the Pocket's: nothing is shown", async () => {
    const w = await world("paper");
    await w.run();
    expect(w.server.epoch).toBe(2);
    expect(await w.shown()).toEqual({ words: w.paper, noted: true });
    expect(await w.opens()).toBe(true);
  });

  it.each(["none", "others"] as const)(
    "%s that open it: the change is asked for, then new ones wait until they are noted",
    async (holds) => {
      const w = await world(holds);
      const before = await w.vault.read(POCKET);
      await expect(w.run()).rejects.toBeInstanceOf(WordsToNoteError);
      expect(w.server.calls).toEqual(["begin"]);
      const made = await w.waiting();
      expect(made).toHaveLength(12);
      expect(await w.shown()).toEqual({
        words: made,
        noted: false,
        waiting: true,
      });
      // Left, and opened again: the same words, still waiting.
      await expect(w.run()).rejects.toBeInstanceOf(WordsToNoteError);
      expect(await w.waiting()).toEqual(made);
      expect(await w.vault.read(POCKET)).toEqual(before);
      expect(await w.opens()).toBe(true);

      await w.note();
      expect(await w.waiting()).toBeNull();
      w.server.calls = [];
      await w.run();
      expect(w.server.calls).toEqual(["begin", "envelope", "commit"]);
      expect(await w.shown()).toEqual({ words: made, noted: true });
      expect(await w.opens()).toBe(true);
    },
  );

  it("a Pocket whose key isn't confirmed: no words are made, and those waiting go", async () => {
    const w = await world("none");
    w.server.unconfirmed = true;
    const refused = { code: "key_unconfirmed" };
    await expect(w.run()).rejects.toMatchObject(refused);
    expect(await w.shown()).toBeNull();
    const key = (await w.rotations.read())?.dataKey;
    expect(key).toHaveLength(32);

    // Made before the relay said so.
    w.server.unconfirmed = false;
    await expect(w.run()).rejects.toBeInstanceOf(WordsToNoteError);
    expect(await w.waiting()).toHaveLength(12);
    w.server.unconfirmed = true;
    await expect(w.run()).rejects.toMatchObject(refused);
    expect(await w.shown()).toBeNull();
    expect((await w.rotations.read())?.dataKey).toEqual(key);

    w.server.unconfirmed = false;
    await expect(w.run()).rejects.toBeInstanceOf(WordsToNoteError);
    await w.note();
    await w.run();
    expect(w.server.epoch).toBe(2);
    expect(await w.opens()).toBe(true);
  });

  it("closed after any save: words the person has open the budget, and it ends", async () => {
    let kills = 0;
    for (let at = 1; ; at++) {
      const w = await world("none");
      let killed = false;
      for (let runs = 0; runs < 4; runs++) {
        try {
          await w.run(killed ? undefined : at);
          break;
        } catch (error) {
          expect(await w.opens()).toBe(true);
          if (error instanceof Killed) killed = true;
          else if (error instanceof WordsToNoteError) await w.note();
          else throw error;
        }
      }
      expect(await w.opens()).toBe(true);
      expect(w.server.epoch).toBe(2);
      expect((await w.shown())?.noted).toBe(true);
      if (!killed) break;
      kills++;
    }
    // Every step was one of them.
    expect(kills).toBeGreaterThanOrEqual(5);
  });

  it.each<RotationStep>(["envelope", "commit"])(
    "saved at %s with words nobody noted: they are noted before the commit",
    async (step) => {
      const w = await world("none");
      const made = newPhrase(provider);
      w.server.pending = 2;
      await w.vault.keep(POCKET, made);
      await w.rotations.save({
        ...startRotation(provider, { pocketId: POCKET, epoch: 1 }),
        step,
        newWords: made,
      });
      await expect(w.run()).rejects.toBeInstanceOf(WordsToNoteError);
      expect(w.server.epoch).toBe(1);
      expect((await w.shown())?.words).toEqual(made);
      await w.note();
      await w.run();
      expect(w.server.epoch).toBe(2);
      expect(await w.opens()).toBe(true);
    },
  );

  it("a commit whose answer was lost ends; its words wait to be noted", async () => {
    const w = await world("none");
    const made = newPhrase(provider);
    const from = startRotation(provider, { pocketId: POCKET, epoch: 1 });
    w.server.epoch = 2;
    w.server.envelopes.set(
      2,
      bytesToBase64url(await envelopeForWords(provider, made, from.dataKey, 2)),
    );
    await w.vault.keep(POCKET, made);
    await w.rotations.save({ ...from, step: "commit", newWords: made });
    await w.run();
    expect(await w.rotations.read()).toBeNull();
    expect(await w.shown()).toEqual({ words: made, noted: false });
  });

  it("words changed here while others wait: the ones that open the envelope are kept", async () => {
    const w = await world("none");
    await expect(w.run()).rejects.toBeInstanceOf(WordsToNoteError);
    await w.vault.keep(POCKET, w.paper, { noted: true });
    await w.run();
    expect(await w.shown()).toEqual({ words: w.paper, noted: true });
    expect(await w.opens()).toBe(true);
  });
});
