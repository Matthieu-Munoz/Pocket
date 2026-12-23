// The select field's menu under TalkBack (ledger MP-P3): the chosen option
// (a month on the override sheet, instalment and set-aside) is drawn on
// `secondaryContainer` with a check, and TalkBack says it is selected: each
// item carries Compose's `selectable` semantics with its state.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const items = vi.hoisted(() => ({
  props: [] as Record<string, unknown>[],
  popupModifiers: [] as unknown[],
}));
vi.mock("../bars/MonthListSheet", () => ({ FormMonthSheet: () => null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    Keyboard: { dismiss() {} },
  })),
);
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
vi.mock("@expo/ui/jetpack-compose", () => {
  const Nothing = () => null;
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    Box: Pass,
    Icon: Nothing,
    Text: Nothing,
    DropdownMenuGroup: Pass,
    DropdownMenuPopup: ({
      children,
      modifiers,
    }: {
      children: ReactNode;
      modifiers: unknown[];
    }) => {
      items.popupModifiers = modifiers;
      return <>{children}</>;
    },
    SelectableDropdownMenuItem: Object.assign(
      (p: Record<string, unknown>) => {
        items.props.push(p);
        return null;
      },
      { Text: Nothing, TrailingContent: Nothing },
    ),
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => ({ fn: "fillMaxSize" }),
  fillMaxWidth: () => ({ fn: "fillMaxWidth" }),
  width: () => ({ fn: "width" }),
  verticalScroll: () => ({ fn: "verticalScroll" }),
  selectable: (selected: boolean) => ({ fn: "selectable", selected }),
}));
vi.mock("./PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("./Icon", () => ({ Icon: () => null, useSymbolSource: () => null }));
const felt = vi.hoisted(() => [] as string[]);
vi.mock("./haptics", () => ({ haptic: (kind: string) => felt.push(kind) }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SelectField } = await import("./SelectField");

describe("the select field's menu (MP-P3)", () => {
  it("lets a long day list scroll through the 31st without choosing on scroll", () => {
    items.props = [];
    items.popupModifiers = [];
    const change = vi.fn();
    render(
      <SelectField
        label="Prélevé le"
        value="5"
        options={Array.from({ length: 31 }, (_, i) => ({
          value: String(i + 1),
          label: `le ${i + 1}`,
        }))}
        onChange={change}
      />,
    );
    expect(items.popupModifiers).toContainEqual({ fn: "verticalScroll" });
    expect(change).not.toHaveBeenCalled();
    expect(items.props).toHaveLength(31);
    (items.props[30].onClick as () => void)();
    expect(change.mock.calls).toEqual([["31"]]);
    expect(felt).toEqual(["segmentTick"]);
    // The one chosen already: the menu closes, nothing is told (AF36).
    (items.props[4].onClick as () => void)();
    expect(change).toHaveBeenCalledTimes(1);
    expect(felt).toHaveLength(1);
  });

  it("marks the chosen month selected for TalkBack, the others not", () => {
    items.props = [];
    render(
      <SelectField
        label="Mois"
        value="2027-01"
        options={[
          { value: "2026-12", label: "Décembre" },
          { value: "2027-01", label: "Janvier 2027" },
        ]}
        onChange={() => {}}
      />,
    );
    const semantics = items.props.map((p) =>
      (p.modifiers as { fn: string; selected?: boolean }[] | undefined)?.find(
        (m) => m.fn === "selectable",
      ),
    );
    expect(semantics).toEqual([
      { fn: "selectable", selected: false },
      { fn: "selectable", selected: true },
    ]);
  });
});
