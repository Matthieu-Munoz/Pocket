// The bars in motion (motion round, AF9, AF14, AF33): what floats over the
// tabs leaves as it came, inert, and the sync arrows turn only while sending.
import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import type { RangeSyncView } from "../sync/sync-status";

/** The texts that measure themselves: the dock's hidden labels. */
const labels = vi.hoisted(() => [] as { props: Record<string, unknown> }[]);
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/motion-host");
  const { Text } = reactNative;
  return {
    ...reactNative,
    Text: (props: Record<string, unknown>) => {
      if (props.onLayout) labels.push({ props });
      return <Text {...props} />;
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

vi.mock("@/data/local-store", () => ({ useBundle: () => [] }));
vi.mock("../system/Tooltip", () => ({
  usePlainTooltip: () => ({ show: () => {}, tooltip: null }),
}));
vi.mock("./Glyph", () => ({ Glyph: () => null }));

const { BackToNowAccessory } = await import("./BackToNowAccessory");
const { ChromeLayer } = await import("./ChromeLayer");
const { CountBadge } = await import("./CountBadge");
const { Dock } = await import("./Dock");
const { SyncIcon } = await import("./SyncIcon");

const exit = motion.web.exit.duration;
const gone = () => live(() => vi.advanceTimersByTime(exit));
const box = () => drawn.findLast((d) => d.type === "Animated.View")?.props;

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => void vi.useRealTimers());

describe("the bottom chrome", () => {
  const chrome = (shown: boolean) => (
    <ChromeLayer shown={shown}>
      <Text>Accueil</Text>
    </ChromeLayer>
  );
  it("fades out within the exit, inert, and comes back the same way", async () => {
    const root = await mount(chrome(true));
    expect(moves).toEqual([]);
    expect(box()?.pointerEvents).toBe("box-none");
    await root.rerender(chrome(false));
    expect(moves).toMatchObject([
      { how: "timing", to: 0, config: { duration: exit } },
    ]);
    expect(box()).toMatchObject({
      pointerEvents: "none",
      importantForAccessibility: "no-hide-descendants",
    });
    drawn.length = 0;
    await gone();
    expect(box()).toBeUndefined();
    reset();
    await root.rerender(chrome(true));
    expect(played()).toEqual([["timing", 1]]);
    await root.unmount();
  });
});

describe("the way back to now", () => {
  const pill = (label: string | null) => (
    <BackToNowAccessory label={label} bottom={0} onPress={() => {}} />
  );
  it("rises 10 dp in, and goes the same way with its words", async () => {
    const root = await mount(pill(null));
    expect(shownTexts()).toEqual([]);
    await root.rerender(pill("Revenir à décembre"));
    expect(played()).toEqual([
      ["spring", 1],
      ["spring", 0],
    ]);
    await root.rerender(pill(null));
    expect(played()).toEqual([
      ["timing", 0],
      ["timing", 10],
    ]);
    expect(shownTexts().at(-1)).toBe("Revenir à décembre");
    expect(box()?.pointerEvents).toBe("none");
    await root.unmount();
  });

  it("reduced: the fades alone", async () => {
    phone.reduced = true;
    const root = await mount(pill(null));
    await root.rerender(pill("Revenir à décembre"));
    await root.rerender(pill(null));
    expect(moves.filter((m) => m.how !== "set").map((m) => m.to)).toEqual([
      1, 0,
    ]);
    await root.unmount();
  });
});

describe("the count badge", () => {
  const badge = (label: string | null) => (
    <CountBadge label={label} pops={false} reduced={phone.reduced} />
  );
  it("shrinks away within the exit", async () => {
    const root = await mount(badge("1"));
    await root.rerender(badge(null));
    expect(moves).toMatchObject([
      { how: "timing", to: 0, config: { duration: exit } },
    ]);
    drawn.length = 0;
    await gone();
    expect(box()).toBeUndefined();
    await root.unmount();
  });
});

describe("the sync icon", () => {
  const view = (icon: RangeSyncView["icon"]): RangeSyncView => ({
    icon,
    text: "",
    error: false,
    opensSheet: false,
  });
  it("turns a turn a second while sending, and only then", async () => {
    const root = await mount(<SyncIcon view={view("sync")} size={16} />);
    expect(moves).toMatchObject([
      {
        how: "timing",
        to: 1,
        config: { duration: motion.loader.spin, easing: "linear", times: -1 },
      },
    ]);
    reset();
    await root.rerender(<SyncIcon view={view("cloud_off")} size={16} />);
    expect(moves.filter((m) => m.how !== "set")).toEqual([]);
    await root.unmount();
  });

  it("stays still under reduced motion", async () => {
    phone.reduced = true;
    const root = await mount(<SyncIcon view={view("sync")} size={16} />);
    expect(moves).toEqual([]);
    await root.unmount();
  });
});

describe("the dock", () => {
  const dock = (selected: "index" | "plan") => (
    <Dock selected={selected} onPress={() => true} />
  );
  /** The labels' widths, as the hidden copies measure them. */
  const measured = () =>
    live(() => {
      for (const { props } of labels)
        (props.onLayout as (e: object) => void)({
          nativeEvent: { layout: { width: 60 } },
        });
    });

  it("takes its place at once when measured; only a switch moves it", async () => {
    const root = await mount(dock("index"));
    await measured();
    expect(moves.filter((m) => m.how !== "set")).toEqual([]);
    reset();
    await root.rerender(dock("plan"));
    const stiff = moves.filter(
      (m) => m.config.stiffness === motion.expressive.spatialFast.stiffness,
    );
    // The pill's place and width, and the icons that make room for it.
    expect(stiff.length).toBeGreaterThanOrEqual(2);
    // The label left goes within the exit, the new one fades in.
    expect(moves).toContainEqual(
      expect.objectContaining({ how: "timing", to: 0 }),
    );
    await root.unmount();
  });

  it("reduced: nothing slides, the pill and the labels cross-fade", async () => {
    phone.reduced = true;
    const root = await mount(dock("index"));
    await measured();
    phone.reduced = true;
    moves.length = 0;
    await root.rerender(dock("plan"));
    const played = moves.filter((m) => m.how !== "set");
    expect(played.length).toBeGreaterThan(0);
    for (const m of played) {
      expect([0, 1]).toContain(m.to);
      expect(m.config.reduceMotion).toBe("never");
    }
    await root.unmount();
  });
});
