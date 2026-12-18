// The close's kind totals (pocket-components § Total row; audit C2): label
// `titleSmall`, the real total at weight 600 as the last thing of its row, on
// the lines' amount column, _prévu 2 580 €_ under the name. At large font
// sizes (10-accessibility § Text size and zoom: rows reflow from 130 %,
// nothing truncated) the total goes under the name, which has the row's
// width: on a 360dp screen at 200 % Android once broke _Dép/ense/s_.

import type { Id, LineKind } from "@pocket/shared";
import { size, type } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { CloseLinesView } from "./close-model";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => ({
  default: { View: (await import("@/test/native-host")).View },
  ReduceMotion: { Never: "never" },
  withSpring: (value: unknown) => value,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/RadioGroup", () => ({ RadioGroup: () => null }));
vi.mock("../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../pocket/Overspend", () => ({ OverTag: () => null }));

const { CloseBarTitle, LeftoverBlock, LinesContent } = await import(
  "./CloseParts"
);
const { themeFor } = await import("../theme-map");
const { NNBSP } = await import("../pocket/separator");

const section = (
  kind: LineKind,
  title: string,
  real: string,
  planned: string,
  rows: CloseLinesView["sections"][number]["rows"] = [],
) => ({
  kind,
  title,
  real,
  planned,
  spoken: `${title}, ${real} sur ${planned}`,
  rows,
});

const view: CloseLinesView = {
  range: "5 nov. → 4 déc.",
  sections: [
    section("income", "Revenus", "2 580,00 €", "2 580 €"),
    section("spending", "Dépenses au fil du mois", "390,70 €", "475 €", [
      {
        lineId: "01939a00-0000-7000-8000-000000000301" as Id,
        name: "Courses",
        group: null,
        real: "141,30 €",
        planned: "prévu 150 €",
        plannedAmount: "150 €",
        difference: "8,70 € de moins que prévu",
        overTag: null,
        over: false,
        carry: false,
        skipped: null,
        collapsed: false,
        spoken: "Courses",
      },
    ]),
  ],
  unplanned: {
    real: "512,05 €",
    planned: "rien de prévu",
    count: "6 dépenses",
    spoken: "Hors plan",
  },
  equation: {
    terms: [
      { label: "Revenus", sign: null, amount: "2 580,00 €" },
      { label: "Hors plan", sign: "−", amount: "512,05 €" },
    ],
    label: "Reste du mois",
    result: "126,40 €",
    spoken:
      "Revenus 2580 euros, moins hors plan 512 euros 05, reste du mois 126 euros 40.",
    resultSpoken: "Reste du mois 126 euros 40.",
  },
  hidden: 0,
  note: null,
};

const show = () =>
  render(
    <LinesContent
      view={view}
      expanded={false}
      onExpand={() => {}}
      onLine={(_: Id) => {}}
      onUnplanned={() => {}}
    />,
  );

describe.each([1, Math.fround(1.15)])("a kind's total at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("ends its row on the lines' amount column, outweighing them, its plan under its name", () => {
    const tree = show();
    const line = tree.text("141,30 €");
    expect(line.style.fontFamily).toBe("PocketNum-Medium");
    for (const [title, real, planned] of [
      ["Revenus", "2 580,00 €", "2 580 €"],
      ["Dépenses au fil du mois", "390,70 €", "475 €"],
      ["Hors plan", "512,05 €", null],
    ] as const) {
      const label = tree.text(title);
      const total = tree.text(real);
      expect(label.style.fontSize).toBe(type.titleSmall.fontSize);
      expect(total.style.fontFamily).toBe("PocketNum-SemiBold");
      expect(total.style.fontSize).toBe(line.style.fontSize);
      const top = tree.parentOf(total);
      expect(top.style.flexDirection).toBe("row");
      expect(top.id).toBe(tree.parentOf(label).id);
      expect(label.style.flex).toBe(1);
      // Nothing after it on the row: the plan sits under the name.
      if (planned === null) continue;
      const words = tree.parentOf(tree.text(planned));
      expect(words.text).toBe("prévu ");
      expect(words.parent).toBe(tree.parentOf(top).id);
    }
  });
});

describe.each([Math.fround(1.3), 2])("a kind's total at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("goes under its name, which has the row's width", () => {
    const tree = show();
    for (const [title, real] of [
      ["Revenus", "2 580,00 €"],
      ["Dépenses au fil du mois", "390,70 €"],
    ] as const) {
      const label = tree.text(title);
      const top = tree.parentOf(label);
      expect(top.style.flexDirection).toBe("column");
      expect(label.props.numberOfLines).toBeUndefined();
      expect(tree.parentOf(tree.text(real)).id).toBe(top.id);
    }
  });

  it("puts a line's and Hors plan's real amount under the name", () => {
    const tree = show();
    for (const [name, real] of [
      ["Courses", "141,30 €"],
      ["Hors plan", "512,05 €"],
    ] as const) {
      const top = tree.parentOf(tree.text(name));
      expect(top.style.flexDirection).toBe("column");
      expect(tree.parentOf(tree.text(real)).id).toBe(top.id);
    }
  });
});

// Audit round, Task MM1 (month-close.md § Step 2, § Step 3, § Closed month
// summary; audit C1, C3): an item skipped at close reads _Pas ce mois-ci_
// with its usual amount in pencil, _Hors plan_ has the kinds' anatomy, the
// table ends with its equation, and step 3 and the summary share one
// leftover block.
describe("step 2's rows, Hors plan and the equation (C3)", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });
  const light = themeFor("light");
  const skipped: CloseLinesView["sections"][number]["rows"][number] = {
    lineId: "01939a00-0000-7000-8000-000000000402" as Id,
    name: "Électricité",
    group: null,
    real: "0,00 €",
    planned: "prévu 0 €",
    plannedAmount: "0 €",
    difference: "Pas ce mois-ci",
    overTag: null,
    over: false,
    carry: false,
    skipped: "68 € d’habitude",
    collapsed: false,
    spoken: "Électricité, pas ce mois-ci, 68 euros d’habitude.",
  };
  const withSkipped: CloseLinesView = {
    ...view,
    sections: [
      ...view.sections,
      section("bill", "Dépenses à date fixe", "1 120,48 €", "1 120,48 €", [
        skipped,
      ]),
    ],
  };
  const draw = (v: CloseLinesView) =>
    render(
      <LinesContent
        view={v}
        expanded={false}
        onExpand={() => {}}
        onLine={(_: Id) => {}}
        onUnplanned={() => {}}
      />,
    );

  it("a skipped item reads as on the web: 0,00 € in ink, _prévu 0 €_, then _Pas ce mois-ci · 68 € d’habitude_, the usual amount in pencil", () => {
    const tree = draw(withSkipped);
    const row = tree.nodes.find(
      (n) => n.props.testID === `close-line-${skipped.lineId}`,
    );
    expect(row?.props.accessibilityLabel).toBe(skipped.spoken);
    expect(tree.text("0,00 €").style.color).toBe(light.colors.onSurface);
    // _prévu 0 €_ like any line: it counts 0 € in both columns.
    const zero = tree.text("0 €");
    expect(zero.style.color).toBe(light.pocket.pencil);
    expect(tree.parentOf(zero).text).toBe("prévu ");
    // The words, then the usual amount in pencil after a middle dot.
    const usual = tree.text("68 € d’habitude");
    expect(usual.style.color).toBe(light.pocket.pencil);
    const words = tree.parentOf(usual);
    expect(words.text).toBe("Pas ce mois-ci · ");
    expect(words.style.color).toBe(light.colors.onSurfaceVariant);
    expect(usual.id).toBeGreaterThan(zero.id);
  });

  it("Hors plan: its real total, then _rien de prévu_ in pencil and its count under its name", () => {
    const tree = draw(view);
    const nothing = tree.text("rien de prévu");
    expect(nothing.style.color).toBe(light.pocket.pencil);
    expect(tree.parentOf(nothing).text).toContain("6 dépenses");
    const name = tree.nodes.find((n) => n.text === "Hors plan");
    expect(name && name.id < nothing.id).toBe(true);
  });

  it("ends with the equation: the terms on the amount column with their operator, a rule, then _Reste du mois_ at weight 600; one focus stop read as a list", () => {
    const tree = draw(view);
    const equation = tree.nodes.find(
      (n) => n.props.testID === "close-equation",
    );
    expect(equation?.props.accessible).toBe(true);
    expect(equation?.props.accessibilityLabel).toBe(view.equation.spoken);
    // After the table: Hors plan's row comes first.
    const unplanned = tree.nodes.find(
      (n) => n.props.testID === "close-unplanned",
    );
    expect(unplanned && equation && unplanned.id < equation.id).toBe(true);
    expect(tree.text("2 580,00 €").style.color).toBe(light.colors.onSurface);
    // The operator before the amount, held to it (U+00A0).
    const minus = tree.text("− 512,05 €");
    expect(minus.style).toMatchObject({
      fontFamily: "PocketNum-Medium",
      color: light.colors.onSurface,
    });
    const label = tree.nodes.filter((n) => n.text === "Hors plan").at(-1);
    if (!label) throw new Error("no term label");
    expect(tree.commonParent(label, minus).style.flexDirection).toBe("row");
    const rule = tree.nodes.find(
      (n) => n.props.testID === "close-equation-rule",
    );
    expect(rule?.style.backgroundColor).toBe(light.colors.outlineVariant);
    const result = tree.text("126,40 €");
    expect(result.style.fontFamily).toBe("PocketNum-SemiBold");
    expect(result.style.color).toBe(light.colors.onSurface);
    const total = tree.nodes.filter((n) => n.text === "Reste du mois").at(-1);
    expect(total?.style.fontFamily).toBe("PocketText-SemiBold");
    expect(rule && rule.id < result.id).toBe(true);
  });

  // Audit question 11: on Android, step 2 shows its figure before any
  // scroll and before _Toutes les lignes_; the equation still ends the list.
  it("with `resultFirst`: _Reste du mois_ and its figure above the kinds, in the result's style, one focus stop", () => {
    const tree = render(
      <LinesContent
        view={{ ...view, hidden: 2 }}
        expanded={false}
        resultFirst
        onExpand={() => {}}
        onLine={(_: Id) => {}}
        onUnplanned={() => {}}
      />,
    );
    const first = tree.nodes.find((n) => n.props.testID === "close-result");
    expect(first?.props.accessible).toBe(true);
    expect(first?.props.accessibilityLabel).toBe("Reste du mois 126 euros 40.");
    const kind = tree.nodes.find((n) => n.text === "Revenus");
    const expand = tree.nodes.find((n) => n.props.testID === "close-all-lines");
    expect(first && kind && first.id < kind.id).toBe(true);
    expect(first && expand && first.id < expand.id).toBe(true);
    const figures = tree.nodes.filter((n) => n.text === "126,40 €");
    expect(figures).toHaveLength(2);
    expect(figures[0]?.style.fontFamily).toBe("PocketNum-SemiBold");
    expect(
      tree.nodes.find((n) => n.props.testID === "close-equation"),
    ).toBeTruthy();
  });

  it("without it (the closed summary): no result row up front", () => {
    const tree = draw(view);
    expect(
      tree.nodes.find((n) => n.props.testID === "close-result"),
    ).toBeUndefined();
  });

  it("widens the thousands separator in its amounts (03-typography § Money)", () => {
    const tree = draw({
      ...view,
      equation: {
        ...view.equation,
        terms: [{ label: "Revenus", sign: null, amount: `2${NNBSP}580,00 €` }],
      },
    });
    expect(tree.text("2580,00 €")).toBeTruthy();
    expect(tree.nodes.some((n) => n.text === NNBSP)).toBe(true);
  });
});

// 200 % font (Review Focus 4): the bar's title cut _Clôture de décembr…_ on
// one line; it wraps to a second line instead, the done mark after it.
describe("the bar's title at font scale 2", () => {
  beforeEach(() => {
    device.fontScale = 2;
  });

  it("reveals the confirmed mark inside its fixed slot, fading only when reduced", () => {
    function mark(done: boolean, reduced: boolean) {
      const tree = render(
        <CloseBarTitle
          title="Novembre"
          subtitle=""
          spoken="Clôture"
          done={done}
          reduced={reduced}
        />,
      );
      return tree.nodes.find((n) => n.props.testID === "close-mark");
    }
    expect(mark(false, false)).toBeUndefined();
    const enter = (reduced: boolean) => {
      const node = mark(true, reduced);
      const entering = node?.props.entering;
      if (typeof entering !== "function")
        throw new Error("Missing close confirmation");
      return entering();
    };
    expect(enter(false)).toMatchObject({
      initialValues: { width: 0 },
      animations: { width: size.iconInline },
    });
    expect(enter(true)).toEqual({
      initialValues: { opacity: 0 },
      animations: { opacity: 1 },
    });
  });

  it("wraps to two lines, never cut on the first", () => {
    const tree = render(
      <CloseBarTitle
        title="Clôture de décembre"
        subtitle="Étape 2 sur 3"
        spoken="étape 2 sur 3, Lignes"
        done
      />,
    );
    const title = tree.text("Clôture de décembre");
    expect(title.props.numberOfLines).toBe(2);
    expect(title.style.flexShrink).toBe(1);
  });
});

describe("the leftover block, step 3's and the summary's (C1)", () => {
  const light = themeFor("light");
  it("_Reste du mois_ above the figure in amount.display, ink; one focus stop with its sentence", () => {
    const tree = render(
      <LeftoverBlock
        text="126,40 €"
        spoken="Reste du mois de novembre : 126 euros 40. Mis dans la poche Voyage."
        testID="leftover"
        sentence="Mis dans la poche Voyage"
      />,
    );
    const label = tree.text("Reste du mois");
    expect(label.props.accessibilityRole).toBe("header");
    const figure = tree.text("126,40 €");
    expect(figure.props.testID).toBe("leftover");
    expect(figure.style).toMatchObject({
      fontFamily: "PocketNum-SemiBold",
      fontSize: type.amount.display.fontSize,
      color: light.colors.onSurface,
    });
    expect(label.id).toBeLessThan(figure.id);
    expect(tree.commonParent(label, figure).style.flexDirection).not.toBe(
      "row",
    );
    const block = tree.commonParent(
      figure,
      tree.text("Mis dans la poche Voyage"),
    );
    expect(block.props.accessible).toBe(true);
    expect(block.props.accessibilityLabel).toContain("126 euros 40");
  });
});
