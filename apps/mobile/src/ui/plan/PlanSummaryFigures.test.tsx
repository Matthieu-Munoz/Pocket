// Plan's summary at large font sizes (10-accessibility § Text size and zoom:
// rows reflow from 130 %, nothing truncated). At 200 % on a 360dp screen
// _Dépenses prévues_ shrank beside its amount until Android broke the word
// ('Dépe/nses'). From 130 % (`stacksAt`, as Plan's line rows) each figure's
// amount goes under its label, which has the row's width and breaks only
// between words; below, label and amount share the row.

import type { MonthKey } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({ cents }: { cents: number }) => (
      <Text testID="money">{String(cents)}</Text>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PlanSummaryFigures } = await import("./PlanSummaryFigures");

function renderSummary() {
  return render(
    <PlanSummaryFigures
      summary={{ income: 312000, expenses: 284500, margin: 27500 }}
      month={"2026-12" as MonthKey}
      currentMonth={"2026-12" as MonthKey}
    />,
  );
}

describe.each([1, Math.fround(1.15)])("Plan's summary at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("puts each label and its amount on one row", () => {
    const tree = renderSummary();
    const label = tree.text("Dépenses prévues");
    const figure = tree.parentOf(label);
    expect(figure.style.flexDirection).toBe("row");
    expect(tree.parentOf(tree.text("284500")).id).toBe(figure.id);
  });
});

describe.each([Math.fround(1.3), 2])("Plan's summary at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("puts each amount under its label, the label the row's width", () => {
    const tree = renderSummary();
    for (const [text, cents] of [
      ["Revenus prévus", "312000"],
      ["Dépenses prévues", "284500"],
      ["Marge prévue", "27500"],
    ] as const) {
      const label = tree.text(text);
      const figure = tree.parentOf(label);
      expect(figure.style.flexDirection).toBe("column");
      expect(figure.style.alignItems).toBe("flex-start");
      expect(tree.parentOf(tree.text(cents)).id).toBe(figure.id);
      expect(label.props.numberOfLines).toBeUndefined();
    }
  });
});
