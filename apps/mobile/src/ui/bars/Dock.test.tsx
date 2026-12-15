// The dock's count badge at large text (Phase 7, G-9): at 200 % its figure
// sat at the bottom of the 16dp circle, cut by its edge. The line height
// follows the system's scale past the label's 1.15 cap, so the badge's text,
// in a circle of a fixed size, doesn't scale (the tab's name says the count).
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain: Record<string, () => unknown> = {};
  for (const name of [
    "springify",
    "damping",
    "stiffness",
    "mass",
    "reduceMotion",
    "duration",
  ])
    chain[name] = () => chain;
  return {
    default: { View, Text },
    FadeIn: chain,
    ZoomIn: chain,
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("@/data/local-store", () => ({ useBundle: () => [] }));
vi.mock("@pocket/shared", async (original) => ({
  ...(await original<typeof import("@pocket/shared")>()),
  comptesBadge: () => ({ label: "1", spoken: "Comptes, 1 virement à faire" }),
}));
vi.mock("../system/Tooltip", () => ({
  usePlainTooltip: () => ({ show: () => {}, tooltip: null }),
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./Glyph", () => ({ Glyph: () => null }));

const { Dock } = await import("./Dock");

describe("the dock's count badge", () => {
  it.each([1, 2])("keeps its figure inside the circle at %s", (fontScale) => {
    device.fontScale = fontScale;
    const tree = render(<Dock selected="index" onPress={() => true} />);
    const figure = tree.text("1");
    expect(figure.props.allowFontScaling).toBe(false);
    const circle = tree.parentOf(figure);
    expect(circle.style.height).toBe(size.badge);
    expect(Number(figure.style.lineHeight)).toBeLessThanOrEqual(size.badge);
  });
});
