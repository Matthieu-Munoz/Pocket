// The radio group's card variant (pocket-components § Leftover choice,
// Behavior): the chosen card's content (the pot select) expands inside the
// card on `spring.standard.spatial.default`, the cards below moving with it;
// reduced motion: at once. And `focusOnMount` (plan.md § Line editor: _Changer_
// expands the group "focused on the selected option"): TalkBack's focus lands
// on the chosen option once it is on screen, once.
import { EXPENSE_TIMINGS } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { device, render, Text } from "@/test/native-host";
import { springFor } from "../motion";

const a11y = vi.hoisted(() => ({ focused: [] as unknown[] }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    AccessibilityInfo: {
      ...m.reactNative.AccessibilityInfo,
      sendAccessibilityEvent: (node: unknown, event: string) => {
        if (event === "focus") a11y.focused.push(node);
      },
    },
  })),
);
vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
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

describe("RadioGroup focusOnMount", () => {
  const options = [
    { value: "income", label: "Revenu" },
    { value: "bill", label: "Dépense à date fixe" },
    { value: "spending", label: "Dépense au fil du mois" },
  ];
  type Node = { props: Record<string, unknown> };
  const radios = (tree: ReturnType<typeof render>) =>
    tree.nodes.filter((n) => n.props.accessibilityRole === "radio");
  const attach = (node: Node | undefined, host: unknown) =>
    (node?.props.ref as ((h: unknown) => void) | undefined)?.(host);

  it("gives TalkBack's focus to the chosen option once it is attached, once", () => {
    a11y.focused = [];
    const tree = render(
      <RadioGroup
        legend="Genre"
        focusOnMount
        value="bill"
        onChange={() => {}}
        options={options}
      />,
    );
    const [revenu, charge] = radios(tree);
    expect(revenu?.props.ref).toBeUndefined();
    const host = { name: "Dépense à date fixe" };
    attach(charge, host);
    expect(a11y.focused).toEqual([host]);
    // A later attach (the choice moving to another option) doesn't pull focus.
    attach(charge, null);
    attach(charge, { name: "again" });
    expect(a11y.focused).toEqual([host]);
  });

  it("nothing chosen: the first option takes it", () => {
    a11y.focused = [];
    const tree = render(
      <RadioGroup
        legend="Genre"
        focusOnMount
        value={null}
        onChange={() => {}}
        options={options}
      />,
    );
    const host = { name: "Revenu" };
    attach(radios(tree)[0], host);
    expect(a11y.focused).toEqual([host]);
  });

  it("without it, no option moves focus", () => {
    a11y.focused = [];
    const tree = render(
      <RadioGroup
        legend="Genre"
        value="bill"
        onChange={() => {}}
        options={options}
      />,
    );
    for (const radio of radios(tree)) attach(radio, {});
    expect(a11y.focused).toEqual([]);
  });
});

// The trailing figure (_1 250 € disponibles_) keeps 03-typography's wider
// thousands separator (ledger MP-P3): its U+202F in a letter-spaced span,
// as MoneyText does.
describe("RadioGroup's trailing figure", () => {
  it("widens its U+202F", () => {
    const tree = render(
      <RadioGroup
        legend="Poche"
        value="a"
        onChange={() => {}}
        options={[
          { value: "a", label: "Voyage", trailing: "1 250 € disponibles" },
        ]}
      />,
    );
    const separator = tree.nodes.find(
      (n) => n.type === "Text" && n.text === " ",
    );
    expect(separator?.style.letterSpacing).toBeGreaterThan(0);
  });
});

describe("RadioGroup's spoken description", () => {
  it("a card's hint speaks its description's figures in words when given (MF-2)", () => {
    const tree = render(
      <RadioGroup
        legend="Que faire des 126 euros 40 ?"
        variant="card"
        value={null}
        onChange={() => {}}
        options={[
          {
            value: "keep",
            label: "Garder pour décembre",
            description: "126,40 € de plus à dépenser en décembre.",
            descriptionSpoken: "126 euros 40 de plus à dépenser en décembre.",
          },
        ]}
      />,
    );
    const radio = tree.nodes.find((n) => n.props.accessibilityRole === "radio");
    expect(radio?.props.accessibilityHint).toBe(
      "126 euros 40 de plus à dépenser en décembre.",
    );
  });
});

// The line editor's _Quand ?_ in setup's quick line sheet: a bare `flex: 1`
// there kept the helper on one line, cut at the screen's edge.
describe("RadioGroup's long description", () => {
  it("wraps: its text shrinks from no minimum width", () => {
    const tree = render(
      <RadioGroup
        legend="Quand ?"
        value="fixed"
        onChange={() => {}}
        options={EXPENSE_TIMINGS}
      />,
    );
    const radio = tree.nodes.find((n) => n.props.accessibilityRole === "radio");
    const text = tree.nodes.find((n) => n.style.flexBasis === 0);
    expect(radio?.props.accessibilityHint).toBe(
      EXPENSE_TIMINGS[0]?.description,
    );
    expect(text?.style).toMatchObject({
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
    });
  });
});

// _Prendre sur une autre ligne_ at 200 %: the figure beside the name left it
// 80dp, which cut _Cadeaux_ in two (owner round 3, item 2).
describe.each([1, Math.fround(1.3), 2])("a trailing figure at %s", (scale) => {
  it("goes under the name from 130 %, beside it below", () => {
    device.fontScale = scale;
    const tree = render(
      <RadioGroup
        legend="Dépenses courantes"
        options={[
          { value: "a", label: "Cadeaux", trailing: "105 disponibles" },
        ]}
        value="a"
        onChange={() => {}}
      />,
    );
    device.fontScale = 1;
    const row = tree.nodes.find((n) => n.type === "Pressable");
    const holder = tree.commonParent(
      tree.text("Cadeaux"),
      tree.text("105 disponibles"),
    );
    if (Math.round(scale * 100) >= 130) expect(holder.id).not.toBe(row?.id);
    else expect(holder.id).toBe(row?.id);
  });
});
