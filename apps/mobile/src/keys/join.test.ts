// This phone joining a Pocket by a code or the 12 words registers itself
// first, as every other relay route on it (first-run.ts, the migration):
// the relay answers keys and pairings to the Pocket's devices only, and a
// code shown before the phone exists names no device to the approver.
import {
  ApiError,
  bytesToBase64url,
  type Device,
  envelopeForWords,
  type Id,
  type MeResponse,
  NoEnvelopeError,
  newPhrase,
  webCryptoProvider,
  wordsEntryNote,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { keyFromWords, openThisPhonePairing } from "./join";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const DEVICE = "0190a000-0000-7000-8000-0000000000d1" as Id;

function fakes(envelope?: { epoch: number; blob: string }) {
  const calls: string[] = [];
  let registered = false;
  const refusedUnlessRegistered = (name: string) => {
    calls.push(name);
    if (!registered) throw new ApiError(403, "forbidden", "no device");
  };
  const me = {
    deviceId: null,
    devices: [],
    pocket: { id: POCKET, keyEpoch: 1, pendingKeyEpoch: null },
  } as unknown as MeResponse;
  const api = {
    me: async () => {
      calls.push("me");
      return registered ? { ...me, deviceId: DEVICE } : me;
    },
    devicesRegister: async () => {
      calls.push("devicesRegister");
      registered = true;
      return { id: DEVICE } as unknown as Device;
    },
    keysEnvelopeGet: async () => {
      refusedUnlessRegistered("keysEnvelopeGet");
      return {
        envelope: envelope
          ? { kind: "recovery" as const, ...envelope, createdAt: "" }
          : null,
      };
    },
    pairingsCreate: async () => {
      refusedUnlessRegistered("pairingsCreate");
      return {
        id: "0190a000-0000-7000-8000-0000000000a1" as Id,
        expiresAt: "2026-12-14T10:05:00.000Z",
      };
    },
  };
  return {
    calls,
    deps: {
      api: api as never,
      provider,
      label: "Pixel 8",
      origin: "http://10.0.2.2:3000",
      deviceKeys: { read: async () => null, keep: async () => {} },
    },
  };
}

describe("this phone joining a Pocket", () => {
  it("by a code: registers, then opens the pairing", async () => {
    const { calls, deps } = fakes();
    const pairing = await openThisPhonePairing(deps);
    expect(pairing.qr.startsWith("http://10.0.2.2:3000/appareil#v1:")).toBe(
      true,
    );
    expect(calls.indexOf("devicesRegister")).toBeLessThan(
      calls.indexOf("pairingsCreate"),
    );
  });

  it("by the 12 words: registers, then reads the envelope and opens it", async () => {
    const words = newPhrase(provider);
    const dataKey = new Uint8Array(32).fill(5);
    const blob = await envelopeForWords(provider, words, dataKey, 2);
    const { calls, deps } = fakes({
      epoch: 2,
      blob: bytesToBase64url(blob),
    });
    const key = await keyFromWords(deps, words);
    expect(key.epoch).toBe(2);
    expect([...key.dataKey]).toEqual([...dataKey]);
    expect(calls.indexOf("devicesRegister")).toBeLessThan(
      calls.indexOf("keysEnvelopeGet"),
    );
  });

  it("by the 12 words before the home uploaded its envelope: the words can't be checked yet", async () => {
    const { deps } = fakes();
    const failed = await keyFromWords(deps, newPhrase(provider)).catch(
      (error: unknown) => error,
    );
    expect(failed).toBeInstanceOf(NoEnvelopeError);
    // WordsEntryScreen's note: not _Disponible en ligne_.
    expect(wordsEntryNote(failed)).toBe(
      "Tes mots ne peuvent pas encore être vérifiés. Ouvre Pocket sur le téléphone qui garde ton budget, puis réessaie.",
    );
  });
});
