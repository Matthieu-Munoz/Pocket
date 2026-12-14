import type { Device, Id, MeResponse } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { lockedRoute, staleKeyAction } from "./gate-logic";

const THIS = "0193a5b2-7c00-7000-8000-0000000000aa" as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000bb" as Id;
const device = (id: Id, over: Partial<Device> = {}): Device => ({
  id,
  platform: "android",
  label: "Pixel 8",
  publicKey: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
  appVersion: null,
  createdAt: "2026-12-13T10:00:00.000Z",
  lastSeenAt: "2026-12-13T10:00:00.000Z",
  revokedAt: null,
  ...over,
});
const me = (over: Partial<MeResponse["pocket"]>, devices: Device[]) =>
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

describe("lockedRoute", () => {
  it("makes the key for a new Pocket: no envelope, no other device", () => {
    expect(lockedRoute(me({}, [device(THIS)]), false)).toBe("newPocket");
  });

  it("pairs when the Pocket has its words or another device", () => {
    expect(lockedRoute(me({}, [device(THIS)]), true)).toBe("pair");
    expect(lockedRoute(me({}, [device(THIS), device(OTHER)]), false)).toBe(
      "pair",
    );
  });

  it("ignores a revoked device", () => {
    expect(
      lockedRoute(
        me({}, [
          device(THIS),
          device(OTHER, { revokedAt: "2026-12-01T10:00:00.000Z" }),
        ]),
        false,
      ),
    ).toBe("newPocket");
  });

  it("shows the data home with sync off", () => {
    expect(
      lockedRoute(
        me(
          {
            syncMode: "local",
            homeDevice: {
              id: OTHER,
              platform: "android",
              label: "Pixel 8",
              lastSeenAt: "2026-12-13T10:00:00.000Z",
            } as never,
          },
          [device(THIS), device(OTHER)],
        ),
        false,
      ),
    ).toBe("dataHome");
  });
});

describe("staleKeyAction", () => {
  it("leaves a current key alone, and a rotation still running", () => {
    expect(
      staleKeyAction({
        keptEpoch: 2,
        serverEpoch: 2,
        pending: null,
        unsent: 0,
      }),
    ).toBe("none");
    expect(
      staleKeyAction({ keptEpoch: 1, serverEpoch: 1, pending: 2, unsent: 0 }),
    ).toBe("none");
    expect(
      staleKeyAction({
        keptEpoch: null,
        serverEpoch: 3,
        pending: null,
        unsent: 0,
      }),
    ).toBe("none");
  });

  it("forgets an older epoch's key: the browser pairs again", () => {
    expect(
      staleKeyAction({
        keptEpoch: 1,
        serverEpoch: 2,
        pending: null,
        unsent: 0,
      }),
    ).toBe("forget");
  });

  it("keeps the store when it holds unsent changes (they go to quarantine, never dropped)", () => {
    expect(
      staleKeyAction({
        keptEpoch: 1,
        serverEpoch: 2,
        pending: null,
        unsent: 3,
      }),
    ).toBe("forgetKeepStore");
  });
});
