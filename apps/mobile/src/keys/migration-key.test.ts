import {
  ApiError,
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
  fetchLegacyExport,
  makeMigrationKey,
  NotLegacyOwnerError,
  openMigrationStore,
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

  it("refused by the relay (another device's first run put its envelope at the same moment): PocketHasKeyError, never tried again", async () => {
    const w = world(null);
    let tries = 0;
    w.deps.api.keysEnvelopePut = async () => {
      tries++;
      throw new ApiError(409, "conflict", "changed");
    };
    await expect(makeMigrationKey(w.deps as never)).rejects.toBeInstanceOf(
      PocketHasKeyError,
    );
    expect(tries).toBe(1);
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

describe("the migration's store on a phone the relay doesn't know yet", () => {
  const DEVICE = "0190a000-0000-7000-8000-0000000000d1" as Id;
  /** The relay as the server: keys only for a registered device (403 before). */
  function relay(opts: { envelope?: boolean } = {}) {
    let registered = false;
    const calls: string[] = [];
    const me = () => ({
      pocket: { id: POCKET, keyEpoch: 1, syncMode: "cloud" as const },
      deviceId: registered ? DEVICE : null,
    });
    return {
      calls,
      api: {
        me: async () => {
          calls.push("me");
          return me();
        },
        keysEnvelopeGet: async () => {
          calls.push("keysEnvelopeGet");
          if (!registered) throw new ApiError(403, "forbidden", "device");
          return {
            envelope: opts.envelope
              ? {
                  kind: "recovery" as const,
                  epoch: 1,
                  blob: "",
                  createdAt: "",
                }
              : null,
          };
        },
      },
      ensureDevice: async () => {
        calls.push("ensureDevice");
        registered = true;
        return { me: me(), deviceId: DEVICE };
      },
    };
  }

  it("a reinstalled phone registers itself before asking the Pocket's key: no 403", async () => {
    const r = relay();
    const started: { pocketId: Id; deviceId: Id; epoch: number }[] = [];
    const store = await openMigrationStore({
      open: async () => ({ phase: "noKey" }),
      api: r.api as never,
      ensureDevice: r.ensureDevice as never,
      newDataKey: () => new Uint8Array(32).fill(1),
      start: async ({ pocketId, deviceId, epoch }) => {
        started.push({ pocketId, deviceId, epoch });
        return "store";
      },
    });
    expect(store).toBe("store");
    expect(r.calls.indexOf("ensureDevice")).toBeLessThan(
      r.calls.indexOf("keysEnvelopeGet"),
    );
    expect(started).toEqual([{ pocketId: POCKET, deviceId: DEVICE, epoch: 1 }]);
  });

  it("a Pocket that has its key: PocketHasKeyError, no key made", async () => {
    const r = relay({ envelope: true });
    let made = false;
    await expect(
      openMigrationStore({
        open: async () => ({ phase: "noKey" }),
        api: r.api as never,
        ensureDevice: r.ensureDevice as never,
        newDataKey: () => {
          made = true;
          return new Uint8Array(32);
        },
        start: async () => "store",
      }),
    ).rejects.toBeInstanceOf(PocketHasKeyError);
    expect(made).toBe(false);
  });

  it("an open store is the migration's, nothing asked", async () => {
    const r = relay();
    const store = await openMigrationStore({
      open: async () => ({ phase: "ready", store: "open" }),
      api: r.api as never,
      ensureDevice: r.ensureDevice as never,
      newDataKey: () => new Uint8Array(32),
      start: async () => "new",
    });
    expect(store).toBe("open");
    expect(r.calls).toEqual([]);
  });

  it("only the export's 403 says this account isn't the legacy data's owner", async () => {
    await expect(
      fetchLegacyExport({
        legacyExport: async () => {
          throw new ApiError(403, "forbidden", "owner");
        },
      }),
    ).rejects.toBeInstanceOf(NotLegacyOwnerError);
    const offline = new ApiError(0, "network", "offline");
    await expect(
      fetchLegacyExport({
        legacyExport: async () => {
          throw offline;
        },
      }),
    ).rejects.toBe(offline);
  });
});
