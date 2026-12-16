// The 12 words under TalkBack (the emulator walk, MT-A1): the grid is two
// columns, 1–6 then 7–12. Android flattened the columns away and ordered
// the cells by position, so TalkBack read 1, 7, 2, 8…; each column stays a
// view of its own, read top to bottom, the left one first.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: () => null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-svg", () => ({
  default: () => null,
  Path: () => null,
  Rect: () => null,
}));
vi.mock("@/ui/system/BottomBar", () => ({ BottomBar: () => null }));
vi.mock("@/ui/system/Screen", () => ({
  Screen: () => null,
  ScreenScrollView: () => null,
}));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});

const { WordGrid } = await import("./parts");

const WORDS = Array.from({ length: 12 }, (_, i) => `mot${i + 1}`);

describe("WordGrid's reading order", () => {
  it("keeps each column a view (not flattened), 1–6 then 7–12", () => {
    const tree = render(<WordGrid words={WORDS} />);
    const columns = tree.nodes.filter((n) => n.props.collapsable === false);
    expect(columns).toHaveLength(2);
    const cellsIn = (column: (typeof columns)[number]) =>
      tree.nodes
        .filter((n) => n.parent === column.id && n.props.accessible)
        .map((n) => n.props.accessibilityLabel);
    const [left, right] = columns;
    if (!left || !right) throw new Error("no columns");
    expect(cellsIn(left)).toHaveLength(6);
    expect(cellsIn(left)[0]).toMatch(/1, mot1$/);
    expect(cellsIn(right)[0]).toMatch(/7, mot7$/);
  });
});
