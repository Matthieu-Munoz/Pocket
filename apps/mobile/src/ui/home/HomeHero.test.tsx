// The hero's summary figures at large font sizes (10-accessibility § Text
// size and zoom: no clipped text, no truncated amount). The two columns sit
// centered side by side; when they don't fit the card's width (200 % on a
// 360dp screen) _cette semaine_ wraps under _par jour_, each still centered,
// instead of the centered pair overflowing both edges of the card.
import type { HeroView, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain: Record<string, () => unknown> = {};
  for (const name of [
    "springify",
    "damping",
    "stiffness",
    "mass",
    "reduceMotion",
    "duration",
  ])
    chain[name] = () => chain;
  return {
    default: { View, Text },
    FadeIn: chain,
    LinearTransition: chain,
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_: number, value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
});
// The SVG parts as host views carrying their props, named by `svg`.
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
    Defs: part("Defs"),
    Pattern: part("Pattern"),
    Rect: part("Rect"),
  };
});
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("../splash/target", () => ({ useSplashTarget: () => {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/PocketShape", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketShape: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HomeHero } = await import("./HomeHero");
const { themeFor, withOpacity } = await import("../theme-map");

const hero = {
  label: "Reste à dépenser",
  amount: 78565,
  text: "785,65 €",
  look: "swipe",
  summary: {
    perDay: "30,21 €",
    week: "120,86 €",
    spoken: "30 euros 21 par jour, 120 euros 86 cette semaine.",
  },
  sentence: null,
  status: null,
  lateChange: null,
  button: null,
  shortfall: 0,
  spoken: "Reste à dépenser, 785 euros 65.",
  hint: "Voir le détail",
} as HeroView;

describe.each([1, 2])(
  "the hero's summary figures at font scale %s",
  (fontScale) => {
    beforeEach(() => {
      device.fontScale = fontScale;
    });

    it("wraps the second column under the first when both don't fit", () => {
      const tree = render(
        <HomeHero
          hero={hero}
          month={"2026-12" as MonthKey}
          writeKey="k"
          onDetails={() => {}}
          onMove={() => {}}
          splashTarget={false}
        />,
      );
      const perDay = tree.text("30,21 €");
      const week = tree.text("120,86 €");
      const row = tree.commonParent(perDay, week);
      expect(row.style).toMatchObject({
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
      });
      // A column never grows past the card: its figure stays inside it.
      for (const figure of [perDay, week])
        expect(tree.itemIn(row, figure).style).toMatchObject({
          maxWidth: "100%",
        });
    });
  },
);

// The hero past zero (round 2, item 7, option a): the yellow swipe gives way
// to a hatched swipe of the same shape (`pocket.onBrand` stripes at 38 %,
// 2.5dp every 7dp, a 2dp outline at 55 %), the figure on it in
// `pocket.onBrand`, and the sentence in `pocket.onBrand` weight 600.
describe("the hero, negative", () => {
  const light = themeFor("light");
  const negative = {
    ...hero,
    amount: -4800,
    text: "−48,00 €",
    look: "over",
    summary: null,
    sentence: "48 € de plus que le plan ce mois-ci.",
    button: "move",
    shortfall: 4800,
  } as HeroView;
  const draw = (view: HeroView) =>
    render(
      <HomeHero
        hero={view}
        month={"2026-12" as MonthKey}
        writeKey="k"
        onDetails={() => {}}
        onMove={() => {}}
        splashTarget={false}
      />,
    );

  it("draws the hatched swipe: onBrand stripes at 38 %, 2.5dp every 7dp, a 2dp outline at 55 %", () => {
    const tree = draw(negative);
    const pattern = tree.nodes.find((n) => n.props.svg === "Pattern");
    expect(pattern?.props).toMatchObject({ width: 7, height: 7 });
    const stripe = tree.nodes.find(
      (n) => n.props.svg === "Rect" && n.parent === pattern?.id,
    );
    expect(stripe?.props).toMatchObject({
      width: 2.5,
      fill: light.pocket.onBrand,
      fillOpacity: 0.38,
    });
    // No ground: the blue shows between the stripes.
    expect(
      tree.nodes.filter(
        (n) => n.props.svg === "Rect" && n.parent === pattern?.id,
      ),
    ).toHaveLength(1);
    const svg = tree.nodes.find((n) => n.props.svg === "Svg");
    if (!svg) throw new Error("no hatch");
    expect(tree.parentOf(svg).style).toMatchObject({
      borderWidth: 2,
      borderColor: withOpacity(light.pocket.onBrand, 0.55),
      transform: [{ rotate: "-2deg" }],
      overflow: "hidden",
    });
  });

  it("says the sentence in onBrand, weight 600", () => {
    const tree = draw(negative);
    expect(
      tree.text("48 € de plus que le plan ce mois-ci.").style,
    ).toMatchObject({
      color: light.pocket.onBrand,
      fontFamily: "PocketText-SemiBold",
    });
  });

  it("a past month not closed, negative, gets the same swipe", () => {
    const tree = draw({
      ...negative,
      sentence: "48 € de plus que le plan en novembre.",
      button: null,
    });
    expect(tree.nodes.some((n) => n.props.svg === "Pattern")).toBe(true);
  });

  it("zero keeps its sentence in brandPencil and draws no hatch", () => {
    const tree = draw({
      ...hero,
      amount: 0,
      text: "0,00 €",
      look: "ink",
      sentence: "Plus rien à dépenser jusqu’au 4 janvier.",
    } as HeroView);
    expect(tree.nodes.some((n) => n.props.svg === "Pattern")).toBe(false);
    expect(
      tree.text("Plus rien à dépenser jusqu’au 4 janvier.").style,
    ).toMatchObject({
      color: light.pocket.brandPencil,
      fontFamily: "PocketText-Regular",
    });
  });
});
