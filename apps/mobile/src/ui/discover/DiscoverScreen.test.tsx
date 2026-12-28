// _Découvrir Pocket_ (onboarding design § Découvrir Pocket): the tour again,
// then every feature, in ink once tried, each row opening its real place.
import {
  DISCOVER_COPY as C,
  DISCOVERY_EMPTY,
  FEATURES,
  type LocalState,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { named, onScreen, press, resetLive, texts } from "@/test/live-host";
import { type Live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  went: [] as unknown[][],
  words: { noted: true, doubted: false } as null | {
    noted: boolean;
    doubted: boolean;
  },
  state: null as unknown,
  tried: [] as string[],
  canGoBack: true,
}));
vi.mock("react-native", () =>
  import("@/test/live-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => {
  const go =
    (how: string) =>
    (...to: unknown[]) =>
      void seen.went.push([how, ...to]);
  return {
    router: {
      push: go("push"),
      navigate: go("navigate"),
      dismissTo: go("dismissTo"),
      replace: go("replace"),
      back: go("back"),
      canGoBack: () => seen.canGoBack,
    },
  };
});
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("@/keys/kept-phrase", () => ({ useKeptPhrase: () => seen.words }));
vi.mock("../plan/pocket-store", () => ({
  useStoreView: (build: (state: LocalState) => unknown) =>
    seen.state ? build(seen.state as LocalState) : null,
}));
vi.mock("../home/store-data", () => ({ useTodayBundle: () => ({}) }));
vi.mock("../home/PurchaseSheet", async () => {
  const { View } = (await import("@/test/live-host")).reactNative;
  return { PurchaseSheet: () => <View testID="purchase" /> };
});
vi.mock("./device-record", () => ({
  useDiscovery: () => ({ ...DISCOVERY_EMPTY, tried: seen.tried }),
}));
vi.mock("../system/PocketShape", () => ({
  PocketShape: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Screen", async () => {
  const { View, Pressable } = (await import("@/test/live-host")).reactNative;
  return {
    Screen: (p: { title: string; onBack: () => void; children: ReactNode }) => (
      <View testID={p.title}>
        <Pressable accessibilityLabel="Retour" onPress={p.onBack} />
        {p.children}
      </View>
    ),
    ScreenScrollView: View,
  };
});
vi.mock("../system/Arrive", () => ({
  Arrival: ({ children }: { children: ReactNode }) => children,
  Arrive: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { DiscoverRoute } = await import("./DiscoverScreen");

let app: Live;
async function open() {
  app = await mount(<DiscoverRoute />);
}
const titleOf = (key: string) => {
  const found = FEATURES.flatMap((s) => s.features).find((f) => f.key === key);
  if (!found) throw new Error(key);
  return found;
};
const spoken = (key: string, tried = false) => {
  const { title, detail } = titleOf(key);
  return `${title}, ${detail}${tried ? `, ${C.tried}` : ""}`;
};

beforeEach(() => {
  resetLive();
  seen.went = [];
  seen.words = { noted: true, doubted: false };
  seen.state = stateFromWorld(exampleWorld);
  seen.tried = [];
  seen.canGoBack = true;
});
afterEach(() => app.unmount());

it("lists every feature under its section, with no count", async () => {
  await open();
  const shown = texts();
  for (const { title, features } of FEATURES) {
    expect(shown).toContain(title);
    for (const f of features)
      expect(shown).toEqual(expect.arrayContaining([f.title, f.detail]));
  }
  expect(shown).toContain(C.help);
  expect(shown.filter((t) => /\d+ (sur|\/) \d+/.test(t))).toEqual([]);
});

it("what was tried is in ink, the rest in pencil; TalkBack says it", async () => {
  seen.tried = ["day"];
  await open();
  // The example's budget has lines; this phone read a day, and never searched.
  for (const key of ["lines", "day"])
    expect(named(spoken(key, true)), key).not.toBeNull();
  expect(named(spoken("search"))).not.toBeNull();
  const name = (key: string) => onScreen(`feature-${key}`).style;
  expect(name("lines").color).not.toBe(name("search").color);
  expect(name("lines").fontFamily).not.toBe(name("search").fontFamily);
});

it("a row opens its place: over this page, or the tab under it", async () => {
  await open();
  await press("open-checkIn");
  await press("open-reports");
  await press("open-yearly");
  expect(seen.went).toEqual([
    ["navigate", "/check-in"],
    ["dismissTo", { pathname: "/plan", params: { view: "reports" } }],
    ["push", { pathname: "/plan/line/[id]", params: { id: "new" } }],
  ]);
});

it("Tester un achat opens over this page", async () => {
  await open();
  expect(named("purchase")).toBeNull();
  await press("open-test");
  expect(named("purchase")).not.toBeNull();
  expect(seen.went).toEqual([]);
});

it("Refaire le tour is a replay, and back goes to Réglages", async () => {
  await open();
  await press(`${C.again}, ${C.againDetail}`);
  await press("Retour");
  seen.canGoBack = false;
  await press("Retour");
  expect(seen.went).toEqual([
    ["navigate", { pathname: "/tour", params: { again: "1" } }],
    ["back"],
    ["replace", "/settings"],
  ]);
});

it("until the store can be read, the rows wait where they will be", async () => {
  seen.state = null;
  await open();
  expect(texts()).toContain(titleOf("lines").title);
  expect(onScreen("open-lines").disabled).toBe(true);
});
