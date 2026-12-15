// The amount field under TalkBack and on its baseline (ledger MP-P3). On the
// emulator, _Mettre de côté_'s amount was three stops: _Montant_, the input,
// then _€_. `importantForAccessibility="no"` alone leaves a Text focusable
// (TalkBack also walks the views that are not important): the label and
// the € leave the tree (`no-hide-descendants`, not accessible), and the
// input, named by the label, is the field's one stop. The € also sat below
// the amount's baseline: centred in the box beside an input whose own
// padding and font metrics differ. It now sits in the input's row, aligned
// on the input's baseline.
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    TextInput: (props: Record<string, unknown>) => {
      const { ref: _, ...rest } = props;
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
});
