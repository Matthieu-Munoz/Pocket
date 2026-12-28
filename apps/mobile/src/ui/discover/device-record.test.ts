// The tour's record on this phone (onboarding design § Data): one text beside
// Home's tips, kept in memory when the phone refuses to store it.
import {
  DISCOVERY_EMPTY,
  DISCOVERY_STORAGE_KEY,
  discoveryTour,
  discoveryTried,
  TIPS,
} from "@pocket/shared";
import { beforeEach, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({
  kept: new Map<string, string>(),
  writes: 0,
  refuses: false,
}));
vi.mock("expo-sqlite/kv-store", () => ({
  default: {
    getItemSync: (key: string) => {
      if (phone.refuses) throw new Error("disk");
      return phone.kept.get(key) ?? null;
    },
    setItemSync: (key: string, text: string) => {
      if (phone.refuses) throw new Error("disk full");
      phone.writes += 1;
      phone.kept.set(key, text);
    },
  },
}));

/** The module as a new launch has it. */
async function launch() {
  vi.resetModules();
  return await import("./device-record");
}

beforeEach(() => {
  phone.kept.clear();
  phone.writes = 0;
  phone.refuses = false;
});

it("is empty on a new phone, and unreadable text counts as never written", async () => {
  expect((await launch()).readDiscovery()).toEqual(DISCOVERY_EMPTY);
  phone.kept.set(DISCOVERY_STORAGE_KEY, "{");
  expect((await launch()).readDiscovery()).toEqual(DISCOVERY_EMPTY);
});

it("keeps what was seen for the next launch, under the web's key", async () => {
  const { changeDiscovery } = await launch();
  changeDiscovery((r) => discoveryTried(discoveryTour(r), "lines"));
  const again = await launch();
  expect(again.readDiscovery()).toMatchObject({ tour: true, tried: ["lines"] });
  expect([...phone.kept.keys()]).toEqual([DISCOVERY_STORAGE_KEY]);
});

it("writes nothing when nothing changes, and tells who follows it when it does", async () => {
  const { changeDiscovery, followDiscovery, readDiscovery } = await launch();
  const told = vi.fn();
  followDiscovery(told);
  changeDiscovery(discoveryTour);
  const first = readDiscovery();
  changeDiscovery(discoveryTour);
  expect(phone.writes).toBe(1);
  expect(told).toHaveBeenCalledTimes(1);
  expect(readDiscovery()).toBe(first);
});

it("a phone that refuses keeps the record for as long as the app runs", async () => {
  phone.refuses = true;
  const { changeDiscovery, readDiscovery } = await launch();
  changeDiscovery(discoveryTour);
  expect(readDiscovery().tour).toBe(true);
  expect((await launch()).readDiscovery().tour).toBe(false);
});

it("marks Home's three tips as seen, and tells Home at once", async () => {
  const { followDiscovery, seeTips, tipsSeen } = await launch();
  expect(tipsSeen()).toEqual([]);
  const told = vi.fn();
  followDiscovery(told);
  seeTips(["colour"]);
  expect(tipsSeen()).toEqual(["colour"]);
  expect(phone.kept.get("pocket.tips.seen")).toBe("colour");
  seeTips();
  expect(tipsSeen()).toEqual([...TIPS]);
  expect(told).toHaveBeenCalledTimes(2);
  seeTips();
  expect(told).toHaveBeenCalledTimes(2);
  expect((await launch()).tipsSeen()).toEqual([...TIPS]);
});

it("a phone that refuses keeps the tips seen for as long as the app runs", async () => {
  phone.refuses = true;
  const { seeTips, tipsSeen } = await launch();
  expect(seeTips).not.toThrow();
  expect(tipsSeen()).toEqual([...TIPS]);
});
