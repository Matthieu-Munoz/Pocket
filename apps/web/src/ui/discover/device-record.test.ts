// The device's memory of the tour and the slips (round plan, decision 11):
// one record in the browser's storage, in memory where storage refuses.
import {
  DISCOVERY_EMPTY,
  DISCOVERY_STORAGE_KEY,
  discoveryTour,
  discoveryTried,
} from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A browser's storage; `refuses`: private windows and blocked cookies. */
function storage(refuses: { get?: boolean; set?: boolean } = {}) {
  const items = new Map<string, string>();
  return {
    items,
    getItem(key: string) {
      if (refuses.get) throw new Error("denied");
      return items.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (refuses.set) throw new Error("denied");
      items.set(key, value);
    },
  };
}

let local: ReturnType<typeof storage>;
let session: ReturnType<typeof storage>;

function browser(refuses?: Parameters<typeof storage>[0]) {
  local = storage(refuses);
  session = storage(refuses);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      localStorage: local,
      sessionStorage: session,
    }),
  );
}

const load = async () => ({
  ...(await import("./device-store")),
  ...(await import("./device-record")),
});

beforeEach(() => {
  vi.resetModules();
  browser();
});
afterEach(() => vi.unstubAllGlobals());

describe("the discovery record of this browser", () => {
  it("is empty before anything is written, and whatever unreadable is there", async () => {
    const { readDiscovery } = await load();
    expect(readDiscovery()).toEqual(DISCOVERY_EMPTY);
    local.items.set(DISCOVERY_STORAGE_KEY, "{oops");
    expect(readDiscovery()).toEqual(DISCOVERY_EMPTY);
  });

  it("is kept under the shared key, and reads back the same object until it changes", async () => {
    const { changeDiscovery, readDiscovery } = await load();
    changeDiscovery((r) => discoveryTried(discoveryTour(r), "lines"));
    expect(
      JSON.parse(local.items.get(DISCOVERY_STORAGE_KEY) as string),
    ).toMatchObject({ tour: true, tried: ["lines"] });
    expect(readDiscovery()).toMatchObject({ tour: true, tried: ["lines"] });
    expect(readDiscovery()).toBe(readDiscovery());
  });

  it("tells its readers of a change, here or in another tab, and only of a change", async () => {
    const { changeDiscovery, subscribeDiscovery } = await load();
    const heard = vi.fn();
    const stop = subscribeDiscovery(heard);
    changeDiscovery(discoveryTour);
    expect(heard).toHaveBeenCalledTimes(1);
    changeDiscovery(discoveryTour);
    expect(heard).toHaveBeenCalledTimes(1);
    window.dispatchEvent(
      Object.assign(new Event("storage"), { key: DISCOVERY_STORAGE_KEY }),
    );
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    changeDiscovery((r) => discoveryTried(r, "test"));
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it.each([{ get: true, set: true }, { set: true }])(
    "lives in memory where storage refuses (%o)",
    async (refuses) => {
      browser(refuses);
      const { changeDiscovery, readDiscovery } = await load();
      expect(readDiscovery()).toEqual(DISCOVERY_EMPTY);
      changeDiscovery(discoveryTour);
      changeDiscovery((r) => discoveryTried(r, "test"));
      expect(readDiscovery()).toMatchObject({ tour: true, tried: ["test"] });
    },
  );
});

describe("what the gate reads, without the shared slips' code", () => {
  it("is the same key, and the same answer", async () => {
    const { RECORD_KEY, changeDiscovery, isTourSeen } = await load();
    expect(RECORD_KEY).toBe(DISCOVERY_STORAGE_KEY);
    expect(isTourSeen()).toBe(false);
    for (const text of ["{oops", "null", "[]", '{"tour":1}']) {
      local.items.set(DISCOVERY_STORAGE_KEY, text);
      expect(isTourSeen(), text).toBe(false);
    }
    changeDiscovery(discoveryTour);
    expect(isTourSeen()).toBe(true);
  });
});

describe("Plus tard, for this browser session", () => {
  it("is kept in the session's storage, apart from the record", async () => {
    const { isTourLater, tourLater } = await load();
    expect(isTourLater()).toBe(false);
    tourLater();
    expect(isTourLater()).toBe(true);
    expect(local.items.size).toBe(0);
    expect(session.items.size).toBe(1);
  });

  it("holds until the page is loaded anew where storage refuses", async () => {
    browser({ get: true, set: true });
    const { isTourLater, tourLater } = await load();
    tourLater();
    expect(isTourLater()).toBe(true);
  });
});
