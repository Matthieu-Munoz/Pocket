// Réglages › Synchronisation on Android: _Changer mes mots de récupération_
// is off offline and says why (SY-18); the devices' count is read again each
// time Réglages shows (B1).
import { createElement } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Row = {
  label: string;
  value?: string;
  disabled?: boolean;
  disabledNote?: string;
};
const world = vi.hoisted(() => ({
  online: true,
  devices: 1,
  rows: [] as Row[],
  focus: new Set<() => void>(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ colors: {} }) }));
vi.mock("expo-camera", () => ({ CameraView: () => null }));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return {
    router: {},
    useFocusEffect: (fn: () => void) =>
      useEffect(() => {
        fn();
        world.focus.add(fn);
        return () => void world.focus.delete(fn);
      }, [fn]),
  };
});
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({ state: "idle", outbox: 0, quarantine: 0 }),
}));
vi.mock("@/safety", () => ({ BackupRows: () => null }));
vi.mock("@/sync-mode/SyncSwitchRow", () => ({ SyncSwitchRow: () => null }));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => world.online }));
vi.mock("@/ui/settings/SettingsBlock", () => ({
  SettingsSection: (p: { children: React.ReactNode }) => p.children,
  SettingsRow: (p: Row) => {
    world.rows.push(p);
    return null;
  },
}));
vi.mock("@/ui/system/snackbar", () => {
  const snackbar = { show() {} };
  return { useSnackbar: () => snackbar };
});
vi.mock("./dialogs", () => ({ ChangeWordsDialog: () => null }));
vi.mock("./kept-phrase", () => ({ useKeptPhrase: () => null }));
vi.mock("./launch-hook", () => ({}));
vi.mock("./words-change", () => ({
  WordsChangedElsewhereError: class extends Error {},
}));
vi.mock("./services", () => ({
  keysApi: {
    me: async () => ({
      devices: Array.from({ length: world.devices }, () => ({
        revokedAt: null,
      })),
    }),
  },
  resumePhoneWords: async () => {},
  takeWordsNotice: () => false,
}));

const { SyncSection } = await import("./index");
const row = (label: string) => world.rows.findLast((r) => r.label === label);

it("offline, changing the words is off and says it needs a connection", async () => {
  world.online = false;
  const root = await mount(createElement(SyncSection));
  const words = "Changer mes mots de récupération";
  expect(row(words)).toMatchObject({
    disabled: true,
    disabledNote: "Disponible en ligne",
  });
  world.online = true;
  await root.rerender(createElement(SyncSection));
  expect(row(words)?.disabled).toBe(false);
  await root.unmount();
});

it("the devices' count follows a device added meanwhile", async () => {
  const root = await mount(createElement(SyncSection));
  expect(row("Appareils")?.value).toBe("1");
  world.devices = 2;
  await live(() => {
    for (const fn of world.focus) fn();
  });
  expect(row("Appareils")?.value).toBe("2");
  await root.unmount();
});
