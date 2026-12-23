// The amount field under TalkBack and on its baseline (ledger MP-P3). On the
// emulator, _Mettre de côté_'s amount was three stops: _Montant_, the input,
// then _€_. `importantForAccessibility="no"` alone leaves a Text focusable
// (TalkBack also walks the views that are not important): the label and
// the € leave the tree (`no-hide-descendants`, not accessible), and the
// input, named by the label, is the field's one stop. The € also sat below
// the amount's baseline: centred in the box beside an input whose own
// padding and font metrics differ. It now sits in the input's row, aligned
// on the input's baseline.
import { useEffect } from "react";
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
vi.mock("./Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountField } = await import("./AmountField");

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
        <AmountField
          label="Montant"
          value={1200}
          optional={optional}
          onChange={onChange}
        />,
      );
      try {
        const type = inputs[0]?.onChangeText as (next: string) => void;
        await live(() => type("1,2,3"));
        expect(onChange).toHaveBeenLastCalledWith(null, expect.any(String));
        await live(() => type("12,345"));
        expect(onChange).toHaveBeenLastCalledWith(
          null,
          "Deux chiffres après la virgule au maximum",
        );
        await live(() => type(""));
        expect(onChange).toHaveBeenLastCalledWith(
          null,
          optional ? null : "Indique un montant",
        );
        await live(() => type("0"));
        expect(onChange).toHaveBeenLastCalledWith(null, expect.any(String));
        await live(() => type("12,50"));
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
