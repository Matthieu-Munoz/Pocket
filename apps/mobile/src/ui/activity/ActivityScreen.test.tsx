// Activité's board in motion (the motion round, AS5 to AS7, AS19), on the
// example world's store: a filter fades the days under a pocket that stays,
// the day headers are the ones pinned, a month and the search each take the
// other's place, and none of it plays as the screen opens.
import type { ReactElement, ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

type Pocket = {
  onFilter: (f: string | null) => void;
  filter: string | null;
  month: string;
  board: { segments: { group: unknown }[] };
  discovery?: (figure: { current: null }) => ReactNode;
};
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  pocket: null as Pocket | null,
  pockets: 0,
  /** The scroll view's children, by key, and the ones it pins. */
  keys: [] as string[],
  /** How many children each render had, in order. */
  pinned: [] as string[],
  axes: [] as unknown[],
  hidden: [] as boolean[],
  actions: null as ReactElement<{ onPress: () => void }> | null,
  back: null as (() => void) | null,
  onMonth: null as ((m: string) => void) | null,
  slip: null as Record<string, unknown> | null,
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native-gesture-handler", async () => ({
  GestureHandlerRootView: (await import("@/test/native-host")).View,
}));
vi.mock("expo-router", () => ({ useIsFocused: () => true, router: {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/SharedAxis", () => ({
  SharedAxis: (p: { at: unknown; children: ReactNode }) => {
    seen.axes.push(p.at);
    return p.children;
  },
}));
vi.mock("../bars/chrome", () => ({
  useBackToNow: () => {},
  useHideBottomChrome: (_: string, hidden: boolean) => {
    seen.hidden.push(hidden);
  },
}));
vi.mock("../bars/Headers", () => ({
  HomeHeader: (p: {
    actions: typeof seen.actions;
    model: { onChange: (m: string) => void };
  }) => {
    seen.actions = p.actions;
    seen.onMonth = p.model.onChange;
    return null;
  },
}));
vi.mock("../bars/MonthNote", () => ({ MonthNote: () => null }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Refreshable", () => ({
  Refreshable: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/Screen", () => ({
  Screen: (p: { header: ReactNode; children: ReactNode }) => (
    <>
      {p.header}
      {p.children}
    </>
  ),
  ScreenScrollView: (p: {
    children: ReactElement[];
    stickyHeaderIndices: number[];
  }) => {
    seen.keys = p.children.map((c) => String(c.key));
    seen.pinned = p.stickyHeaderIndices.map((i) => seen.keys[i] ?? "none");
    return p.children;
  },
}));
vi.mock("../system/StoreGate", () => ({
  StoreGate: (p: { data: unknown; children: (d: unknown) => ReactNode }) =>
    p.data ? p.children(p.data) : null,
}));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("./ActivitySkeleton", () => ({ ActivitySkeleton: () => null }));
vi.mock("./EmptyMonth", () => ({ EmptyMonth: () => null }));
vi.mock("./DuplicateSheet", () => ({ DuplicateSheet: () => null }));
vi.mock("./back", () => ({
  useSearchBack: (back: () => void, enabled: boolean) => {
    seen.back = enabled ? back : null;
  },
}));
vi.mock("./SearchView", () => ({ SearchView: () => "search" }));
vi.mock("./ReturnTint", () => ({ useActivityReturn: () => null }));
vi.mock("./useDelete", () => ({ useDelete: () => () => {} }));
vi.mock("./SwipeRow", () => ({ SwipeRow: () => null }));
vi.mock("./DayHeader", () => ({
  DayHeader: () => null,
  MonthHeader: () => null,
  YearHeader: () => null,
}));
vi.mock("./routes", () => ({ openTransaction: () => {} }));
vi.mock("../discover/DiscoveryMouth", () => ({
  DiscoveryMouth: (p: Record<string, unknown>) => {
    seen.slip = p;
    return null;
  },
}));
vi.mock("./ActivityPocketView", async () => {
  const { useState } = await import("react");
  return {
    ActivityPocketView: (p: Pocket) => {
      useState(() => {
        seen.pockets += 1;
        return null;
      });
      seen.pocket = p;
      return p.discovery?.({ current: null }) ?? null;
    },
  };
});

const { sharedMonth } = await import("../shared-month");
const { ActivityScreen } = await import("./ActivityScreen");

/** Past every exit. */
const settled = () => live(() => new Promise((r) => setTimeout(r, 400)));

beforeEach(async () => {
  seen.world = await worldStore("2026-12-10" as never);
  sharedMonth.set(null);
  seen.pockets = 0;
  seen.axes = [];
});

it("pins the day headers, and them alone", async () => {
  const root = await mount(<ActivityScreen />);
  expect(seen.pinned.length).toBeGreaterThan(1);
  expect(seen.pinned).toEqual(seen.keys.filter((k) => k.includes("$h-")));
  await root.unmount();
});

it("a filter changes the days under the same pocket", async () => {
  const root = await mount(<ActivityScreen />);
  const all = seen.keys.length;
  await live(() => seen.pocket?.onFilter("income"));
  await settled();
  expect(seen.keys.length).toBeLessThan(all);
  expect(seen.pinned).toEqual(seen.keys.filter((k) => k.includes("$h-")));
  expect(seen.pockets).toBe(1);
  await root.unmount();
});

it("another month keeps the filter, and Back clears it before it leaves", async () => {
  const root = await mount(<ActivityScreen />);
  expect(seen.back).toBeNull();
  await live(() => seen.pocket?.onFilter("unplanned"));
  await live(() => seen.onMonth?.("2026-11"));
  await settled();
  expect(seen.axes.at(-1)).toBe("2026-11");
  expect(seen.pocket?.filter).toBe("unplanned");
  await live(() => seen.back?.());
  expect(seen.pocket?.filter).toBeNull();
  expect(seen.back).toBeNull();
  // A month with none of its rows opens on everything (no income there).
  await live(() => seen.onMonth?.("2026-12"));
  await settled();
  await live(() => seen.pocket?.onFilter("income"));
  await live(() => seen.onMonth?.("2026-11"));
  await settled();
  expect(seen.pocket?.filter).toBeNull();
  // Cleared for good: the next month opens on everything.
  await live(() => seen.onMonth?.("2026-12"));
  await settled();
  expect(seen.pocket?.filter).toBeNull();
  await root.unmount();
});

it("the discovery slip knows how many colours the pocket has, none once it is filtered", async () => {
  const root = await mount(<ActivityScreen />);
  expect(seen.slip?.screen).toBe("activity");
  const lines = seen.pocket?.board.segments.filter((s) => s.group) ?? [];
  expect(lines.length).toBeGreaterThanOrEqual(2);
  // _Hors plan_, there too, isn't one.
  expect(seen.pocket?.board.segments.length).toBeGreaterThan(lines.length);
  expect(seen.slip?.colours).toBe(lines.length);
  await live(() => seen.pocket?.onFilter("unplanned"));
  await settled();
  expect(seen.slip?.colours).toBe(0);
  await root.unmount();
});

it("the month and the search each take the other's place", async () => {
  const root = await mount(<ActivityScreen />);
  expect(seen.axes).toContain("month");
  expect(seen.axes).toContain("2026-12");
  await live(() => seen.onMonth?.("2026-11"));
  expect(seen.axes.at(-1)).toBe("2026-11");
  await live(() => seen.actions?.props.onPress());
  expect(seen.axes).toContain("search");
  expect(seen.hidden.at(-1)).toBe(true);
  await root.unmount();
});
