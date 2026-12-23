// Back in setup stays in the same screen on another step (`setParams`), so
// the step before slides in from its side; a `replace` would open a second
// screen, with nothing to slide from.
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  went: [] as unknown[][],
  onBack: undefined as (() => void) | undefined,
  hardware: null as (() => boolean) | null,
  data: null as unknown,
}));
const nothing = () => null;

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reactNative,
    BackHandler: {
      addEventListener: (_: string, fn: () => boolean) => {
        seen.hardware = fn;
        return { remove() {} };
      },
    },
  })),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("expo-router", () => {
  const go =
    (how: string) =>
    (...to: unknown[]) =>
      void seen.went.push([how, ...to]);
  return {
    router: {
      setParams: go("setParams"),
      replace: go("replace"),
      push: go("push"),
      navigate: go("navigate"),
      back: go("back"),
      canGoBack: () => true,
      canDismiss: () => false,
    },
  };
});
vi.mock("@/data/local-store", () => ({ useLocalStore: () => null }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../plan/pocket-store", () => ({
  localApi: { setupPatch: async () => {} },
  usePocketData: () => ({ data: seen.data, failed: false }),
  useStoreView: () => false,
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../system/StoreGate", () => ({ StoreFailed: nothing }));
vi.mock("../system/BottomBar", () => ({ BottomBar: nothing }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/haptics", () => ({ haptic: nothing }));
vi.mock("../system/Screen", () => ({
  Screen: (p: { onBack?: () => void; children?: ReactNode }) => {
    seen.onBack = p.onBack;
    return p.children;
  },
  ScreenScrollView: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./steps/AccountsStep", () => ({ AccountsStep: nothing }));
vi.mock("./steps/BeginStep", () => ({ BeginStep: nothing }));
vi.mock("./steps/GroupsStep", () => ({ GroupsStep: nothing }));
vi.mock("./steps/LinesStep", () => ({ LinesStep: nothing }));
vi.mock("./steps/PotsStep", () => ({ PotsStep: nothing }));
vi.mock("./steps/StartDayStep", () => ({ StartDayStep: nothing }));

const { SetupScreen } = await import("./SetupScreen");

beforeEach(() => {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  seen.data = {
    ...data,
    settings: { ...data.settings, setupStep: "pots", setupDoneAt: null },
  };
  seen.went = [];
});

it("back, the bar's or the phone's, puts the step before in this screen", async () => {
  const root = await mount(<SetupScreen param="pots" />);
  await live(() => seen.onBack?.());
  expect(seen.went).toEqual([["setParams", { step: "accounts" }]]);
  await live(() => seen.hardware?.());
  expect(seen.went.slice(1)).toEqual([["setParams", { step: "accounts" }]]);
  await root.unmount();
});

it("on the first step, the phone's back leaves setup", async () => {
  const root = await mount(<SetupScreen param="start-day" />);
  expect(seen.onBack).toBeUndefined();
  await live(() => seen.hardware?.());
  expect(seen.went).toEqual([["replace", "/"]]);
  await root.unmount();
});
