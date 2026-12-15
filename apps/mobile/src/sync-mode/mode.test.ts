import type { Device, Id, MeResponse, PocketInfo } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  ELSEWHERE_ROUTE,
  elsewhereShows,
  homePhones,
  modeFollowUp,
  otherHomeLabel,
  phoneModeScreen,
  phoneReady,
  STOPPED_HERE,
  stepOnePhones,
  stoppedFrom,
  UPLOAD_ROUTE,
  watchSkips,
  watchTarget,
} from "./mode";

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
        stopped: false,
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
        stopped: false,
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
        stopped: false,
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
        stopped: false,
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
        stopped: false,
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
        stopped: false,
      }),
    ).toBe("notHome");
  });

  it("a phone stopped when sync went off elsewhere stays stopped once sync is back on: its old copy never syncs again", () => {
    for (const pocket of [cloud, localOn(OTHER)]) {
      expect(
        phoneModeScreen({
          pocket,
          deviceId: ME,
          hasStore: true,
          // Stopping keeps `local`, so the relay is left alone.
          keptMode: "local",
          uploading: false,
          stopped: true,
        }),
      ).toBe("stopped");
    }
  });

  it("the home is never shown as stopped, even with an old stopped mark", () => {
    expect(
      phoneModeScreen({
        pocket: localOn(ME),
        deviceId: ME,
        hasStore: true,
        keptMode: "local",
        uploading: false,
        stopped: true,
      }),
    ).toBe("home");
  });

  it("the mark of a deleted copy counts for nothing", () => {
    expect(
      phoneModeScreen({
        pocket: localOn(OTHER),
        deviceId: ME,
        hasStore: false,
        keptMode: "cloud",
        uploading: false,
        stopped: true,
      }),
    ).toBe("elsewhere");
  });

  it("cloud while this phone's own upload runs (sync turned on here): the app", () => {
    expect(
      phoneModeScreen({
        pocket: cloud,
        deviceId: ME,
        hasStore: true,
        keptMode: "local",
        uploading: true,
        stopped: false,
      }),
    ).toBe("normal");
  });
});

describe("modeFollowUp", () => {
  it("the home learns it is the home (sync turned off from another device)", () => {
    expect(modeFollowUp("home", "cloud", false)).toEqual({
      setMode: "local",
      route: null,
      stop: false,
    });
  });

  it("the home that knows it does nothing", () => {
    expect(modeFollowUp("home", "local", false)).toEqual({
      setMode: null,
      route: null,
      stop: false,
    });
  });

  it("an upload left halfway goes on", () => {
    expect(modeFollowUp("normal", "local", true)).toEqual({
      setMode: null,
      route: "/sync/upload",
      stop: false,
    });
  });

  it("sync on, a phone whose pushes were refused but never stopped (the mode is only in its memory): it sends again", () => {
    expect(modeFollowUp("normal", "cloud", false)).toEqual({
      setMode: "cloud",
      route: null,
      stop: false,
    });
  });

  it("stopped: marked, then `local` so its runner leaves the relay alone, and never `cloud` again", () => {
    expect(modeFollowUp("stopped", "cloud", false)).toEqual({
      setMode: "local",
      route: "/sync/elsewhere",
      stop: true,
    });
    expect(modeFollowUp("stopped", "local", false)).toEqual({
      setMode: null,
      route: "/sync/elsewhere",
      stop: true,
    });
  });

  it("the home elsewhere: the full screen in place of Home", () => {
    for (const screen of ["elsewhere", "notHome"] as const) {
      expect(modeFollowUp(screen, "cloud", false)).toEqual({
        setMode: null,
        route: "/sync/elsewhere",
        stop: false,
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

describe("step 1 on the phone (sync.md: this one first and preselected)", () => {
  const device = (id: string, lastSeenAt: string) =>
    ({
      id: id as Id,
      platform: "android",
      label: id,
      lastSeenAt,
      revokedAt: null,
    }) as unknown as Device;

  it("this phone first, then the others, the most recently seen first; this one chosen", () => {
    const me = {
      deviceId: ME,
      devices: [
        device(ME, "2026-12-10T10:00:00.000Z"),
        device("a", "2026-12-12T10:00:00.000Z"),
        device("b", "2026-12-13T10:00:00.000Z"),
      ],
    } as unknown as MeResponse;
    const step = stepOnePhones(me);
    expect(step.phones.map((d) => d.id)).toEqual([ME, "b", "a"]);
    expect(step.chosen).toBe(ME);
  });

  it("a stopped phone is left out: its copy froze when sync went off with another home", () => {
    const me = {
      deviceId: ME,
      devices: [
        device(ME, "2026-12-10T10:00:00.000Z"),
        {
          ...device("a", "2026-12-13T10:00:00.000Z"),
          stoppedAt: "2026-12-12T10:00:00.000Z",
        },
        { ...device("b", "2026-12-12T10:00:00.000Z"), stoppedAt: null },
      ],
    } as unknown as MeResponse;
    expect(stepOnePhones(me).phones.map((d) => d.id)).toEqual([ME, "b"]);
  });

  it("a phone that isn't caught up is listed, not choosable; this phone checks itself at Désactiver", () => {
    const me = {
      deviceId: ME,
      devices: [
        { ...device(ME, "2026-12-10T10:00:00.000Z"), caughtUp: false },
        { ...device("a", "2026-12-13T10:00:00.000Z"), caughtUp: false },
        { ...device("b", "2026-12-12T10:00:00.000Z"), caughtUp: true },
        device("c", "2026-12-11T10:00:00.000Z"),
      ],
    } as unknown as MeResponse;
    const step = stepOnePhones(me);
    expect(step.phones.map((d) => d.id)).toEqual([ME, "a", "b", "c"]);
    expect(step.behind).toEqual(["a"]);
    expect(step.chosen).toBe(ME);
  });

  it("this phone not among them (revoked): nothing chosen", () => {
    const me = {
      deviceId: ME,
      devices: [device("a", "2026-12-12T10:00:00.000Z")],
    } as unknown as MeResponse;
    expect(stepOnePhones(me)).toEqual({
      phones: [expect.objectContaining({ id: "a" })],
      behind: [],
      chosen: null,
    });
  });
});

describe("the phone the screens name", () => {
  const me = (pocket: PocketInfo, devices: Device[] = []) =>
    ({ deviceId: ME, pocket, devices }) as unknown as MeResponse;

  it("the home the server names", () => {
    expect(otherHomeLabel(me(localOn(OTHER)), "Pixel 6")).toBe("Pixel 8");
  });

  it("sync back on (no home): the one this phone last saw", () => {
    expect(otherHomeLabel(me(cloud), "Pixel 6")).toBe("Pixel 6");
  });

  it("none seen: the other Android phone most recently seen", () => {
    const devices = [
      {
        id: ME,
        platform: "android",
        label: "Ce Pixel",
        lastSeenAt: "2026-12-13T12:00:00.000Z",
        revokedAt: null,
      },
      {
        id: OTHER,
        platform: "android",
        label: "Pixel 9",
        lastSeenAt: "2026-12-13T11:00:00.000Z",
        revokedAt: null,
      },
    ] as unknown as Device[];
    expect(otherHomeLabel(me(cloud, devices), null)).toBe("Pixel 9");
  });
});

describe("where the stop came from (the unsent card's words)", () => {
  it("turned off from this phone, from another device, or not stopped", () => {
    expect(stoppedFrom(STOPPED_HERE)).toBe("here");
    expect(stoppedFrom("1")).toBe("elsewhere");
    expect(stoppedFrom(null)).toBeNull();
  });
});

describe("the watcher on the mode's own screens", () => {
  it("skips the flows' own screens, not the 'after' screen", () => {
    expect(watchSkips("/sync/off/2")).toBe(true);
    expect(watchSkips("/sync/upload")).toBe(true);
    expect(watchSkips("/phrase")).toBe(true);
    expect(watchSkips(ELSEWHERE_ROUTE)).toBe(false);
    expect(watchSkips("/")).toBe(false);
  });

  it("on the 'after' screen: back to the app once the mode lets it, to the upload when one runs, else it stays", () => {
    expect(watchTarget(ELSEWHERE_ROUTE, null)).toBe("/");
    expect(watchTarget(ELSEWHERE_ROUTE, UPLOAD_ROUTE)).toBe(UPLOAD_ROUTE);
    expect(watchTarget(ELSEWHERE_ROUTE, ELSEWHERE_ROUTE)).toBeNull();
  });

  it("elsewhere: to the route the mode names, if it isn't there already", () => {
    expect(watchTarget("/", ELSEWHERE_ROUTE)).toBe(ELSEWHERE_ROUTE);
    expect(watchTarget("/", null)).toBeNull();
    expect(watchTarget("/settings", UPLOAD_ROUTE)).toBe(UPLOAD_ROUTE);
  });

  it("the 'after' screen's variants; any other screen leaves it", () => {
    expect(elsewhereShows("stopped")).toBe(true);
    expect(elsewhereShows("notHome")).toBe(true);
    expect(elsewhereShows("elsewhere")).toBe(true);
    expect(elsewhereShows("normal")).toBe(false);
    expect(elsewhereShows("home")).toBe(false);
  });
});

// Phase 7, R2 (docs/design/states.md § Sync mode and the data home): every
// input the mode can see, and the hostile case of sync turned off on
// another device while this phone holds unsent changes.
describe("every state of the mode (exhaustive)", () => {
  const pockets: [string, PocketInfo][] = [
    ["cloud", cloud],
    ["local, home here", localOn(ME)],
    ["local, home elsewhere", localOn(OTHER)],
    ["local, no home yet", { ...cloud, syncMode: "local", homeDevice: null }],
  ];
  const bools = [false, true];
  const cases = pockets.flatMap(([name, pocket]) =>
    bools.flatMap((hasStore) =>
      (["cloud", "local"] as const).flatMap((keptMode) =>
        bools.flatMap((uploading) =>
          bools.map((stopped) => ({
            name,
            pocket,
            deviceId: ME,
            hasStore,
            keptMode,
            uploading,
            stopped,
          })),
        ),
      ),
    ),
  );

  it.each(cases)(
    "$name, store $hasStore, kept $keptMode, uploading $uploading, stopped $stopped: one screen, and a follow-up that never resumes a stopped copy",
    (s) => {
      const screen = phoneModeScreen(s);
      const follow = modeFollowUp(screen, s.keptMode, s.uploading);
      // The home always holds the budget.
      if (s.pocket.syncMode === "local" && s.pocket.homeDevice?.id === ME)
        expect(screen).toBe("home");
      // A stopped copy (not the home) never reaches the app nor the relay.
      if (s.hasStore && s.stopped && screen !== "home") {
        expect(screen).toBe("stopped");
        expect(follow.setMode).not.toBe("cloud");
        expect(follow.route).toBe(ELSEWHERE_ROUTE);
      }
      // Sync off with the home elsewhere: never the app with a store here.
      if (
        s.pocket.syncMode === "local" &&
        s.pocket.homeDevice?.id !== ME &&
        s.hasStore
      )
        expect(["stopped", "notHome"]).toContain(screen);
      // Only `stopped` marks the copy, and it is never set back to cloud.
      expect(follow.stop).toBe(screen === "stopped");
      if (follow.stop) expect(follow.setMode).not.toBe("cloud");
    },
  );

  it("sync turned off on another device with unsent changes here: stopped, marked, kept local; sync back on: still stopped, never pushed", () => {
    let keptMode: "cloud" | "local" = "cloud";
    let stopped = false;
    const step = (pocket: PocketInfo) => {
      const screen = phoneModeScreen({
        pocket,
        deviceId: ME,
        hasStore: true,
        keptMode,
        uploading: false,
        stopped,
      });
      const follow = modeFollowUp(screen, keptMode, false);
      if (follow.stop) stopped = true;
      if (follow.setMode) keptMode = follow.setMode;
      return screen;
    };
    expect(step(cloud)).toBe("normal");
    // Pixel 8 turned sync off and kept the budget: this phone's unsent
    // changes stay in its outbox (the controller counts them), nothing more
    // is pushed (`local`).
    expect(step(localOn(OTHER))).toBe("stopped");
    expect(stopped).toBe(true);
    expect(keptMode).toBe("local");
    // Seen twice (the watcher runs again): the same.
    expect(step(localOn(OTHER))).toBe("stopped");
    // Sync back on elsewhere: the old copy never resumes.
    expect(step(cloud)).toBe("stopped");
    expect(keptMode).toBe("local");
  });
});
