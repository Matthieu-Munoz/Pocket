// Segmented buttons at large font sizes (10-accessibility § Text size and
// zoom: rows reflow from 130 %, nothing truncates, buttons grow;
// system-components § Dialogs: buttons that don't fit at a large font scale
// stack full width). At 200 % on a 360dp screen Add's _Dépense_ / _Revenu_ /
// _Virement_ ellipsized to 'D…', 'Rev…', 'Vire…'. From 130 % the segments
// stack, each a 48dp row of the group's full width with its label never
// clamped (back to a row only when the measured labels fit, which a static
// render doesn't measure). Below 130 %, unmeasured, they stay a row.
//
// On a 360dp screen Add's row beside close is 284dp: at 100 % and 115 %
// _Dépense_ read 'Dép…', its label and check (~113dp) wider than a third of
// the row (94.7dp). The segments then size to their content, where the check
// fits (G-25); narrower still, the check drops (the fill and the checked
// state still mark it); a label that doesn't
// fit even alone stacks the segments. The widths a device measures come
// through the measuring hook.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Tree } from "@/test/native-host";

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
vi.mock("./Icon", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <Text>{`icon:${name}`}</Text>,
  };
});
// What the device measured: the row's width and each label's one-line width.
const measured: { row: number; labels: (number | undefined)[] } = {
  row: 0,
  labels: [],
};
vi.mock("./useSegmentWidths", () => ({
  useSegmentWidths: () => ({
    row: measured.row,
    labels: measured.labels,
    onRow: () => {},
    onLabel: () => () => {},
  }),
}));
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

/** Whether `node` sits inside `ancestor`. */
function within(tree: Tree, node: HostNode, ancestor: HostNode): boolean {
  let at: HostNode | undefined = node;
  while (at) {
    if (at.id === ancestor.id) return true;
    const parent: number | null = at.parent;
    at = tree.nodes.find((n) => n.id === parent);
  }
  return false;
}

/** The check mark drawn in a segment. */
function checkIn(tree: Tree, segment: HostNode): HostNode | undefined {
  return tree.nodes.find(
    (n) => n.text === "icon:check" && within(tree, n, segment),
  );
}

function selectedOf(segments: HostNode[]): HostNode {
  const found = segments.find(
    (s) =>
      (s.props.accessibilityState as { checked?: boolean }).checked === true,
  );
  if (!found) throw new Error("no selected segment");
  return found;
}

// Google Sans Flex Medium, labelLarge, at 100 %.
const at100 = [59.6, 50.1, 62.6];

describe("Add's modes on a 360dp screen (284dp beside close)", () => {
  beforeEach(() => {
    measured.row = 284;
  });
  afterEach(() => {
    measured.row = 0;
    measured.labels = [];
  });

  it("at 100 %: a row sized to its labels, _Dépense_ selected with its check (G-25)", () => {
    device.fontScale = 1;
    measured.labels = at100;
    const { tree, group, segments } = renderTypes();
    expect(group.style.flexDirection).toBe("row");
    for (const segment of segments)
      expect(segment.style).toMatchObject({ flexGrow: 1, flexBasis: "auto" });
    const selected = selectedOf(segments);
    expect(selected.props.accessibilityLabel).toBe("Dépense");
    expect(checkIn(tree, selected)).toBeDefined();
  });

  it("a little narrower, the check has no room: equal segments without it", () => {
    device.fontScale = 1;
    measured.row = 276;
    measured.labels = at100;
    const { tree, group, segments } = renderTypes();
    expect(group.style.flexDirection).toBe("row");
    for (const segment of segments) expect(segment.style.flex).toBe(1);
    expect(checkIn(tree, selectedOf(segments))).toBeUndefined();
  });

  it("at 115 %: _Virement_ doesn't fit its third even alone, so they stack, the check back", () => {
    device.fontScale = Math.fround(1.15);
    measured.labels = at100.map((w) => w * 1.15);
    const { tree, group, segments, labels } = renderTypes();
    expect(group.style.flexDirection).toBe("column");
    for (const segment of segments)
      expect(segment.style.alignSelf).toBe("stretch");
    for (const label of labels)
      expect(label?.props.numberOfLines).toBeUndefined();
    expect(checkIn(tree, selectedOf(segments))).toBeDefined();
  });

  it("keeps the check where the label and the check fit", () => {
    device.fontScale = 1;
    measured.row = 400;
    measured.labels = at100;
    const { tree, group, segments } = renderTypes();
    expect(group.style.flexDirection).toBe("row");
    for (const segment of segments) expect(segment.style.flex).toBe(1);
    expect(checkIn(tree, selectedOf(segments))).toBeDefined();
  });
});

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
