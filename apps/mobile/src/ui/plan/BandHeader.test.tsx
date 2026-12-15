// A band whose only group has its name stands alone (audit question 8,
// decided 15 December): the band row takes the group header's chevron
// (collapse) and its ⋮, so _Revenus 2 580 €_ reads once. Without them it
// stays the plain heading it was (P2).
import type { Cents } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { render, View } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({ cents }: { cents: number }) => <Text>{String(cents)}</Text>,
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { BandHeader } = await import("./BandHeader");

const subtotal = 32917 as Cents;

describe("BandHeader", () => {
  it("alone: one heading stop that toggles, its expanded state its own, the ⋮ after it", () => {
    const onToggle = vi.fn();
    const tree = render(
      <BandHeader
        kind="savings"
        subtotal={subtotal}
        expanded={false}
        onToggle={onToggle}
        spoken="Épargne, 3 lignes, 329 euros 17 prévus."
        trailing={<View testID="menu" />}
      />,
    );
    const stop = tree.nodes.find((n) => n.type === "Pressable");
    if (!stop) throw new Error("no toggle");
    expect(stop.props.accessibilityRole).toBe("header");
    expect(stop?.props.accessibilityLabel).toBe(
      "Épargne, 3 lignes, 329 euros 17 prévus.",
    );
    expect(stop?.props.accessibilityState).toEqual({ expanded: false });
    (stop.props.onPress as () => void)();
    expect(onToggle).toHaveBeenCalledOnce();
    expect(tree.nodes.some((n) => n.props.testID === "icon-expand_more")).toBe(
      true,
    );
    const menu = tree.nodes.find((n) => n.props.testID === "menu");
    expect(tree.nodes.indexOf(menu as never)).toBeGreaterThan(
      tree.nodes.indexOf(stop as never),
    );
  });

  it("with groups under it: a plain heading, no chevron", () => {
    const tree = render(<BandHeader kind="bill" subtotal={subtotal} />);
    expect(tree.nodes.some((n) => n.type === "Pressable")).toBe(false);
    expect(tree.nodes.some((n) => n.props.testID === "icon-expand_more")).toBe(
      false,
    );
    const stop = tree.nodes.find((n) => n.props.accessible === true);
    expect(stop?.props.accessibilityRole).toBe("header");
  });
});
