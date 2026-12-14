// This phone as a device of the Pocket (local-first design §5.4): `GET me`,
// and `POST devices` the first time, with its label (_Pixel 8_) and a fresh
// X25519 public key.
import {
  type ApiClient,
  bytesToBase64url,
  type CryptoProvider,
  type Id,
  type MeResponse,
} from "@pocket/shared";

export async function ensurePhoneDevice(deps: {
  api: Pick<ApiClient, "me" | "devicesRegister">;
  provider: CryptoProvider;
  label: string;
}): Promise<{ me: MeResponse; deviceId: Id }> {
  const me = await deps.api.me();
  if (me.deviceId !== null) return { me, deviceId: me.deviceId };
  const pair = await deps.provider.x25519.generate();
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
