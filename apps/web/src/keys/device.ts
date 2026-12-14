// This browser as a device of the Pocket (local-first design §5.4: every
// relay, key and pairing route needs one): `GET me`, and `POST devices` the
// first time, with its label (_Firefox sur Mac_) and a fresh X25519 public
// key. The pair is kept for the page's life: the pairing code carries it, so
// the approving phone names this browser by its label.
import {
  type ApiClient,
  browserLabel,
  bytesToBase64url,
  type CryptoProvider,
  type Id,
  type KeyHandle,
  type MeResponse,
} from "@pocket/shared";

export type DeviceKeyPair = { publicKey: Uint8Array; privateKey: KeyHandle };

export type ThisDevice = {
  me: MeResponse;
  deviceId: Id;
  /** The pair registered by this page; null when the session already had a device. */
  keyPair: DeviceKeyPair | null;
};

export async function ensureDevice(deps: {
  api: Pick<ApiClient, "me" | "devicesRegister">;
  provider: CryptoProvider;
  userAgent: string;
}): Promise<ThisDevice> {
  const me = await deps.api.me();
  if (me.deviceId !== null) {
    return { me, deviceId: me.deviceId, keyPair: null };
  }
  const keyPair = await deps.provider.x25519.generate();
  const device = await deps.api.devicesRegister({
    body: {
      platform: "web",
      label: browserLabel(deps.userAgent),
      publicKey: bytesToBase64url(keyPair.publicKey),
    },
  });
  return {
    me: { ...me, deviceId: device.id, devices: [...me.devices, device] },
    deviceId: device.id,
    keyPair,
  };
}
