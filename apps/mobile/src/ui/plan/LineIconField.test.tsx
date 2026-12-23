// A line's own icon (D14.6, plan.md § Line editor): an _Icône_ row under
// _Plus d’options_ that says what the line shows (_Celle du groupe_ or the
// icon's name) and opens a sheet with _Celle du groupe_ first, then the
// curated grid; _Choisir_ keeps what is picked.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/FocusRing", () => ({
  FocusRing: () => null,
  useKeyboardFocus: () => ({ focused: false, focusProps: {} }),
}));
vi.mock("../system/Pressable", async () => ({
  Pressable: (await import("@/test/native-host")).Pressable,
}));
// The row is drawn as the editor's other choice rows (SelectField): the
// system FieldFrame, whose inline row sets the columns, with the chevron
// trailing; never FieldRow, whose label and chevron sit elsewhere.
vi.mock("../system/FieldRow", async () => {
  const { View } = await import("@/test/native-host");
  return {
    FieldRow: (p: Record<string, unknown>) => (
      <View testID={`field-row:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/FieldFrame", async () => {
  const { View } = await import("@/test/native-host");
  const { themeFor } = await import("../theme-map");
  const theme = themeFor("light");
  return {
    FieldFrame: (p: {
      label: string;
      trailing?: ReactNode;
      disabled?: boolean;
      children: (c: { text: string }) => ReactNode;
    }) => (
      <View
        testID={`field-frame:${p.label}`}
        disabled={p.disabled}
        trailing={p.trailing}
      >
        {p.children({ text: theme.colors.onSurface })}
      </View>
    ),
  };
});
vi.mock("../system/FormSheet", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    FormSheet: (p: {
      title: string;
      subtitle?: string;
      dirty: boolean;
      children: ReactNode;
      action: (close: () => void) => ReactNode;
    }) => (
      <View testID="sheet" dirty={p.dirty} subtitle={p.subtitle}>
        <Text>{p.title}</Text>
        <View testID="fields">{p.children}</View>
        <View testID="action">{p.action(() => {})}</View>
      </View>
    ),
    SheetButton: (p: { label: string; onPress: () => void }) => (
      <Pressable testID="sheet-button" onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});

const { LineIconField, LineIconSheet } = await import("./LineIconField");

const radios = (nodes: HostNode[]) =>
  nodes.filter((n) => n.props.accessibilityRole === "radio");
const selected = (nodes: HostNode[]) =>
  radios(nodes).filter(
    (n) => (n.props.accessibilityState as { selected: boolean }).selected,
  );

describe("LineIconField", () => {
  it("says _Celle du groupe_ while the line has no icon of its own", () => {
    const tree = render(
      <LineIconField value={null} groupIcon="cottage" onChange={() => {}} />,
    );
    expect(tree.nodes.some((n) => n.props.testID === "field-row:Icône")).toBe(
      false,
    );
    const frame = tree.nodes.find(
      (n) => n.props.testID === "field-frame:Icône",
    );
    expect(frame?.props.trailing).toBeTruthy();
    expect(tree.nodes.some((n) => n.text === "Celle du groupe")).toBe(true);
    const row = tree.nodes.find((n) => n.props.accessibilityLabel === "Icône");
    expect(row?.props.accessibilityRole).toBe("combobox");
    expect(row?.props.accessibilityValue).toEqual({ text: "Celle du groupe" });
    expect(row?.props.onPress).toBeTypeOf("function");
  });

  it("names the line's own icon", () => {
    const tree = render(
      <LineIconField value="bolt" groupIcon="cottage" onChange={() => {}} />,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityLabel === "Icône");
    expect(row?.props.accessibilityValue).toEqual({ text: "Énergie" });
  });

  it("is plain while the form is read only", () => {
    const tree = render(
      <LineIconField
        value={null}
        groupIcon="cottage"
        disabled
        onChange={() => {}}
      />,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityLabel === "Icône");
    expect(row?.props.disabled).toBe(true);
    const frame = tree.nodes.find(
      (n) => n.props.testID === "field-frame:Icône",
    );
    expect(frame?.props.disabled).toBe(true);
  });
});

describe("LineIconSheet", () => {
  it("offers _Celle du groupe_ first, with the group's icon, chosen for null", () => {
    const tree = render(
      <LineIconSheet
        name="Loyer"
        value={null}
        groupIcon="cottage"
        onChoose={() => {}}
        onClose={() => {}}
      />,
    );
    const first = radios(tree.nodes)[0];
    expect(first?.props.accessibilityLabel).toBe(
      "Celle du groupe, Maison, sélectionnée",
    );
    expect(selected(tree.nodes)).toEqual([first]);
    const sheet = tree.nodes.find((n) => n.props.testID === "sheet");
    expect(sheet?.props.subtitle).toBe("Loyer");
    expect(tree.nodes.some((n) => n.text === "Icône")).toBe(true);
  });

  it("marks the line's own icon, and _Choisir_ keeps it", () => {
    const onChoose = vi.fn();
    const tree = render(
      <LineIconSheet
        name="Loyer"
        value="bolt"
        groupIcon="cottage"
        onChoose={onChoose}
        onClose={() => {}}
      />,
    );
    expect(selected(tree.nodes).map((n) => n.props.accessibilityLabel)).toEqual(
      ["Énergie, sélectionnée"],
    );
    const button = tree.nodes.find((n) => n.props.testID === "sheet-button");
    if (!button) throw new Error("no sheet button");
    expect(tree.nodes.some((n) => n.text === "Choisir")).toBe(true);
    (button.props.onPress as () => void)();
    expect(onChoose).toHaveBeenCalledWith("bolt");
  });
});
