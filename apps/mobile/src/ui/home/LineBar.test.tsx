// The line bar over its plan (round 2, item 7, option a: plan § Approved
// designs › Item 7): an ink hatch, 2dp lines every 5dp at 135°, on a segment
// that bulges to `size.progressOver` (square at the mark, round at its end;
// a zero plan round at both), and a `size.planMark` mark with a `surface`
// halo. The sentence's swatch is the same hatch, 12dp.
import { pocket, size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
// The SVG parts as host views carrying their props, named by `svg`.
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part =
    (svg: string) =>
    ({ children, ...props }: { children?: ReactNode }) => (
      <View {...props} svg={svg}>
        {children}
      </View>
    );
  return {
    default: part("Svg"),
    Defs: part("Defs"),
    Pattern: part("Pattern"),
    Rect: part("Rect"),
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { LineBar } = await import("./LineBar");
const { OverSwatch } = await import("./Overspend");
const { themeFor } = await import("../theme-map");
const light = themeFor("light");

const bar = (spent: number, planned: number) =>
  render(<LineBar values={{ spent, planned, carried: 0 }} accent="#123456" />);

const svg = (tree: Tree, name: string): HostNode[] =>
  tree.nodes.filter((n) => n.props.svg === name);

/** The view holding the hatch: the overspend segment. */
function segment(tree: Tree): HostNode {
  const [hatch] = svg(tree, "Svg");
  if (!hatch) throw new Error("no hatch");
  return tree.parentOf(hatch);
}

describe("LineBar over its plan (80 € of 60 €)", () => {
  const tree = bar(8000, 6000);

  it("hatches in ink on the over track, 2dp lines every 5dp at 135°", () => {
    const [pattern] = svg(tree, "Pattern");
    expect(pattern?.props).toMatchObject({
      width: 5,
      height: 5,
      patternTransform: "rotate(45)",
    });
    const rects = svg(tree, "Rect").filter((r) => r.parent === pattern?.id);
    expect(rects.map((r) => r.props.fill)).toEqual([
      pocket.light.overTrack,
      pocket.light.over,
    ]);
    expect(rects[1]?.props).toMatchObject({ width: 2, height: 5 });
  });

  it("the segment bulges to progressOver, centred on the bar, round at its end only", () => {
    const s = segment(tree).style;
    expect(s).toMatchObject({
      position: "absolute",
      height: size.progressOver,
      top: (size.planMark - size.progressOver) / 2,
      right: 0,
      overflow: "hidden",
    });
    expect(s.borderTopRightRadius).toBeGreaterThan(0);
    expect(s.borderBottomRightRadius).toBeGreaterThan(0);
    expect(s.borderRadius).toBeUndefined();
  });

  it("the plan mark is planMark tall and 2dp wide in ink, with a 1.5dp surface halo", () => {
    const mark = tree.nodes.find(
      (n) => n.style.backgroundColor === light.colors.onSurface,
    );
    expect(mark?.style).toMatchObject({
      width: 2 + 2 * 1.5,
      height: size.planMark + 2 * 1.5,
      borderWidth: 1.5,
      borderColor: light.colors.surface,
    });
  });

  it("leaves room for the mark: the bar is planMark tall", () => {
    expect(tree.nodes[0]?.style.height).toBe(size.planMark);
  });
});

describe("LineBar with a zero plan and spending", () => {
  it("is all segment, round at both ends", () => {
    const s = segment(bar(3800, 0)).style;
    expect(s.left).toBe(0);
    expect(s.borderRadius).toBeGreaterThan(0);
  });
});

describe("LineBar under its plan", () => {
  it("has no hatch and no plan mark", () => {
    const tree = bar(5000, 8000);
    expect(svg(tree, "Svg")).toHaveLength(0);
    expect(
      tree.nodes.some(
        (n) => n.style.backgroundColor === light.colors.onSurface,
      ),
    ).toBe(false);
  });
});

describe("OverSwatch", () => {
  it("is a 12dp hatch square with a 3dp corner, hidden from TalkBack", () => {
    const tree = render(<OverSwatch />);
    const box = tree.nodes[0];
    expect(box?.style).toMatchObject({
      width: 12,
      height: 12,
      borderRadius: 3,
      overflow: "hidden",
    });
    expect(box?.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(svg(tree, "Pattern")[0]?.props).toMatchObject({ width: 5 });
  });
});
