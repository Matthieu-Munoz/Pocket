// The `more_vert` menu (AP-17, AS-08): one card, a full-width divider before
// each later group and before the first destructive item, and checkable
// items whose whole row is the checkbox.
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./PocketHost", async () => ({
  PocketHost: (await import("@/test/native-host")).View,
}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    Box: View,
    DropdownMenuPopup: (p: object) => <View testID="popup" {...p} />,
    DropdownMenuGroup: (p: object) => <View testID="card" {...p} />,
    HorizontalDivider: (p: object) => <View testID="divider" {...p} />,
    Text,
    Checkbox: View,
    Icon: (p: object) => <View testID="menu-icon" {...p} />,
    DropdownMenuItem: Object.assign(Pressable, {
      Text: View,
      LeadingIcon: (p: object) => <View testID="leading" {...p} />,
      TrailingIcon: View,
      SupportingText: (p: object) => <View testID="reason" {...p} />,
    }),
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => null,
  verticalScroll: () => ({ fn: "verticalScroll" }),
  padding: () => null,
  toggleable: (checked: boolean, action: () => void, props: object) => ({
    checked,
    action,
    ...props,
  }),
}));

vi.mock("./Icon", () => ({
  useSymbolSource: (name: string, size: number) => ({ uri: name, size }),
}));

const { OverflowMenu, menuRows } = await import("./OverflowMenu");
const { themeFor } = await import("../theme-map");
const noop = () => {};

it("puts a divider before a later group and before the first danger item", () => {
  const kinds = (groups: Parameters<typeof menuRows>[0]) =>
    menuRows(groups).map((r) =>
      r.kind === "item"
        ? r.item.label
        : r.kind === "title"
          ? `#${r.title}`
          : "—",
    );
  expect(
    kinds([
      [{ label: "Modifier", onPress: noop }],
      { title: "Groupe", items: [{ label: "Sorties", onPress: noop }] },
      [
        { label: "Archiver", onPress: noop },
        { label: "Supprimer la ligne", onPress: noop, danger: true },
      ],
    ]),
  ).toEqual([
    "Modifier",
    "—",
    "#Groupe",
    "Sorties",
    "—",
    "Archiver",
    "—",
    "Supprimer la ligne",
  ]);
  // A danger item that already opens its group gets one divider, not two.
  expect(
    kinds([
      [{ label: "Refaire aujourd’hui", onPress: noop }],
      [{ label: "Supprimer", onPress: noop, danger: true }],
    ]),
  ).toEqual(["Refaire aujourd’hui", "—", "Supprimer"]);
  expect(
    kinds([[], [{ label: "Supprimer", onPress: noop, danger: true }]]),
  ).toEqual(["Supprimer"]);
});

it("draws one card, the danger item in error", () => {
  const tree = render(
    <OverflowMenu
      open
      onClose={noop}
      anchor={null}
      groups={[
        [{ label: "Archiver", onPress: noop }],
        [{ label: "Supprimer", onPress: noop, danger: true }],
      ]}
    />,
  );
  expect(tree.nodes.filter((n) => n.props.testID === "card")).toHaveLength(1);
  // Compose clips a menu taller than the screen, its last items with it.
  const popup = tree.nodes.find((n) => n.props.testID === "popup");
  expect(popup?.props.modifiers).toEqual([{ fn: "verticalScroll" }]);
  expect(tree.nodes.filter((n) => n.props.testID === "divider")).toHaveLength(
    1,
  );
  const [archive, remove] = tree.nodes.filter((n) => n.type === "Pressable");
  const { colors } = themeFor("light");
  expect(archive?.props.elementColors).toEqual({ textColor: colors.onSurface });
  expect(remove?.props.elementColors).toEqual({ textColor: colors.error });
});

it.each([true, false])(
  "exposes the native checkbox state (%s) and dismisses before the action",
  (checked) => {
    const onClose = vi.fn();
    const onPress = vi.fn();
    const tree = render(
      <OverflowMenu
        open
        onClose={onClose}
        anchor={null}
        groups={[
          [
            { label: "Visible à l’accueil", checked, onPress },
            { label: "Modifier", onPress },
          ],
        ]}
      />,
    );
    const buttons = tree.nodes.filter((n) => n.type === "Pressable");
    expect(buttons[0]?.props.modifiers).toMatchObject([
      { role: "checkbox", checked },
    ]);
    expect(buttons[1]?.props.modifiers).toBeUndefined();
    expect(tree.nodes.filter((n) => n.props.value === checked)).toHaveLength(1);
    const choose = buttons[0]?.props.onClick;
    if (typeof choose !== "function") throw Error("Missing menu action");
    choose();
    expect(onClose).toHaveBeenCalledBefore(onPress);
  },
);

it("keeps an item that can't be used now in its place, with why under it", () => {
  const onPress = vi.fn();
  const tree = render(
    <OverflowMenu
      open
      onClose={noop}
      anchor={null}
      groups={[
        [{ label: "Modifier", blocked: null, onPress }],
        [
          {
            label: "Supprimer",
            danger: true,
            blocked: "Vide la poche d’abord.",
            onPress,
          },
        ],
      ]}
    />,
  );
  const [edit, remove] = tree.nodes.filter((n) => n.type === "Pressable");
  expect(edit?.props.enabled).not.toBe(false);
  expect(edit?.props.onClick).toBeTypeOf("function");
  // Off for the system, so TalkBack says it too; and never its red.
  expect(remove?.props.enabled).toBe(false);
  expect(remove?.props.onClick).toBeUndefined();
  const { colors } = themeFor("light");
  expect(remove?.props.elementColors).not.toMatchObject({
    disabledTextColor: colors.error,
  });
  const reasons = tree.nodes.filter((n) => n.props.testID === "reason");
  expect(reasons).toHaveLength(1);
  expect(tree.parentOf(tree.text("Vide la poche d’abord.")).id).toBe(
    reasons[0]?.id,
  );
});

it("leads an item with its icon, in the menu's icon tone (FV-10)", () => {
  const tree = render(
    <OverflowMenu
      open
      onClose={noop}
      anchor={null}
      groups={[
        [
          { label: "Revenu", icon: "payments", onPress: noop },
          { label: "Modifier", onPress: noop },
        ],
      ]}
    />,
  );
  const leading = tree.nodes.filter((n) => n.props.testID === "leading");
  expect(leading).toHaveLength(1);
  const icon = tree.nodes.find((n) => n.props.testID === "menu-icon");
  expect(icon?.parent).toBe(leading[0]?.id);
  const { colors } = themeFor("light");
  expect(icon?.props).toMatchObject({
    source: { uri: "payments" },
    size: 24,
    tint: colors.onSurfaceVariant,
  });
});
