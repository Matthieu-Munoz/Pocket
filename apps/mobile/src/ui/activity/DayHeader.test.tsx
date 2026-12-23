// A day header at large text (audit AT-11, activity.md:48): from 130 % the
// day's total goes under the day, start-aligned as the rows' amounts, not on
// a right-aligned line of its own.
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { DayHeaderText } from "./days";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/CrossFade", () => ({
  CrossFade: (p: { children: unknown }) => p.children,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { DayHeader, YearHeader } = await import("./DayHeader");

it("a search's year: its name and its total, one heading read whole", () => {
  const tree = render(<YearHeader year={2025} total={123456} />);
  expect(tree.text("2025")).toBeTruthy();
  const heading = tree.nodes.find((n) => n.props.accessibilityRole);
  expect(heading?.props.accessibilityRole).toBe("header");
  expect(heading?.props.accessibilityLabel).toMatch(/^2025, .*euros/);
});

const header = {
  total: "64,00 €",
  income: null,
  spoken: "Mardi 8 décembre, 64 euros dépensés.",
} as unknown as DayHeaderText;
const figures = (fontScale: number) => {
  device.fontScale = fontScale;
  const tree = render(<DayHeader label="Mardi 8 décembre" header={header} />);
  const total = tree.text("64,00 €");
  return tree.parentOf(total);
};

describe("DayHeader", () => {
  afterEach(() => {
    device.fontScale = 1;
  });

  it("at 100 %: the total at the end of the line", () => {
    expect(figures(1).style.marginLeft).toBe("auto");
  });

  it("from 130 %: the total under the day, start-aligned", () => {
    for (const scale of [Math.fround(1.3), 2]) {
      const box = figures(scale);
      expect(box.style.marginLeft).toBeUndefined();
      expect(box.style.justifyContent).toBe("flex-start");
    }
  });
});
