// The coming month row (pocket-components § Coming month row; ahead.md
// § Android layout, § States, § Accessibility): one focus stop with button
// role and the whole sentence; the month and _Marge prévue_ on one line that
// wraps, the margin end-aligned and pencil; the pencil bar hidden from
// TalkBack; projection chips as labels; the negative and short sentences
// under the bar.
import type { MonthKey } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Tree } from "@/test/native-host";
import type { ComingMonthRowView } from "./ahead-model";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return {
    default: Nothing,
    Defs: Nothing,
    Line: Nothing,
    Pattern: Nothing,
    Rect: Nothing,
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
// Reanimated as plain values: a spring lands at once, a delay is recorded.
const anim = vi.hoisted(() => ({
  reduced: false,
  delays: [] as number[],
  springs: 0,
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useReducedMotion: () => anim.reduced,
    withSpring: (value: unknown) => {
      anim.springs++;
      return value;
    },
    withDelay: (ms: number, value: unknown) => {
      anim.delays.push(ms);
      return value;
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ComingMonthRow } = await import("./ComingMonthRow");
const { barFillStyle, barGrowDelay, barGrowStyle, barTarget } = await import(
  "./ahead-model"
);
const { themeFor, withOpacity } = await import("../theme-map");
const theme = themeFor("light");

const JAN: ComingMonthRowView = {
  month: "2027-01" as MonthKey,
  title: "Janvier 2027",
  margin: 58235,
  income: 258000,
  expenses: 199765,
  marginText: "582,35 €",
  bar: { start: 0, width: 0.74, zero: null },
  chips: [],
  more: 0,
  notes: [],
  spoken:
    "Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65.",
};

const show = (row: ComingMonthRowView, onOpen = vi.fn(), index = 0) =>
  render(<ComingMonthRow row={row} index={index} onOpen={onOpen} />);

const byTestId = (tree: Tree, id: string): HostNode | undefined =>
  tree.nodes.find((n) => n.props.testID === id);

describe("Coming month row", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });

  it("is one button that says the whole row and opens its month", () => {
    const onOpen = vi.fn();
    const tree = show(JAN, onOpen);
    const button = tree.nodes[0];
    if (!button) throw new Error("nothing rendered");
    expect(button.type).toBe("Pressable");
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.props.accessibilityLabel).toBe(JAN.spoken);
    (button.props.onPress as () => void)();
    expect(onOpen).toHaveBeenCalledWith("2027-01");
  });

  it("draws the pressed state layer like the other tappable rows", () => {
    const button = show(JAN).nodes[0];
    if (!button) throw new Error("nothing rendered");
    expect(button.props.android_ripple).toEqual({
      color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
    });
  });

  it("puts the month and Marge prévue on one line that wraps, the margin end-aligned in pencil", () => {
    const tree = show(JAN);
    const title = tree.text("Janvier 2027");
    const label = tree.text("Marge prévue");
    const margin = tree.text("582,35 €");
    const line = tree.commonParent(title, label);
    expect(line.style.flexDirection).toBe("row");
    expect(line.style.flexWrap).toBe("wrap");
    expect(line.style.justifyContent).toBe("space-between");
    const pair = tree.commonParent(label, margin);
    expect(pair.style.marginStart).toBe("auto");
    expect(margin.style.color).toBe(theme.pocket.pencil);
  });

  it("shows Revenus and Dépenses prévues with pencil amounts", () => {
    const tree = show(JAN);
    expect(tree.text("Revenus").style.color).toBe(
      theme.colors.onSurfaceVariant,
    );
    expect(tree.text("2 580 €").style.color).toBe(theme.pocket.pencil);
    expect(tree.text("1 997,65 €").style.color).toBe(theme.pocket.pencil);
  });

  it("hides the bar from TalkBack and draws no track", () => {
    const tree = show(JAN);
    const bar = byTestId(tree, "coming-bar");
    expect(bar?.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(bar?.style.backgroundColor).toBeUndefined();
  });

  it("the fill sits at its value and clips the bar, hidden until measured (ahead.md § Motion)", () => {
    anim.reduced = false;
    const tree = show(JAN, vi.fn(), 3);
    const fill = byTestId(tree, "coming-bar-fill");
    expect(fill?.style.left).toBe("0%");
    expect(fill?.style.width).toBe("74%");
    expect(fill?.style.overflow).toBe("hidden");
    expect(byTestId(tree, "coming-bar-grow")?.style.opacity).toBe(0);
  });

  it("the outline is a view border sliding with the hatch, not an SVG sized in percent", () => {
    const outline = byTestId(show(JAN), "coming-bar-outline");
    expect(outline?.style.borderWidth).toBe(1.5);
    expect(outline?.style.borderRadius).toBe(3);
  });

  it("the bar slides out from its anchor: rightwards, or leftwards for a negative month", () => {
    expect(barGrowStyle(0, 200, -1, false)).toEqual({
      opacity: 1,
      transform: [{ translateX: -200 }],
    });
    expect(barGrowStyle(0.5, 200, 1, false).transform).toEqual([
      { translateX: 100 },
    ]);
    expect(barGrowStyle(1, 200, -1, false).transform[0]?.translateX).toBe(0);
    expect(barGrowStyle(0, 0, -1, false).opacity).toBe(0);
    expect(barGrowStyle(1, 0, -1, true).opacity).toBe(1);
  });

  it("reduced motion: the bar shows at its value, nothing grows", () => {
    anim.reduced = true;
    const tree = show(JAN, vi.fn(), 2);
    expect(byTestId(tree, "coming-bar-fill")?.style.width).toBe("74%");
    expect(byTestId(tree, "coming-bar-grow")?.style.opacity).toBe(1);
    expect(byTestId(tree, "coming-bar-grow")?.style.transform).toEqual([
      { translateX: 0 },
    ]);
    anim.reduced = false;
  });

  it("rows grow stagger-list apart, capped at the eighth; the fill follows the geometry", () => {
    expect(barGrowDelay(0)).toBe(0);
    expect(barGrowDelay(3)).toBe(3 * motion.stagger.list);
    expect(barGrowDelay(11)).toBe(
      (motion.stagger.cap - 1) * motion.stagger.list,
    );
    const jan = barTarget(JAN.bar);
    expect(barFillStyle(jan.anchor, jan.extent)).toEqual({
      left: "0%",
      width: "74%",
    });
    const neg = barTarget({ start: 0, width: 0.25, zero: 0.25 });
    expect(neg).toEqual({ anchor: 0.25, extent: -0.25 });
    expect(barFillStyle(neg.anchor, neg.extent)).toEqual({
      left: "0%",
      width: "25%",
    });
    // A positive month beside a negative one starts at the zero line.
    expect(barTarget({ start: 0.25, width: 0.5, zero: 0.25 })).toEqual({
      anchor: 0.25,
      extent: 0.5,
    });
  });

  it("chips a milestone as a dashed pencil label with its icon, +n past three", () => {
    const tree = show({
      ...JAN,
      chips: [
        { text: "Prêt étudiant terminé", icon: "request_quote" },
        { text: "Voyage atteint 3 000 €", icon: "flight" },
      ],
      more: 2,
    });
    const chip = tree.parentOf(tree.text("Prêt étudiant terminé"));
    expect(chip.style.borderStyle).toBe("dashed");
    expect(chip.style.borderColor).toBe(theme.pocket.pencilLine);
    expect(chip.style.height).toBeUndefined();
    expect(chip.style.minHeight).toBe(24);
    expect(byTestId(tree, "icon-request_quote")).toBeDefined();
    expect(tree.text("+2")).toBeDefined();
  });

  it("a negative month: the sentence under the bar, no color", () => {
    const tree = show({
      ...JAN,
      margin: -12000,
      marginText: "−120 €",
      bar: { start: 0, width: 0.25, zero: 0.25 },
      notes: ["Le plan dépasse les revenus de 120 €."],
    });
    const note = tree.text("Le plan dépasse les revenus de 120 €.");
    expect(note.style.color).toBe(theme.colors.onSurfaceVariant);
    expect(tree.text("−120 €").style.color).toBe(theme.pocket.pencil);
  });

  it("at 200 % nothing is truncated: no line limits", () => {
    device.fontScale = 2;
    const tree = show(JAN);
    expect(
      tree.nodes.filter((n) => n.type === "Text" && n.props.numberOfLines),
    ).toEqual([]);
  });
});
