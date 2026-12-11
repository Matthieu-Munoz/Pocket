// When the reminders are scheduled again (Phase 6 plan, Task N2): launch,
// each data change, each return to the foreground.
import { describe, expect, it, vi } from "vitest";
import { wireReminders } from "./wiring";

function wired(over: { refreshPermission?: () => Promise<unknown> } = {}) {
  const log: string[] = [];
  let dataChanged = () => {};
  let appState: (state: string) => void = () => {};
  wireReminders({
    presentInForeground: () => log.push("present"),
    ensureChannels: async () => {
      log.push("channels");
    },
    refreshPermission:
      over.refreshPermission ??
      (async () => {
        log.push("permission");
      }),
    reschedule: async () => {
      log.push("reschedule");
    },
    onDataChange: (l) => {
      dataChanged = l;
    },
    onAppState: (l) => {
      appState = l;
    },
  });
  return {
    log,
    dataChanged: () => dataChanged(),
    appState: (s: string) => appState(s),
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("wireReminders", () => {
  it("at launch: the permission read, the channels, then a run", async () => {
    const w = wired();
    await settle();
    expect(w.log).toEqual(["present", "permission", "channels", "reschedule"]);
  });

  it("a data change (a sync, a save) reschedules", async () => {
    const w = wired();
    await settle();
    w.log.length = 0;
    w.dataChanged();
    await settle();
    expect(w.log).toEqual(["reschedule"]);
  });

  it("back in front: the permission read again, then a run", async () => {
    const w = wired();
    await settle();
    w.log.length = 0;
    w.appState("background");
    await settle();
    expect(w.log).toEqual([]);
    w.appState("active");
    await settle();
    expect(w.log).toEqual(["permission", "reschedule"]);
  });

  it("a permission that can't be read still reschedules", async () => {
    const refreshPermission = vi.fn(async () => {
      throw new Error("no");
    });
    const w = wired({ refreshPermission });
    await settle();
    w.log.length = 0;
    w.appState("active");
    await settle();
    expect(refreshPermission).toHaveBeenCalledTimes(2);
    expect(w.log).toEqual(["reschedule"]);
  });
});
