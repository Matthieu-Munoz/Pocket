// Where the snackbar is drawn (G-7): `space.2` above the focused screen's
// fixed bottom panel, and with it on the keyboard.
import { space } from "@pocket/tokens";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

const keyboard = vi.hoisted(() => ({
  height: { value: 0 },
  progress: { value: 0 },
}));
const layer = vi.hoisted(() => ({
  style: [] as object[],
  pointerEvents: "" as string | undefined,
}));
const route = vi.hoisted(() => ({ path: "/add", segments: ["add"] }));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    AccessibilityInfo: {
      ...reactNative.AccessibilityInfo,
      isScreenReaderEnabled: () => Promise.resolve(false),
    },
  };
});
vi.mock("react-native-reanimated", () => {
  return {
    // The snackbar's layer is the host's one animated view.
    default: {
      View: (p: { style: object[]; pointerEvents?: string }) => {
        layer.style = p.style;
        layer.pointerEvents = p.pointerEvents;
        return null;
      },
    },
    Easing: { bezier: () => null },
    ReduceMotion: { Never: "never" },
    runOnJS: (fn: unknown) => fn,
    useAnimatedStyle: (style: () => unknown) => style(),
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown) => value,
  };
});
vi.mock("react-native-keyboard-controller", () => ({
  useReanimatedKeyboardAnimation: () => keyboard,
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }),
}));
vi.mock("expo-router", () => ({
  useIsFocused: () => true,
  usePathname: () => route.path,
  useSegments: () => route.segments,
}));
vi.mock("@expo/ui/jetpack-compose", () => ({
  SnackbarHost: () => null,
  Snackbar: () => null,
}));
vi.mock("../PocketHost", () => ({ PocketHost: () => null }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SnackbarHost } = await import("./SnackbarHost");
const { snackbarPanels } = await import("./panel");

const { screenTransitions, TRANSITION_CAP_MS } = await import("./transition");
const { focusedTab } = await import("../../bars/chrome-store");
const { live } = await import("@/test/live-render");

/** The snackbar's distance from the screen's bottom edge. */
async function bottom(): Promise<number> {
  const root = await mount(<SnackbarHost>{null}</SnackbarHost>);
  const at = drawn();
  await root.unmount();
  return at;
}
function drawn(): number {
  const style = Object.assign({}, ...layer.style) as {
    bottom: number;
    transform: { translateY: number }[];
  };
  return style.bottom - (style.transform[0]?.translateY ?? 0);
}

let off = () => {};
afterEach(() => {
  off();
  off = () => {};
  keyboard.height.value = 0;
  keyboard.progress.value = 0;
  route.path = "/add";
  route.segments = ["add"];
  vi.useRealTimers();
});

// G-34: while a screen comes in, the dock is still drawn: the snackbar at the
// bottom inset had _Annuler_ on the Add button.
describe("a screen opening over the tabs", () => {
  const host = <SnackbarHost>{null}</SnackbarHost>;
  async function open(path: string, segments: string[]) {
    route.path = "/";
    route.segments = ["(tabs)"];
    focusedTab.set("index");
    const root = await mount(host);
    const dock = drawn();
    expect(dock).toBeGreaterThan(24 + space[2]);
    expect(layer.pointerEvents).toBe("box-none");
    route.path = path;
    route.segments = segments;
    await root.rerender(<SnackbarHost>{null}</SnackbarHost>);
    return { root, dock };
  }

  it("stays above the dock, _Annuler_ out of reach, until the screen is in", async () => {
    const { root, dock } = await open("/transaction/1", [
      "transaction",
      "[id]",
    ]);
    expect(drawn()).toBe(dock);
    expect(layer.pointerEvents).toBe("box-only");
    await live(() => screenTransitions.ended("transaction/[id]"));
    expect(drawn()).toBe(24 + space[2]);
    expect(layer.pointerEvents).toBe("box-none");
    await root.unmount();
  });

  it("goes above Add's keypad as soon as Add says its height", async () => {
    const { root, dock } = await open("/add", ["add"]);
    expect(drawn()).toBe(dock);
    await live(() => {
      off = snackbarPanels.add({ height: 368, rides: true, behind: 0 });
    });
    expect(drawn()).toBe(368 + space[2]);
    expect(layer.pointerEvents).toBe("box-only");
    await live(() => screenTransitions.ended("add"));
    expect(layer.pointerEvents).toBe("box-none");
    await root.unmount();
  });

  it("lets go by itself when no transition is ever reported", async () => {
    vi.useFakeTimers();
    const { root } = await open("/transaction/1", ["transaction", "[id]"]);
    await live(() => {
      vi.advanceTimersByTime(TRANSITION_CAP_MS);
    });
    expect(drawn()).toBe(24 + space[2]);
    expect(layer.pointerEvents).toBe("box-none");
    await root.unmount();
  });
});

describe("the snackbar's place", () => {
  it("above the inset with no panel, above the keypad with it", async () => {
    expect(await bottom()).toBe(24 + space[2]);
    off = snackbarPanels.add({ height: 368, rides: true, behind: 0 });
    expect(await bottom()).toBe(368 + space[2]);
  });

  it("above the save bar riding on the keyboard, above the keyboard alone", async () => {
    keyboard.height.value = -300;
    keyboard.progress.value = 1;
    expect(await bottom()).toBe(300 + space[2]);
    off = snackbarPanels.add({ height: 92, rides: true, behind: 24 });
    expect(await bottom()).toBe(300 + 92 - 24 + space[2]);
  });
});
