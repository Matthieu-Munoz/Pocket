// The month heading's sync icon (system-components § The quiet header,
// everywhere): beside the name while Accueil's range is hidden, its words
// still in the heading's spoken name.
import type { MonthSwitcherText } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    PanResponder: { create: () => ({ panHandlers: {} }) },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: (p: Record<string, unknown>) => <View icon={p.name} {...p} />,
  };
});
vi.mock("../system/Pressable", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Pressable: (p: Record<string, unknown>) => <View {...p} testID="heading" />,
  };
});
vi.mock("../system/FocusRing", () => ({
  FocusRing: () => null,
  useKeyboardFocus: () => ({ focused: false, focusProps: {} }),
}));
vi.mock("./Glyph", () => ({ Glyph: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { MonthHeading } = await import("./MonthHeading");
const { colors } = themeFor("light");

const SPOKEN =
  "Décembre, du 5 décembre au 4 janvier, en cours, 2 non envoyées. Choisir un mois.";
const text = {
  title: "Décembre",
  range: "5 déc. → 4 janv.",
  spoken: SPOKEN,
} as unknown as MonthSwitcherText;

const draw = (error: boolean) => {
  const sync = {
    icon: error ? "sync_problem" : "cloud_off",
    text: error ? "2 non envoyées" : "hors ligne",
    error,
    opensSheet: error,
  } as const;
  const tree = render(
    <MonthHeading
      text={text}
      mark="none"
      nameRole="headlineSmall"
      showRange={false}
      sync={sync}
      syncIcon={sync}
      onSync={() => {}}
      onPress={() => {}}
      onStep={() => {}}
    />,
  );
  return {
    tree,
    icons: tree.nodes.filter((n) => n.props.icon),
    heading: tree.nodes.find((n) => n.props.testID === "heading"),
  };
};

describe("the sync icon beside the month's name", () => {
  it("is there without the range, on the name's row", () => {
    const { tree, icons, heading } = draw(false);
    expect(icons).toHaveLength(1);
    expect(icons[0]?.props).toMatchObject({
      icon: "cloud_off",
      color: colors.onSurfaceVariant,
      size: size.iconInline,
    });
    const row = tree.commonParent(tree.text("Décembre"), icons[0] as never);
    expect(row.style.flexDirection).toBe("row");
    expect(() => tree.text("hors ligne")).toThrow();
    expect(heading?.props.accessibilityLabel).toBe(SPOKEN);
  });

  it("takes the error colour after a failure, and TalkBack keeps its action", () => {
    const { icons, heading } = draw(true);
    expect(icons[0]?.props.color).toBe(colors.error);
    expect(heading?.props.accessibilityActions).toContainEqual({
      name: "sync",
      label: "Pas encore envoyées",
    });
  });
});
