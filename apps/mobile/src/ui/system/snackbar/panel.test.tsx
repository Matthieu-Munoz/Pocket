// The panel a screen registers is the one the snackbar sits above (G-7):
// the focused screen's only, gone with it.
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  focused: true,
  layout: {} as Record<string, (e: unknown) => void>,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ useIsFocused: () => seen.focused }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }),
}));
vi.mock("react-native-keyboard-controller", () => ({
  // The bar is its one child: its `onLayout` is the one under test.
  KeyboardStickyView: ({
    children,
  }: {
    children: ReactElement<{ onLayout: (e: unknown) => void }>;
  }) => {
    seen.layout.bar = children.props.onLayout;
    return null;
  },
}));
vi.mock("../Screen", () => ({ useBottomBarReport: () => null }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { createPanels, snackbarPanels, useSnackbarPanel } = await import(
  "./panel"
);
const { BottomBar } = await import("../BottomBar");

function Panel({ name }: { name: string }) {
  seen.layout[name] = useSnackbarPanel({ behind: 24 }) as (e: unknown) => void;
  return null;
}
const lay = (name: string, height: number) =>
  live(() => seen.layout[name]?.({ nativeEvent: { layout: { height } } }));

beforeEach(() => {
  seen.focused = true;
});

describe("the bottom panels", () => {
  it("the last one added counts; a removal gives the place back", () => {
    const panels = createPanels();
    const a = { height: 100, rides: true, behind: 0 };
    const b = { height: 300, rides: true, behind: 0 };
    const offA = panels.add(a);
    const offB = panels.add(b);
    expect(panels.get()).toBe(b);
    offA();
    expect(panels.get()).toBe(b);
    offB();
    expect(panels.get()).toBeNull();
  });

  it("a screen's panel counts once laid out, while the screen is focused", async () => {
    const root = await mount(<Panel name="form" />);
    expect(snackbarPanels.get()).toBeNull();
    await lay("form", 92);
    expect(snackbarPanels.get()).toEqual({
      height: 92,
      rides: true,
      behind: 24,
    });
    // 200 %: the button wraps and the bar grows.
    await lay("form", 140);
    expect(snackbarPanels.get()?.height).toBe(140);
    seen.focused = false;
    await root.rerender(<Panel name="form" />);
    expect(snackbarPanels.get()).toBeNull();
    seen.focused = true;
    await root.rerender(<Panel name="form" />);
    expect(snackbarPanels.get()?.height).toBe(140);
    await root.unmount();
    expect(snackbarPanels.get()).toBeNull();
  });

  it("the save bar of every form registers itself", async () => {
    const root = await mount(<BottomBar>{null}</BottomBar>);
    await lay("bar", 92);
    // Its inset goes behind the keyboard it rides on.
    expect(snackbarPanels.get()).toEqual({
      height: 92,
      rides: true,
      behind: 24,
    });
    await root.unmount();
    expect(snackbarPanels.get()).toBeNull();
  });
});
