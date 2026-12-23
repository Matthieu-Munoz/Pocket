// What a control of the kit says changing (06-motion § Other changes): it
// cross-fades, never on arrival, and TalkBack has the new words at once. One
// that never changes draws no animated layer for it.
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  layOut,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { flatten } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reanimated,
    default: {
      ...m.reanimated.default,
      createAnimatedComponent: () => () => null,
    },
    interpolateColor: (_: number, __: number[], to: string[]) => to[0],
    useAnimatedProps: () => ({}),
  })),
);
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../bars/MonthListSheet", () => ({ FormMonthSheet: () => null }));
vi.mock("./SelectMenu", () => ({ SelectMenu: () => null }));
vi.mock("./Chevron", () => ({ Chevron: () => null }));
vi.mock("./Icon", () => ({ Icon: () => null }));
const pressed = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
const control = (p: Record<string, unknown>) => {
  pressed.last = p;
  return p.children as React.ReactNode;
};
vi.mock("./Pressable", () => ({ Pressable: control }));
vi.mock("./RingPressable", () => ({ RingPressable: control }));

const { FadeOnChange } = await import("./CrossFade");
const { SelectField } = await import("./SelectField");
const { Checkbox } = await import("./Checkbox");

const layers = () => drawn.filter((d) => d.type === "Animated.View");
const hidden = () =>
  layers().filter(
    (d) => d.props.importantForAccessibility === "no-hide-descendants",
  );
const later = () => live(() => vi.advanceTimersByTime(1000));

beforeEach(() => {
  reset();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("FadeOnChange", () => {
  const word = (value: string) => (
    <FadeOnChange value={value}>
      <Text>{value}</Text>
    </FadeOnChange>
  );

  it("is a plain view until it changes", async () => {
    const root = await mount(word("Virement"));
    await root.rerender(word("Virement"));
    expect(layers()).toEqual([]);
    expect(moves).toEqual([]);
    await root.unmount();
  });

  it("then fades the old words, as wide as they were, under the new ones", async () => {
    const root = await mount(word("Virement"));
    const plain = drawn.findLast((d) => d.props.onLayout)?.props;
    await live(() =>
      (plain?.onLayout as ((e: unknown) => void) | undefined)?.({
        nativeEvent: { layout: { width: 90 } },
      }),
    );
    const before = shownTexts().length;
    await root.rerender(word("Carte"));
    expect(new Set(shownTexts().slice(before))).toEqual(
      new Set(["Virement", "Carte"]),
    );
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    expect(flatten(hidden().at(-1)?.props.style)).toMatchObject({
      position: "absolute",
      width: 90,
    });
    const both = shownTexts().length;
    await later();
    await root.rerender(word("Carte"));
    expect(shownTexts().slice(both)).not.toContain("Virement");
    // Changed once more, it fades the same way.
    await root.rerender(word("Virement"));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });
});

describe("SelectField", () => {
  const options = [
    { value: "a", label: "Compte courant" },
    { value: "b", label: "Livret A" },
  ];
  const field = (value: string | null) => (
    <SelectField
      label="Compte"
      value={value}
      options={options}
      onChange={() => {}}
    />
  );
  it("cross-fades the chosen value, said whole at once", async () => {
    const root = await mount(field("a"));
    // The frame's own layers only (its error icon, its halo).
    const still = layers().length;
    await root.rerender(field("a"));
    expect(layers()).toHaveLength(still * 2);
    played();
    await root.rerender(field("b"));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    expect(pressed.last.accessibilityValue).toEqual({ text: "Livret A" });
    await root.unmount();
  });
});

describe("Checkbox", () => {
  const box = (label: string, supportingText?: string) => (
    <Checkbox
      label={label}
      supportingText={supportingText}
      checked
      onChange={() => {}}
    />
  );

  it("with nothing that changes, only its box is animated", async () => {
    const root = await mount(box("Logement"));
    expect(layers()).toHaveLength(1);
    await root.unmount();
  });

  it("cross-fades a new label", async () => {
    const root = await mount(box("Logement"));
    played();
    await root.rerender(box("Maison"));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    expect(pressed.last.accessibilityLabel).toBe("Maison");
    await root.unmount();
  });

  it("opens its supporting text and lets it leave with its words", async () => {
    const root = await mount(box("Fichier"));
    await root.rerender(box("Fichier", "Enregistré sur Pixel"));
    expect(flatten(layers().at(-1)?.props.style)).toMatchObject({
      height: 0,
      opacity: 0,
    });
    expect(pressed.last.accessibilityHint).toBe("Enregistré sur Pixel");
    await layOut(20);
    const before = shownTexts().length;
    await root.rerender(box("Fichier"));
    expect(shownTexts().slice(before)).toContain("Enregistré sur Pixel");
    expect(hidden().length).toBeGreaterThan(0);
    expect(pressed.last.accessibilityHint).toBeUndefined();
    await root.unmount();
  });
});
