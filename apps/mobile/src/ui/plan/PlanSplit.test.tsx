// Plan's pocket bar names every part once, at 100 % under the parts and at
// 200 % in a legend, never a word cut (RC29, AP-04, AP-11); inside the brand
// pocket the margin is the fixed yellow in both themes (AS-06).
import type { PlanSlice } from "@pocket/shared";
import { pocket } from "@pocket/tokens";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render, type Tree } from "@/test/native-host";

const look = vi.hoisted(() => ({ scheme: "light" as "light" | "dark" }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    Easing: { bezier: () => () => 0 },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    withTiming: (n: number) => n,
  };
});
vi.mock("../objects/SlantedLevel", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SlantedLevel: (p: { color: string }) => (
      <View testID="level" style={{ backgroundColor: p.color }} />
    ),
  };
});
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor(look.scheme) };
});

const { PlanSplit } = await import("./PlanSplit");

const LABELS = {
  bill: "À date fixe",
  spending: "Au fil du mois",
  savings: "Épargne",
  margin: "Marge",
} as const;
const AMOUNTS = { bill: 98000, spending: 82000, savings: 32917, margin: 46083 };
const TOTAL = 259000;
const SLICES: PlanSlice[] = (
  Object.keys(AMOUNTS) as (keyof typeof AMOUNTS)[]
).map((kind) => ({
  kind,
  amount: AMOUNTS[kind],
  ratio: AMOUNTS[kind] / TOTAL,
  label: LABELS[kind],
  spoken: `${LABELS[kind]}, spoken`,
}));

function split(month: "current" | "future" = "current") {
  return render(
    <PlanSplit
      slices={SLICES}
      marker={null}
      limit="tes revenus"
      month={month}
      animate={false}
      jump={() => {}}
    />,
  );
}

/** The words under the bar, caption lines joined back per part. */
function names(tree: Tree): string[] {
  const box = tree.nodes.find(
    (n) =>
      n.props.testID === "split-captions" || n.props.testID === "split-legend",
  );
  if (!box) return [];
  const words = tree.nodes.filter((n) => n.type === "Text" && n.text);
  const inside = (n: { parent: number | null }): boolean => {
    let p = n.parent;
    while (p !== null) {
      if (p === box.id) return true;
      p = tree.nodes.find((x) => x.id === p)?.parent ?? null;
    }
    return false;
  };
  const byParent = new Map<number | null, string[]>();
  for (const w of words.filter(inside))
    byParent.set(w.parent, [...(byParent.get(w.parent) ?? []), w.text]);
  return [...byParent.values()].map((lines) => lines.join(" "));
}

describe("PlanSplit", () => {
  afterEach(() => {
    device.fontScale = 1;
    look.scheme = "light";
  });

  it("at 100 % names every part once under the bar", () => {
    const tree = split();
    expect(tree.nodes.some((n) => n.props.testID === "split-captions")).toBe(
      true,
    );
    expect(names(tree).sort()).toEqual(Object.values(LABELS).sort());
  });

  it("at 200 % names every part once in the legend, one line each", () => {
    device.fontScale = 2;
    const tree = split();
    expect(tree.nodes.some((n) => n.props.testID === "split-legend")).toBe(
      true,
    );
    expect(names(tree)).toEqual(Object.values(LABELS));
  });

  it("keeps each caption line whole: one line, never shrunk", () => {
    for (const n of split().nodes.filter(
      (n) =>
        n.type === "Text" && Object.values(LABELS).join(" ").includes(n.text),
    ))
      expect(n.props.numberOfLines ?? 1).toBe(1);
  });

  it("draws the margin in the fixed yellow inside the pocket, in the dark too (AS-06)", () => {
    look.scheme = "dark";
    const levels = split().nodes.filter((n) => n.props.testID === "level");
    const margin = levels.at(-1)?.style as { backgroundColor: string };
    expect(margin.backgroundColor).toBe(pocket.dark.heroSwipe);
    expect(margin.backgroundColor).not.toBe(pocket.dark.highlight);
  });

  it("draws the parts in their segment roles, the future's cut outside", () => {
    const colours = (t: Tree) =>
      t.nodes
        .filter((n) => n.props.testID === "level")
        .map((n) => n.style.backgroundColor);
    expect(colours(split())).toEqual([
      pocket.light.planSegmentBill,
      pocket.light.planSegmentSpending,
      pocket.light.planSegmentSavings,
      pocket.light.heroSwipe,
    ]);
    expect(colours(split("future"))).toEqual([
      pocket.light.planSegmentBillFuture,
      pocket.light.planSegmentSpendingFuture,
      pocket.light.planSegmentSavingsFuture,
      pocket.light.highlight,
    ]);
  });
});
