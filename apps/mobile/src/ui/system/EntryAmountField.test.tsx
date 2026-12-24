// The editors' amount (audit RC9, AS-09; the Activité and Plan locks'
// `.amtl`): a large figure typed on the system keyboard, grouped at rest,
// as typed while it has the focus (the old field grouped live and stripped
// the spaces back, so a backspace on a grouping space did nothing), its €
// beside it and out of TalkBack, a 3 dp action line while focused.
import { type } from "@pocket/tokens";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  device,
  flatten,
  type HostNode,
  render,
  type Tree,
} from "@/test/native-host";

const latest = vi.hoisted(() => ({
  props: {} as Record<string, unknown>,
  /** The figure's row (its focus line). */
  row: {} as Record<string, unknown>,
  line: {} as Record<string, unknown>,
}));

vi.mock("./FocusLine", async () => {
  const { View } = await import("@/test/native-host");
  return {
    FocusLine: (p: {
      color: string | null;
      height: number;
      bottom: number;
    }) => {
      latest.line = {
        style: { ...p, backgroundColor: p.color ?? "transparent" },
      };
      return <View />;
    },
  };
});
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    View: (props: Record<string, unknown>) => {
      if (props.testID === "entry-amount") latest.row = props;
      return <m.View {...props} />;
    },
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

const { EntryAmountField } = await import("./EntryAmountField");
const { themeFor } = await import("../theme-map");
const { pocket } = themeFor("light");

afterEach(() => {
  device.fontScale = 1;
});

function input(tree: Tree): HostNode {
  const found = tree.nodes.find(
    (n) => n.props.accessibilityRole === "textinput",
  );
  if (!found) throw new Error("no input");
  return found;
}

function Typed({
  start,
  onText,
}: {
  start: string;
  onText?: (t: string) => void;
}) {
  const [text, setText] = useState(start);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    onText?.(text);
  }, [text, onText]);
  return (
    <EntryAmountField
      label="Montant"
      text={text}
      onChangeText={(next) => {
        setRefused(null);
        setText(next);
      }}
      refused={refused}
      onRefused={setRefused}
    />
  );
}

describe("EntryAmountField", () => {
  it("groups the thousands at rest, in the lock's figure, its € hidden from TalkBack", () => {
    const tree = render(
      <EntryAmountField
        label="Montant"
        text="2400"
        onChangeText={() => {}}
        onRefused={() => {}}
      />,
    );
    const field = input(tree);
    expect(field.props.value).toBe("2 400");
    expect(field.props.accessibilityLabel).toBe("Montant");
    expect(field.props.keyboardType).toBe("decimal-pad");
    expect(field.style).toMatchObject({
      fontSize: type.amount.pocketFigure.fontSize,
      color: pocket.ink,
    });
    const euro = tree.text("€");
    expect(euro.props.accessible).toBe(false);
    expect(euro.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(euro.style.fontSize).toBe(type.amount.path.fontSize);
  });

  it("is the text as typed while focused, so the middle of the number edits", async () => {
    let seen = "";
    const root = await mount(<Typed start="2400" onText={(t) => (seen = t)} />);
    await live(() => (latest.props.onFocus as () => void)());
    expect(latest.props.value).toBe("2400");
    // A backspace after the 2: what is left is a real edit.
    await live(() => (latest.props.onChangeText as (t: string) => void)("400"));
    expect(seen).toBe("400");
    await live(() => (latest.props.onChangeText as (t: string) => void)("4.5"));
    expect(seen).toBe("4,5");
    await live(() => (latest.props.onBlur as () => void)());
    expect(latest.props.value).toBe("4,5");
    await root.unmount();
  });

  it("draws the action line while focused, none at rest", async () => {
    const root = await mount(<Typed start="12" />);
    // The row keeps its height: the line fades over its own border.
    const line = () => flatten(latest.line.style);
    expect(line().backgroundColor).toBe("transparent");
    await live(() => (latest.props.onFocus as () => void)());
    expect(line()).toMatchObject({
      backgroundColor: pocket.action,
      height: 3,
      bottom: -3,
    });
    expect(flatten(latest.row.style).borderBottomWidth).toBe(3);
    await root.unmount();
  });

  it("shrinks for long values and at large text", () => {
    const size = (text: string) =>
      input(
        render(
          <EntryAmountField
            label="Montant"
            text={text}
            onChangeText={() => {}}
            onRefused={() => {}}
          />,
        ),
      ).style.fontSize;
    // _12 345_ at rest counts as typed: five characters keep the lock's 52.
    expect(size("12345")).toBe(type.amount.pocketFigure.fontSize);
    expect(size("123456")).toBe(type.amount.balanceNarrow.fontSize);
    expect(size("1234567,8")).toBe(type.amount.path.fontSize);
    device.fontScale = 2;
    expect(size("12")).toBe(type.amount.balanceNarrow.fontSize);
  });

  it("shows a pencil-line 0 while empty", () => {
    const field = input(
      render(
        <EntryAmountField
          label="Montant"
          text=""
          onChangeText={() => {}}
          onRefused={() => {}}
        />,
      ),
    );
    expect(field.props.placeholder).toBe("0");
    expect(field.props.placeholderTextColor).toBe(pocket.pencilLine);
  });
});

describe("a sum in the editors' amount (LG-06)", () => {
  const type = (text: string) =>
    live(() => (latest.props.onChangeText as (t: string) => void)(text));
  const focus = () => live(() => (latest.props.onFocus as () => void)());
  const blur = () => live(() => (latest.props.onBlur as () => void)());

  it("shows as pasted, its total under it, then becomes it", async () => {
    const seen = vi.fn();
    const root = await mount(<Typed start="68" onText={seen} />);
    await focus();
    await type("12+3,50");
    expect(latest.props.value).toBe("12+3,50");
    expect(latest.props.accessibilityHint).toBe("15,50\u00a0€");
    await blur();
    expect(seen).toHaveBeenLastCalledWith("15,50");
    expect(latest.props.accessibilityHint).toBeUndefined();
    await root.unmount();
  });

  it("reads a point as the comma, and grouped thousands whole", async () => {
    const root = await mount(<Typed start="" />);
    await focus();
    const shown: unknown[] = [];
    let text = "";
    for (const key of "1.234,56") {
      await type(text + key);
      text = latest.props.value as string;
      shown.push(text);
    }
    expect(shown.slice(0, 4)).toEqual(["1", "1,", "1,2", "1,23"]);
    expect(shown.at(-1)).toBe("1234,56");
    await root.unmount();
  });

  it("refuses a paste that is no amount: said, its text left, a sum too", async () => {
    const seen = vi.fn();
    const root = await mount(<Typed start="68" onText={seen} />);
    await focus();
    await type("bonjour");
    expect(seen.mock.calls).toEqual([["68"]]);
    expect(latest.props.value).toBe("68");
    expect(latest.props.accessibilityHint).toBe("Indique un montant");
    await type("685");
    expect(latest.props.accessibilityHint).toBeUndefined();
    // Left, a sum under a refusal isn't edited: it stays, and why with it.
    await type("12+3");
    await type("12+3 et bonjour");
    await blur();
    expect(seen).toHaveBeenLastCalledWith("12+3");
    expect(latest.props.accessibilityHint).toBe("Indique un montant");
    await root.unmount();
  });
});
