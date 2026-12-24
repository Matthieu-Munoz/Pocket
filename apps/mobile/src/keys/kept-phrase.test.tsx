// Réglages and Home read the 12 words kept on this phone again (ledger Y5):
// when the screen comes back, when Pocket comes back in front (AppState
// `active`), after each sync (`lastSyncedAt`) and when the launch's check
// forgot words changed on another device (`subscribeKeptWords`), so the old
// words stop showing _Notés_ without leaving the screen.
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  reads: 0,
  kept: { noted: true } as { noted: boolean; doubted?: true } | null,
  lastSyncedAt: null as string | null,
  appState: [] as ((state: string) => void)[],
  told: new Set<() => void>(),
  shown: [] as unknown[],
}));

vi.mock("react-native", () => ({
  AppState: {
    addEventListener: (_: string, fn: (state: string) => void) => {
      seen.appState.push(fn);
      return {
        remove: () => {
          seen.appState = seen.appState.filter((f) => f !== fn);
        },
      };
    },
  },
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useFocusEffect: (fn: () => void) => useEffect(fn, [fn]) };
});
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({ lastSyncedAt: seen.lastSyncedAt }),
}));
vi.mock("./services", () => ({
  currentKey: async () => ({ pocketId: "p" }),
  phraseVault: {
    read: async () => {
      seen.reads++;
      return seen.kept ? { words: [], ...seen.kept } : null;
    },
  },
  subscribeKeptWords: (fn: () => void) => {
    seen.told.add(fn);
    return () => seen.told.delete(fn);
  },
}));

const { useKeptPhrase } = await import("./kept-phrase");

function Probe() {
  seen.shown.push(useKeptPhrase());
  return null;
}

beforeEach(() => {
  seen.reads = 0;
  seen.kept = { noted: true };
  seen.lastSyncedAt = null;
  seen.shown = [];
});

const last = () => seen.shown[seen.shown.length - 1];

describe("useKeptPhrase (Y5)", () => {
  it("reads the kept words when the screen shows", async () => {
    const root = await mount(createElement(Probe));
    expect(seen.reads).toBe(1);
    expect(last()).toEqual({ noted: true, doubted: false });
    await root.unmount();
  });

  it("words to check aren't noted ones", async () => {
    seen.kept = { noted: true, doubted: true };
    const root = await mount(createElement(Probe));
    expect(last()).toEqual({ noted: false, doubted: true });
    await root.unmount();
  });

  it("reads them again when Pocket comes back in front, not when it leaves", async () => {
    const root = await mount(createElement(Probe));
    seen.kept = null;
    await live(() => {
      for (const fn of seen.appState) fn("background");
    });
    expect(seen.reads).toBe(1);
    await live(() => {
      for (const fn of seen.appState) fn("active");
    });
    expect(seen.reads).toBe(2);
    expect(last()).toBeNull();
    await root.unmount();
  });

  it("reads them again after a sync (lastSyncedAt moves)", async () => {
    const root = await mount(createElement(Probe));
    seen.kept = null;
    seen.lastSyncedAt = "2026-12-15T10:00:00Z";
    await root.rerender(createElement(Probe));
    expect(seen.reads).toBe(2);
    expect(last()).toBeNull();
    await root.unmount();
  });

  it("reads them again when the words were forgotten (subscribeKeptWords), and stops listening once gone", async () => {
    const root = await mount(createElement(Probe));
    expect(seen.told.size).toBe(1);
    seen.kept = null;
    await live(() => {
      for (const fn of seen.told) fn();
    });
    expect(seen.reads).toBe(2);
    expect(last()).toBeNull();
    await root.unmount();
    expect(seen.told.size).toBe(0);
    expect(seen.appState).toHaveLength(0);
  });
});
