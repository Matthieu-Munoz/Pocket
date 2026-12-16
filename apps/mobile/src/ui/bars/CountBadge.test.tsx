// Comptes' badge, missing from the dock while a transfer waited (G-35): on
// a cold start it was mounted with a layout animation (`entering`), which
// ran out while the UI thread was still busy with the first mount. Its
// frames came before the view, Reanimated drops those, and the badge kept
// the animation's first one (scale 0) until the app closed. It is now drawn
// whole from its first frame; only a count that changes in front of the
// owner pops, on a shared value.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const springs = vi.hoisted(() => [] as unknown[]);
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: (style: () => unknown) => style(),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => {
      springs.push(value);
      return value;
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { badgePops, CountBadge } = await import("./CountBadge");

const circle = (props: { pops: boolean; reduced?: boolean }) => {
  const tree = render(<CountBadge label="1" reduced={false} {...props} />);
  return tree.parentOf(tree.text("1"));
};

describe("the dock's count badge", () => {
  it("is drawn whole from its first frame, with no layout animation", () => {
    const badge = circle({ pops: false });
    expect(badge.props.entering).toBeUndefined();
    expect(badge.style).toMatchObject({
      opacity: 1,
      transform: [{ scale: 1 }],
    });
  });

  it("pops in from nothing when the badge first appears, fades when reduced", () => {
    expect(circle({ pops: true }).style).toMatchObject({
      opacity: 1,
      transform: [{ scale: 0 }],
    });
    expect(circle({ pops: true, reduced: true }).style).toMatchObject({
      opacity: 0,
      transform: [{ scale: 1 }],
    });
  });

  it("pops only for a change seen: not the first count read", () => {
    expect(badgePops(undefined, "1")).toBe(false); // the store just opened
    expect(badgePops("1", "1")).toBe(false);
    expect(badgePops(null, "1")).toBe(true);
    expect(badgePops("1", "2")).toBe(false);
    expect(badgePops("1", null)).toBe(false);
  });
});
