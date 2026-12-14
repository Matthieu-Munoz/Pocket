// This browser as a device of the Pocket (local-first design §5.4: every
// relay, key and pairing route needs one): `GET me`, and `POST devices` the
// first time, with its label (_Firefox sur Mac_) and the public key of the
// pair this browser keeps (device-key.ts). The pairing code carries that
// key, so the approving phone names this browser by its label.
import {
  type ApiClient,
  browserLabel,
  bytesToBase64url,
  type DeviceKeyPair,
  type Id,
  type MeResponse,
} from "@pocket/shared";

export type { DeviceKeyPair };

export type ThisDevice = {
  me: MeResponse;
  deviceId: Id;
};

export async function ensureDevice(deps: {
  api: Pick<ApiClient, "me" | "devicesRegister">;
  /** The pair this browser keeps. */
  keyPair: DeviceKeyPair;
  userAgent: string;
}): Promise<ThisDevice> {
  const me = await deps.api.me();
  if (me.deviceId !== null) return { me, deviceId: me.deviceId };
  const device = await deps.api.devicesRegister({
    body: {
      platform: "web",
      label: browserLabel(deps.userAgent),
      publicKey: bytesToBase64url(deps.keyPair.publicKey),
    },
  });
  return {
    me: { ...me, deviceId: device.id, devices: [...me.devices, device] },
    deviceId: device.id,
  };
}
