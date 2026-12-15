// The phone's store wiring (R4, C-3): screens' today follows the store's
// corrected clock once the store is ready, and the device's own clock before.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LocalPhase } from "./controller";

const fake = vi.hoisted(() => ({ phase: { phase: "opening" } as unknown }));

vi.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) },
}));
vi.mock("expo-network", () => ({
  getNetworkStateAsync: () => new Promise(() => {}),
  addNetworkStateListener: () => ({ remove: () => {} }),
}));
vi.mock("expo-secure-store", () => ({}));
vi.mock("expo-sqlite", () => ({ openDatabaseSync: () => ({}) }));
vi.mock("@/crypto/provider", () => ({ cryptoProvider: () => ({}) }));
vi.mock("../api", () => ({ API_URL: "http://relay.test" }));
vi.mock("./controller", () => ({
  createLocalController: () => ({
    getPhase: () => fake.phase as LocalPhase,
    setOnline: () => {},
    onForeground: () => {},
    onBackground: async () => {},
  }),
}));

const { localController } = await import("./device");
const { correctedNow, deviceToday } = await import("../today");

const WALL = new Date("2030-06-01T12:00:00.000Z");
const RELAY = new Date("2026-12-10T12:00:00.000Z");

describe("setClockOffset's wiring in the store's ready phase (R4)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("before the store is ready, the device's own clock stands", () => {
    vi.useFakeTimers({ now: WALL });
    fake.phase = { phase: "opening" };
    localController();
    expect(correctedNow().toISOString()).toBe(WALL.toISOString());
    expect(deviceToday()).toBe("2030-06-01");
  });

  it("once ready, the store's clockOffsetMs corrects every screen's today", () => {
    vi.useFakeTimers({ now: WALL });
    localController();
    fake.phase = {
      phase: "ready",
      store: { meta: { clockOffsetMs: RELAY.getTime() - WALL.getTime() } },
    };
    expect(correctedNow().toISOString()).toBe(RELAY.toISOString());
    expect(deviceToday()).toBe("2026-12-10");
  });
});
