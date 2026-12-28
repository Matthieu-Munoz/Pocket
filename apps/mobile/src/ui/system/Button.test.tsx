// A button's label at large font sizes (10-accessibility § Text size and
// zoom): a label too long for its line wraps between words, each line
// centered in the button, as a one-line label is (pocket-controls § Buttons).
// The hero card's _Prendre sur une autre ligne_ at 200 % wrapped with its
// lines at the start, off the centered sentence above it.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import type { ButtonProps } from "./Button";

const spinner = vi.hoisted(() => vi.fn(() => null));
vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return { ...m.reactNative, ActivityIndicator: spinner };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("./PressBase", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PressBase: ({
      children,
      ...props
    }: { children: ReactNode } & Record<string, unknown>) => (
      <View {...props} testID="press-base">
        {children}
      </View>
    ),
  };
});
vi.mock("./Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Button } = await import("./Button");
const { StyleSheet } = (await import("@/test/native-host")).reactNative;
const { colors } = await import("@pocket/tokens");
const { textFamily, textStyle } = await import("../fonts");
const { separatorSpacing } = await import("../pocket/separator");

describe("Button's label", () => {
  it("centers its lines and may shrink to wrap rather than overflow", () => {
    const tree = render(
      <Button
        variant="text"
        tone="onBrand"
        label="Prendre sur une autre ligne"
        onPress={() => {}}
      />,
    );
    expect(tree.text("Prendre sur une autre ligne").style).toMatchObject({
      textAlign: "center",
      flexShrink: 1,
    });
  });
});

describe("A first-run screen's button (`foot`)", () => {
  const drawn = (props: Partial<ButtonProps>) => {
    const tree = render(
      <Button
        foot
        variant="primary"
        label="Continuer"
        onPress={() => {}}
        {...props}
      />,
    );
    const base = tree.nodes.find((n) => n.props.testID === "press-base");
    const face = StyleSheet.flatten(base?.props.objectStyle);
    const label = StyleSheet.flatten(tree.text("Continuer").style);
    return { face, label };
  };
  it("is 48 high, 24 at its sides, 12 for a text button, its label 16/550", () => {
    expect(drawn({})).toMatchObject({
      face: { minHeight: 48, paddingHorizontal: 24 },
      label: { fontSize: 16, fontFamily: textFamily(550) },
    });
    expect(drawn({ variant: "text" })).toMatchObject({
      face: { minHeight: 48, paddingHorizontal: 12 },
      label: { fontSize: 16 },
    });
  });
  it("in a sheet (`object`), the same size with the label at 15/550", () => {
    expect(drawn({ object: true })).toMatchObject({
      face: { minHeight: 48, paddingHorizontal: 24 },
      label: { fontSize: 15, fontFamily: textFamily(550) },
    });
  });
});

// A text button under a column of text (AM18 on web, `flush="start"`): its
// label starts on the text's edge, its pill's padding out in the margin.
describe("A flush text button", () => {
  it("takes its padding back at the start, and only when asked", async () => {
    const { space } = await import("@pocket/tokens");
    const base = (flush?: "start" | "end") =>
      render(
        <Button
          variant="text"
          label="Comptes archivés"
          flush={flush}
          onPress={() => {}}
        />,
      ).nodes.find((n) => n.props.testID === "press-base")?.style;
    expect(base("start")).toMatchObject({ marginStart: -space[4] });
    expect(base()?.marginStart).toBeUndefined();
    // Ending a row (_Viser 3 000 €_), the same on the other side (FX-10).
    expect(base("end")).toMatchObject({ marginEnd: -space[4] });
    expect(base("end")?.marginStart).toBeUndefined();
  });

  it("in a header, ends on the 16dp column past the bar's own 4 (FX-04)", async () => {
    const { space } = await import("@pocket/tokens");
    const base = render(
      <Button
        bar
        variant="tonal"
        label="Ligne"
        icon="add"
        onPress={() => {}}
      />,
    ).nodes.find((n) => n.props.testID === "press-base");
    expect(Number(base?.style.marginEnd) + space[1]).toBe(space[4]);
  });
});

// The pot's _Viser 3 000 €_ (pot.ts builds it): an amount in a label is
// widened as the amounts beside it are (RC8), where Android draws it; the
// native host fails on a digit-flanked U+202F left narrow.
describe("A label with an amount", () => {
  it("widens the amount's separator and keeps the words", () => {
    const label = "Viser 3\u202f000\u00a0€";
    const tree = render(
      <Button variant="text" label={label} onPress={() => {}} />,
    );
    const outer = tree.text(label);
    expect(outer.text).toBe("Viser 3000\u00a0€");
    const spans = tree.nodes.filter(
      (n) => n.type === "Text" && n.parent === outer.id,
    );
    expect(spans.map((n) => n.text)).toEqual(["\u202f"]);
    const fontSize = Number(textStyle("labelLarge").fontSize);
    expect(spans[0]?.style.letterSpacing).toBe(
      separatorSpacing(
        fontSize,
        Number(textStyle("labelLarge").letterSpacing ?? 0),
      ),
    );
    expect(spans[0]?.style.letterSpacing).toBeGreaterThan(0);
  });
});

// _+ Ajouter ▾_ on Comptes (AM17, accounts.md): a button that opens a menu
// ends on `expand_more`, and TalkBack says it is a menu and whether it is
// open.
describe("A button that opens a menu", () => {
  it("ends on a chevron, turned while open, and says menu and expanded", () => {
    const tree = render(
      <Button
        variant="tonal"
        icon="add"
        label="Ajouter"
        menu={{ expanded: true }}
        onPress={() => {}}
      />,
    );
    const ids = tree.nodes.map((n) => n.props.testID).filter(Boolean);
    expect(ids).toEqual([
      "press-base",
      "icon-add",
      "icon-expand_more",
      "icon-expand_less",
    ]);
    const base = tree.nodes.find((n) => n.props.testID === "press-base");
    expect(base?.props.accessibilityRole).toBe("menu");
    expect(base?.props.accessibilityState).toMatchObject({ expanded: true });
  });

  it("is a plain button otherwise: no chevron, no expanded state", () => {
    const tree = render(
      <Button variant="tonal" icon="add" label="Ajouter" onPress={() => {}} />,
    );
    expect(tree.nodes.some((n) => n.props.testID === "icon-expand_more")).toBe(
      false,
    );
    const base = tree.nodes.find((n) => n.props.testID === "press-base");
    expect(base?.props.accessibilityRole).toBeUndefined();
    expect(base?.props.accessibilityState).toEqual({ busy: false });
  });
});

// _Plus d’options_ in setup's line sheet: its `expand_more` was swapped for
// `expand_less` in one frame, and TalkBack didn't say which it was.
describe("A button that opens what is under it", () => {
  it.each([true, false])(
    "leads with a chevron that turns, and says expanded: %s",
    (expanded) => {
      const tree = render(
        <Button
          variant="text"
          label="Plus d’options"
          expanded={expanded}
          onPress={() => {}}
        />,
      );
      const ids = tree.nodes
        .map((n) => n.props.testID ?? n.text)
        .filter(Boolean);
      expect(ids).toEqual([
        "press-base",
        "icon-expand_more",
        "icon-expand_less",
        "Plus d’options",
      ]);
      const base = tree.nodes.find((n) => n.props.testID === "press-base");
      expect(base?.props.accessibilityRole).toBeUndefined();
      expect(base?.props.accessibilityState).toEqual({ busy: false, expanded });
    },
  );
});

describe("Button's error tone", () => {
  it("draws a text button's label in the theme's error (_Supprimer les données de cet appareil_)", () => {
    const tree = render(
      <Button
        variant="text"
        tone="error"
        label="Supprimer les données de cet appareil"
        onPress={() => {}}
      />,
    );
    expect(
      tree.text("Supprimer les données de cet appareil").style,
    ).toMatchObject({ color: colors.light.error });
  });
});

it("keeps fast saves still and clears the old delay on interruption", async () => {
  const button = (loading: boolean) => (
    <Button
      variant="primary"
      label="Enregistrer"
      loading={loading}
      onPress={() => {}}
    />
  );
  vi.useFakeTimers();
  const root = await mount(button(true));
  try {
    await live(() => vi.advanceTimersByTime(299));
    expect(spinner).not.toHaveBeenCalled();
    await root.rerender(button(false));
    await root.rerender(button(true));
    await live(() => vi.advanceTimersByTime(299));
    expect(spinner).not.toHaveBeenCalled();
    await live(() => vi.advanceTimersByTime(1));
    expect(spinner).toHaveBeenCalledTimes(1);
    await root.rerender(button(false));
    // The label is back at once; the spinner under it goes with its fade.
    await live(() => vi.advanceTimersByTime(150));
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    await root.unmount();
    vi.useRealTimers();
  }
});
