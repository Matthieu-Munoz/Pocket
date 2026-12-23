// Where the thousands separator is widened (audit R3): every amount set in a
// text of its own, not only `MoneyText`. The close's `+2 618,58 €` and Home's
// _2 618,58 € de plus_ read _2618,58_ beside the rows' widened amounts.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return { default: Nothing, Defs: Nothing, Pattern: Nothing, Rect: Nothing };
});
vi.mock("../system/CrossFade", () => ({
  CrossFade: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { OverSentence, OverTag } = await import("./Overspend");
const { DayHeader } = await import("../activity/DayHeader");
const { NNBSP } = await import("./separator");

const AMOUNT = `2${NNBSP}618,58 €`;

/** The separators drawn in a span of their own, wider than their text. */
const widened = (node: ReactNode) =>
  render(node).nodes.filter(
    (n) => n.text === NNBSP && Number(n.style.letterSpacing) > 1,
  ).length;

describe("the thousands separator in a row's other texts", () => {
  it("is widened in the overspend tag and sentence", () => {
    expect(widened(<OverTag text={`+${AMOUNT}`} />)).toBe(1);
    expect(widened(<OverSentence text={`${AMOUNT} de plus`} />)).toBe(1);
  });

  it("is widened in a day's totals", () => {
    expect(
      widened(
        <DayHeader
          label="Aujourd’hui"
          header={{ spoken: "", total: AMOUNT, income: `+${AMOUNT}` }}
        />,
      ),
    ).toBe(2);
  });
});
