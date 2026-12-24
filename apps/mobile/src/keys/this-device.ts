// This phone as a device of the Pocket (local-first design §5.4): `GET me`,
// and `POST devices` the first time, with its label (_Pixel 8_) and the
// public key of the pair this phone keeps. The pair is made here once and
// its private half never leaves: PKCS#8 bytes in SecureStore beside the
// data key, opened as a non-extractable handle. The pairing code carries
// it (the approving device names this phone by its label), and a future
// rotation wraps the new key to it (design §6.6 step 4).
import {
  type ApiClient,
  base64urlToBytes,
  bytesToBase64url,
  type CryptoProvider,
  type DeviceKeyPair,
  type Id,
  type MeResponse,
  newDeviceKey,
  openDeviceKey,
} from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";

/** SecureStore keys take letters, digits, `.`, `-` and `_`. */
export const DEVICE_KEY_ITEM = "pocket.deviceKey.v1";
const OPTIONS = { requireAuthentication: false };

export type DeviceKeyVault = {
  read(): Promise<Uint8Array | null>;
  keep(pkcs8: Uint8Array): Promise<void>;
};

export function createDeviceKeyVault(secure: SecureStoreLike): DeviceKeyVault {
  return {
    async read() {
      const raw = await secure.getItemAsync(DEVICE_KEY_ITEM, OPTIONS);
      if (raw === null) return null;
      try {
        return base64urlToBytes(raw);
      } catch {
        return null;
      }
    },
    keep: (pkcs8) =>
      secure.setItemAsync(DEVICE_KEY_ITEM, bytesToBase64url(pkcs8), OPTIONS),
  };
}

/** The session has gone: a next one registers this phone with a pair of its own. */
export const forgetDeviceKey = (secure: SecureStoreLike): Promise<void> =>
  secure.deleteItemAsync(DEVICE_KEY_ITEM, OPTIONS);

/** The kept pair, or a new one made and kept now. */
export async function phonePair(
  p: CryptoProvider,
  vault: DeviceKeyVault,
): Promise<DeviceKeyPair> {
  const kept = await vault.read();
  if (kept) {
    try {
      return await openDeviceKey(p, kept);
    } catch {
      // Unreadable bytes: a new pair below.
    }
  }
  const made = await newDeviceKey(p);
  await vault.keep(made.pkcs8);
  made.pkcs8.fill(0);
  return { publicKey: made.publicKey, privateKey: made.privateKey };
}

export async function ensurePhoneDevice(deps: {
  api: Pick<ApiClient, "me" | "devicesRegister">;
  provider: CryptoProvider;
  label: string;
  deviceKeys: DeviceKeyVault;
}): Promise<{ me: MeResponse; deviceId: Id }> {
  const me = await deps.api.me();
  if (me.deviceId !== null) return { me, deviceId: me.deviceId };
  const pair = await phonePair(deps.provider, deps.deviceKeys);
  const device = await deps.api.devicesRegister({
    body: {
      platform: "android",
      label: deps.label,
      publicKey: bytesToBase64url(pair.publicKey),
    },
  });
  return {
    me: { ...me, deviceId: device.id, devices: [...me.devices, device] },
    deviceId: device.id,
  };
}
