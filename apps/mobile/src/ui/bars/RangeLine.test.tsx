// The header's range and sync segment at large text (Phase 7, G-9): at 200 %
// _5 déc. → 4 janv. · hors ligne_ shared one line and the range lost its end
// (_5 déc. → 4 j…_). From 130 % the segment goes under the range, both whole.
// Below, it does once the two measure wider than the room they have: offline
// with changes waiting, _hors ligne · 3 en attente_ was cut (G-24).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten, render } from "@/test/native-host";

type Props = Record<string, unknown>;
/** The last render's View props, for the live tests. */
const drawn = vi.hoisted(() => ({ views: [] as unknown[] }));

vi.mock("react-native", async () => {
  const { reactNative, View } = await import("@/test/native-host");
  return {
    ...reactNative,
    View: (props: Props) => {
      drawn.views.push(props);
      return <View {...props} />;
    },
    PanResponder: { create: () => ({ panHandlers: {} }) },
  };
});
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
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("./Glyph", () => ({ Glyph: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { RangeLine } = await import("./MonthHeading");

const RANGE = "5 déc. → 4 janv.";
const sync = {
  icon: "cloud_off",
  text: "hors ligne",
  error: false,
  opensSheet: false,
} as never;

function line(fontScale: number, range: string) {
  device.fontScale = fontScale;
  const tree = render(<RangeLine range={RANGE} sync={sync} onSync={null} />);
  const start = tree.text(range);
  const status = tree.text("hors ligne");
  return { start, status, row: tree.commonParent(start, status) };
}

describe("the range line", () => {
  it("is one line at 100 %, the range and the segment joined by a dot", () => {
    const at = line(1, `${RANGE} · `);
    expect(at.row.style.flexDirection).toBe("row");
    expect(at.start.props.numberOfLines).toBe(1);
  });

  it("puts the segment under the range from 130 %, neither cut", () => {
    const at = line(1.3, RANGE);
    expect(at.row.style.flexDirection).toBe("column");
    expect(at.start.props.numberOfLines).toBeUndefined();
    expect(at.status.props.numberOfLines).toBeUndefined();
  });
});

describe("the range line offline with changes waiting (G-24)", () => {
  beforeEach(() => {
    device.fontScale = 1;
    drawn.views = [];
  });
  const direction = () => {
    const row = (drawn.views as Props[]).findLast(
      (p) => p.testID === "range-line",
    );
    return flatten(row?.style).flexDirection;
  };
  /** Lays the line out in `room`, its two parts side by side taking `natural`. */
  const layOut = async (room: number, natural: number) => {
    const widthOf = (id: string, width: number) => {
      const p = (drawn.views as Props[]).findLast((v) => v.testID === id);
      (p?.onLayout as ((e: unknown) => void) | undefined)?.({
        nativeEvent: { layout: { width } },
      });
    };
    await live(() => {
      widthOf("range-line", room);
      widthOf("range-line-natural", natural);
    });
  };

  it("takes its own line when the two don't fit side by side, and comes back", async () => {
    const root = await mount(
      <RangeLine range={RANGE} sync={sync} onSync={null} />,
    );
    expect(direction()).toBe("row");
    await layOut(220, 219.6);
    expect(direction()).toBe("row");
    await layOut(220, 240);
    expect(direction()).toBe("column");
    await layOut(260, 240);
    expect(direction()).toBe("row");
    await root.unmount();
  });
});
