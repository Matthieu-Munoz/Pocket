// Step 3's bar as drawn (decouverte lock, `.bar`): 46 high, its amount and
// its day in pencil; from 130 % text the amount goes under the name.
import type { GroupColor, Line } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { SetupLineRow } from "../plan-rows";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../../system/Icon", () => ({ Icon: () => null }));
vi.mock("../../objects/SlantedLevel", () => ({ SlantedLevel: () => null }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});
const { LineBar } = await import("./LineBar");

const row = (extra: Partial<SetupLineRow> = {}): SetupLineRow => ({
  line: { id: "l", name: "Loyer" } as unknown as Line,
  group: { color: "ardoise" as GroupColor } as never,
  icon: "cottage",
  amount: 70000,
  note: "le 5",
  outline: false,
  level: 1,
  spoken: "Loyer, 700 euros prévus, le 5",
  ...extra,
});
const draw = (r = row(), fontScale = 1) => {
  device.fontScale = fontScale;
  const tree = render(<LineBar row={r} empty={false} onPress={() => {}} />);
  device.fontScale = 1;
  const name = tree.text("Loyer");
  const line = tree.parentOf(name);
  const bar = tree.parentOf(line);
  return { tree, name, line, bar, target: tree.parentOf(bar) };
};

describe("LineBar", () => {
  it("is the lock's: 46 high, 12 and 14 in, 11 between, in the group's track", () => {
    const { bar, target } = draw();
    expect(bar.style).toMatchObject({
      minHeight: 46,
      paddingStart: 12,
      paddingEnd: 14,
      gap: 11,
      borderRadius: 8,
    });
    expect(bar.style.backgroundColor).toBeTruthy();
    // 7 between two bars, taken by their targets: past 48 in all.
    expect(target.style.paddingVertical).toBe(3.5);
    expect(target.props.accessibilityLabel).toBe(
      "Loyer, 700 euros prévus, le 5",
    );
  });

  it("one counted nowhere this month is an outline", () => {
    expect(
      draw(row({ outline: true, level: 0 })).bar.style.backgroundColor,
    ).toBeUndefined();
  });

  it("holds its amount beside the name, under it from 130 %, nothing cut", () => {
    expect(draw().line.style.flexDirection).toBe("row");
    for (const scale of [Math.fround(1.3), 2]) {
      const { line, name } = draw(row(), scale);
      expect(line.style.flexDirection).toBeUndefined();
      expect(name.props.numberOfLines).toBeUndefined();
    }
  });
});
