// The select field's menu under TalkBack (ledger MP-P3): the chosen option
// (a month on the override sheet, instalment and set-aside) is drawn on
// `secondaryContainer` with a check, and TalkBack says it is selected: each
// item carries Compose's `selectable` semantics with its state.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const items = vi.hoisted(() => ({ props: [] as Record<string, unknown>[] }));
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
    DropdownMenuPopup: Pass,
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
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SelectField } = await import("./SelectField");

describe("the select field's menu (MP-P3)", () => {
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
