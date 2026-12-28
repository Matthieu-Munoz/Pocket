// What _Réglages_' writes feel like: the start day its dialog confirmed is
// felt once it is saved, a refused write rejects, once; a plain change of the
// default account is only its menu's tick.
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Live, live, mount } from "@/test/live-render";
import { changeDiscovery, readDiscovery } from "../discover/device-record";

const world = vi.hoisted(() => ({
  exported: "cancelled",
  question: null as [string | null, (next: string) => void] | null,
  felt: [] as string[],
  loading: false,
  seen: {} as Record<string, unknown>,
  setStartDay: async (_: number): Promise<void> => {},
  patch: async (_: unknown): Promise<void> => {},
}));
const nothing = () => null;
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({ ...m.reactNative, Linking: {} })),
);
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/api", () => ({ API_URL: "" }));
vi.mock("@/data/export-device", () => ({
  pickExportFolder: () => {},
  saveExport: () => {},
}));
vi.mock("@/data/local-store", () => ({
  useLocalStore: () => null,
  useRelaySync: () => ({ lastSyncedAt: null }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("@/notifications", () => ({ RemindersSection: nothing }));
vi.mock("@/keys", () => ({ SyncSection: nothing }));
vi.mock("@/safety", () => ({
  SecuritySection: nothing,
  PlainExportNote: nothing,
}));
vi.mock("@/update", () => ({ VersionRow: nothing }));
vi.mock("../account/AccountSection", () => ({
  useAccountQuestion: () => useState<string | null>(null),
  AccountSection: (p: { question: [string, (next: string) => void] }) => {
    world.question = p.question;
    return null;
  },
}));
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({
    loading: world.loading,
    data: world.loading
      ? null
      : {
          rules: [{ fromMonth: "2026-01", startDay: 1 }],
          accounts: [],
          settings: { defaultAccountId: null },
        },
  }),
}));
vi.mock("../home/restart-offer", () => ({
  useRestartOffer: () => ({ settings: null }),
}));
vi.mock("../home/writes", () => ({
  writes: {
    setStartDay: (day: number) => world.setStartDay(day),
    patchSettings: (body: unknown) => world.patch(body),
  },
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/Screen", () => ({
  Screen: (p: { children: ReactNode }) => p.children,
  ScreenScrollView: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => world.felt.push(kind),
}));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./open-export", () => ({}));
vi.mock("./export-flow", async (real) => ({
  ...(await real<typeof import("./export-flow")>()),
  runExport: async () => ({ kind: world.exported, saved: {}, mimeType: "" }),
}));
vi.mock("./SettingsBlock", () => ({
  SettingsBlock: (p: { children: ReactNode }) => p.children,
  SettingsSection: (p: { children: ReactNode }) => p.children,
  SettingsRow: (p: { testID?: string; onPress?: () => void }) => {
    if (p.testID) world.seen[p.testID] = p.onPress;
    return null;
  },
}));
vi.mock("./AccountSelectRow", () => ({
  AccountSelectRow: (p: { onChange: (id: string) => void }) => {
    world.seen.account = p.onChange;
    return null;
  },
}));
vi.mock("./StartDaySheet", () => ({
  pickedDay: (f: { choice: string }) => Number(f.choice),
  StartDaySheet: (p: Record<string, unknown>) => {
    Object.assign(world.seen, p);
    return null;
  },
  StartDayDialog: (p: { onChange: () => void }) => {
    world.seen.confirm = p.onChange;
    return null;
  },
}));

const { SettingsScreen } = await import("./SettingsScreen");
const call = (name: string, ...args: unknown[]) =>
  live(() => (world.seen[name] as (...a: unknown[]) => void)(...args));

let root: Live;
beforeEach(async () => {
  world.felt = [];
  world.seen = {};
  world.setStartDay = world.patch = async () => {};
  vi.spyOn(console, "error").mockImplementation(() => {});
  root = await mount(<SettingsScreen />);
});
afterEach(async () => {
  await root.unmount();
  vi.restoreAllMocks();
});

async function confirmDay() {
  await call("settings-start-day");
  await call("onChange", { choice: "5", other: 27 });
  await call("onSave", () => {});
  await call("onClose");
  expect(world.felt).toEqual([]);
  await call("confirm");
}

it("the start day confirmed in its dialog is felt once saved", async () => {
  await confirmDay();
  expect(world.felt).toEqual(["confirm"]);
});

it("refused, it rejects once and confirms nothing", async () => {
  world.setStartDay = async () => {
    throw new Error("no");
  };
  await confirmDay();
  expect(world.felt).toEqual(["reject"]);
});

it("another default account is felt only when it is refused", async () => {
  await call("account", "b");
  expect(world.felt).toEqual([]);
  world.patch = async () => {
    throw new Error("no");
  };
  await call("account", "b");
  expect(world.felt).toEqual(["reject"]);
});

it("draws nothing before the store is open, then the sections", async () => {
  await root.unmount();
  world.loading = true;
  world.seen = {};
  root = await mount(<SettingsScreen />);
  expect(world.seen).toEqual({});
  world.loading = false;
  await root.rerender(<SettingsScreen />);
  expect(world.seen["settings-start-day"]).toBeTypeOf("function");
});

it("what the account section asks is still asked once the sections are back", async () => {
  const ask = world.question?.[1];
  world.loading = true;
  await root.rerender(<SettingsScreen />);
  await live(() => ask?.("sign out"));
  world.question = null;
  world.loading = false;
  await root.rerender(<SettingsScreen />);
  expect(world.question).toMatchObject({ 0: "sign out" });
});

it("an export is tried once its file is saved, not when its folder is given up", async () => {
  changeDiscovery((r) => ({ ...r, tried: [] }));
  world.exported = "cancelled";
  await call("settings-export-json");
  expect(readDiscovery().tried).toEqual([]);
  world.exported = "saved";
  await call("settings-export-json");
  expect(readDiscovery().tried).toEqual(["export"]);
});
