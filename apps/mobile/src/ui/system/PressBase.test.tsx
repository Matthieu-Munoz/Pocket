// The keyboard focus on Android (MK-P8, 10-accessibility § Keyboard): with a
// keyboard attached, a focused button draws Pocket's ring (2dp `primary`,
// 2dp outside, following its corners), and Android's own grey rectangle over
// its whole target never shows, not even after a touch. Android leaves its
// rectangle out of a view whose background has a focused state, as a ripple
// does: the button's is transparent.
import { corner, size, space } from "@pocket/tokens";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fingerOn } from "@/test/finger";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";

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
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("../bars/Glyph", () => ({ Glyph: () => null }));
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PressBase } = await import("./PressBase");
const { colors } = await import("@pocket/tokens");
const { flatten } = await import("@/test/native-host");

const button = (props: object = {}) => (
  <PressBase variant="primary" onPress={() => {}} {...props}>
    {null}
  </PressBase>
);
const ring = () =>
  drawn.views.map((v) => flatten(v.style)).find((s) => s.borderColor);

describe("a focused button", () => {
  beforeEach(() => {
    drawn.views = [];
  });

  it("has no ring at rest, and keeps Android's grey rectangle off", () => {
    const tree = render(button());
    expect(ring()).toBeUndefined();
    const [target] = tree.nodes.filter((n) => n.type === "Pressable");
    expect(target?.props.android_ripple).toEqual({ color: "transparent" });
  });

  it("draws Pocket's ring outside its corners while it has the focus", async () => {
    const root = await mount(button({ radius: corner.medium }));
    drawn.views = [];
    await live(pressable.last.onFocus as () => void);
    const out = space.half + size.fieldBorderFocus;
    expect(ring()).toMatchObject({
      position: "absolute",
      top: -out,
      left: -out,
      right: -out,
      bottom: -out,
      borderWidth: 2,
      borderColor: colors.light.primary,
      borderRadius: corner.medium + out,
    });
    drawn.views = [];
    await live(pressable.last.onBlur as () => void);
    expect(ring()).toBeUndefined();
    await root.unmount();
  });

  it("leaves the ring to a control inside it that has the focus", async () => {
    const root = await mount(button());
    drawn.views = [];
    const focus = pressable.last.onFocus as (e: object) => void;
    await live(() => focus({ target: "inner", currentTarget: "outer" }));
    expect(ring()).toBeUndefined();
    await live(() => focus({ target: "outer", currentTarget: "outer" }));
    expect(ring()).toBeDefined();
    await root.unmount();
  });

  it("takes the surface's own colour on a brand surface", async () => {
    const root = await mount(button({ focusColor: colors.light.surface }));
    drawn.views = [];
    await live(pressable.last.onFocus as () => void);
    expect(ring()?.borderColor).toBe(colors.light.surface);
    await root.unmount();
  });
});

it("tells when the finger lets go, up or taken away, for what a hold repeats", async () => {
  const onPressOut = vi.fn();
  const root = await mount(button({ onPressOut }));
  const finger = fingerOn(() => pressable.last);
  for (const end of ["up", "takenByList"] as const) {
    onPressOut.mockClear();
    await live(finger.down);
    expect(onPressOut).not.toHaveBeenCalled();
    await live(finger[end]);
    expect(onPressOut).toHaveBeenCalledOnce();
  }
  // Slid off the button: over, as the press itself.
  await live(finger.down);
  await live(() => finger.move(0, 400));
  expect(onPressOut).toHaveBeenCalledTimes(2);
  await live(finger.up);
  expect(onPressOut).toHaveBeenCalledTimes(2);
  await root.unmount();
});

let answer = () => {};
function SaveKey({ travel }: { travel: { value: number } }) {
  const [saving, setSaving] = useState(false);
  answer = () => setSaving(false);
  return (
    <PressBase
      variant="keySave"
      held={saving}
      accessibilityState={{ busy: saving }}
      faceTravel={travel as never}
      onPress={() => setSaving(true)}
    >
      {null}
    </PressBase>
  );
}

// Add's save key (add.md § Interactions): down on its base until the save
// has answered. The finger leaves as the save starts, in either order.
describe("a key the app holds down", () => {
  /** Where the key was sent, one after the other. */
  const watched = () => {
    const went: number[] = [];
    let at = 0;
    return {
      went,
      travel: {
        get value() {
          return at;
        },
        set value(to: number) {
          at = to;
          went.push(to);
        },
      },
    };
  };
  const down = size.pressDepth;
  const touch = (name: "onPressIn" | "onPressOut" | "onPress") =>
    (pressable.last[name] as () => void)();

  it.each([
    ["the finger leaves first", ["onPressOut", "onPress"]],
    ["the press comes first", ["onPress", "onPressOut"]],
  ] as const)("stays down until the answer (%s)", async (_, order) => {
    const { went, travel } = watched();
    const root = await mount(<SaveKey travel={travel} />);
    await live(() => touch("onPressIn"));
    expect(went).toEqual([down]);
    await live(() => order.forEach(touch));
    expect(went).toEqual([down]);
    await live(() => answer());
    expect(went).toEqual([down, 0]);
    await root.unmount();
  });

  it("comes back up when the finger slides off it", async () => {
    const { went, travel } = watched();
    const root = await mount(<SaveKey travel={travel} />);
    await live(() => touch("onPressIn"));
    await live(() => touch("onPressOut"));
    expect(went).toEqual([down, 0]);
    await root.unmount();
  });
});

describe("the month heading", () => {
  it("has Pocket's ring too, not Android's grey rectangle", async () => {
    const { RangeLine } = await import("../bars/MonthHeading");
    drawn.views = [];
    const root = await mount(
      <RangeLine
        range="5 déc. → 4 janv."
        sync={
          {
            icon: "cloud_off",
            text: "hors ligne",
            error: false,
            opensSheet: true,
          } as never
        }
        onSync={() => {}}
      />,
    );
    expect(pressable.last.android_ripple).toEqual({ color: "transparent" });
    await live(pressable.last.onFocus as () => void);
    expect(ring()?.borderColor).toBe(colors.light.primary);
    await root.unmount();
  });
});
