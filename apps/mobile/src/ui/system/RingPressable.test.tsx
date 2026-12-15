// A plain pressable with Pocket's keyboard focus ring (10-accessibility
// § Keyboard): the transaction's rows, Add's amount, Home's hero.
import { corner, size, space } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const drawn = vi.hoisted(() => ({ views: [] as Record<string, unknown>[] }));
const pressable = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    View: (props: Props) => {
      drawn.views.push(props);
      return m.View(props);
    },
    Pressable: (props: Props) => {
      pressable.last = props;
      return m.Pressable(props);
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { RingPressable } = await import("./RingPressable");
const { colors } = await import("@pocket/tokens");
const { flatten } = await import("@/test/native-host");

const ring = () =>
  drawn.views.map((v) => flatten(v.style)).find((s) => s.borderColor);
const focus = () => live(pressable.last.onFocus as () => void);

describe("a pressable with Pocket's focus ring", () => {
  beforeEach(() => {
    drawn.views = [];
  });

  it("has none at rest, and keeps Android's grey rectangle off", async () => {
    const root = await mount(<RingPressable ring={{ radius: corner.small }} />);
    expect(ring()).toBeUndefined();
    expect(pressable.last.android_ripple).toEqual({ color: "transparent" });
    await root.unmount();
  });

  it("draws it 2dp outside while focused, in the colour asked for", async () => {
    const root = await mount(
      <RingPressable ring={{ radius: corner.small, color: "white" }} />,
    );
    drawn.views = [];
    await focus();
    const out = space.half + size.fieldBorderFocus;
    expect(ring()).toMatchObject({
      top: -out,
      left: -out,
      borderWidth: size.fieldBorderFocus,
      borderColor: "white",
      borderRadius: corner.small + out,
    });
    drawn.views = [];
    await live(pressable.last.onBlur as () => void);
    expect(ring()).toBeUndefined();
    await root.unmount();
  });

  it("draws it inside a row that goes edge to edge", async () => {
    const root = await mount(
      <RingPressable ring={{ radius: corner.small, inside: true }} />,
    );
    drawn.views = [];
    await focus();
    expect(ring()).toMatchObject({
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderColor: colors.light.primary,
      borderRadius: corner.small,
    });
    await root.unmount();
  });
});
