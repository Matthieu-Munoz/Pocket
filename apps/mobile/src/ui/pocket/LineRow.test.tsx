// Home leads with the remaining amount or overage in the current month.
// Past months retain their original tag and hatch.
import {
  type Line,
  type LineProgress,
  lineProgressView,
  type MonthKey,
} from "@pocket/shared";
import { corner } from "@pocket/tokens";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part =
    (svg: string) =>
    ({ children, ...props }: { children?: ReactNode }) => (
      <View {...props} svg={svg}>
        {children}
      </View>
    );
  return {
    default: part("Svg"),
    Circle: part("Circle"),
    Defs: part("Defs"),
    Pattern: part("Pattern"),
    Rect: part("Rect"),
  };
});
// Quick-add's unplanned rows use ActivityAvatar, which loads Expo.
vi.mock("../activity/ActivityAvatar", () => ({ ActivityAvatar: () => null }));
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { LineRow } = await import("./BudgetRows");
const { themeFor } = await import("../theme-map");
const light = themeFor("light");

const NB = " ";
const sorties = { id: "l-sorties", name: "Sorties" } as unknown as Line;
const ctx = { kind: "current" as const, month: "2026-12" as MonthKey };
const progress = (spent: number, planned: number) =>
  ({
    lineId: sorties.id,
    planned,
    spent,
    carried: 0,
    over: Math.max(0, spent - planned),
    week: null,
  }) as unknown as LineProgress;

const row = (
  spent: number,
  planned: number,
  kind: "current" | "closed" = "current",
) =>
  render(
    <LineRow
      row={{
        line: sorties,
        group: null,
        month: ctx.month,
        view: lineProgressView(progress(spent, planned), sorties, {
          home: true,
          ...ctx,
          kind,
        }),
      }}
      onPress={() => {}}
      onMove={() => {}}
    />,
  );

describe("LineRow over its plan in a closed month (Sorties, 80 € of 60 €)", () => {
  const tree = row(8000, 6000, "closed");

  it("puts the tag before sur 60 €, on its line", () => {
    const tag = tree.text(`+20${NB}€`);
    const plan = tree.text(`sur 60${NB}€`);
    const line = tree.commonParent(tag, plan);
    const items = tree.nodes.filter((n) => n.parent === line.id);
    expect(items.indexOf(tree.itemIn(line, tag))).toBeLessThan(
      items.indexOf(tree.itemIn(line, plan)),
    );
  });

  it("draws the tag in ink weight 600 on surfaceContainerHigh, corner.small, 1dp × 6dp", () => {
    const tag = tree.text(`+20${NB}€`);
    expect(tag.style).toMatchObject({
      fontFamily: "PocketNum-SemiBold",
      color: light.pocket.over,
    });
    expect(tree.parentOf(tag).style).toMatchObject({
      backgroundColor: light.colors.surfaceContainerHigh,
      borderRadius: corner.small,
      paddingVertical: 1,
      paddingHorizontal: 6,
    });
  });

  it("leads the sentence with the swatch, in ink weight 600", () => {
    const sentence = tree.text(`20${NB}€ de plus que prévu`);
    expect(sentence.style).toMatchObject({
      fontFamily: "PocketText-SemiBold",
      color: light.pocket.over,
    });
    const line = tree.parentOf(sentence);
    const swatch = tree.nodes.find(
      (n) => n.parent === line.id && n.style.width === 12,
    );
    expect(swatch).toBeDefined();
  });

  it("keeps the spoken label as it was", () => {
    const pressable = tree.nodes.find((n) => n.type === "Pressable");
    expect(pressable?.props.accessibilityLabel).toBe(
      "Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu.",
    );
  });
});

describe("LineRow at or under its plan", () => {
  it("leads with what is left and keeps actual vs planned together under it", () => {
    const tree = row(2200, 3500);
    const left = tree.text(`13${NB}€ restants`);
    const spent = tree.text(`22,00${NB}€`);
    const plan = tree.text(`sur 35${NB}€`);
    expect(tree.nodes.indexOf(left)).toBeLessThan(tree.nodes.indexOf(spent));
    expect(Number(left.style.fontSize)).toBeGreaterThan(
      Number(spent.style.fontSize),
    );
    expect(tree.commonParent(spent, plan).style.flexDirection).toBe("row");
  });
  it("has no tag when spent exactly", () => {
    const tree = row(6000, 6000);
    expect(tree.nodes.some((n) => n.text.startsWith("+"))).toBe(false);
    expect(tree.text("Tout est dépensé").style).toMatchObject({
      color: light.pocket.ink,
    });
  });
});

describe("LineRow with a zero plan and spending", () => {
  it("leads with the overage and keeps the zero plan", () => {
    const tree = row(3800, 0);
    expect(tree.text(`38${NB}€ de dépassement`)).toBeDefined();
    expect(tree.text(`sur 0${NB}€`)).toBeDefined();
  });
});

// Large text (10-accessibility § Text size and zoom; gaps after round 2): at
// 200 % on 360dp, _Coiffeur_ beside _Rien dépensé sur 25 €_ broke as
// _Coiffeu/r_. From 130 % (`stacksAt`) the figures go under the name, which
// takes the row's width; under it, the row stays as it was.
describe("LineRow at large text (Coiffeur, nothing spent of 25 €)", () => {
  afterEach(() => {
    device.fontScale = 1;
  });
  const coiffeur = () => {
    const tree = row(0, 2500);
    const name = tree.text("Sorties");
    const words = tree.text("Rien dépensé");
    return { tree, name, words, top: tree.commonParent(name, words) };
  };

  it.each([1, Math.fround(1.15)])(
    "keeps the name and figures side by side at %s",
    (scale) => {
      device.fontScale = scale;
      const { top } = coiffeur();
      expect(top.style.flexDirection).toBe("row");
    },
  );

  it.each([Math.fround(1.3), 2])(
    "puts the figures under the name at %s",
    (scale) => {
      device.fontScale = scale;
      const { tree, name, words, top } = coiffeur();
      expect(top.style.flexDirection).toBe("column");
      // The name's column takes the row's width (no zero basis beside figures).
      expect(tree.itemIn(top, name).style.flex).toBeUndefined();
      // The figures start under the name, not at the far end.
      expect(tree.itemIn(top, words).style.alignItems).toBe("flex-start");
    },
  );
});
