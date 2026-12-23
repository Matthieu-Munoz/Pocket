// The editors' text row value (audit RC9, AS-09; the locks' `.pick` input):
// `bodyLarge` ink with no box, a pencil placeholder, an action line while
// focused, several lines for _Note_.
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type HostNode, render } from "@/test/native-host";

const latest = vi.hoisted(() => ({
  props: {} as Record<string, unknown>,
  line: null as string | null,
}));
vi.mock("./FocusLine", () => ({
  FocusLine: (p: { color: string | null; height: number }) => {
    latest.line = p.color && `${p.height} ${p.color}`;
    return null;
  },
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    TextInput: (props: Record<string, unknown>) => {
      const { ref: _, ...rest } = props;
      latest.props = rest;
      return <m.View {...rest} accessibilityRole="textinput" />;
    },
  })),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { InlineTextField } = await import("./InlineTextField");
const { textStyle } = await import("../fonts");
const { themeFor } = await import("../theme-map");
const { pocket } = themeFor("light");

const input = (nodes: HostNode[]) => {
  const found = nodes.find((n) => n.props.accessibilityRole === "textinput");
  if (!found) throw new Error("no input");
  return found;
};

describe("InlineTextField", () => {
  it("is bodyLarge ink with no box, named by its label, a pencil placeholder", () => {
    const field = input(
      render(
        <InlineTextField
          label="Nom"
          value=""
          onChangeText={() => {}}
          placeholder="facultatif"
          maxLength={28}
        />,
      ).nodes,
    );
    expect(field.props.accessibilityLabel).toBe("Nom");
    expect(field.props.placeholder).toBe("facultatif");
    expect(field.props.placeholderTextColor).toBe(pocket.pencil);
    expect(field.props.maxLength).toBe(28);
    expect(field.style).toMatchObject({
      fontFamily: textStyle("bodyLarge").fontFamily,
      fontSize: textStyle("bodyLarge").fontSize,
      color: pocket.ink,
      minHeight: size.touchTarget,
      borderColor: "transparent",
    });
    expect(field.style.backgroundColor).toBeUndefined();
    expect(field.props.multiline).toBe(false);
  });

  it("sets what is typed at 500, as a chosen value (FX-06), on the row's centre", () => {
    const field = input(
      render(
        <InlineTextField label="Nom" value="Resto" onChangeText={() => {}} />,
      ).nodes,
    );
    expect(field.style.fontFamily).toBe("PocketText-Medium");
    // The focus line's 2dp is over the text too (FX-05).
    expect(field.style.borderTopWidth).toBe(field.style.borderBottomWidth);
  });

  it("draws the action line while focused and types through", async () => {
    const typed: string[] = [];
    const root = await mount(
      <InlineTextField
        label="Note"
        value="Pour Léa"
        multiline
        onChangeText={(t) => typed.push(t)}
      />,
    );
    expect(latest.props.multiline).toBe(true);
    await live(() => (latest.props.onFocus as () => void)());
    expect(latest.line).toBe(`2 ${pocket.action}`);
    await live(() =>
      (latest.props.onChangeText as (t: string) => void)("Pour Léa et Tom"),
    );
    expect(typed).toEqual(["Pour Léa et Tom"]);
    await live(() => (latest.props.onBlur as () => void)());
    expect(latest.line).toBeNull();
    await root.unmount();
  });

  it("can't be typed in while disabled", () => {
    const field = input(
      render(
        <InlineTextField
          label="Nom"
          value=""
          onChangeText={() => {}}
          disabled
        />,
      ).nodes,
    );
    expect(field.props.editable).toBe(false);
  });
});
