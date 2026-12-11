// The result strip in each state (pocket-components § Result strip; patterns
// § Computed results; 03-typography § Pencil and ink).
import { formatMoney, NBSP } from "@pocket/shared";
import { type } from "@pocket/tokens";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Tree } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain: Record<string, () => unknown> = {};
  for (const name of [
    "springify",
    "damping",
    "stiffness",
    "mass",
    "reduceMotion",
  ])
    chain[name] = () => chain;
  return {
    default: { View, Text },
    FadeIn: chain,
    ReduceMotion: { Never: "never" },
  };
});

const { ResultStrip } = await import("./ResultStrip");
const { NNBSP } = await import("./separator");
const theme = themeFor("light");

const liveRegion = (tree: Tree): HostNode => {
  const found = tree.nodes.filter(
    (n) => n.props.accessibilityLiveRegion === "polite",
  );
  expect(found).toHaveLength(1);
  return found[0] as HostNode;
};
const money = (tree: Tree): HostNode => {
  const found = tree.nodes.find((n) => n.props.accessibilityLabel && n.text);
  if (!found) throw new Error("no figure");
  return found;
};
/** Every Text under `node`, outermost first. */
const textsIn = (tree: Tree, node: HostNode): HostNode[] =>
  tree.nodes.filter((n) => {
    let at: HostNode | undefined = n;
    while (at) {
      if (at.parent === node.id) return n.type === "Text";
      const parent: number | null = at.parent;
      at = tree.nodes.find((x) => x.id === parent);
    }
    return false;
  });

describe("ResultStrip", () => {
  it("puts the label at the start and the planned figure at the end, in pencil amount.title", () => {
    const tree = render(
      <ResultStrip label="À mettre de côté" amount={2917} kind="planned" />,
    );
    const label = tree.text("À mettre de côté");
    expect(label.style).toMatchObject({
      fontFamily: "PocketText-Regular",
      fontSize: type.bodyMedium.fontSize,
      color: theme.colors.onSurfaceVariant,
    });
    const figure = money(tree);
    expect(figure.text).toBe(`29,17${NBSP}€`);
    expect(figure.style).toMatchObject({
      fontFamily: "PocketNum-PencilLarge",
      fontSize: type.amount.title.fontSize,
      color: theme.pocket.pencil,
    });
    const row = tree.commonParent(label, figure);
    expect(row.style.flexDirection).toBe("row");
    expect(tree.itemIn(row, figure).style.marginStart).toBe("auto");
  });

  it("writes a suffix after the figure, at the end with it, in upright pencil words (set-aside)", () => {
    const tree = render(
      <ResultStrip
        label="À mettre de côté"
        amount={2917}
        suffix="par mois"
        kind="planned"
      />,
    );
    const label = tree.text("À mettre de côté");
    const figure = money(tree);
    const suffix = tree.text("par mois");
    expect(suffix.style).toMatchObject({
      fontFamily: "PocketText-Regular",
      fontSize: type.bodyMedium.fontSize,
      color: theme.pocket.pencil,
    });
    expect(figure.id).toBeLessThan(suffix.id);
    // Figure and suffix are one end slot, on a shared baseline.
    const end = tree.commonParent(figure, suffix);
    expect(end.style).toMatchObject({
      flexDirection: "row",
      alignItems: "baseline",
    });
    const row = tree.commonParent(label, figure);
    expect(row.style.flexDirection).toBe("row");
    expect(tree.itemIn(row, figure).style.marginStart).toBe("auto");
    expect(liveRegion(tree).props.accessibilityLabel).toBe(
      "À mettre de côté : 29 euros 17 par mois prévus",
    );
  });

  it("puts a label above a sentence figure, never a minus (setup step 5 below zero)", () => {
    const amount = formatMoney(31100);
    const tree = render(
      <ResultStrip
        label="Marge prévue en décembre"
        sentence={`${amount} de plus que les revenus prévus`}
        kind="planned"
      />,
    );
    const label = tree.text("Marge prévue en décembre");
    expect(label.style).toMatchObject({
      fontSize: type.bodyMedium.fontSize,
      color: theme.colors.onSurfaceVariant,
    });
    const outer = tree.nodes.find(
      (n) => n.type === "Text" && n.text.includes("de plus que"),
    ) as HostNode;
    expect(outer.text).toBe(" de plus que les revenus prévus");
    expect(outer.style.color).toBe(theme.pocket.pencil);
    const [figure] = textsIn(tree, outer);
    expect(figure?.text).toBe(amount);
    expect(label.id).toBeLessThan(outer.id);
    expect(tree.commonParent(label, outer).style.flexDirection).not.toBe("row");
    expect(liveRegion(tree).props.accessibilityLabel).toBe(
      "Marge prévue en décembre : 311 euros prévus de plus que les revenus prévus",
    );
  });

  it("draws a real figure in ink", () => {
    const tree = render(
      <ResultStrip label="Reste à dépenser" amount={78565} kind="real" />,
    );
    expect(money(tree).style).toMatchObject({
      fontFamily: "PocketNum-SemiBold",
      color: theme.pocket.ink,
    });
    expect(money(tree).text).toBe(`785,65${NBSP}€`);
  });

  it("is the one large strip at display size: the label above its figure", () => {
    const tree = render(
      <ResultStrip
        label="Reste à dépenser aujourd’hui"
        amount={178565}
        kind="real"
        size="display"
      />,
    );
    const label = tree.text("Reste à dépenser aujourd’hui");
    const figure = money(tree);
    expect(figure.style).toMatchObject({
      fontFamily: "PocketNum-SemiBold",
      fontSize: type.amount.display.fontSize,
    });
    expect(tree.commonParent(label, figure).style.flexDirection).not.toBe(
      "row",
    );
    expect(label.id).toBeLessThan(figure.id);
    // The thousands separator is widened in the figure, as in MoneyText.
    expect(tree.nodes.some((n) => n.text === NNBSP)).toBe(true);
  });

  it("shows the label alone while the result can't be computed", () => {
    const tree = render(
      <ResultStrip label="À mettre de côté" kind="planned" />,
    );
    expect(tree.text("À mettre de côté")).toBeTruthy();
    expect(tree.nodes.some((n) => n.props.accessibilityLabel && n.text)).toBe(
      false,
    );
    expect(liveRegion(tree).props.accessibilityLabel).toBe("À mettre de côté");
  });

  it("draws nothing, and no live region, with neither a label nor a result (the instalment before its fields are filled)", () => {
    const tree = render(<ResultStrip kind="planned" />);
    expect(tree.nodes).toEqual([]);
    expect(
      render(<ResultStrip sentence={undefined} kind="planned" />).nodes,
    ).toEqual([]);
  });

  it("writes a planned sentence in pencil, upright, with its amounts in the slanted pencil figures", () => {
    const amount = formatMoney(30000);
    const sentence = `4 paiements de ${amount}, de novembre 2026 à février 2027`;
    const tree = render(<ResultStrip sentence={sentence} kind="planned" />);
    const outer = tree.nodes.find(
      (n) => n.type === "Text" && n.text.startsWith("4 paiements"),
    ) as HostNode;
    expect(outer.text).toBe("4 paiements de , de novembre 2026 à février 2027");
    expect(outer.style).toMatchObject({
      fontFamily: "PocketText-Regular",
      fontSize: type.bodyMedium.fontSize,
      color: theme.pocket.pencil,
    });
    const [figure] = textsIn(tree, outer);
    expect(figure?.text).toBe(amount);
    expect(figure?.style.fontFamily).toBe("PocketNum-Pencil");
  });

  it("writes a real sentence with no money as plain ink bodyMedium (Réglages' start day)", () => {
    const sentence = "Janvier ira du 5 janvier au 31 janvier.";
    const tree = render(<ResultStrip sentence={sentence} kind="real" />);
    const text = tree.text(sentence);
    expect(text.style).toMatchObject({
      fontFamily: "PocketText-Regular",
      fontSize: type.bodyMedium.fontSize,
      color: theme.colors.onSurface,
    });
    expect(textsIn(tree, text)).toHaveLength(0);
  });

  it("speaks through one polite live region over the strip, the drawn parts hidden from TalkBack", () => {
    const tree = render(
      <ResultStrip label="À mettre de côté" amount={2917} kind="planned" />,
    );
    const live = liveRegion(tree);
    expect(live.props).toMatchObject({
      accessible: true,
      accessibilityLabel: "À mettre de côté : 29 euros 17 prévus",
    });
    expect(live.style).toMatchObject({ position: "absolute", top: 0 });
    // The drawn strip is the live region's sibling, so a keystroke's redraw
    // isn't announced: only the settled label is.
    const hidden = tree.nodes.find(
      (n) => n.props.importantForAccessibility === "no-hide-descendants",
    ) as HostNode;
    expect(hidden.parent).toBe(live.parent);
    const figure = money(tree);
    expect(textsIn(tree, hidden)).toContain(figure);
    expect(textsIn(tree, live)).toHaveLength(0);
  });
});

describe("ResultStrip at 200 % (10-accessibility § Text size and zoom)", () => {
  afterEach(() => {
    device.fontScale = 1;
  });

  it("puts the figure and its suffix under the label, at the start, free to wrap", () => {
    device.fontScale = 2;
    const tree = render(
      <ResultStrip
        label="À mettre de côté"
        amount={123456}
        suffix="par mois"
        kind="planned"
      />,
    );
    const label = tree.text("À mettre de côté");
    const figure = money(tree);
    const suffix = tree.text("par mois");
    const strip = tree.commonParent(label, figure);
    expect(strip.style.flexDirection).toBe("column");
    expect(strip.style.alignItems).toBe("flex-start");
    const end = tree.commonParent(figure, suffix);
    // The suffix goes under the figure rather than past the screen's edge.
    expect(end.style.flexWrap).toBe("wrap");
    expect(end.style.marginStart).toBeUndefined();
    expect(end.style.flexShrink).not.toBe(0);
  });

  it("keeps label and figure on one row below 130 %", () => {
    device.fontScale = Math.fround(1.15);
    const tree = render(
      <ResultStrip label="À mettre de côté" amount={2917} kind="planned" />,
    );
    const row = tree.commonParent(tree.text("À mettre de côté"), money(tree));
    expect(row.style.flexDirection).toBe("row");
  });
});
