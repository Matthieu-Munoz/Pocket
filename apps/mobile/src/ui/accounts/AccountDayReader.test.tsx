import { addDays, type ComptesView, comptesRead } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { pocket, type Scheme, size, space } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten } from "@/test/native-host";
import { changeDiscovery, readDiscovery } from "../discover/device-record";
import { drawn, last, motionOff, named, press } from "../objects/testing";
import { AccountDayReader, useReadingDismissal } from "./AccountDayReader";
import { SubjectMenuProvider } from "./hold-menu";

const navigation = vi.hoisted(() => ({
  scheme: "light" as Scheme,
  open: vi.fn(),
  menu: vi.fn(),
  back: vi.fn<() => boolean>(),
}));
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useFocusEffect: (fn: () => () => void) => useEffect(fn, [fn]) };
});
vi.mock("react-native", async () => ({
  ...(await import("../objects/testing")).reactNative,
  BackHandler: {
    addEventListener: (_: string, handle: () => boolean) => {
      navigation.back.mockImplementation(handle);
      return { remove: () => navigation.back.mockReset() };
    },
  },
}));
vi.mock("react-native-svg", async () => {
  const { svg, reactNative } = await import("../objects/testing");
  return { ...svg, Circle: reactNative.View };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: { label: string }[][] }) => {
    navigation.menu(p.groups.flat().map((i) => i.label));
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return {
    useTheme: () => themeFor(navigation.scheme),
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));

const view = comptesRead(stateFromWorld(W), W.today);
const lead = view.everyday.lead;
const line = view.line;
if (!line || !lead) throw Error("missing main account");
const account = lead;
type Line = NonNullable<ComptesView["line"]>;
function sample(original: Line, coincident = false): Line {
  const points = [-1, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((delta, i) => ({
    day: addDays(W.today, delta),
    balance: i < 2 || coincident ? 100 : -100,
    real: i < 2,
    items: [],
    undated: 0,
  }));
  return {
    ...original,
    points,
    todayIndex: 1,
    readings: points.map(({ real }, i) => ({
      title: `Jour ${i}`,
      amount: i < 2 ? "1,00 €" : "−1,00 €",
      planned: !real,
      detail: `Détail ${i}`,
      spoken: `Lecture ${i}`,
    })),
  };
}
const timeline = sample(line);
let dismiss: ReturnType<typeof useReadingDismissal>;
function Reader({ data = timeline }: { data?: Line }) {
  dismiss = useReadingDismissal();
  return (
    <AccountDayReader
      lead={account}
      line={data}
      onPress={navigation.open}
      readerRef={dismiss.readerRef}
    />
  );
}
const chart = () => named(timeline.label);
const todayX = () => Number(last((p) => p.r === size.lineDot / 2 + 2).cx);
function send(name: string, event: Record<string, unknown> = {}) {
  return live(() =>
    (chart()[name] as (e: unknown) => unknown)({
      nativeEvent: event,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    }),
  );
}
const touch = (name: string, x: number, y: number) =>
  send(`onTouch${name}`, {
    locationX: x,
    locationY: y,
    touches: name === "End" ? [] : [{}],
  });
const key = (key: string) => send("onKeyDown", { key });
const value = () => (chart().accessibilityValue as { text: string }).text;
async function setup(data = timeline) {
  const root = await mount(<Reader data={data} />);
  await send("onLayout", { layout: { width: 300 } });
  return root;
}
beforeEach(() => {
  drawn.length = 0;
  navigation.open.mockClear();
  navigation.scheme = "light";
  device.fontScale = 1;
  motionOff.current = false;
});

it("opens only the leading account button and draws its exact steps with an ink and pencil path", async () => {
  const root = await setup();
  expect(chart().accessibilityRole).toBe("adjustable");
  expect(chart().onPress).toBeUndefined();
  expect(flatten(chart().style).height).toBe(size.accountLine);
  const solid = last((p, t) => t === "Path" && p.strokeWidth === 2.5).d;
  const planned = last((p, t) => t === "Path" && !!p.strokeDasharray).d;
  expect(solid).toMatch(/^M0 /);
  expect(solid).toContain(`H${todayX()}V`);
  expect(planned).toMatch(/^M[\d.]+ [\d.]+H[\d.]+V.*H300$/);
  expect(planned).toContain(`M${todayX()} `);
  expect(planned).toContain(`H${todayX()}V`);
  // The zero line: soft, dotted, with its own small _0 €_ (D16.12, FC-03).
  const zero = last((_, t) => t === "Line");
  expect(zero.strokeDasharray).toEqual([2, 4]);
  expect(zero.strokeOpacity).toBeUndefined();
  expect(value()).toBe("Lecture 1");
  press(named(account.spoken));
  expect(navigation.open).toHaveBeenCalledOnce();
  await root.unmount();
});

it("reads at six sideways, releases and cancels immediately, and never takes a vertical drag", async () => {
  const root = await setup();
  await touch("Start", 47, 20);
  await touch("Move", 52, 20);
  expect(value()).toBe("Lecture 1");
  await touch("Move", 53, 22);
  expect(value()).toBe("Lecture 3");
  await touch("Move", 60, 55);
  expect(value()).toBe("Lecture 3");
  await touch("End", 60, 55);
  expect(value()).toBe("Lecture 1");
  await touch("Start", 1, 15);
  await touch("Move", 7, 21);
  await touch("Move", 180, 20);
  expect(value()).toBe("Lecture 1");
  await touch("End", 1, 15);
  await touch("Start", 120, 20);
  await touch("Move", 126, 20);
  expect(value()).toBe("Lecture 5");
  await send("onTouchCancel");
  expect(value()).toBe("Lecture 1");
  await root.unmount();
});

it("pins the nearer height, switches readings on a tie, and frees on another tap, Back or an outside press", async () => {
  const root = await setup();
  async function tap(x: number, y: number) {
    await touch("Start", x, y);
    await touch("End", x, y);
  }
  await tap(30, 112);
  expect(value()).toBe("Lecture 2");
  await tap(30, 112);
  expect(value()).toBe("Lecture 1");
  await root.rerender(<Reader data={sample(timeline, true)} />);
  await tap(todayX() - 1, 20);
  expect(value()).toBe("Lecture 1");
  await tap(todayX() + 1, 20);
  expect(value()).toBe("Lecture 2");
  await live(() => expect(navigation.back()).toBe(true));
  expect(value()).toBe("Lecture 1");
  await tap(120, 50);
  await live(() =>
    expect(
      dismiss.onStartShouldSetResponderCapture({ target: 4 } as never),
    ).toBe(false),
  );
  expect(value()).toBe("Lecture 1");
  await root.unmount();
});

it("supports mouse, calendar weeks, both readings today and TalkBack in reduced motion", async () => {
  motionOff.current = true;
  const root = await setup();
  await send("onPointerMove", {
    pointerType: "mouse",
    offsetX: 60,
    offsetY: 36,
    buttons: 0,
  });
  expect(value()).toBe("Lecture 3");
  await send("onPointerLeave", { pointerType: "mouse" });
  expect(value()).toBe("Lecture 1");
  await key("ArrowRight");
  expect(value()).toBe("Lecture 2");
  await key("ArrowLeft");
  expect(value()).toBe("Lecture 1");
  await key("PageUp");
  expect(value()).toBe("Lecture 9");
  await key("PageDown");
  expect(value()).toBe("Lecture 1");
  await key("End");
  expect(value()).toBe("Lecture 11");
  await key("Home");
  expect(value()).toBe("Lecture 0");
  await key("Escape");
  expect(value()).toBe("Lecture 1");
  await send("onAccessibilityAction", { actionName: "increment" });
  expect(value()).toBe("Lecture 2");
  await send("onAccessibilityAction", { actionName: "decrement" });
  expect(value()).toBe("Lecture 1");
  await key("End");
  await send("onBlur");
  expect(value()).toBe("Lecture 1");
  expect(navigation.open).not.toHaveBeenCalled();
  await root.unmount();
});

it("keeps a short planned-only drawing and a full spoken amount even at double text", async () => {
  device.fontScale = 2;
  navigation.scheme = "highContrastDark";
  const data = sample(timeline, true);
  const root = await setup({
    ...data,
    todayIndex: 0,
    points: data.points.slice(1),
    readings: data.readings.slice(1),
    axis: { ...data.axis, start: null },
  });
  expect(flatten(chart().style).height).toBe(size.accountLineShort);
  expect(
    drawn.some(
      ({ type, props }) => type === "Path" && props.strokeWidth === 2.5,
    ),
  ).toBe(false);
  expect(drawn.some(({ type }) => type === "Line")).toBe(false);
  await key("End");
  expect(value()).toBe("Lecture 11");
  await root.unmount();
});

it("removes a pointer reading on cancellation and keeps today's yellow dot at a coincident point", async () => {
  const root = await setup(sample(timeline, true));
  await send("onPointerMove", {
    pointerType: "mouse",
    offsetX: 60,
    offsetY: 36,
    buttons: 0,
  });
  await send("onPointerCancel");
  expect(value()).toBe("Lecture 1");
  await key("ArrowRight");
  expect(
    last((p) => p.r === size.lineDot / 2 && p.cx === todayX()).stroke,
  ).toBeDefined();
  await root.unmount();
});

it.each(["highContrastLight", "highContrastDark"] as const)(
  "keeps the marker, halo and ink ring inside the line at both ends in %s",
  async (scheme) => {
    navigation.scheme = scheme;
    device.fontScale = 2;
    const root = await setup();
    const edge = size.lineDot / 2 + space[1];
    const verifyMarker = (x: number) => {
      const halo = last((p) => p.r === edge);
      expect(halo.cx).toBe(x);
      expect(Number(halo.cy)).toBeGreaterThanOrEqual(edge);
      expect(Number(halo.cy)).toBeLessThanOrEqual(size.accountLine - edge);
      expect(
        last((p) => p.stroke === pocket[scheme].ink && p.r != null),
      ).toMatchObject({
        cx: x,
        cy: halo.cy,
        strokeWidth: 2,
      });
    };
    await send("onPointerMove", {
      pointerType: "mouse",
      offsetX: edge * 2,
      offsetY: 20,
      buttons: 0,
    });
    expect(value()).toBe("Lecture 0");
    verifyMarker(edge);
    await send("onPointerLeave", { pointerType: "mouse" });
    await touch("Start", 300 - edge * 2, 60);
    await touch("End", 300 - edge * 2, 60);
    expect(value()).toBe("Lecture 11");
    verifyMarker(300 - edge);
    await key("Home");
    verifyMarker(edge);
    await key("End");
    verifyMarker(300 - edge);
    await root.unmount();
  },
);

it("uses the same column for both readings when the account opens on its last day", async () => {
  const root = await setup({
    ...timeline,
    todayIndex: 0,
    points: timeline.points.slice(1, 3),
    readings: timeline.readings.slice(1, 3),
    axis: { ...timeline.axis, start: null, end: null },
  });
  expect(todayX()).toBe(150);
  await touch("Start", 149, 52);
  await touch("End", 149, 52);
  expect(value()).toBe("Lecture 2");
  expect(last((p) => p.r === size.lineDot / 2).cx).toBe(150);
  await send("onAccessibilityAction", { actionName: "decrement" });
  expect(value()).toBe("Lecture 1");
  await root.unmount();
});

it("keeps the forecast at 16 dp and moves the pill inside a single axis row", async () => {
  const root = await setup(timeline);
  const pill = () =>
    last((p, t) => t === "Text" && p.children === timeline.axis.today);
  // The start date measures 52 dp: the tag stays 8 dp clear of it.
  await live(() =>
    (
      last((p, t) => t === "Text" && p.children === timeline.axis.start)
        .onLayout as (event: unknown) => void
    )({ nativeEvent: { layout: { width: 52 } } }),
  );
  await live(() =>
    (pill().onLayout as (event: unknown) => void)({
      nativeEvent: { layout: { width: 90 } },
    }),
  );
  const forecast = last(
    (p, t) => t === "Text" && flatten(p.style).textAlign === "right",
  );
  expect(flatten(forecast.style).fontSize).toBe(16);
  expect(flatten(pill().style)).toMatchObject({
    position: "absolute",
    left: 80,
  });
  await root.unmount();
});

it.each([
  // Room for the three side by side even at double text: one row.
  [90, false],
  // The pill would cover a date: it goes above, the dates stay at the edges.
  [130, true],
])(
  "at double text, stacks the axis only when the measured labels overlap (pill %s dp, AM14)",
  async (pillWidth, stacked) => {
    device.fontScale = 2;
    const { start, end, today } = timeline.axis;
    if (!start || !end) throw Error("missing axis dates");
    const root = await setup(timeline);
    const text = (s: string) =>
      last((p, t) => t === "Text" && p.children === s);
    const measure = (s: string, width: number) =>
      live(() =>
        (text(s).onLayout as (event: unknown) => void)({
          nativeEvent: { layout: { width } },
        }),
      );
    await measure(start, 70);
    await measure(end, 70);
    await measure(today, pillWidth);
    const ends = last((p) => p.testID === "day-axis-ends");
    expect(flatten(ends.style)).toMatchObject({
      flexDirection: "row",
      justifyContent: "space-between",
    });
    const pill = flatten(text(today).style);
    if (stacked) {
      expect(pill.position).toBeUndefined();
      const axis = last((p) => p.testID === "day-axis");
      expect(flatten(axis.style)).toMatchObject({ flexDirection: "column" });
      // Above the dates: the pill is the axis's first child, the ends row
      // its second.
      const [first, second] = axis.children as {
        props: Record<string, unknown>;
      }[];
      expect(first?.props.children).toBe(today);
      expect(second?.props.testID).toBe("day-axis-ends");
      // Under today's point as far as the edges allow (20 dp in, 300 wide).
      const edge = space[5];
      expect(pill.marginLeft).toBe(
        Math.max(
          edge,
          Math.min(300 - edge - pillWidth, todayX() - pillWidth / 2),
        ),
      );
    } else {
      expect(pill.position).toBe("absolute");
    }
    await root.unmount();
  },
);

it("at double text, clamps the stacked pill to the axis's edge when today is last (AM14)", async () => {
  device.fontScale = 2;
  const { start, end, today } = timeline.axis;
  if (!start || !end) throw Error("missing axis dates");
  const data = { ...timeline, todayIndex: timeline.points.length - 1 };
  const root = await setup(data);
  const text = (s: string) => last((p, t) => t === "Text" && p.children === s);
  for (const [s, width] of [
    [start, 70],
    [end, 70],
    [today, 130],
  ] as const)
    await live(() =>
      (text(s).onLayout as (event: unknown) => void)({
        nativeEvent: { layout: { width } },
      }),
    );
  // Today's point is past the right edge's reach: the pill stops 20 dp in.
  expect(todayX() - 130 / 2).toBeGreaterThan(300 - space[5] - 130);
  expect(flatten(text(today).style).marginLeft).toBe(300 - space[5] - 130);
  await root.unmount();
});

it("opens the leading account's own menu on a hold (AC-18)", async () => {
  const root = await mount(
    <SubjectMenuProvider
      value={({ kind, id }) => [[{ label: `${kind} ${id}`, onPress: vi.fn() }]]}
    >
      <Reader />
    </SubjectMenuProvider>,
  );
  const button = named(account.spoken);
  await live(() => (button.onLongPress as () => void)());
  expect(navigation.menu).toHaveBeenLastCalledWith([`account ${account.id}`]);
  expect(navigation.open).not.toHaveBeenCalled();
  await root.unmount();
});

describe("tells the discovery slip a day was read", () => {
  const read = () => readDiscovery().tried.includes("day");
  beforeEach(() => {
    changeDiscovery((r) => ({ ...r, tried: [] }));
  });

  it("once the finger lifts, never while it drags", async () => {
    const root = await setup();
    await touch("Start", 47, 20);
    await touch("Move", 60, 20);
    expect(read()).toBe(false);
    await touch("End", 60, 20);
    expect(read()).toBe(true);
    await root.unmount();
  });

  it("not for a scroll that began on the line", async () => {
    const root = await setup();
    await touch("Start", 47, 20);
    await touch("Move", 48, 60);
    await touch("End", 48, 90);
    expect(read()).toBe(false);
    await root.unmount();
  });

  it("for a tap that leaves a day read, and for TalkBack's own way", async () => {
    const root = await setup();
    await touch("Start", 30, 112);
    await touch("End", 30, 112);
    expect(read()).toBe(true);
    changeDiscovery((r) => ({ ...r, tried: [] }));
    await send("onAccessibilityAction", { actionName: "increment" });
    expect(read()).toBe(true);
    await root.unmount();
  });
});
