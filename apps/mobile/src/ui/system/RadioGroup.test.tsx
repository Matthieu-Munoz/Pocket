// The radio group's card variant (pocket-components § Leftover choice,
// Behavior): the chosen card's content (the pot select) expands inside the
// card on `spring.standard.spatial.default`, the cards below moving with it;
// reduced motion: at once.
import { motion } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render, Text } from "@/test/native-host";
import { springFor } from "../motion";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const anim = vi.hoisted(() => ({
  reduced: false,
  calls: [] as [string, unknown][],
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  const chain: Record<string, (v?: unknown) => unknown> = {};
  for (const name of ["springify", "damping", "stiffness", "mass"])
    chain[name] = (v?: unknown) => {
      anim.calls.push([name, v]);
      return chain;
    };
  return {
    default: { View },
    LinearTransition: chain,
    ReduceMotion: { Never: "never" },
    interpolateColor: () => "#000",
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => anim.reduced,
}));
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { RadioGroup } = await import("./RadioGroup");

const show = () =>
  render(
    <RadioGroup
      legend="Que faire des 126,40 € ?"
      variant="card"
      value="pot"
      onChange={() => {}}
      options={[
        {
          value: "pot",
          label: "Mettre dans une poche",
          content: <Text testID="pot-select">Voyage</Text>,
        },
        { value: "keep", label: "Garder" },
      ]}
    />,
  );

const cards = (tree: ReturnType<typeof show>) =>
  tree.nodes.filter((n) => n.props.testID === "radio-card");

describe("RadioGroup card variant", () => {
  it("the content expands inside the card on spring.standard.spatial.default, the cards below following", () => {
    anim.reduced = false;
    anim.calls = [];
    const tree = show();
    const both = cards(tree);
    expect(both).toHaveLength(2);
    for (const card of both) expect(card.props.layout).toBeDefined();
    expect(anim.calls).toContainEqual([
      "stiffness",
      motion.standard.spatialDefault.stiffness,
    ]);
    expect(anim.calls).toContainEqual([
      "damping",
      springFor(motion.standard.spatialDefault).damping,
    ]);
    expect(anim.calls).toContainEqual(["mass", 1]);
  });

  it("reduced motion: the content shows at once", () => {
    anim.reduced = true;
    const tree = show();
    expect(cards(tree)).toHaveLength(2);
    for (const card of cards(tree)) expect(card.props.layout).toBeUndefined();
    expect(tree.nodes.some((n) => n.props.testID === "pot-select")).toBe(true);
    anim.reduced = false;
  });
});
