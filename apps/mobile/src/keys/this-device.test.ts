import {
  bytesToBase64url,
  type Device,
  type Id,
  type MeResponse,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import {
  createDeviceKeyVault,
  DEVICE_KEY_ITEM,
  ensurePhoneDevice,
  phonePair,
} from "./this-device";

const provider = webCryptoProvider(globalThis.crypto);
const DEVICE = "0190a000-0000-7000-8000-0000000000d1" as Id;

function memory(): SecureStoreLike & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

describe("this phone's own pair", () => {
  it("is made once and kept: the same pair after a relaunch", async () => {
    const secure = memory();
    const first = await phonePair(provider, createDeviceKeyVault(secure));
    expect(secure.items.has(DEVICE_KEY_ITEM)).toBe(true);
    const again = await phonePair(provider, createDeviceKeyVault(secure));
    expect(again.publicKey).toEqual(first.publicKey);
  });

  it("registers the phone with the public key of the pair it keeps", async () => {
    const secure = memory();
    const devicesRegister = vi.fn(
      async ({ body }: { body: { publicKey: string } }) =>
        ({ id: DEVICE, publicKey: body.publicKey }) as unknown as Device,
    );
    await ensurePhoneDevice({
      api: {
        me: async () =>
          ({ deviceId: null, devices: [] }) as unknown as MeResponse,
        devicesRegister: devicesRegister as never,
      },
      provider,
      label: "Pixel 8",
      deviceKeys: createDeviceKeyVault(secure),
    });
    const kept = await phonePair(provider, createDeviceKeyVault(secure));
    expect(devicesRegister.mock.calls[0]?.[0].body.publicKey).toBe(
      bytesToBase64url(kept.publicKey),
    );
  });
});
