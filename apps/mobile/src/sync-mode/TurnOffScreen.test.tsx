// The notes of turning sync off (sync.md § Turning sync off): each opens in
// place under what it is about and leaves the same way, saying what it did.
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { NeedWordsError } from "@/safety/backup-save";
import { live, mount } from "@/test/live-render";
import { SYNC_MODE_COPY as C, mustBeOnline } from "./copy";

const s = vi.hoisted(() => ({
  params: { step: "1" } as { step: string; home?: string },
  notes: [] as { open: boolean; gap?: number; words: unknown }[],
  press: () => {},
  choose: (_: string) => {},
  push: vi.fn(),
  backup: vi.fn(),
  show: vi.fn(),
  asked: [] as unknown[],
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: { push: s.push, back() {} },
  useLocalSearchParams: () => s.params,
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-23" }));
vi.mock("@/keys/parts", () => ({
  Page: (p: { children: ReactNode; footer?: ReactNode }) => (
    <>
      {p.children}
      {p.footer}
    </>
  ),
  Para: (p: { children: ReactNode }) => p.children,
}));
vi.mock("@/keys/services", () => ({ phoneLabel: () => "Pixel" }));
vi.mock("@/ui/setup/SetupProgress", () => ({ SetupProgress: () => null }));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { onPress: () => void }) => {
    s.press = p.onPress;
    return null;
  },
}));
vi.mock("@/ui/system/Checkbox", () => ({ Checkbox: () => null }));
vi.mock("@/ui/system/ConfirmDialog", () => ({
  ConfirmDialog: (p: { title: string }) => {
    s.asked.push(p.title);
    return null;
  },
}));
vi.mock("@/ui/system/RadioGroup", () => ({
  RadioGroup: (p: { onChange: (v: string) => void }) => {
    s.choose = p.onChange;
    return null;
  },
}));
vi.mock("@/ui/system/Reveal", () => ({
  Reveal: (p: {
    open: boolean;
    gap?: number;
    children: { props: { children: ReactNode } };
  }) => {
    s.notes.push({
      open: p.open,
      gap: p.gap,
      words: p.children.props.children,
    });
    return null;
  },
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: s.show }),
}));
vi.mock("./app-nav", () => ({ appNav: {} }));
vi.mock("./nav", () => ({ leaveTurnOff() {} }));
const phone = (id: string, label: string) => ({ id, label, lastSeenAt: null });
vi.mock("./mode", () => ({
  phoneReady: () => false,
  stepOnePhones: (me: { devices: unknown[] }) => ({
    phones: me.devices,
    behind: [],
    chosen: "here",
  }),
}));
vi.mock("./services", () => ({
  loadMe: async () => ({
    deviceId: "here",
    devices: [phone("here", "Pixel"), phone("other", "Tablette")],
  }),
  saveBackupNow: s.backup,
  turnOffWith: vi.fn(),
}));

const { TurnOffScreen } = await import("./TurnOffScreen");
const closed = { open: false, gap: space[4], words: null };

beforeEach(() => {
  s.notes = [];
  s.asked = [];
  vi.clearAllMocks();
});

it("step 1: the phone that must be online, until another is picked", async () => {
  s.params = { step: "1" };
  const root = await mount(<TurnOffScreen />);
  expect(s.notes.at(-1)).toEqual(closed);
  await live(() => s.choose("other"));
  await live(() => s.press());
  expect(s.notes.at(-1)).toEqual({
    open: true,
    gap: space[4],
    words: mustBeOnline("Tablette"),
  });
  expect(s.push).not.toHaveBeenCalled();
  await live(() => s.choose("here"));
  expect(s.notes.at(-1)).toEqual(closed);
  await root.unmount();
});

it("step 2: a backup that failed says so, and nothing goes on", async () => {
  s.params = { step: "2", home: "here" };
  s.backup.mockImplementation(() => Promise.reject(new Error("disk")));
  const root = await mount(<TurnOffScreen />);
  expect(s.notes.at(-1)).toEqual(closed);
  await live(() => s.press());
  expect(s.notes.at(-1)).toEqual({
    open: true,
    gap: space[4],
    words: C.backupFailed,
  });
  await root.unmount();
});

it("step 2: the backup saved, then the question", async () => {
  s.params = { step: "2", home: "here" };
  s.backup.mockImplementation(async () => true);
  const root = await mount(<TurnOffScreen />);
  expect(s.asked).toEqual([]);
  await live(() => s.press());
  expect(s.show).toHaveBeenCalledWith({ message: C.backupSaved });
  expect(s.asked.length).toBeGreaterThan(0);
  await root.unmount();
});

it("step 2: the picker cancelled leaves everything as it was", async () => {
  s.params = { step: "2", home: "here" };
  s.backup.mockImplementation(async () => false);
  const root = await mount(<TurnOffScreen />);
  await live(() => s.press());
  expect(s.asked).toEqual([]);
  expect(s.show).not.toHaveBeenCalled();
  expect(s.notes.at(-1)).toEqual(closed);
  await root.unmount();
});

it("step 2: words not noted yet come first, and nothing is asked", async () => {
  s.params = { step: "2", home: "here" };
  s.backup.mockImplementation(() => Promise.reject(new NeedWordsError(true)));
  const root = await mount(<TurnOffScreen />);
  await live(() => s.press());
  expect(s.show).toHaveBeenCalledWith({ message: C.wordsFirst });
  expect(s.push).toHaveBeenCalledWith({
    pathname: "/phrase",
    params: { after: "backup" },
  });
  expect(s.asked).toEqual([]);
  expect(s.notes.at(-1)).toEqual(closed);
  await root.unmount();
});
