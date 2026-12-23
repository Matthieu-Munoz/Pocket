import { size } from "@pocket/tokens";
import { expect, it, vi } from "vitest";
import { device, flatten, render } from "@/test/native-host";
import { COPY } from "../copy";
import { drawn, motionOff } from "../objects/testing";
import { ComptesSkeleton } from "./ComptesSkeleton";

vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("dark") };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));

it.each([
  { fontScale: 1, columns: 3 },
  { fontScale: 1.3, columns: 2 },
  { fontScale: 2, columns: 1 },
])(
  "announces loading once and keeps three pots in $columns column(s) and two bars still",
  ({ fontScale, columns }) => {
    device.fontScale = fontScale;
    motionOff.current = fontScale > 1;
    drawn.length = 0;
    const { nodes } = render(<ComptesSkeleton />);
    const names = nodes.map((n) => n.props.accessibilityLabel).filter(Boolean);
    expect(names).toEqual([COPY.loading]);
    expect(nodes.some((n) => n.props.onPress)).toBe(false);
    expect(
      nodes.some(
        (n) => n.props.importantForAccessibility === "no-hide-descendants",
      ),
    ).toBe(true);
    expect(
      nodes.some((n) => n.style.width === 220 && n.style.height === 64),
    ).toBe(true);
    expect(
      nodes.filter(
        (n) => n.style.width === `${100 / columns}%` && n.style.height === 84,
      ),
    ).toHaveLength(3);
    expect(
      nodes.filter((n) => n.style.height === size.spendingBar),
    ).toHaveLength(2);
    // Still: only what hands it over to the content is there, at rest.
    const moving = drawn.filter((n) => n.type === "Animated.View");
    expect(moving.map((n) => flatten(n.props.style))).toEqual([{ opacity: 1 }]);
  },
);
