// The header's range and sync segment at large text (Phase 7, G-9): at 200 %
// _5 déc. → 4 janv. · hors ligne_ shared one line and the range lost its end
// (_5 déc. → 4 j…_). From 130 % the segment goes under the range, both whole.
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    PanResponder: { create: () => ({ panHandlers: {} }) },
  })),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("./Glyph", () => ({ Glyph: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { RangeLine } = await import("./MonthHeading");

const RANGE = "5 déc. → 4 janv.";
const sync = {
  icon: "cloud_off",
  text: "hors ligne",
  error: false,
  opensSheet: false,
} as never;

function line(fontScale: number, range: string) {
  device.fontScale = fontScale;
  const tree = render(<RangeLine range={RANGE} sync={sync} onSync={null} />);
  const start = tree.text(range);
  const status = tree.text("hors ligne");
  return { start, status, row: tree.commonParent(start, status) };
}

describe("the range line", () => {
  it("is one line at 100 %, the range and the segment joined by a dot", () => {
    const at = line(1, `${RANGE} · `);
    expect(at.row.style.flexDirection).toBe("row");
    expect(at.start.props.numberOfLines).toBe(1);
  });

  it("puts the segment under the range from 130 %, neither cut", () => {
    const at = line(1.3, RANGE);
    expect(at.row.style.flexDirection).toBe("column");
    expect(at.start.props.numberOfLines).toBeUndefined();
    expect(at.status.props.numberOfLines).toBeUndefined();
  });
});
