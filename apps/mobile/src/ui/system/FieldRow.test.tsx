// The form row of the locked editors (audit RC9, AS-09): the label in pencil
// on a third of the row, the value in `bodyLarge` regular ink, a chevron
// when it opens a choice, a hairline above; stacked from 130 %.
import { size } from "@pocket/tokens";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./Icon", async () => {
  const { View } = await import("@/test/native-host");
  return { Icon: (p: { name: string }) => <View testID={`icon-${p.name}`} /> };
});
vi.mock("./RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));

const { FieldRow } = await import("./FieldRow");
const { textStyle } = await import("../fonts");
const { themeFor } = await import("../theme-map");
const { pocket } = themeFor("light");

afterEach(() => {
  device.fontScale = 1;
});

describe("FieldRow", () => {
  it("draws the label on a third, the value regular, a chevron and a hairline", () => {
    const onPress = vi.fn();
    const tree = render(
      <FieldRow label="Ligne" value="Courses" onPress={onPress} />,
    );
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.style).toMatchObject({
      flexDirection: "row",
      minHeight: size.textField,
      borderTopColor: pocket.divider,
    });
    expect(row?.props.accessibilityLabel).toBe("Ligne, Courses");
    expect(tree.text("Ligne").style).toMatchObject({
      width: "33%",
      color: pocket.pencil,
    });
    const value = tree.text("Courses");
    expect(value.style.fontFamily).toBe(textStyle("bodyLarge").fontFamily);
    expect(value.style.fontSize).toBe(textStyle("bodyLarge").fontSize);
    expect(value.style.color).toBe(pocket.ink);
    expect(tree.nodes.some((n) => n.props.testID === "icon-expand_more")).toBe(
      true,
    );
    if (!row) throw new Error("no row");
    (row.props.onPress as () => void)();
    expect(onPress).toHaveBeenCalled();
  });

  it("stays empty until chosen: no placeholder", () => {
    const tree = render(<FieldRow label="Compte" onPress={() => {}} />);
    const texts = tree.nodes.filter((n) => n.type === "Text");
    expect(texts.map((n) => n.text)).toEqual(["Compte", ""]);
  });

  it("is a plain row without onPress: no chevron, not a button", () => {
    const tree = render(<FieldRow label="Date" value="12 déc." />);
    expect(tree.nodes.some((n) => n.type === "Pressable")).toBe(false);
    expect(tree.nodes.some((n) => n.props.testID === "icon-expand_more")).toBe(
      false,
    );
  });

  it("stacks the label over the value from 130 %, Android's float included", () => {
    device.fontScale = 1.2999999523;
    const tree = render(
      <FieldRow label="Ligne" value="Courses" onPress={() => {}} />,
    );
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.style.flexDirection).toBe("column");
    expect(tree.text("Ligne").style.width).toBe("100%");
  });

  it("keeps the picker cue when it stacks: the chevron ends the value's line", () => {
    device.fontScale = 2;
    const tree = render(
      <FieldRow label="Ligne" value="Courses" onPress={() => {}} />,
    );
    const chevron = tree.nodes.find(
      (n) => n.props.testID === "icon-expand_more",
    );
    if (!chevron) throw new Error("no chevron");
    const line = tree.commonParent(tree.text("Courses"), chevron);
    expect(line.style.flexDirection).toBe("row");
    expect(tree.text("Courses").style.flex).toBe(1);
  });
});
