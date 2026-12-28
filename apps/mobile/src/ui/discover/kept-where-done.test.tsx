// The gestures done away from their slip's own screen are kept where they
// happen (onboarding design § One slip, on its own screen): _Juste cette
// fois_ on Abonnements, a month's amount from a line's operations page, and
// Abonnements itself.
import type { Cents, Id, MonthKey } from "@pocket/shared";
import { useEffect } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Put = (id: string, month: string, amount: number) => Promise<void>;
const seen = vi.hoisted(() => ({
  fails: false,
  putOverride: null as Put | null,
  keep: null as ((once: never) => Promise<void>) | null,
}));
const write = async () => {
  if (seen.fails) throw new Error("down");
  return null;
};
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native-gesture-handler", async () => ({
  GestureHandlerRootView: (await import("@/test/native-host")).View,
}));
vi.mock("expo-router", () => ({ router: {}, useFocusEffect: () => {} }));
vi.mock("@/data/local-store", () => ({ refreshLocal() {} }));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({ getPhase: () => ({ phase: "closed" }) }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../plan/local-api", () => ({ runOn: () => write() }));
vi.mock("../home/writes", () => ({ writes: { run: () => write() } }));
vi.mock("../home/store-data", async () => {
  const { bootstrapFixture } = await import("@/data/test-fixtures");
  return {
    useStoreData: () => ({ data: { ...bootstrapFixture(), delivery: {} } }),
    useTodayBundle: () => null,
    useTodayStore: () => ({ data: null, failed: false }),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/Screen", () => ({
  Screen: () => null,
  ScreenScrollView: () => null,
}));
const nothing = vi.hoisted(() => () => null);
vi.mock("react-native-svg", () => ({ default: nothing, Path: nothing }));
vi.mock("../system/FormSheet", () => ({
  FormSheet: nothing,
  SheetButton: nothing,
}));
vi.mock("../system/TextField", () => ({ TextField: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/Refreshable", () => ({ Refreshable: nothing }));
vi.mock("../system/BottomBar", () => ({ BottomBar: nothing }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("../system/ConfirmDialog", () => ({ ConfirmDialog: nothing }));
vi.mock("../system/InfoSheet", () => ({ InfoSheet: nothing }));
vi.mock("../system/SelectMenu", () => ({ SelectMenu: nothing }));
vi.mock("../system/Tooltip", () => ({ usePlainTooltip: nothing }));
vi.mock("../system/keyboard", () => ({}));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../objects/SheetKeypad", () => ({ SheetKeypad: nothing }));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: nothing }));
vi.mock("../plan/PlanEditorParts", () => ({ DayPicker: nothing }));
vi.mock("../plan/OverrideSheet", () => ({ OverrideSheet: nothing }));
vi.mock("../pocket/MoveSheet", () => ({ MoveSheet: nothing }));
vi.mock("../subscriptions/TrialTray", () => ({ TrialTray: nothing }));
vi.mock("../subscriptions/row-menu", () => ({ useRowMenus: nothing }));
vi.mock("../system/OverflowMenu", () => ({ OverflowMenu: () => null }));
vi.mock("../activity/ActivityScreen", () => ({ MonthView: () => null }));
vi.mock("../activity/line-actions", () => ({
  lineActivityActions: (p: { putOverride: Put }) => {
    seen.putOverride = p.putOverride;
    return {};
  },
}));

const { default: Storage } = await import("expo-sqlite/kv-store");
const { DISCOVERY_STORAGE_KEY } = await import("@pocket/shared");
const { forgetHeld, readDiscovery } = await import("./device-record");
const { useFutureSave } = await import("../ahead/Forecast");
const { LineActivityScreen } = await import("../activity/LineActivityScreen");
const { SubscriptionsScreen } = await import(
  "../subscriptions/SubscriptionsScreen"
);

/** À venir's writes, handed to the test. */
function Probe() {
  const { keepPrice } = useFutureSave();
  useEffect(() => {
    seen.keep = keepPrice;
  });
  return null;
}
const LINE = "01939a00-0000-7000-8000-000000000001" as Id;
const DEC = "2026-12" as MonthKey;

beforeEach(() => {
  seen.fails = false;
  Storage.setItemSync(DISCOVERY_STORAGE_KEY, "{}");
  forgetHeld();
});

it("_Juste cette fois_ is one month's amount; one that failed isn't", async () => {
  const root = await mount(<Probe />);
  const once = { lineId: LINE, month: DEC, amount: 1299 as Cents, was: null };
  seen.fails = true;
  await live(() => seen.keep?.(once as never));
  expect(readDiscovery().tried).not.toContain("month");
  seen.fails = false;
  await live(() => seen.keep?.(once as never));
  expect(readDiscovery().tried).toContain("month");
  await root.unmount();
});

it("so is an amount changed from a line's operations; 0 takes it out", async () => {
  const root = await mount(
    <LineActivityScreen lineId="unplanned" month={DEC} />,
  );
  await live(() => seen.putOverride?.(LINE, DEC, 0));
  expect(readDiscovery().tried).not.toContain("month");
  await live(() => seen.putOverride?.(LINE, DEC, 5000));
  expect(readDiscovery().tried).toContain("month");
  await root.unmount();
});

it("Abonnements opened is tried", async () => {
  expect(readDiscovery().tried).not.toContain("subscriptions");
  const root = await mount(<SubscriptionsScreen />);
  expect(readDiscovery().tried).toContain("subscriptions");
  await root.unmount();
});
