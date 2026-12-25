import {
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  type Device,
  dataKeyFromWords,
  envelopeForWords,
  type Id,
  keyProofOf,
  type MeResponse,
  newPhrase,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  type FirstRunDeps,
  firstRunRoute,
  NotNewPocketError,
  startPocket,
} from "./first-run";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const DEVICE = "0190a000-0000-7000-8000-0000000000d1" as Id;

function fakes(
  opts: {
    registered?: boolean;
    envelope?: boolean;
    others?: number;
    /** The legacy export's answer: 200 for its owner, 403 for anyone else. */
    legacyOwner?: boolean;
  } = {},
) {
  const other = (i: number) =>
    ({
      id: `0190a000-0000-7000-8000-0000000000e${i}`,
      revokedAt: null,
    }) as unknown as Device;
  const me = {
    deviceId: opts.registered ? DEVICE : null,
    devices: Array.from({ length: opts.others ?? 0 }, (_, i) => other(i)),
    pocket: {
      id: POCKET,
      keyEpoch: 1,
      pendingKeyEpoch: null,
      syncMode: "cloud",
      homeDevice: null,
    },
  } as unknown as MeResponse;
  const puts: { epoch: number; blob: string }[] = [];
  /** What happened, in order: the first envelope's hold and the store's start. */
  const order: string[] = [];
  let kept: { pocketId: Id; words: string[] } | null = null;
  let key: { dataKey: Uint8Array; epoch: number } | null = null;
  let registered = opts.registered ?? false;
  let envelope: { epoch: number; blob: string } | null = opts.envelope
    ? { epoch: 1, blob: "x" }
    : null;
  const deps = {
    // The fakes stand for the relay's typed client.
    provider,
    label: "Pixel 8",
    deviceKeys: { read: async () => null, keep: async () => {} },
    api: {
      me: vi.fn(async () => me),
      devicesRegister: vi.fn(async () => {
        registered = true;
        return { id: DEVICE } as unknown as Device;
      }),
      // The relay answers keys to this Pocket's devices only.
      keysEnvelopeGet: vi.fn(async () => {
        if (!registered) throw new ApiError(403, "forbidden", "no device");
        return {
          envelope: envelope && {
            kind: "recovery",
            ...envelope,
            createdAt: "",
          },
        };
      }),
      legacyExport: vi.fn(async () => {
        if (!opts.legacyOwner) throw new ApiError(403, "forbidden", "no");
        return {};
      }),
      // The server raises the epoch when another key takes over.
      pocketSyncMode: vi.fn(async () => ({ ...me.pocket, keyEpoch: 2 })),
      keysEnvelopePut: vi.fn(
        async ({ body }: { body: { epoch: number; blob: string } }) => {
          puts.push(body);
          return { ok: true };
        },
      ),
    },
    vault: {
      read: vi.fn(async () =>
        kept ? { words: kept.words, noted: false } : null,
      ),
      keep: vi.fn(async (pocketId: Id, words: string[]) => {
        kept = { pocketId, words };
      }),
    },
    currentKey: vi.fn(async () => key),
    startWithKey: vi.fn(
      async (entry: { dataKey: Uint8Array; epoch: number }) => {
        order.push("start");
        key = entry;
      },
    ),
    setSyncMode: vi.fn(async (mode: string) => {
      order.push(`mode ${mode}`);
    }),
    adoptEpoch: vi.fn(async (epoch: number) => {
      order.push(`epoch ${epoch}`);
    }),
    firstEnvelope: vi.fn(async (_pocketId: Id, state: string | null) => {
      order.push(`hold ${state}`);
    }),
  };
  return {
    deps,
    puts,
    order,
    kept: () => kept,
    /** Another device's first run put its envelope meanwhile. */
    setEnvelope: (e: { epoch: number; blob: string } | null) => {
      envelope = e;
    },
  };
}

describe("the Android first run", () => {
  it("synced: registers the phone, opens the store with a new key and uploads the words' envelope", async () => {
    const { deps, puts } = fakes();
    const out = await startPocket({
      ...(deps as unknown as FirstRunDeps),
      choice: "synced",
    });
    expect(deps.api.devicesRegister).toHaveBeenCalledOnce();
    expect(deps.startWithKey).toHaveBeenCalledWith(
      expect.objectContaining({ pocketId: POCKET, deviceId: DEVICE, epoch: 1 }),
    );
    expect(out.words).toHaveLength(12);
    expect(puts).toHaveLength(1);
    const started = deps.startWithKey.mock.calls[0]?.[0] as {
      dataKey: Uint8Array;
    };
    const opened = await dataKeyFromWords(
      provider,
      out.words as string[],
      base64urlToBytes(puts[0]?.blob as string),
      1,
    );
    expect(opened).toEqual(started.dataKey);
    expect(deps.setSyncMode).not.toHaveBeenCalled();
  });

  it("this phone only: no words, nothing sent, Cloud Sync off", async () => {
    const { deps, puts } = fakes({ registered: true });
    const out = await startPocket({
      ...(deps as unknown as FirstRunDeps),
      choice: "thisPhone",
    });
    expect(deps.api.devicesRegister).not.toHaveBeenCalled();
    expect(out.words).toBeNull();
    expect(puts).toHaveLength(0);
    const started = deps.startWithKey.mock.calls[0]?.[0] as {
      dataKey: Uint8Array;
    };
    // The server learns it too: sync off, this phone the data home.
    expect(deps.api.pocketSyncMode).toHaveBeenCalledWith({
      body: {
        mode: "local",
        homeDeviceId: DEVICE,
        proof: await keyProofOf(provider, started.dataKey),
      },
    });
    expect(deps.setSyncMode).toHaveBeenCalledWith("local");
  });

  it("never starts a Pocket that has its words or another device: it pairs", async () => {
    for (const opts of [{ envelope: true }, { others: 1 }]) {
      const { deps, puts } = fakes(opts);
      await expect(
        startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
      ).rejects.toBeInstanceOf(NotNewPocketError);
      expect(deps.startWithKey).not.toHaveBeenCalled();
      expect(puts).toHaveLength(0);
    }
  });

  it("run again after a failed upload: the same key and words, never a second key", async () => {
    const { deps, puts } = fakes();
    deps.api.keysEnvelopePut.mockRejectedValueOnce(new Error("offline"));
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toThrow("offline");
    const out = await startPocket({
      ...(deps as unknown as FirstRunDeps),
      choice: "synced",
    });
    expect(deps.startWithKey).toHaveBeenCalledOnce();
    expect(deps.vault.keep).toHaveBeenCalledOnce();
    expect(puts).toHaveLength(1);
    expect(out.words).toHaveLength(12);
  });

  it("never starts a Pocket for the legacy owner: the owner's Phase 6 phone migrates it", async () => {
    const { deps, puts } = fakes({ legacyOwner: true });
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toBeInstanceOf(NotNewPocketError);
    expect(deps.startWithKey).not.toHaveBeenCalled();
    expect(puts).toHaveLength(0);
  });

  it("run again over another device's envelope: never overwrites it, it pairs", async () => {
    const { deps, puts, setEnvelope } = fakes();
    deps.api.keysEnvelopePut.mockRejectedValueOnce(new Error("offline"));
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toThrow("offline");
    const theirs = await envelopeForWords(
      provider,
      newPhrase(provider),
      new Uint8Array(32).fill(3),
      1,
    );
    setEnvelope({ epoch: 1, blob: bytesToBase64url(theirs) });
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toBeInstanceOf(NotNewPocketError);
    expect(puts).toHaveLength(0);
  });
});

describe("the first envelope and the push", () => {
  it("synced: the push waits from before the store opens until the envelope lands", async () => {
    const { deps, order } = fakes();
    await startPocket({
      ...(deps as unknown as FirstRunDeps),
      choice: "synced",
    });
    expect(order).toEqual(["hold pending", "start", "hold null"]);
  });

  it("this phone only: the push waits until sync is off (nothing ever goes up)", async () => {
    const { deps, order } = fakes();
    await startPocket({
      ...(deps as unknown as FirstRunDeps),
      choice: "thisPhone",
    });
    expect(order).toEqual([
      "hold pending",
      "start",
      "mode local",
      "epoch 2",
      "hold null",
    ]);
  });

  it("offline at the upload: the push keeps waiting", async () => {
    const { deps, order } = fakes();
    deps.api.keysEnvelopePut.mockRejectedValueOnce(
      new ApiError(0, "network", "down"),
    );
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toMatchObject({ code: "network" });
    expect(order).toEqual(["hold pending", "start"]);
  });

  it("refused (409 conflict: another device's first run made the key at the same moment): never tried again, the phone pairs and its records stay here", async () => {
    const { deps, order } = fakes();
    deps.api.keysEnvelopePut.mockRejectedValue(
      new ApiError(409, "conflict", "changed"),
    );
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toBeInstanceOf(NotNewPocketError);
    expect(deps.api.keysEnvelopePut).toHaveBeenCalledOnce();
    expect(order).toEqual(["hold pending", "start", "hold refused"]);
  });

  it("run again over another device's envelope: refused too", async () => {
    const { deps, order, setEnvelope } = fakes();
    deps.api.keysEnvelopePut.mockRejectedValueOnce(new Error("offline"));
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toThrow("offline");
    const theirs = await envelopeForWords(
      provider,
      newPhrase(provider),
      new Uint8Array(32).fill(3),
      1,
    );
    setEnvelope({ epoch: 1, blob: bytesToBase64url(theirs) });
    await expect(
      startPocket({ ...(deps as unknown as FirstRunDeps), choice: "synced" }),
    ).rejects.toBeInstanceOf(NotNewPocketError);
    expect(order.at(-1)).toBe("hold refused");
  });
});

describe("where /first-run goes", () => {
  it("a Pocket with no words and no other device: new, unless the account owns the legacy data", async () => {
    const plain = fakes();
    expect(await firstRunRoute(plain.deps as never)).toBe("newPocket");
    const owner = fakes({ legacyOwner: true });
    expect(await firstRunRoute(owner.deps as never)).toBe("pair");
  });

  it("sync off with the home another phone: the data home, without asking the relay for an envelope (it refuses in `local`)", async () => {
    const { deps } = fakes();
    const me = (await deps.api.me()) as unknown as {
      pocket: Record<string, unknown>;
    };
    me.pocket.syncMode = "local";
    me.pocket.homeDevice = {
      id: "0190a000-0000-7000-8000-0000000000f6",
      platform: "android",
      label: "Pixel 6",
      lastSeenAt: "2026-12-14T10:00:00.000Z",
    };
    deps.api.keysEnvelopeGet.mockRejectedValue(
      new ApiError(409, "sync_off", "off"),
    );
    expect(await firstRunRoute(deps as never)).toBe("dataHome");
  });

  it("registers a new phone first: the relay answers keys to devices only", async () => {
    const { deps } = fakes({ envelope: true });
    expect(await firstRunRoute(deps as never)).toBe("pair");
    expect(deps.api.devicesRegister).toHaveBeenCalledOnce();
  });

  it("asks the export only when the Pocket would be new", async () => {
    const { deps } = fakes({ envelope: true, legacyOwner: true });
    expect(await firstRunRoute(deps as never)).toBe("pair");
    expect(deps.api.legacyExport).not.toHaveBeenCalled();
  });

  it("offline: no answer rather than a new Pocket", async () => {
    const { deps } = fakes();
    deps.api.legacyExport.mockRejectedValueOnce(
      new ApiError(0, "network", "down"),
    );
    await expect(firstRunRoute(deps as never)).rejects.toMatchObject({
      code: "network",
    });
  });
});
