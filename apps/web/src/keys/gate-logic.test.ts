import type { Device, Id, MeResponse } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  AskAgain,
  lockedRoute,
  resumeAtLaunch,
  staleKey,
  stoppedCopy,
} from "./gate-logic";

describe("AskAgain", () => {
  it("asks once after each failure, later each time, and no more once concluded", () => {
    const again = new AskAgain();
    expect(again.due(0)).toBe(false);
    again.failed(0);
    expect([again.due(4_999), again.due(5_000), again.due(6_000)]).toEqual([
      false,
      true,
      false,
    ]);
    again.failed(6_000);
    expect([again.due(15_999), again.due(16_000)]).toEqual([false, true]);
    for (let i = 0; i < 20; i++) again.failed(0);
    expect([again.due(599_999), again.due(600_000)]).toEqual([false, true]);
    again.failed(0);
    again.concluded();
    expect(again.due(1e9)).toBe(false);
  });

  it.each([
    ["online", [0, 5_000, 5_000, 5_000]],
    ["well", [0, 120_000, 600_000, 600_000]],
  ] as const)(
    "%s: at once after the first failure, then only so often, however many there are",
    (sign, waits) => {
      const again = new AskAgain();
      expect([again.due(0, sign), again.wait(0, sign)]).toEqual([false, null]);
      for (const wait of waits) {
        again.failed(0);
        expect(again.wait(0, sign)).toBe(wait);
        if (wait) expect(again.due(wait - 1, sign)).toBe(false);
        expect([again.due(wait, sign), again.due(wait, sign)]).toEqual([
          true,
          false,
        ]);
      }
    },
  );
});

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

describe("lockedRoute, the legacy owner", () => {
  it("pairs before the migration: the owner's phone makes the key, never this browser", () => {
    expect(lockedRoute(me({}, [device(THIS)]), false, true)).toBe("pair");
  });
});

describe("staleKey", () => {
  it("leaves a current key alone, and a rotation still running", () => {
    expect(staleKey({ keptEpoch: 2, serverEpoch: 2, pending: null })).toBe(
      false,
    );
    expect(staleKey({ keptEpoch: 1, serverEpoch: 1, pending: 2 })).toBe(false);
    expect(staleKey({ keptEpoch: null, serverEpoch: 3, pending: null })).toBe(
      false,
    );
  });

  it("an older epoch's key is stale: the browser pairs again, its store kept", () => {
    expect(staleKey({ keptEpoch: 1, serverEpoch: 2, pending: null })).toBe(
      true,
    );
  });
});

describe("resumeAtLaunch", () => {
  it("goes on with the store open, or from the commit on without it", () => {
    expect(resumeAtLaunch("upload", true)).toBe(true);
    expect(resumeAtLaunch("upload", false)).toBe(false);
    expect(resumeAtLaunch("begin", false)).toBe(false);
    expect(resumeAtLaunch("envelope", false)).toBe(false);
    expect(resumeAtLaunch("commit", false)).toBe(true);
    expect(resumeAtLaunch("switch", false)).toBe(true);
  });
});

describe("stoppedCopy", () => {
  it("a browser whose copy froze when sync went off elsewhere never moves it under the new key", () => {
    const stopped = me({}, [
      device(THIS, {
        platform: "web",
        stoppedAt: "2026-12-13T11:00:00.000Z",
      }),
    ]);
    expect(stoppedCopy(stopped)).toBe(true);
  });

  it("a live browser (or another device stopped) moves as before", () => {
    expect(stoppedCopy(me({}, [device(THIS, { platform: "web" })]))).toBe(
      false,
    );
    expect(
      stoppedCopy(
        me({}, [
          device(THIS, { platform: "web", stoppedAt: null }),
          device(OTHER, { stoppedAt: "2026-12-13T11:00:00.000Z" }),
        ]),
      ),
    ).toBe(false);
  });
});
