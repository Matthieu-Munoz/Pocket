// Two Pocket parts the cloture-point lock draws as cards, not as chips or
// rings: Point's _Ranger dans_ tiles (`check-in.chip.assign-a-line-to-an-
// unplanned-transaction`: a tile in the line's group colour, a tap files the
// purchase) and Clôture's pot choices (`close.radio.choose-what-happens-to-
// the-leftover`: a card that is a radio, the chosen one ringed in primary).
// Their press is the platform ripple in their own state-layer colour; their
// focus ring is Pocket's.
import { corner, motion, size, space } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { themeFor, withOpacity } from "../theme-map";

vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const haptic = vi.hoisted(() => vi.fn());
vi.mock("./haptics", () => ({ haptic }));

const { ToneTile, ChoiceCard } = await import("./ChoiceParts");
const theme = themeFor("light");
const part = (tree: ReturnType<typeof render>, id: string) => {
  const found = tree.nodes.find((n) => n.props.testID === id);
  if (!found) throw new Error(`no ${id}`);
  return found.style;
};

describe("ToneTile", () => {
  it("is a button in its tone, with a ripple of its own content colour", () => {
    const tone = theme.group("menthe");
    const onPress = vi.fn();
    const tree = render(
      <ToneTile tone={tone} label="Courses, 78 € restants" onPress={onPress}>
        {null}
      </ToneTile>,
    );
    const tile = tree.nodes.find(
      (n) => n.props.accessibilityLabel === "Courses, 78 € restants",
    );
    if (!tile) throw new Error("no tile");
    expect(tile.props.accessibilityRole).toBe("button");
    expect(tile.style.backgroundColor).toBe(tone.container);
    expect(tile.style.borderRadius).toBe(corner.medium);
    expect(tile.style.minHeight).toBeGreaterThanOrEqual(size.touchTarget);
    // Two lines at 2.0 keep off the tile's edges (seen on the emulator).
    expect(tile.style.paddingVertical).toBe(space[1]);
    expect(tile.props.android_ripple).toEqual({
      color: withOpacity(tone.onContainer, motion.stateLayer.pressed),
    });
    (tile.props.onPress as () => void)();
    expect(onPress).toHaveBeenCalledOnce();
  });
});

describe("ChoiceCard", () => {
  it("is a radio; the chosen one is ringed in primary", () => {
    const tree = render(
      <ChoiceCard
        selected
        label="Voyage, 1673,60 €"
        radius={corner.slip}
        onPress={() => {}}
        testID="close-pot"
      >
        {null}
      </ChoiceCard>,
    );
    const card = tree.nodes.find((n) => n.props.testID === "close-pot");
    if (!card) throw new Error("no card");
    expect(card.props.accessibilityRole).toBe("radio");
    expect(card.props.accessibilityState).toEqual({ checked: true });
    expect(card.style.borderWidth).toBe(size.fieldBorderFocus);
    expect(card.style.borderRadius).toBe(corner.slip);
    expect(part(tree, "choice-ring")).toMatchObject({
      opacity: 1,
      borderColor: theme.colors.primary,
      borderWidth: size.fieldBorderFocus,
      borderRadius: corner.slip,
    });
    expect(part(tree, "choice-border").opacity).toBe(0);
  });

  it("not chosen: its resting border, still a radio", () => {
    const tree = render(
      <ChoiceCard
        selected={false}
        label="En décembre"
        radius={corner.medium}
        border={theme.pocket.pencilLine}
        onPress={() => {}}
        testID="close-next-month"
      >
        {null}
      </ChoiceCard>,
    );
    const card = tree.nodes.find((n) => n.props.testID === "close-next-month");
    if (!card) throw new Error("no card");
    expect(card.props.accessibilityState).toEqual({ checked: false });
    expect(card.style.borderWidth).toBe(size.fieldBorder);
    expect(part(tree, "choice-border")).toMatchObject({
      opacity: 1,
      borderColor: theme.pocket.pencilLine,
      borderWidth: size.fieldBorder,
    });
    expect(part(tree, "choice-ring").opacity).toBe(0);
  });

  it("ticks when it is chosen, not when it already was (AF24)", () => {
    for (const selected of [false, true]) {
      haptic.mockClear();
      const onPress = vi.fn();
      const tree = render(
        <ChoiceCard
          selected={selected}
          label="Voyage"
          radius={8}
          onPress={onPress}
        >
          {null}
        </ChoiceCard>,
      );
      const card = tree.nodes.find(
        (n) => n.props.accessibilityRole === "radio",
      );
      if (!card) throw new Error("no card");
      (card.props.onPress as () => void)();
      expect(onPress).toHaveBeenCalledOnce();
      expect(haptic.mock.calls).toEqual(selected ? [] : [["segmentTick"]]);
    }
  });
});
