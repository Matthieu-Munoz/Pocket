// Plan's summary, a receipt (plan.md § Android layout notes, audit P1):
// _Revenus prévus_ and _Dépenses prévues_ (with the equation's operator) in
// `amount.title`, a 1dp `outlineVariant` rule, then _Marge prévue_ in
// `amount.display`, all pencil; one TalkBack stop in the receipt's order.
//
// Large font sizes (10-accessibility § Text size and zoom: rows reflow from
// 130 %, nothing truncated). At 200 % on a 360dp screen _Dépenses prévues_
// shrank beside its amount until Android broke the word ('Dépe/nses'). From
// 130 % (`stacksAt`, as Plan's line rows) each figure's amount goes under its
// label, which has the row's width and breaks only between words; below,
// label and amount share the row.

import { type IsoDate, MINUS, type MonthKey, NBSP } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    widenSeparators: (text: string) => text,
    MoneyText: ({
      cents,
      amountStyle,
      kind,
    }: {
      cents: number;
      amountStyle?: string;
      kind?: string;
    }) => (
      <Text testID="money" amountStyle={amountStyle} kind={kind}>
        {String(cents)}
      </Text>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PlanSummaryFigures } = await import("./PlanSummaryFigures");

/** Décembre on the seed: 2 580 − 2 027,65 = 552,35 €. */
function renderSummary(
  summary = { income: 258000, expenses: 202765, margin: 55235 },
) {
  return render(
    <PlanSummaryFigures
      summary={summary}
      month={"2026-12" as MonthKey}
      currentMonth={"2026-12" as MonthKey}
    />,
  );
}

describe("Plan's summary, a receipt (P1)", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });

  it("is one stop read in the receipt's order", () => {
    const tree = renderSummary();
    const stops = tree.nodes.filter((n) => n.props.accessible === true);
    expect(stops.map((n) => n.props.accessibilityLabel)).toEqual([
      "Revenus prévus 2580 euros, dépenses prévues 2027 euros 65, marge prévue 552 euros 35.",
    ]);
    const region = tree.nodes.find(
      (n) => n.props.accessibilityRole === "summary",
    );
    expect(region?.props.accessibilityLabel).toBe("Plan de décembre");
  });

  it("puts the operator before Dépenses prévues, not on the margin", () => {
    const tree = renderSummary();
    const operator = tree.text(`${MINUS}${NBSP}`);
    const expenses = tree.text("202765");
    expect(tree.parentOf(operator).id).toBe(tree.parentOf(expenses).id);
    expect(
      tree.nodes.filter((n) => n.type === "Text" && n.text.includes(MINUS)),
    ).toHaveLength(1);
  });

  it("draws the two terms in amount.title, then the rule, then the margin in amount.display", () => {
    const tree = renderSummary();
    expect(tree.text("258000").props.amountStyle).toBe("title");
    expect(tree.text("202765").props.amountStyle).toBe("title");
    expect(tree.text("55235").props.amountStyle).toBe("display");
    const rule = tree.nodes.find((n) => n.props.testID === "receipt-rule");
    expect(rule?.style).toMatchObject({
      height: 1,
      backgroundColor: themeFor("light").colors.outlineVariant,
    });
    // In order: the terms, the rule, the result.
    const order = [
      tree.text("Dépenses prévues").id,
      rule?.id ?? -1,
      tree.text("Marge prévue").id,
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("keeps a negative margin's own sign and says it in words under the figures", () => {
    const tree = renderSummary({
      income: 258000,
      expenses: 270000,
      margin: -12000,
    });
    expect(tree.text("-12000").props.amountStyle).toBe("display");
    tree.text("Le plan dépasse les revenus de 120 €.");
  });
});

describe.each([1, Math.fround(1.15)])("Plan's summary at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("puts each label and its amount on one row", () => {
    const tree = renderSummary();
    for (const [text, cents] of [
      ["Revenus prévus", "258000"],
      ["Dépenses prévues", "202765"],
      ["Marge prévue", "55235"],
    ] as const) {
      const figure = tree.commonParent(tree.text(text), tree.text(cents));
      expect(figure.style.flexDirection).toBe("row");
    }
  });
});

describe.each([Math.fround(1.3), 2])("Plan's summary at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("puts each amount under its label, the label the row's width", () => {
    const tree = renderSummary();
    for (const [text, cents] of [
      ["Revenus prévus", "258000"],
      ["Dépenses prévues", "202765"],
      ["Marge prévue", "55235"],
    ] as const) {
      const label = tree.text(text);
      const figure = tree.commonParent(label, tree.text(cents));
      expect(figure.style.flexDirection).toBe("column");
      expect(figure.style.alignItems).toBe("flex-start");
      expect(tree.parentOf(label).id).toBe(figure.id);
      expect(label.props.numberOfLines).toBeUndefined();
    }
  });
});

// Audit question 10 (decided 15 December): from 150 % the rows stack, and
// _Marge prévue_ would sink under them; it leads instead, then the rule,
// then _Revenus prévus_ and _Dépenses prévues_. Below 150 % the equation's order.
const order = (tree: ReturnType<typeof renderSummary>, texts: string[]) =>
  texts.map((t) => tree.text(t).id);
const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

describe.each([Math.fround(1.5), 2])("Plan's summary at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("leads with Marge prévue, then the rule, then the two terms", () => {
    const tree = renderSummary();
    const rule = tree.nodes.find((n) => n.props.testID === "receipt-rule");
    const ids = [
      tree.text("Marge prévue").id,
      rule?.id ?? -1,
      ...order(tree, ["Revenus prévus", "Dépenses prévues"]),
    ];
    expect(sorted(ids)).toEqual(ids);
    expect(tree.text("55235").props.amountStyle).toBe("display");
  });
});

describe.each([1, Math.fround(1.3)])("Plan's summary at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("keeps the equation's order", () => {
    const ids = order(renderSummary(), [
      "Revenus prévus",
      "Dépenses prévues",
      "Marge prévue",
    ]);
    expect(sorted(ids)).toEqual(ids);
  });
});

// Owner round 4: a first month starts from what was on the accounts.
describe("Plan's summary in a month started from its balances", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });
  const tree = () =>
    render(
      <PlanSummaryFigures
        summary={{
          opening: 120000,
          income: 0,
          expenses: 31900,
          margin: 88100,
        }}
        month={"2026-12" as MonthKey}
        currentMonth={"2026-12" as MonthKey}
        rules={[
          {
            fromMonth: "2026-12" as MonthKey,
            startDay: 5,
            start: {
              at: "2026-12-15T10:00:00.000Z",
              day: "2026-12-15" as IsoDate,
              opening: 120000,
              passed: [],
              later: [],
              held: [],
            },
          },
        ]}
      />,
    );

  it("leads with the opening, in ink; the plan stays pencil", () => {
    const money = tree().nodes.filter((n) => n.props.testID === "money");
    expect(money.map((n) => [n.text, n.props.kind])).toEqual([
      ["120000", "real"],
      ["0", "planned"],
      ["31900", "planned"],
      ["88100", "planned"],
    ]);
    expect(tree().text("Sur tes comptes au 15 décembre")).toBeDefined();
  });

  it("is read first", () => {
    const stop = tree().nodes.find((n) => n.props.accessible === true);
    expect(stop?.props.accessibilityLabel).toBe(
      "Sur tes comptes au 15 décembre 1200 euros, revenus prévus 0 euro, dépenses prévues 319 euros, marge prévue 881 euros.",
    );
  });
});
