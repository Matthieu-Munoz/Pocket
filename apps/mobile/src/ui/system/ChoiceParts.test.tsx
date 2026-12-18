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

const { ToneTile, ChoiceCard } = await import("./ChoiceParts");
const theme = themeFor("light");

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
    const style = card?.style ?? {};
    expect(style.borderColor).toBe(theme.colors.primary);
    expect(style.borderWidth).toBe(size.fieldBorderFocus);
    expect(style.borderRadius).toBe(corner.slip);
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
    const style = card?.style ?? {};
    expect(style.borderColor).toBe(theme.pocket.pencilLine);
    expect(style.borderWidth).toBe(size.fieldBorder);
  });
});
