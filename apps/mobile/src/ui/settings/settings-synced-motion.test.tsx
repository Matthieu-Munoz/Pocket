// Réglages' _Synchronisé à…_: the first sync brings the line, not the person,
// so it only fades in at its place (M4).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { phone, played, reset, shownTexts } from "@/test/motion-host";

const nothing = vi.hoisted(() => () => null);
vi.mock("react-native", async () => ({
  ...(await import("@/test/motion-host")).reactNative,
  Linking: {},
}));
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/api", () => ({}));
vi.mock("@/data/export-device", () => ({}));
vi.mock("@/data/local-store", () => ({}));
vi.mock("@/data/today", () => ({}));
vi.mock("@/keys", () => ({}));
vi.mock("@/notifications", () => ({}));
vi.mock("@/safety", () => ({}));
vi.mock("@/update", () => ({}));
vi.mock("../account/AccountSection", () => ({
  useAccountQuestion: () => null,
}));
vi.mock("../home/restart-offer", () => ({}));
vi.mock("../home/store-data", () => ({}));
vi.mock("../home/writes", () => ({}));
vi.mock("../plan/useOnline", () => ({}));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/Screen", () => ({}));
vi.mock("../system/SelectMenu", () => ({ SelectMenu: nothing }));
vi.mock("../system/haptics", () => ({}));
vi.mock("../system/snackbar", () => ({}));
vi.mock("./SettingsBlock", () => ({
  SettingsBlock: nothing,
  SettingsRow: nothing,
  SettingsSection: nothing,
}));
vi.mock("./StartDaySheet", () => ({}));
vi.mock("./open-export", () => ({}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SettingsContent } = await import("./SettingsScreen");
const content = (synced: string | null) => (
  <SettingsContent
    startDay={null}
    defaultAccount={null}
    exporting={null}
    unsent={null}
    synced={synced}
    restart={null}
    onRestart={nothing}
    onStartDay={nothing}
    onDefaultAccount={nothing}
    onExport={nothing}
    onDiscover={() => null}
    reminders={null}
    version={null}
    account={null}
    sync={null}
    security={null}
    plainNote={null}
  />
);

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("the first sync's line fades in, no height opening", async () => {
  const root = await mount(content(null));
  await root.rerender(content("Synchronisé à 14 h 32"));
  expect(shownTexts()).toContain("Synchronisé à 14 h 32");
  expect(played()).toEqual([["spring", 1]]);
  await root.unmount();
});
