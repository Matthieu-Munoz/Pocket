// The month list's amounts: the thousands gap widened on screen (AS-01b),
// as every amount in the app is (03-typography § Money).
import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return { ...reactNative, ScrollView: reactNative.View };
});
vi.mock("../system/InfoSheet", () => ({
  InfoSheet: ({ children }: { children: (close: unknown) => ReactNode }) =>
    children((then: () => void) => then()),
}));
const felt = vi.hoisted(() => [] as string[]);
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => felt.push(kind),
}));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/RingPressable", async () => {
  const { View } = await import("@/test/native-host");
  return { RingPressable: (p: Record<string, unknown>) => <View {...p} /> };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { MonthListSheet } = await import("./MonthListSheet");

const mk = (m: string) => m as MonthKey;
const rules: MonthStartRule[] = [{ fromMonth: mk("2026-07"), startDay: 5 }];
const bounds = {
  first: mk("2026-10"),
  current: mk("2026-12"),
  last: mk("2026-12"),
};

it.each([
  ["spent", { activityTotals: new Map([[bounds.current, 154137]]) }],
  ["margin", { marginFor: () => 154137 }],
])("widens the thousands gap of a month's %s", (_what, amounts) => {
  const tree = render(
    <MonthListSheet
      bounds={bounds}
      selected={bounds.current}
      today={"2026-12-10" as IsoDate}
      rules={rules}
      closed={new Set()}
      onChoose={() => {}}
      onClose={() => {}}
      {...amounts}
    />,
  );
  expect(tree.nodes.some((n) => n.text.includes("541,37"))).toBe(true);
  expect(tree.nodes.some((n) => /\d \d/.test(n.text))).toBe(false);
  const gap = tree.nodes.find((n) => n.type === "Text" && n.text === " ");
  expect(Number(gap?.style.letterSpacing)).toBeGreaterThan(0);
});

it("ticks as another month is chosen, never for the one shown (AF23)", () => {
  const chosen: string[] = [];
  const tree = render(
    <MonthListSheet
      bounds={bounds}
      selected={bounds.current}
      today={"2026-12-10" as IsoDate}
      rules={rules}
      closed={new Set()}
      onChoose={(month) => chosen.push(month)}
      onClose={() => {}}
    />,
  );
  // Newest first: the month shown, then the one before it.
  const [now, before] = tree.nodes.filter((n) => n.props.onPress);
  if (!now || !before) throw new Error("no months");
  (now.props.onPress as () => void)();
  expect([felt, chosen]).toEqual([[], []]);
  (before.props.onPress as () => void)();
  expect([felt, chosen]).toEqual([["segmentTick"], ["2026-11"]]);
});
