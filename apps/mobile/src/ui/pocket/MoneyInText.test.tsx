// MoneyInText: a built money string (or a sentence holding amounts) with
// its thousands separators widened (03-typography § Money, audit RC8), and
// the native host's guard that fails a test rendering one unwidened.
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

const { MoneyInText } = await import("./MoneyInText");
const { NNBSP, SEPARATOR_WIDEN_EM } = await import("./separator");
const { Text } = await import("@/test/native-host");

describe("MoneyInText", () => {
  it("widens each U+202F between digits in its own span, sized by the style", () => {
    const style = { fontSize: 20, letterSpacing: 0.5 };
    const sentence = `Il manque ${formatMoney(123456)}`;
    const tree = render(<MoneyInText style={style}>{sentence}</MoneyInText>);
    const [outer, span] = tree.nodes;
    expect(outer?.text).toBe(`Il manque 1234,56${NBSP}€`);
    expect(outer?.style.fontSize).toBe(20);
    expect(span?.parent).toBe(outer?.id);
    expect(span?.text).toBe(NNBSP);
    expect(span?.style.letterSpacing).toBeCloseTo(
      0.5 + 20 * SEPARATOR_WIDEN_EM,
    );
  });

  it("sizes the separator by `widenWith` when nested in a styled parent", () => {
    const parent = { fontSize: type.amount.body.fontSize };
    const tree = render(
      <Text style={parent}>
        Sur <MoneyInText widenWith={parent}>{formatMoney(250000)}</MoneyInText>
      </Text>,
    );
    const span = tree.nodes.find((n) => n.text === NNBSP);
    expect(span?.style.letterSpacing).toBeCloseTo(
      type.amount.body.fontSize * SEPARATOR_WIDEN_EM,
    );
  });

  it("passes a spoken label through", () => {
    const [node] = render(
      <MoneyInText accessibilityLabel="2500 euros">
        {formatMoney(250000)}
      </MoneyInText>,
    ).nodes;
    expect(node?.props.accessibilityLabel).toBe("2500 euros");
  });
});

describe("the native host's money guard", () => {
  it("fails a render that sets an amount's U+202F in a plain Text", () => {
    expect(() => render(<Text>{formatMoney(112048)}</Text>)).toThrow(
      /unwidened/,
    );
  });

  it("lets U+202F before punctuation through (it is not a thousands separator)", () => {
    expect(() => render(<Text>{`Tout bon${NNBSP}?`}</Text>)).not.toThrow();
  });
});
