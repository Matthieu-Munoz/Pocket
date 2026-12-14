import {
  base64urlToBytes,
  type Device,
  dataKeyFromWords,
  type Id,
  type MeResponse,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { type FirstRunDeps, NotNewPocketError, startPocket } from "./first-run";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const DEVICE = "0190a000-0000-7000-8000-0000000000d1" as Id;

function fakes(
  opts: { registered?: boolean; envelope?: boolean; others?: number } = {},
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
  let kept: { pocketId: Id; words: string[] } | null = null;
  let key: { dataKey: Uint8Array; epoch: number } | null = null;
  const deps = {
    // The fakes stand for the relay's typed client.
    provider,
    label: "Pixel 8",
    deviceKeys: { read: async () => null, keep: async () => {} },
    api: {
      me: vi.fn(async () => me),
      devicesRegister: vi.fn(async () => ({ id: DEVICE }) as unknown as Device),
      keysEnvelopeGet: vi.fn(async () => ({
        envelope: opts.envelope
          ? { kind: "recovery", epoch: 1, blob: "x", createdAt: "" }
          : null,
      })),
      pocketSyncMode: vi.fn(async () => me.pocket),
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
        key = entry;
      },
    ),
    setSyncMode: vi.fn(async () => {}),
  };
  return { deps, puts, kept: () => kept };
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
    // The server learns it too: sync off, this phone the data home.
    expect(deps.api.pocketSyncMode).toHaveBeenCalledWith({
      body: { mode: "local", homeDeviceId: DEVICE },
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
});
