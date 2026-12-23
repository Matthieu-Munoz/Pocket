// The select field at large font sizes (pocket-controls § Text field family:
// the field grows with text size, never a fixed height; 10-accessibility §
// Text size and zoom). At 200 % on a 360dp screen _Compte pour décembre_
// kept its one-line width, ran past the box's end and pushed the chevron
// out. The value is the box's item that shrinks (it wraps, every line kept),
// from no minimum width; the chevron never shrinks.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Tree } from "@/test/native-host";

/** The keyboard the field puts away before its menu opens. */
const keyboard = vi.hoisted(() => ({ dismiss: vi.fn() }));
vi.mock("../bars/MonthListSheet", () => ({ FormMonthSheet: () => null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    Keyboard: keyboard,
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
vi.mock("@expo/ui/jetpack-compose", () => {
  const Nothing = () => null;
  return {
    Box: Nothing,
    Icon: Nothing,
    Text: Nothing,
    DropdownMenuGroup: Nothing,
    DropdownMenuPopup: Nothing,
    SelectableDropdownMenuItem: Object.assign(Nothing, {
      Text: Nothing,
      TrailingContent: Nothing,
    }),
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => ({}),
  fillMaxWidth: () => ({}),
  width: () => ({}),
  selectable: () => ({}),
  verticalScroll: () => ({}),
}));
vi.mock("./PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("./Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
    useSymbolSource: () => null,
  };
});
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SelectField } = await import("./SelectField");

/** The nearest row holding `node`. */
function rowOf(tree: Tree, node: HostNode): HostNode {
  let at = tree.parentOf(node);
  while (at.style.flexDirection !== "row") at = tree.parentOf(at);
  return at;
}

describe.each([1, 2])("The select field at font scale %s", (fontScale) => {
  beforeEach(() => {
    device.fontScale = fontScale;
  });

  it("wraps its value and keeps the chevron in the box", () => {
    const tree = render(
      <SelectField
        label="Compte pour"
        value="2026-12"
        options={[{ value: "2026-12", label: "Compte pour décembre" }]}
        onChange={() => {}}
      />,
    );
    const value = tree.text("Compte pour décembre");
    // Every line of the value shows: no ellipsis.
    expect(value.props.numberOfLines).toBeUndefined();
    const box = rowOf(tree, value);
    const content = tree.itemIn(box, value);
    expect(content.style).toMatchObject({
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
    });
    const chevron = tree.nodes.find(
      (n) => n.props.testID === "icon-expand_more",
    );
    if (!chevron) throw new Error("no chevron");
    expect(tree.itemIn(box, chevron).style.flexShrink).toBe(0);
  });
});

// Picking a month on _Mettre de côté_ brought the keyboard back: the scroll
// view lets taps through to the field (keyboardShouldPersistTaps), so the
// amount field kept its focus, and when the Compose menu closed Android
// raised its keyboard again. Opening the menu puts the keyboard away.
describe("Opening the select field", () => {
  it("puts the keyboard away first", () => {
    device.fontScale = 1;
    keyboard.dismiss.mockClear();
    const tree = render(
      <SelectField
        label="Mois"
        value="2026-12"
        options={[{ value: "2026-12", label: "Décembre" }]}
        onChange={() => {}}
      />,
    );
    const trigger = tree.nodes.find(
      (n) => n.type === "Pressable" && n.props.accessibilityRole === "combobox",
    );
    if (!trigger) throw new Error("no trigger");
    (trigger.props.onPress as () => void)();
    expect(keyboard.dismiss).toHaveBeenCalledOnce();
  });
});

// The line under a field (_du mois_) is the field's TalkBack hint already
// (the emulator walk, MP-P3): not a stop of its own. An error stays
// reachable, a live region that says itself when it appears.
describe("The field's supporting line", () => {
  const draw = (p: { supportingText?: string; errorText?: string }) =>
    render(
      <SelectField
        label="Prélevé le"
        value="5"
        options={[{ value: "5", label: "5" }]}
        onChange={() => {}}
        {...p}
      />,
    );
  /** The line's box, around what cross-fades in it. */
  const below = (tree: Tree, text: string) => {
    let at = tree.text(text);
    while (at.props.accessibilityLiveRegion === undefined)
      at = tree.parentOf(at);
    return at;
  };

  it("is hidden from TalkBack: the hint says it", () => {
    device.fontScale = 1;
    const tree = draw({ supportingText: "du mois" });
    expect(below(tree, "du mois").props.importantForAccessibility).toBe(
      "no-hide-descendants",
    );
  });

  it("an error stays a live region TalkBack reaches", () => {
    device.fontScale = 1;
    const tree = draw({ errorText: "Choisis un jour entre 1 et 31" });
    const line = below(tree, "Choisis un jour entre 1 et 31");
    expect(line.props.importantForAccessibility).not.toBe(
      "no-hide-descendants",
    );
    expect(line.props.accessibilityLiveRegion).not.toBe("none");
  });
});

// An inline row of the line editor (LineFields) stacks as FieldRow does:
// from 130 % its label sits over the value, the chevron ending the value's
// line.
describe("An inline select row", () => {
  async function inline() {
    const { InlineFields } = await import("./FieldFrame");
    return render(
      <InlineFields value={true}>
        <SelectField
          label="Fréquence"
          value="monthly"
          options={[{ value: "monthly", label: "Tous les mois" }]}
          onChange={() => {}}
        />
      </InlineFields>,
    );
  }

  it("keeps label and value side by side under 130 %", async () => {
    device.fontScale = 1.2;
    const tree = await inline();
    const label = tree.text("Fréquence");
    expect(label.style.width).toBe("32%");
    expect(tree.text("Tous les mois").style.fontFamily).toBe(
      "PocketText-Medium",
    );
    expect(tree.parentOf(label).style.flexDirection).toBe("row");
  });

  it("stacks the label over the value from 130 %, Android's float included", async () => {
    device.fontScale = 1.2999999523;
    const tree = await inline();
    const label = tree.text("Fréquence");
    expect(label.style.width).toBe("100%");
    expect(tree.parentOf(label).style.flexDirection).toBe("column");
    const chevron = tree.nodes.find(
      (n) => n.props.testID === "icon-expand_more",
    );
    if (!chevron) throw new Error("no chevron");
    const line = tree.commonParent(tree.text("Tous les mois"), chevron);
    expect(line.style.flexDirection).toBe("row");
  });
});
