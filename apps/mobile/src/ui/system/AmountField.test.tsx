// The amount field under TalkBack and on its baseline (ledger MP-P3). On the
// emulator, _Mettre de côté_'s amount was three stops: _Montant_, the input,
// then _€_. `importantForAccessibility="no"` alone leaves a Text focusable
// (TalkBack also walks the views that are not important): the label and
// the € leave the tree (`no-hide-descendants`, not accessible), and the
// input, named by the label, is the field's one stop. The € also sat below
// the amount's baseline: centred in the box beside an input whose own
// padding and font metrics differ. It now sits in the input's row, aligned
// on the input's baseline.
import { type ComponentProps, useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, type HostNode, render, type Tree } from "@/test/native-host";

/** Every input mounted, with the props it mounted with. */
const inputs = vi.hoisted(() => [] as Record<string, unknown>[]);
/** The input's props at its last render. */
const latest = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    TextInput: (props: Record<string, unknown>) => {
      const { ref: _, ...rest } = props;
      latest.props = rest;
      // biome-ignore lint/correctness/useExhaustiveDependencies: on mount
      useEffect(() => {
        inputs.push(rest);
      }, []);
      return <m.View {...rest} accessibilityRole="textinput" />;
    },
  })),
);
vi.mock("./Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
const felt = vi.hoisted(() => vi.fn());
vi.mock("./haptics", () => ({ haptic: felt }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountField } = await import("./AmountField");

/** In a form, which holds the cents the field gives. */
function Held({
  value: start,
  onChange,
  ...props
}: ComponentProps<typeof AmountField>) {
  const [value, setValue] = useState(start);
  return (
    <AmountField
      {...props}
      value={value}
      onChange={(cents, error) => {
        setValue(cents);
        onChange(cents, error);
      }}
    />
  );
}

/** An optional amount the form can change itself (`put`). */
let put = (_: number | null) => {};
const given = vi.fn();
function Form() {
  const [value, setValue] = useState<number | null>(6800);
  put = setValue;
  return (
    <AmountField
      label="Montant"
      optional
      value={value}
      onChange={(cents, error) => {
        given(cents, error);
        setValue(cents);
      }}
    />
  );
}

const draw = () =>
  render(
    <AmountField
      label="Montant"
      value={12_50}
      onChange={() => {}}
      supportingText="Ce mois-ci"
    />,
  );

function input(tree: Tree): HostNode {
  const found = tree.nodes.find(
    (n) => n.props.accessibilityRole === "textinput",
  );
  if (!found) throw new Error("no input");
  return found;
}

/** Hidden from TalkBack: the node or an ancestor drops its subtree. */
function hidden(tree: Tree, node: HostNode): boolean {
  let at: HostNode | undefined = node;
  while (at) {
    if (at.props.importantForAccessibility === "no-hide-descendants")
      return true;
    const parent: number | null = at.parent;
    at = tree.nodes.find((n) => n.id === parent);
  }
  return false;
}

describe("The amount field under TalkBack", () => {
  it("is one stop: the input, named by the label", () => {
    const tree = draw();
    expect(input(tree).props.accessibilityLabel).toBe("Montant");
    expect(hidden(tree, input(tree))).toBe(false);
  });

  it("hides the label and the € from TalkBack", () => {
    const tree = draw();
    for (const words of ["Montant", "€"]) {
      const node = tree.text(words);
      expect(hidden(tree, node)).toBe(true);
      expect(node.props.accessible).toBe(false);
    }
  });
});

describe("The amount field's placeholder", () => {
  const shown = (atRest: boolean, value: number | null) =>
    input(
      render(
        <AmountField
          label="Courses"
          value={value}
          onChange={() => {}}
          placeholder="sur 155 €"
          placeholderAtRest={atRest}
        />,
      ),
    ).props.placeholder;

  it("shows at rest where the field asks for it, while empty (S9)", () => {
    expect(shown(true, null)).toBe("sur 155 €");
    expect(shown(true, 12_50)).toBeUndefined();
    expect(shown(false, null)).toBeUndefined();
  });
});

describe("The amount field's €", () => {
  it("sits on the amount's baseline, in the input's row", () => {
    const tree = draw();
    const euro = tree.text("€");
    const row = tree.commonParent(euro, input(tree));
    expect(row.style.flexDirection).toBe("row");
    expect(row.style.alignItems).toBe("baseline");
    // The input takes the row's width; the € never shrinks.
    expect(tree.itemIn(row, input(tree)).style).toMatchObject({
      flexGrow: 1,
      flexShrink: 1,
    });
    expect(tree.itemIn(row, euro).style.flexShrink).toBe(0);
  });

  // MK-P7: on the emulator, a display size changed while the form was open
  // left the figure 5dp above the €: Android's text box keeps metrics in the
  // old density's pixels. A new input has the new ones.
  it("stays on it after a live change of display size: a new input, focus kept", async () => {
    inputs.length = 0;
    const field = (
      <AmountField label="Montant" value={12_50} onChange={() => {}} />
    );
    const root = await mount(field);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]?.autoFocus).toBe(false);
    const focus = inputs[0]?.onFocus as () => void;
    await live(focus);
    await root.rerender(
      <AmountField label="Montant" value={12_50} onChange={() => {}} />,
    );
    expect(inputs).toHaveLength(1);

    device.scale = 2.25;
    await root.rerender(
      <AmountField label="Montant" value={12_50} onChange={() => {}} />,
    );
    device.scale = 3;
    expect(inputs).toHaveLength(2);
    expect(inputs[1]).toMatchObject({ value: "12,50", autoFocus: true });
    await root.unmount();
  });
});

describe("clearing an optional amount", () => {
  it.each([true, false])(
    "distinguishes malformed text from blank with optional=%s",
    async (optional) => {
      inputs.length = 0;
      const onChange = vi.fn();
      const root = await mount(
        <Held
          label="Montant"
          value={1200}
          optional={optional}
          onChange={onChange}
        />,
      );
      try {
        const type = async (text: string) => {
          for (let i = text === "" ? 0 : 1; i <= text.length; i++)
            await live(() =>
              (latest.props.onChangeText as (next: string) => void)(
                text.slice(0, i),
              ),
            );
        };
        await type("1,2,3");
        expect(onChange).toHaveBeenLastCalledWith(null, expect.any(String));
        await type("12,345");
        expect(onChange).toHaveBeenLastCalledWith(
          null,
          "Deux chiffres après la virgule au maximum",
        );
        await type("");
        expect(onChange).toHaveBeenLastCalledWith(
          null,
          optional ? null : "Indique un montant",
        );
        await type("0");
        expect(onChange).toHaveBeenLastCalledWith(null, expect.any(String));
        await type("12,50");
        expect(onChange).toHaveBeenLastCalledWith(1250, null);
      } finally {
        await root.unmount();
      }
    },
  );
});

describe("the amount at rest (AS-25)", () => {
  it("groups the thousands at rest and gives the plain text to type in", async () => {
    inputs.length = 0;
    const root = await mount(
      <AmountField label="Montant" value={240000} onChange={() => {}} />,
    );
    try {
      expect(inputs[0]?.value).toBe("2 400");
      const focus = inputs[0]?.onFocus as () => void;
      await live(() => focus());
      expect(latest.props.value).toBe("2400");
    } finally {
      await root.unmount();
    }
  });
});

describe("the amount on focus", () => {
  it("is all selected, so typing replaces it", async () => {
    inputs.length = 0;
    const root = await mount(
      <AmountField label="Montant" value={240000} onChange={() => {}} />,
    );
    try {
      expect(latest.props.selectTextOnFocus).toBe(true);
      const focus = inputs[0]?.onFocus as () => void;
      await live(() => focus());
      // Android selects again on a later layout: off once focused, so the
      // first digit typed stays.
      expect(latest.props.selectTextOnFocus).toBe(false);
    } finally {
      await root.unmount();
    }
  });
});

describe("the amount's _Suivant_", () => {
  it("goes on to the next field, the keyboard kept", async () => {
    const onNext = vi.fn();
    const root = await mount(
      <AmountField
        label="Montant"
        value={12_50}
        onChange={() => {}}
        onNext={onNext}
      />,
    );
    try {
      expect(latest.props.returnKeyType).toBe("next");
      expect(latest.props.submitBehavior).toBe("submit");
      (latest.props.onSubmitEditing as (e: unknown) => void)({
        nativeEvent: { text: "12,50" },
      });
      expect(onNext).toHaveBeenCalledOnce();
    } finally {
      await root.unmount();
    }
  });

  it("gives its input to the form's ref", async () => {
    const ref = vi.fn();
    const root = await mount(
      <AmountField
        label="Montant"
        value={null}
        onChange={() => {}}
        ref={ref}
      />,
    );
    expect(ref).toHaveBeenCalled();
    await root.unmount();
  });
});

describe("a sum in the field (PL-41, AC-69)", () => {
  const type = (text: string) =>
    live(() => (latest.props.onChangeText as (t: string) => void)(text));
  const focus = () => live(() => (latest.props.onFocus as () => void)());
  const blur = () => live(() => (latest.props.onBlur as () => void)());

  it("shows as pasted, its total under it, then becomes it", async () => {
    const onChange = vi.fn();
    const root = await mount(
      <Held
        label="Montant"
        value={null}
        onChange={onChange}
        supportingText="Ce mois-ci"
      />,
    );
    await focus();
    await type("12+3,50");
    expect(onChange).toHaveBeenLastCalledWith(1550, null);
    expect(latest.props.value).toBe("12+3,50");
    expect(latest.props.accessibilityHint).toBe("15,50\u00a0€");
    // Incomplete again, it keeps the last total.
    for (const text of ["12+3,5", "12+3,", "12+3", "12+"]) await type(text);
    expect(latest.props.accessibilityHint).toBe("15\u00a0€");
    await type("12+3");
    await blur();
    expect(latest.props.value).toBe("15");
    expect(latest.props.accessibilityHint).toBe("Ce mois-ci");
    await root.unmount();
  });

  it("leaves the text alone where the form is saving", async () => {
    const field = (saving: boolean) => (
      <Held
        label="Montant"
        value={null}
        onChange={() => {}}
        disabled={saving}
      />
    );
    const root = await mount(field(false));
    await focus();
    await type("12+3,50");
    await root.rerender(field(true));
    await blur();
    expect(latest.props.value).toBe("12+3,50");
    await root.unmount();
  });

  it("refuses a paste that is no amount: said, felt, its text left, worth nothing", async () => {
    const onChange = vi.fn();
    const root = await mount(
      <Held label="Montant" value={6800} onChange={onChange} />,
    );
    await focus();
    await type("bonjour");
    // The amount there can't be saved until it is edited (KD3).
    expect(onChange.mock.calls).toEqual([[null, "Indique un montant"]]);
    expect(latest.props.value).toBe("68");
    await blur();
    expect(latest.props.accessibilityHint).toBe("Indique un montant");
    await focus();
    expect(latest.props.accessibilityHint).toBe("Indique un montant");
    expect(felt.mock.calls).toEqual([["reject"]]);
    await type("685");
    expect(latest.props.accessibilityHint).toBeUndefined();
    expect(onChange).toHaveBeenLastCalledWith(68500, null);
    // The same amount pasted over itself is an edit too.
    await type("bonjour");
    await type("685");
    expect(onChange).toHaveBeenLastCalledWith(68500, null);
    expect(latest.props.accessibilityHint).toBeUndefined();
    await root.unmount();
  });

  it("an amount from outside ends the refusal; so does ⌫ in an empty field", async () => {
    const root = await mount(<Form />);
    for (const cents of [4200, 4200]) {
      await focus();
      await type("bonjour");
      expect(latest.props.accessibilityHint).toBe("Indique un montant");
      await live(() => put(cents));
      expect(latest.props.value).toBe("42");
      expect(latest.props.accessibilityHint).toBeUndefined();
    }
    await type("");
    await type("bonjour");
    expect(given).toHaveBeenLastCalledWith(null, "Indique un montant");
    await live(() =>
      (latest.props.onKeyPress as (e: object) => void)({
        nativeEvent: { key: "Backspace" },
      }),
    );
    expect(given).toHaveBeenLastCalledWith(null, null);
    expect(latest.props.accessibilityHint).toBeUndefined();
    await root.unmount();
  });
});

// Setup's step 2 (onboarding design § Setup): the balance at the end of the
// account's row, which shows the name.
describe("an amount in its row", () => {
  const row = (value: number | null, errorText: string | null = null) => (
    <AmountField
      label="Compte courant"
      inRow
      blank
      placeholder="0"
      value={value}
      errorText={errorText}
      onChange={() => {}}
    />
  );

  it("has the prototype's box, no label drawn, its name still said", () => {
    const tree = render(row(1482_35));
    expect(tree.nodes.some((n) => n.text === "Compte courant")).toBe(false);
    expect(input(tree).props.accessibilityLabel).toBe("Compte courant");
    expect(input(tree).style).toMatchObject({
      fontSize: 18,
      fontFamily: "PocketNum-SemiBold",
      textAlign: "right",
    });
    const box = tree.nodes.find((n) => n.style.minHeight === 46);
    expect(box?.style.borderRadius).toBe(12);
    // 12 to the text, whatever the border's width.
    expect(
      (box?.style.paddingHorizontal as number) +
        (box?.style.borderWidth as number),
    ).toBe(12);
    expect(tree.nodes.some((n) => n.style.width === 130)).toBe(true);
    // "€", 4 after the figure.
    expect(tree.parentOf(tree.text("€")).style.gap).toBe(4);
  });

  it("empty, reads 0 at rest; an error is under it, its icon there only", () => {
    expect(input(render(row(null))).props.placeholder).toBe("0");
    const tree = render(row(null, "Indique un montant"));
    tree.text("Indique un montant");
    expect(
      tree.nodes.filter((n) => n.props.testID === "icon-error"),
    ).toHaveLength(1);
  });

  it("is wider with the font, so the figure is never cut", () => {
    device.fontScale = 1.5;
    try {
      expect(
        render(row(1482_35)).nodes.some((n) => n.style.width === 195),
      ).toBe(true);
    } finally {
      device.fontScale = 1;
    }
  });

  it("left empty it is an answer; not read, or a refused paste, an error", async () => {
    const onChange = vi.fn();
    const root = await mount(
      <Held
        label="Compte courant"
        inRow
        blank
        value={12_00}
        onChange={onChange}
      />,
    );
    const type = (text: string) =>
      live(() => (latest.props.onChangeText as (t: string) => void)(text));
    try {
      await type("");
      expect(onChange).toHaveBeenLastCalledWith(null, null);
      await type("Livret A 12 €");
      expect(onChange).toHaveBeenLastCalledWith(null, "Indique un montant");
      await type("1");
      await type("1,");
      await type("1,2");
      await type("1,2,");
      expect(onChange).toHaveBeenLastCalledWith(null, expect.any(String));
    } finally {
      await root.unmount();
    }
  });
});
