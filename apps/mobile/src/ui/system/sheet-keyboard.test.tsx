// A sheet's focused field and the keyboard, in time (patterns § Keyboard and
// IME): the sheet shrinks when its new height is laid out, which a busy phone
// does late. Seen on the emulator: a second after the keyboard was up, past
// the last timed check, _Étiquettes_ left under _Terminé_.
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Move = { height: number };
const keyboard = vi.hoisted(() => ({
  on: {} as { onStart: (e: Move) => void; onEnd: (e: Move) => void },
}));
/** The field, 48 high at 194 in the content, and its scroll area. */
const sheet = vi.hoisted(() => ({ room: 535, offset: 0 }));

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  type Done = (x: number, y: number, w: number, h: number) => void;
  const field = {
    measureLayout: (_to: unknown, done: Done) => done(16, 194, 380, 48),
    measureInWindow: (done: Done) => done(16, 48 + 194 - sheet.offset, 380, 48),
  };
  return {
    ...reactNative,
    TextInput: { State: { currentlyFocusedInput: () => field } },
  };
});
vi.mock("react-native-keyboard-controller", () => ({
  KeyboardAwareScrollView: () => null,
  useKeyboardHandler: (on: typeof keyboard.on) => {
    keyboard.on = on;
  },
}));
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => void, ...args: unknown[]) =>
    fn(...args),
}));
vi.mock("react-native-reanimated", () => ({
  default: {},
  ReduceMotion: { Never: "never" },
}));
vi.mock("react-native-safe-area-context", () => ({}));
vi.mock("expo-router", () => ({}));
vi.mock("@expo/ui/jetpack-compose", () => ({}));
vi.mock("../bars/chrome", () => ({}));
vi.mock("../bars/HeaderEdge", () => ({}));
vi.mock("./IconButton", () => ({}));
vi.mock("./PocketHost", () => ({}));
vi.mock("../theme", () => ({}));

const { useSheetKeyboard } = await import("./Screen");

let hook: ReturnType<typeof useSheetKeyboard>;
function Sheet({ reveal }: { reveal?: boolean }): ReactNode {
  hook = useSheetKeyboard({ reveal });
  return null;
}

/** Opens the sheet with the keyboard up, its area still at full height. */
async function open(reveal?: boolean) {
  const root = await mount(<Sheet reveal={reveal} />);
  hook.ref.current = {
    getInnerViewRef: () => ({}),
    measureInWindow: (
      done: (x: number, y: number, w: number, h: number) => void,
    ) => done(0, 48, 412, sheet.room),
    scrollTo: ({ y }: { y: number }) => {
      sheet.offset = y;
    },
  } as never;
  await live(() => {
    keyboard.on.onStart({ height: 336 });
    keyboard.on.onEnd({ height: 336 });
  });
  return root;
}
/** The area's new height, laid out. */
const shrink = () =>
  live(() => {
    sheet.room = 211;
    hook.onLayout();
  });

beforeEach(() => {
  sheet.room = 535;
  sheet.offset = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a sheet's focused field", () => {
  it("is shown when the sheet shrinks long after the keyboard is up", async () => {
    const root = await open();
    vi.advanceTimersByTime(5000);
    expect(sheet.offset).toBe(0);
    await shrink();
    expect(sheet.offset).toBeGreaterThan(194 + 48 - 211);
    await root.unmount();
  });

  it("is shown again when Android's own scroll ends last", async () => {
    const root = await open();
    await shrink();
    vi.advanceTimersByTime(1500);
    sheet.offset = 31;
    await live(() => hook.onScroll());
    vi.advanceTimersByTime(1000);
    expect(sheet.offset).toBeGreaterThan(194 + 48 - 211);
    await root.unmount();
  });

  it("says the keyboard is up before the next render", async () => {
    const root = await open();
    expect(hook.up.current).toBe(true);
    await live(() => {
      keyboard.on.onStart({ height: 0 });
      expect(hook.up.current).toBe(false);
    });
    await root.unmount();
  });

  it("is left alone with the keyboard down, or a field out of the scroll area", async () => {
    const down = await open();
    await live(() => keyboard.on.onStart({ height: 0 }));
    await shrink();
    expect(sheet.offset).toBe(0);
    await down.unmount();
    const search = await open(false);
    await shrink();
    expect(sheet.offset).toBe(0);
    await search.unmount();
  });

  it("stops following once a finger scrolls", async () => {
    const root = await open();
    await shrink();
    await live(() => hook.onScrollBeginDrag());
    sheet.offset = 300;
    await live(() => hook.onScroll());
    vi.advanceTimersByTime(5000);
    expect(sheet.offset).toBe(300);
    await root.unmount();
  });
});
