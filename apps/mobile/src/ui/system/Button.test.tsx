// A button's label at large font sizes (10-accessibility § Text size and
// zoom): a label too long for its line wraps between words, each line
// centered in the button, as a one-line label is (pocket-controls § Buttons).
// The hero card's _Prendre sur une autre ligne_ at 200 % wrapped with its
// lines at the start, off the centered sentence above it.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";

const spinner = vi.hoisted(() => vi.fn(() => null));
vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return { ...m.reactNative, ActivityIndicator: spinner };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("./PressBase", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PressBase: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Button } = await import("./Button");
const { colors } = await import("@pocket/tokens");

describe("Button's label", () => {
  it("centers its lines and may shrink to wrap rather than overflow", () => {
    const tree = render(
      <Button
        variant="text"
        tone="onBrand"
        label="Prendre sur une autre ligne"
        onPress={() => {}}
      />,
    );
    expect(tree.text("Prendre sur une autre ligne").style).toMatchObject({
      textAlign: "center",
      flexShrink: 1,
    });
  });
});

describe("Button's error tone", () => {
  it("draws a text button's label in the theme's error (_Supprimer les données de cet appareil_)", () => {
    const tree = render(
      <Button
        variant="text"
        tone="error"
        label="Supprimer les données de cet appareil"
        onPress={() => {}}
      />,
    );
    expect(
      tree.text("Supprimer les données de cet appareil").style,
    ).toMatchObject({ color: colors.light.error });
  });
});

it("keeps fast saves still and clears the old delay on interruption", async () => {
  const button = (loading: boolean) => (
    <Button
      variant="primary"
      label="Enregistrer"
      loading={loading}
      onPress={() => {}}
    />
  );
  vi.useFakeTimers();
  const root = await mount(button(true));
  try {
    await live(() => vi.advanceTimersByTime(299));
    expect(spinner).not.toHaveBeenCalled();
    await root.rerender(button(false));
    await root.rerender(button(true));
    await live(() => vi.advanceTimersByTime(299));
    expect(spinner).not.toHaveBeenCalled();
    await live(() => vi.advanceTimersByTime(1));
    expect(spinner).toHaveBeenCalledTimes(1);
    await root.rerender(button(false));
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    await root.unmount();
    vi.useRealTimers();
  }
});
