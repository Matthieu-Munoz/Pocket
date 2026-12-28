// `/tour`: whose tour it is, and what each way out of it writes, on this
// phone only (round plan, decisions 5, 6 and 7).
import { DISCOVERY_EMPTY, TOUR_START, type TourState } from "@pocket/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import type { TourScreenProps } from "./TourScreen";

const seen = vi.hoisted(() => ({
  went: [] as unknown[][],
  again: undefined as string | undefined,
  settings: { setupStep: "start-day", setupDoneAt: null } as object | null,
  props: null as unknown,
  record: null as unknown,
  tips: 0,
  canGoBack: true,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => {
  const go =
    (how: string) =>
    (...to: unknown[]) =>
      void seen.went.push([how, ...to]);
  return {
    router: {
      replace: go("replace"),
      dismissTo: go("dismissTo"),
      back: go("back"),
      canGoBack: () => seen.canGoBack,
    },
    useLocalSearchParams: () => ({ again: seen.again }),
  };
});
vi.mock("../plan/pocket-store", () => ({ useStoreView: () => seen.settings }));
vi.mock("../discover/device-record", () => ({
  changeDiscovery: (step: (r: unknown) => unknown) => {
    seen.record = step(seen.record);
  },
  seeTips: () => {
    seen.tips += 1;
  },
}));
vi.mock("./TourScreen", () => ({
  TourScreen: (props: TourScreenProps) => {
    seen.props = props;
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { TourRoute } = await import("./TourRoute");
const tour = () => seen.props as TourScreenProps;
const THREE: TourState = { ...TOUR_START, gesture: 2, paid: true };

beforeEach(() => {
  Object.assign(seen, {
    went: [],
    again: undefined,
    settings: { setupStep: "start-day", setupDoneAt: null },
    props: null,
    record: DISCOVERY_EMPTY,
    tips: 0,
    canGoBack: true,
  });
});

it("Passer keeps the tour seen and what was made, then opens setup", async () => {
  await mount(<TourRoute />);
  expect(tour().replay).toBe(false);
  await live(() => tour().onSkip(THREE));
  expect(seen.record).toMatchObject({ tour: true, tried: ["lines"] });
  expect(seen.tips).toBe(0);
  expect(seen.went).toEqual([["replace", "/setup/start-day"]]);
});

it("À toi keeps every gesture and Home's tips; then setup, or later", async () => {
  await mount(<TourRoute />);
  await live(() => tour().onEnd());
  expect(seen.record).toMatchObject({
    tour: true,
    tried: ["lines", "expense", "test", "upcoming"],
  });
  expect(seen.tips).toBe(1);
  expect(seen.went).toEqual([]);
  const kept = seen.record;
  await live(() => tour().onPrepare());
  await live(() => tour().onLater());
  expect(seen.went).toEqual([
    ["replace", "/setup/start-day"],
    ["dismissTo", "/"],
  ]);
  expect(seen.record).toBe(kept);
});

it("a replay goes back to Découvrir, skipped or finished", async () => {
  seen.again = "1";
  await mount(<TourRoute />);
  expect(tour().replay).toBe(true);
  await live(() => tour().onSkip(TOUR_START));
  seen.canGoBack = false;
  await live(() => tour().onLeave());
  expect(seen.went).toEqual([["back"], ["replace", "/decouvrir"]]);
});

it("is a replay too once setup began, whatever comes meanwhile", async () => {
  seen.settings = { setupStep: "accounts", setupDoneAt: null };
  const app = await mount(<TourRoute />);
  expect(tour().replay).toBe(true);
  await app.unmount();
  seen.settings = { setupStep: "start-day", setupDoneAt: null };
  const first = await mount(<TourRoute />);
  seen.settings = { setupStep: "accounts", setupDoneAt: null };
  await first.rerender(<TourRoute />);
  expect(tour().replay).toBe(false);
});

it("waits for the store before it says whose tour it is", async () => {
  seen.settings = null;
  await mount(<TourRoute />);
  expect(seen.props).toBeNull();
});
