import {
  base64urlToBytes,
  bytesToBase64url,
  dataKeyFromWords,
  envelopeForWords,
  type Id,
  newPhrase,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  assertPocketHasNoKey,
  makeMigrationKey,
  PocketHasKeyError,
} from "./migration-key";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const key = { pocketId: POCKET, dataKey: new Uint8Array(32).fill(8), epoch: 1 };

function world(envelope: { epoch: number; blob: string } | null) {
  const puts: { epoch: number; blob: string }[] = [];
  let kept: string[] | null = null;
  return {
    puts,
    kept: () => kept,
    deps: {
      provider,
      key,
      api: {
        keysEnvelopeGet: async () => ({
          envelope: envelope && {
            kind: "recovery" as const,
            ...envelope,
            createdAt: "",
          },
        }),
        keysEnvelopePut: async ({
          body,
        }: {
          body: { epoch: number; blob: string };
        }) => {
          puts.push(body);
          return { ...body, kind: "recovery" as const, createdAt: "" };
        },
        me: async () => ({ pocket: { syncMode: "cloud" } }),
      },
      vault: {
        read: async () => (kept ? { words: kept, noted: false } : null),
        keep: async (_: Id, words: string[]) => {
          kept = words;
        },
      },
    },
  };
}

describe("the owner's migration makes the Pocket's key", () => {
  it("a Pocket without an envelope: new words, kept, then their envelope", async () => {
    const w = world(null);
    await makeMigrationKey(w.deps as never);
    expect(w.puts).toHaveLength(1);
    expect(
      await dataKeyFromWords(
        provider,
        w.kept() as string[],
        base64urlToBytes(w.puts[0]?.blob as string),
        1,
      ),
    ).toEqual(key.dataKey);
  });

  it("run again after its envelope went up: nothing sent twice", async () => {
    const words = newPhrase(provider);
    const blob = bytesToBase64url(
      await envelopeForWords(provider, words, key.dataKey, 1),
    );
    const w = world({ epoch: 1, blob });
    await w.deps.vault.keep(POCKET, words);
    await makeMigrationKey(w.deps as never);
    expect(w.puts).toEqual([]);
  });

  it("refuses to put an envelope over another device's", async () => {
    const theirs = bytesToBase64url(
      await envelopeForWords(
        provider,
        newPhrase(provider),
        new Uint8Array(32).fill(2),
        1,
      ),
    );
    const w = world({ epoch: 1, blob: theirs });
    await expect(makeMigrationKey(w.deps as never)).rejects.toBeInstanceOf(
      PocketHasKeyError,
    );
    expect(w.puts).toEqual([]);
    expect(w.kept()).toBeNull();
  });

  it("never makes a key for a Pocket that already has one", async () => {
    await expect(
      assertPocketHasNoKey(world({ epoch: 1, blob: "x" }).deps.api as never),
    ).rejects.toBeInstanceOf(PocketHasKeyError);
    await expect(
      assertPocketHasNoKey(world(null).deps.api as never),
    ).resolves.toBeUndefined();
  });
});
