import type { Device, Id, MeResponse, PocketInfo } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { homePhones, modeFollowUp, phoneModeScreen, phoneReady } from "./mode";

const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const ME = "0190a000-0000-7000-8000-0000000000d1" as Id;
const OTHER = "0190a000-0000-7000-8000-0000000000d2" as Id;

const cloud: PocketInfo = {
  id: POCKET,
  syncMode: "cloud",
  homeDevice: null,
  keyEpoch: 1,
  pendingKeyEpoch: null,
};
const localOn = (id: Id): PocketInfo => ({
  ...cloud,
  syncMode: "local",
  homeDevice: {
    id,
    platform: "android",
    label: "Pixel 8",
    lastSeenAt: "2026-12-11T10:00:00.000Z",
  },
});

describe("phoneModeScreen", () => {
  it("cloud: the app as usual", () => {
    expect(
      phoneModeScreen({
        pocket: cloud,
        deviceId: ME,
        hasStore: true,
        keptMode: "cloud",
        uploading: false,
      }),
    ).toBe("normal");
  });

  it("local, this phone the home: the app, with the backup tools in Réglages", () => {
    expect(
      phoneModeScreen({
        pocket: localOn(ME),
        deviceId: ME,
        hasStore: true,
        keptMode: "cloud",
        uploading: false,
      }),
    ).toBe("home");
  });

  it("local, the home elsewhere, nothing here: the data-home screen", () => {
    expect(
      phoneModeScreen({
        pocket: localOn(OTHER),
        deviceId: ME,
        hasStore: false,
        keptMode: "cloud",
        uploading: false,
      }),
    ).toBe("elsewhere");
  });

  it("local, the home elsewhere, an old synced copy here: the 'after' screen", () => {
    expect(
      phoneModeScreen({
        pocket: localOn(OTHER),
        deviceId: ME,
        hasStore: true,
        keptMode: "cloud",
        uploading: false,
      }),
    ).toBe("stopped");
  });

  it("local, the home elsewhere, this phone was the home: the old phone's screen", () => {
    expect(
      phoneModeScreen({
        pocket: localOn(OTHER),
        deviceId: ME,
        hasStore: true,
        keptMode: "local",
        uploading: false,
      }),
    ).toBe("notHome");
  });

  it("cloud again while this phone kept its own budget as the home: another phone's data won, so this one is no longer the home", () => {
    expect(
      phoneModeScreen({
        pocket: cloud,
        deviceId: ME,
        hasStore: true,
        keptMode: "local",
        uploading: false,
      }),
    ).toBe("notHome");
  });

  it("cloud while this phone's own upload runs (sync turned on here): the app", () => {
    expect(
      phoneModeScreen({
        pocket: cloud,
        deviceId: ME,
        hasStore: true,
        keptMode: "local",
        uploading: true,
      }),
    ).toBe("normal");
  });
});

describe("modeFollowUp", () => {
  it("the home learns it is the home (sync turned off from another device)", () => {
    expect(modeFollowUp("home", "cloud", false)).toEqual({
      setMode: "local",
      route: null,
    });
  });

  it("the home that knows it does nothing", () => {
    expect(modeFollowUp("home", "local", false)).toEqual({
      setMode: null,
      route: null,
    });
  });

  it("an upload left halfway goes on", () => {
    expect(modeFollowUp("normal", "local", true)).toEqual({
      setMode: null,
      route: "/sync/upload",
    });
  });

  it("sync back on: a phone whose pushes were refused sends again", () => {
    expect(modeFollowUp("normal", "cloud", false)).toEqual({
      setMode: "cloud",
      route: null,
    });
  });

  it("the home elsewhere: the full screen in place of Home", () => {
    for (const screen of ["elsewhere", "stopped", "notHome"] as const) {
      expect(modeFollowUp(screen, "cloud", false)).toEqual({
        setMode: null,
        route: "/sync/elsewhere",
      });
    }
  });
});

describe("step 1's phones", () => {
  const phone = (id: string, lastSeenAt: string, extra = {}) =>
    ({
      id: id as Id,
      platform: "android",
      label: id,
      lastSeenAt,
      revokedAt: null,
      ...extra,
    }) as unknown as Device;

  it("live Android phones only, the most recently seen first", () => {
    const me = {
      devices: [
        phone("a", "2026-12-10T10:00:00.000Z"),
        phone("b", "2026-12-13T10:00:00.000Z"),
        phone("web", "2026-12-13T11:00:00.000Z", { platform: "web" }),
        phone("gone", "2026-12-13T11:00:00.000Z", {
          revokedAt: "2026-12-13T11:00:00.000Z",
        }),
      ],
    } as unknown as MeResponse;
    expect(homePhones(me).map((d) => d.id)).toEqual(["b", "a"]);
  });

  it("another phone counts as online when seen within 65 minutes", () => {
    const now = Date.parse("2026-12-13T12:00:00.000Z");
    expect(phoneReady(phone("a", "2026-12-13T10:56:00.000Z"), now)).toBe(true);
    expect(phoneReady(phone("a", "2026-12-13T10:54:00.000Z"), now)).toBe(false);
  });
});
