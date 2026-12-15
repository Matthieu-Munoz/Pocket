// MoneyText's characters and the widened separator (03-typography § Money).
import { formatMoney, NBSP } from "@pocket/shared";
import { type } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { MoneyText } = await import("./MoneyText");
const { NNBSP, SEPARATOR_WIDEN_EM } = await import("./separator");

describe("MoneyText", () => {
  it("renders an amount under a thousand as one text", () => {
    const tree = render(<MoneyText cents={78565} kind="real" />);
    expect(tree.nodes).toHaveLength(1);
    expect(tree.nodes[0]?.text).toBe(`785,65${NBSP}€`);
  });

  it("widens U+202F in its own span, with the string and the spoken label unchanged", () => {
    const tree = render(
      <MoneyText cents={180000} kind="real" amountStyle="display" />,
    );
    const [outer, separator] = tree.nodes;
    // The outer text holds the digits; the span between them, U+202F alone.
    expect(outer?.text).toBe(`1800,00${NBSP}€`);
    expect(separator?.parent).toBe(outer?.id);
    expect(separator?.text).toBe(NNBSP);
    expect(separator?.style.letterSpacing).toBeCloseTo(
      type.amount.display.letterSpacing +
        type.amount.display.fontSize * SEPARATOR_WIDEN_EM,
    );
    expect(outer?.props.accessibilityLabel).toBe("1800 euros");
    expect(formatMoney(180000, { centsMode: "always" })).toBe(
      `1${NNBSP}800,00${NBSP}€`,
    );
  });

  it("strong: a total's weight, the same size", () => {
    const [node] = render(
      <MoneyText cents={84800} kind="planned" strong />,
    ).nodes;
    expect(node?.style.fontFamily).toBe("PocketNum-PencilLarge");
    expect(node?.style.fontSize).toBe(type.amount.body.fontSize);
  });

  it("widens by the size a caller's style sets", () => {
    const tree = render(
      <MoneyText
        cents={123456789}
        kind="planned"
        amountStyle="small"
        style={{ fontSize: 12 }}
      />,
    );
    const spans = tree.nodes.filter((n) => n.text === NNBSP);
    expect(spans).toHaveLength(2);
    for (const span of spans)
      expect(span.style.letterSpacing).toBeCloseTo(
        type.amount.small.letterSpacing + 12 * SEPARATOR_WIDEN_EM,
      );
  });
});
