// The Pocket already has its 50 devices: the page says so in place of the
// code and opens the devices, where one can be removed; back from there it
// asks for a code again.
import { ApiError, tooManyDevicesMessage } from "@pocket/shared";
import { createElement, type ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const world = vi.hoisted(() => ({
  pushed: [] as string[],
  asked: 0,
  full: true,
  notes: [] as unknown[],
  buttons: [] as { label: string; onPress(): void }[],
  focus: null as (() => void) | null,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  useFocusEffect: (fn: () => void) => {
    world.focus = fn;
  },
  router: { push: (to: string) => world.pushed.push(to), replace() {} },
  useLocalSearchParams: () => ({}),
}));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => ({}) }));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { label: string; onPress(): void }) => {
    world.buttons.push(p);
    return null;
  },
}));
vi.mock("@/ui/account/SignOutButton", () => ({ SignOutButton: () => null }));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ pocket: {} }) }));
vi.mock("../first-sync", () => ({ firstSyncShows: () => false }));
vi.mock("../parts", () => {
  const pass = (p: { children?: ReactNode; footer?: ReactNode }) => [
    p.children,
    p.footer,
  ];
  return {
    Appear: pass,
    PAGE_GAP: 16,
    FirstSyncProgress: () => null,
    Page: pass,
    Para: (p: { children: ReactNode }) => {
      world.notes.push(p.children);
      return null;
    },
    Note: (p: { text: ReactNode }) => {
      world.notes.push(p.text);
      return null;
    },
    QrImage: () => null,
  };
});
vi.mock("../services", () => ({
  openPhonePairing: async () => {
    world.asked++;
    if (world.full)
      throw new ApiError(409, "conflict", tooManyDevicesMessage(50));
    return {
      qr: "http://localhost/appareil#v1:x",
      expiresAt: "2999-01-01T00:00:00.000Z",
    };
  },
  pollPhonePairing: async () => ({ status: "waiting" }),
}));

const { PairScreen } = await import("./PairScreen");

it("a full Pocket: said, its devices a tap away, and a code once back", async () => {
  const root = await mount(createElement(PairScreen));
  const button = () => world.buttons.findLast((b) => b.label === "Appareils");
  expect(world.asked).toBe(1);
  expect(JSON.stringify(world.notes)).toContain("a déjà 50 appareils");
  world.full = false;
  await live(() => button()?.onPress());
  expect(world.pushed).toEqual(["/devices"]);
  await live(() => world.focus?.());
  expect(world.asked).toBe(2);
  await root.unmount();
});
