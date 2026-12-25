// _Supprimer les données de cet appareil_ that failed: what is here is
// counted again before the word is taken, and the sheet shows that count.
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const world = vi.hoisted(() => ({
  unsent: 1,
  uncountable: false,
  given: [] as unknown[],
  body: [] as readonly string[],
  confirm: () => {},
  buttons: new Map<string, () => void>(),
}));
vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    AppState: { addEventListener: () => ({ remove() {} }) },
    BackHandler: { addEventListener: () => ({ remove() {} }), exitApp() {} },
  };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("expo-router", () => ({ router: { replace() {}, push() {} } }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-25" }));
vi.mock("@/data/auth", () => ({ CONFIRM_WORD: "SUPPRIMER" }));
vi.mock("@/safety/backup-save", () => ({
  NeedWordsError: class extends Error {},
}));
vi.mock("@/keys/parts", () => ({
  Page: (p: { children: React.ReactNode }) => p.children,
  Para: () => null,
}));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { label: string; onPress(): void }) => {
    world.buttons.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("@/ui/system/Icon", () => ({ Icon: () => null }));
vi.mock("@/ui/system/PocketShape", () => ({ PocketShape: () => null }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./dialogs", () => ({ NoPhoneSheet: () => null }));
vi.mock("@/ui/system/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("@/ui/account/AccountDialogs", () => ({
  TypedConfirmSheet: (p: { body: readonly string[]; onConfirm(): void }) => {
    world.body = p.body;
    world.confirm = p.onConfirm;
    return null;
  },
}));
vi.mock("./services", () => ({
  DeletionNeedsConfirmation: class extends Error {},
  readMode: async () => ({
    me: { pocket: { homeDevice: null, syncMode: "local" }, devices: [] },
    screen: "stopped",
    unsent: 0,
    label: "Pixel 6",
    stoppedFrom: "elsewhere",
  }),
  deletionHere: async () => {
    if (world.uncountable) throw new Error("disk");
    return { unsent: world.unsent, aside: 0, words: false, waits: null };
  },
  deleteThisPhoneData: async (...args: unknown[]) => {
    world.given.push(args);
    throw new Error("disk");
  },
}));

const { ElsewhereScreen } = await import("./ElsewhereScreen");
const { SYNC_MODE_COPY } = await import("./copy");

it("a try that failed counts again: the sheet says the new count, and gives it", async () => {
  const root = await mount(<ElsewhereScreen />);
  await live(() => world.buttons.get(SYNC_MODE_COPY.deleteData)?.());
  expect(world.body.join(" ")).toContain("1 modification");
  world.unsent = 3;
  await live(() => world.confirm());
  expect(world.body.join(" ")).toContain("3 modifications");
  await live(() => world.confirm());
  expect(world.given).toMatchObject([
    ["SUPPRIMER", { unsent: 1 }],
    ["SUPPRIMER", { unsent: 3 }],
  ]);
  // Not countable any more: the word is asked for all the same.
  world.uncountable = true;
  await live(() => world.confirm());
  await live(() => world.confirm());
  expect(world.given.at(-1)).toEqual(["SUPPRIMER", undefined]);
  await root.unmount();
});
