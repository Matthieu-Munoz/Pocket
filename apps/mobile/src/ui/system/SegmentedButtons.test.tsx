// Segmented buttons at large font sizes (10-accessibility § Text size and
// zoom: rows reflow from 130 %, nothing truncates, buttons grow;
// system-components § Dialogs: buttons that don't fit at a large font scale
// stack full width). At 200 % on a 360dp screen Add's _Dépense_ / _Revenu_ /
// _Virement_ ellipsized to 'D…', 'Rev…', 'Vire…'. From 130 % the segments
// stack, each a 48dp row of the group's full width with its label never
// clamped (back to a row only when the measured labels fit, which a static
// render doesn't measure). Below 130 % they stay a row.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    interpolateColor: () => "#000000",
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SegmentedButtons } = await import("./SegmentedButtons");

const types = [
  { value: "expense", label: "Dépense" },
  { value: "income", label: "Revenu" },
  { value: "transfer", label: "Virement" },
] as const;

function renderTypes() {
  const tree = render(
    <SegmentedButtons
      label="Type"
      options={types}
      value="expense"
      onChange={() => {}}
    />,
  );
  const group = tree.nodes.find(
    (n) => n.props.accessibilityRole === "radiogroup",
  );
  if (!group) throw new Error("no radio group");
  const segments = tree.nodes.filter(
    (n) => n.props.accessibilityRole === "radio",
  );
  // The visible labels (the measuring copies are hidden from TalkBack).
  const labels = types.map(
    (t) =>
      tree.nodes.find(
        (n) =>
          n.type === "Text" &&
          n.text === t.label &&
          n.props.importantForAccessibility !== "no-hide-descendants" &&
          n.props.accessibilityElementsHidden !== true,
      ) ?? null,
  );
  return { tree, group, segments, labels };
}

describe.each([1, Math.fround(1.15)])(
  "Segmented buttons at font scale %s",
  (fontScale) => {
    beforeEach(() => {
      device.fontScale = fontScale;
    });

    it("sit in a row", () => {
      const { group, segments } = renderTypes();
      expect(group.style.flexDirection).toBe("row");
      for (const segment of segments) expect(segment.style.flex).toBe(1);
    });
  },
);

describe.each([Math.fround(1.3), 2])(
  "Segmented buttons at font scale %s",
  (fontScale) => {
    beforeEach(() => {
      device.fontScale = fontScale;
    });

    it("stack, each segment a 48dp row of the full width", () => {
      const { tree, group, segments } = renderTypes();
      expect(group.style.flexDirection).toBe("column");
      expect(segments).toHaveLength(3);
      for (const segment of segments) {
        expect(segment.style.alignSelf).toBe("stretch");
        expect(segment.style.flex).toBeUndefined();
        const face = tree.nodes.find((n) => n.parent === segment.id);
        expect(face?.style.minHeight).toBe(48);
      }
    });

    it("never clamp a label to one line", () => {
      const { labels } = renderTypes();
      for (const label of labels) {
        expect(label).not.toBeNull();
        expect(label?.props.numberOfLines).toBeUndefined();
        expect(label?.props.ellipsizeMode).toBeUndefined();
      }
    });
  },
);
