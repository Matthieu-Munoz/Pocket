import {
  ApiError,
  bytesToBase64url,
  type Device,
  type Id,
  type MeResponse,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { ensureDevice } from "./device";

const provider = webCryptoProvider(crypto);
const keyPair = await provider.x25519.generate();
const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;
const NEW = "0193a5b2-7c00-7000-8000-0000000000cc" as Id;

const meOf = (deviceId: Id | null) =>
  ({
    user: { id: POCKET, email: "m@pocket.test", name: "M", pictureUrl: null },
    pocket: {
      id: POCKET,
      syncMode: "cloud",
      homeDevice: null,
      keyEpoch: 1,
      pendingKeyEpoch: null,
    },
    devices: [],
    deviceId,
  }) as unknown as MeResponse;

describe("ensureDevice", () => {
  it("registers this browser once, with its label and the public key of the pair it keeps", async () => {
    const devicesRegister = vi.fn(
      async ({ body }) =>
        ({
          id: NEW,
          platform: body.platform,
          label: body.label,
          publicKey: body.publicKey,
        }) as unknown as Device,
    );
    const api = { me: vi.fn(async () => meOf(null)), devicesRegister };
    const got = await ensureDevice({
      api,
      keyPair,
      userAgent: "Mozilla/5.0 (Macintosh) Gecko/20100101 Firefox/133.0",
    });
    expect(got.deviceId).toBe(NEW);
    expect(got.me.pocket.id).toBe(POCKET);
    const body = devicesRegister.mock.calls[0]?.[0].body;
    expect(body).toMatchObject({
      platform: "web",
      label: "Firefox sur Mac",
      publicKey: bytesToBase64url(keyPair.publicKey),
    });
  });

  it("keeps the device the session already has", async () => {
    const devicesRegister = vi.fn();
    const got = await ensureDevice({
      api: { me: async () => meOf(NEW), devicesRegister },
      keyPair,
      userAgent: "",
    });
    expect(got.deviceId).toBe(NEW);
    expect(devicesRegister).not.toHaveBeenCalled();
  });

  it("passes a failure on (offline: the gate shows its retry)", async () => {
    await expect(
      ensureDevice({
        api: {
          me: async () => {
            throw new ApiError(0, "network", "down");
          },
          devicesRegister: vi.fn(),
        },
        keyPair,
        userAgent: "",
      }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
