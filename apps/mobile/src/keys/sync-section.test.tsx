// Réglages › Synchronisation on Android: _Changer mes mots de récupération_
// is off offline and says why (SY-18); the devices' count is read again each
// time Réglages shows (B1).
import { createElement } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Row = {
  label: string;
  value?: string;
  waiting?: boolean;
  spoken?: string;
  disabled?: boolean;
  disabledNote?: string;
};
const world = vi.hoisted(() => ({
  online: true,
  devices: 1,
  me: null as Promise<void> | null,
  inSection: [] as unknown[],
  rows: [] as Row[],
  sync: { state: "idle", outbox: 0, quarantine: 0 },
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
  useRelaySync: () => world.sync,
}));
vi.mock("@/safety", () => ({ BackupRows: () => null }));
vi.mock("@/sync-mode/SyncSwitchRow", () => ({ SyncSwitchRow: () => null }));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => world.online }));
vi.mock("@/ui/settings/SettingsBlock", () => ({
  SettingsSection: (p: { children: React.ReactNode }) => {
    world.inSection = [p.children].flat();
    return p.children;
  },
  SettingsDivider: () => null,
  SettingsRow: (p: Row) => {
    world.rows.push(p);
    return null;
  },
}));
vi.mock("@/ui/system/snackbar", () => {
  const snackbar = { show() {} };
  return { useSnackbar: () => snackbar };
});
const Unsent = vi.hoisted(() => vi.fn(() => null));
vi.mock("@/ui/sync/RelaySyncSheet", () => ({ RelaySyncSheet: Unsent }));
const Dialog = vi.hoisted(() => vi.fn(() => null));
vi.mock("./dialogs", () => ({ ChangeWordsDialog: Dialog }));
vi.mock("./kept-phrase", () => ({ useKeptPhrase: () => null }));
vi.mock("./launch-hook", () => ({}));
vi.mock("./words-change", () => ({
  WordsChangedElsewhereError: class extends Error {},
}));
vi.mock("./services", () => ({
  keysApi: {
    me: async () => {
      await world.me;
      return {
        devices: Array.from({ length: world.devices }, () => ({
          revokedAt: null,
        })),
      };
    },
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

it("_Appareils_ keeps its count's line while it is unknown, and opens all the same", async () => {
  const wait = Promise.withResolvers<void>();
  world.me = wait.promise;
  const root = await mount(createElement(SyncSection));
  const unknown = { value: "\u00a0", spoken: "Appareils" };
  expect(row("Appareils")).toMatchObject(unknown);
  expect(row("Appareils")?.waiting).toBeFalsy();
  // Offline the count never comes.
  await live(() => wait.reject(new Error("offline")));
  expect(row("Appareils")).toMatchObject(unknown);
  world.me = null;
  world.devices = 2;
  await live(() => {
    for (const fn of world.focus) fn();
  });
  expect(row("Appareils")?.value).toBe("2");
  expect(row("Appareils")?.spoken).toBeUndefined();
  await root.unmount();
});

it("the words' dialog is no row of the section", async () => {
  const root = await mount(createElement(SyncSection));
  await live(() =>
    (
      row("Changer mes mots de récupération") as { onPress?: () => void }
    ).onPress?.(),
  );
  expect(Dialog).toHaveBeenCalled();
  expect(
    world.inSection.some(
      (c) => (c as { type?: unknown } | null)?.type === Dialog,
    ),
  ).toBe(false);
  await root.unmount();
});

it("changes that couldn't go: a row opens _Pas encore envoyées_ (SY-06)", async () => {
  world.rows = [];
  world.sync = { state: "failed", outbox: 3, quarantine: 0 };
  const root = await mount(createElement(SyncSection));
  const unsent = row("Pas encore envoyées") as Row & { onPress: () => void };
  expect(unsent.value).toBe("3 modifications n’ont pas pu être envoyées.");
  expect(Unsent).not.toHaveBeenCalled();
  await live(() => unsent.onPress());
  expect(Unsent).toHaveBeenCalled();
  // Sent meanwhile: the sheet and the row go.
  Unsent.mockClear();
  world.rows = [];
  world.sync = { state: "idle", outbox: 0, quarantine: 0 };
  await root.rerender(createElement(SyncSection));
  expect(Unsent).not.toHaveBeenCalled();
  expect(row("Pas encore envoyées")).toBeUndefined();
  await root.unmount();
});

it("offline with nothing waiting, there is no such row", async () => {
  world.rows = [];
  world.sync = { state: "offline", outbox: 0, quarantine: 0 };
  const root = await mount(createElement(SyncSection));
  expect(row("Pas encore envoyées")).toBeUndefined();
  await root.unmount();
});
