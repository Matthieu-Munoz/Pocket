// A switch row at large font sizes (10-accessibility § Text size and zoom):
// at 200 % on a 360dp screen _Payé avec une poche…_ kept its one-line width
// and pushed the track past the screen's edge. The label is the row's item
// that shrinks (it wraps), from no minimum width; the track never shrinks.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

const interpolate = vi.hoisted(() =>
  vi.fn((t: number, _: number[], colors: string[]) => colors[t]),
);
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    interpolateColor: interpolate,
    useAnimatedStyle: (read: () => unknown) => read(),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Switch } = await import("./Switch");

describe.each([1, 2])("A switch row at font scale %s", (fontScale) => {
  beforeEach(() => {
    device.fontScale = fontScale;
  });

  it("wraps its label and keeps the track whole, inside the row", () => {
    const tree = render(
      <Switch
        label="Payé avec une poche…"
        checked={false}
        onChange={() => {}}
      />,
    );
    const label = tree.text("Payé avec une poche…");
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "switch");
    if (!row) throw new Error("no switch row");
    expect(row.style.flexDirection).toBe("row");
    const text = tree.itemIn(row, label);
    expect(text.style).toMatchObject({
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
    });
    const track = tree.nodes.find(
      (n) => n.parent === row.id && n.id !== text.id,
    );
    expect(track?.style.flexShrink).toBe(0);
    // Only the animated track owns the colours. A static View flashes the
    // target colour before the thumb has moved.
    expect(interpolate).toHaveBeenCalledWith(
      0,
      [0, 1],
      [track?.style.backgroundColor, expect.any(String)],
    );
    expect(interpolate).toHaveBeenCalledWith(
      0,
      [0, 1],
      [track?.style.borderColor, expect.any(String)],
    );
  });
});

describe("A switch among inline fields (AP-08)", () => {
  it("drops its side padding and takes the inline row's hairline", async () => {
    const { InlineFields } = await import("./FieldFrame");
    const { themeFor } = await import("../theme-map");
    const tree = render(
      <InlineFields value={true}>
        <Switch label="Automatique" checked={false} onChange={() => {}} />
      </InlineFields>,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "switch");
    expect(row?.style.paddingHorizontal).toBe(0);
    expect(row?.style.borderTopWidth).toBeGreaterThan(0);
    expect(row?.style.borderTopColor).toBe(themeFor("light").pocket.divider);
  });

  it("flush in a form of outlined fields: no side padding, no hairline", () => {
    const tree = render(
      <Switch
        label="Compte par défaut"
        flush
        checked={false}
        onChange={() => {}}
      />,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "switch");
    expect(row?.style.paddingHorizontal).toBe(0);
    expect(row?.style.borderTopWidth).toBeUndefined();
  });

  it("keeps its 16dp inset in a settings block", () => {
    const tree = render(
      <Switch label="Rappels" checked={false} onChange={() => {}} />,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "switch");
    expect(row?.style.paddingHorizontal).toBe(16);
    expect(row?.style.borderTopWidth).toBeUndefined();
  });
});

describe("A two-line switch row (FO-20)", () => {
  it("sits as the kit's two-line list rows: 72dp, its second line right under the label", () => {
    const tree = render(
      <Switch
        label="Clôture du mois"
        supportingText="Le lendemain de la fin du mois"
        checked={false}
        onChange={() => {}}
      />,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "switch");
    expect(row?.style.minHeight).toBe(72);
    const label = tree.text("Clôture du mois");
    const second = tree.text("Le lendemain de la fin du mois");
    expect(tree.parentOf(second).id).toBe(tree.parentOf(label).id);
  });

  it("sets its label on its foot when its second line is the next row's (a reminder's time)", () => {
    const tree = render(
      <Switch
        label="Rappel du soir"
        secondBelow
        checked={false}
        onChange={() => {}}
      />,
    );
    const row = tree.nodes.find((n) => n.props.accessibilityRole === "switch");
    expect(row?.style).toMatchObject({
      minHeight: 48,
      alignItems: "flex-end",
      paddingBottom: 0,
    });
  });
});
