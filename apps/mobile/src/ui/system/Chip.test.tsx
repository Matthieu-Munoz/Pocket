// A chip's label: one line, cut after 24 characters (pocket-controls §
// Chips), except in a drawer (`wrap`), where nothing is cut (owner round 3,
// item 2): every word shows, on as many lines as it takes, and the chip and
// its close grow together.
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    interpolateColor: () => "transparent",
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("./FocusRing", () => ({
  FocusRing: () => null,
  useKeyboardFocus: () => ({ focused: false, focusProps: {} }),
}));
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Chip } = await import("./Chip");

const LONG = "Anniversaire de mariage de Léa et Tom";

describe("Chip", () => {
  it("cuts a long label to one line outside a drawer", () => {
    const label = render(<Chip label={LONG} onPress={() => {}} />).text(
      "Anniversaire de mariage…",
    );
    expect(label.props.numberOfLines).toBe(1);
  });

  it.each([
    { job: "chosen", onRemove: () => {} },
    { job: "suggested", onPress: () => {} },
  ])("shows every word of a $job tag in a drawer", (props) => {
    const label = render(<Chip label={LONG} wrap {...props} />).text(LONG);
    expect(label.props.numberOfLines).toBeUndefined();
    expect(label.props.ellipsizeMode).toBeUndefined();
    // It gives way to the close, and wraps in what is left.
    expect(label.style.flexShrink).toBe(1);
  });

  // Rows, whose items stretch: a growing face in a column made the chip 580dp
  // tall in a sheet's scroll view (emulator, 412 dp).
  it("stretches the close to a label on several lines", () => {
    const tree = render(<Chip label={LONG} wrap onRemove={() => {}} />);
    const close = tree.nodes.filter((n) => n.style.minHeight === size.chip)[1];
    if (!close) throw new Error("no close");
    expect(close.style.height).toBeUndefined();
    expect(close.style.flexGrow).toBe(0);
    const ringed = tree.parentOf(close);
    for (const row of [ringed, tree.parentOf(ringed)]) {
      expect(row.style.flexDirection).toBe("row");
      expect(row.style.alignItems).toBeUndefined();
    }
  });
});
