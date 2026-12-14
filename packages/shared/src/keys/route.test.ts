import { describe, expect, it } from "vitest";
import type { Device } from "../api/devices";
import type { MeResponse } from "../api/me";
import type { Id } from "../domain/primitives";
import { keyRoute } from "./route";

const THIS = "0193a5b2-7c00-7000-8000-0000000000aa" as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000bb" as Id;
const device = (id: Id): Device => ({
  id,
  platform: "android",
  label: "Pixel 8",
  publicKey: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
  appVersion: null,
  createdAt: "2026-12-13T10:00:00.000Z",
  lastSeenAt: "2026-12-13T10:00:00.000Z",
  revokedAt: null,
});
const me = (devices: Device[], over = {}) =>
  ({
    user: { id: THIS, email: "m@pocket.test", name: "M", pictureUrl: null },
    pocket: {
      id: "0193a5b2-7c00-7000-8000-000000000001",
      syncMode: "cloud",
      homeDevice: null,
      keyEpoch: 1,
      pendingKeyEpoch: null,
      ...over,
    },
    devices,
    deviceId: THIS,
  }) as unknown as MeResponse;

describe("keyRoute", () => {
  it("a new Pocket only with no words, no other device and no legacy data", () => {
    expect(keyRoute(me([device(THIS)]), false)).toBe("newPocket");
    expect(keyRoute(me([device(THIS)]), true)).toBe("pair");
    expect(keyRoute(me([device(THIS), device(OTHER)]), false)).toBe("pair");
  });

  it("the legacy owner's Pocket before its migration pairs, never starts empty", () => {
    expect(keyRoute(me([device(THIS)]), false, { legacyOwner: true })).toBe(
      "pair",
    );
  });

  it("sync off with the data home elsewhere: the data-home screen", () => {
    const home = { id: OTHER, label: "Pixel 8" };
    expect(
      keyRoute(
        me([device(THIS)], { syncMode: "local", homeDevice: home }),
        false,
      ),
    ).toBe("dataHome");
  });
});
