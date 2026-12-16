// The keypad's erase key is one TalkBack node: _Effacer_, with the custom
// action _Tout effacer_. The 7c walk found a second, nameless _Bouton_ on
// the same spot: the pressable inside it. It leaves the tree; the outer node
// keeps the label and both actions.
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const device = vi.hoisted(() => ({ reduced: false, travel: 0 }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => device.reduced,
}));
vi.mock("react-native-reanimated", async () => ({
  default: {
    View: (await import("@/test/native-host")).View,
    Text: (await import("@/test/native-host")).Text,
  },
  useSharedValue: () => ({ value: device.travel }),
  useAnimatedStyle: (read: () => unknown) => read(),
}));
vi.mock("../system/PressBase", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PressBase: (p: { testID?: string; children: React.ReactNode }) => (
      <View testID={p.testID} accessibilityRole="button">
        {p.children}
      </View>
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Keypad } = await import("./Keypad");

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

describe("The keypad's erase key", () => {
  const tree = render(
    <Keypad
      onKey={() => {}}
      onSave={() => {}}
      saveLabel="Suivant"
      bottomInset={0}
    />,
  );
  const outer = tree.nodes.find(
    (n) =>
      n.props.accessible === true && n.props.accessibilityLabel === "Effacer",
  );
  const inner = tree.nodes.find((n) => n.props.testID === "key-back");

  it("keeps a digit directly on the face so resting text rounds only once", () => {
    const digit = tree.nodes.find((n) => n.type === "Text" && n.text === "4");
    const parent = tree.nodes.find((n) => n.id === digit?.parent);
    expect(parent?.props.testID).toBe("key-4");
  });

  it("is one node, named, with Tout effacer", () => {
    if (!outer) throw new Error("no erase key");
    expect(hidden(tree, outer)).toBe(false);
    const actions = outer.props.accessibilityActions as { name: string }[];
    expect(actions.map((a) => a.name)).toEqual(["activate", "clear"]);
  });

  it("hides the pressable inside it", () => {
    if (!inner) throw new Error("no pressable");
    expect(hidden(tree, inner)).toBe(true);
  });
});

it("leans only the forward arrow during a press and leaves it still under reduced motion", () => {
  function glyph(reduced: boolean) {
    device.reduced = reduced;
    device.travel = 3;
    const tree = render(
      <Keypad
        onKey={() => {}}
        onSave={() => {}}
        saveIcon="arrow_forward"
        saveLabel="Suivant"
        bottomInset={0}
      />,
    );
    const save = tree.nodes.find((n) => n.props.testID === "key-save");
    return tree.nodes.find((n) => n.parent === save?.id)?.style.transform;
  }
  expect(glyph(false)).toContainEqual({ translateX: 4 });
  expect(glyph(true)).toContainEqual({ translateX: 0 });
});
