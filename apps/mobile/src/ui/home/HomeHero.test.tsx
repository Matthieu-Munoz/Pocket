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
    "dampingRatio",
    "stiffness",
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
