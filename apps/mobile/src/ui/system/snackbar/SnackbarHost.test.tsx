// Where the snackbar is drawn (G-7): `space.2` above the focused screen's
// fixed bottom panel, and with it on the keyboard.
import { space } from "@pocket/tokens";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

const keyboard = vi.hoisted(() => ({
  height: { value: 0 },
  progress: { value: 0 },
}));
const layer = vi.hoisted(() => ({ style: [] as object[] }));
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
      View: (p: { style: object[] }) => {
        layer.style = p.style;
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
  usePathname: () => "/add",
  useSegments: () => ["add"],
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

/** The snackbar's distance from the screen's bottom edge. */
async function bottom(): Promise<number> {
  const root = await mount(<SnackbarHost>{null}</SnackbarHost>);
  const style = Object.assign({}, ...layer.style) as {
    bottom: number;
    transform: { translateY: number }[];
  };
  await root.unmount();
  return style.bottom - (style.transform[0]?.translateY ?? 0);
}

let off = () => {};
afterEach(() => {
  off();
  off = () => {};
  keyboard.height.value = 0;
  keyboard.progress.value = 0;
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
