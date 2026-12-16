// The hero figure at 200 % (Phase 7, G-9): its _€_ or cents dropped to a
// second line, and a long figure broke between two digits. The figure is
// measured on one line, however wide, and steps down until it fits the card,
// past the design's 44sp when it has to. Android scales small sizes more
// than large ones, so each step is measured again at its own size.
import type { HeroView, MonthKey } from "@pocket/shared";
import { type ReactNode, type Ref, useImperativeHandle } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten } from "@/test/native-host";

type Props = {
  style?: unknown;
  children?: ReactNode;
  onTextLayout?: (e: unknown) => void;
  onLayout?: (e: unknown) => void;
  numberOfLines?: number;
  ref?: Ref<unknown>;
};
/**
 * What a layout read during the commit answers, as React Native's
 * `getBoundingClientRect` does on a device; null: no such answer, the
 * events alone.
 */
const layout = vi.hoisted(() => ({
  widthOf: null as null | ((props: unknown) => number),
}));
/** The last render's Text and View props, in order. */
const drawn = vi.hoisted(() => ({
  texts: [] as unknown[],
  views: [] as unknown[],
}));

vi.mock("react-native", async () => {
  const { reactNative, Text, View } = await import("@/test/native-host");
  const rectOf = (props: Props) => ({
    getBoundingClientRect: () => ({ width: layout.widthOf?.(props) ?? 0 }),
  });
  return {
    ...reactNative,
    Text: (props: Props) => {
      drawn.texts.push(props);
      useImperativeHandle(props.ref, () => rectOf(props));
      return <Text {...props} />;
    },
    View: (props: Props) => {
      drawn.views.push(props);
      useImperativeHandle(props.ref, () => rectOf(props));
      return <View {...props} />;
    },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain: Record<string, () => unknown> = {};
  for (const name of [
    "springify",
    "damping",
    "stiffness",
    "mass",
    "reduceMotion",
    "duration",
  ])
    chain[name] = () => chain;
  return {
    default: { View, Text },
    FadeIn: chain,
    LinearTransition: chain,
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_: number, value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", () => ({
  default: () => null,
  Defs: () => null,
  Pattern: () => null,
  Rect: () => null,
}));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../splash/target", () => ({ useSplashTarget: () => {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/PocketShape", () => ({
  PocketShape: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HomeHero, nextHeroSize } = await import("./HomeHero");

const hero = (text: string) =>
  ({
    label: "Reste à dépenser",
    amount: -1,
    text,
    look: "over",
    summary: null,
    sentence: null,
    status: null,
    lateChange: null,
    button: null,
    shortfall: 0,
    spoken: "",
    hint: "",
  }) as HeroView;

const draw = (text: string, month = "2026-12") => (
  <HomeHero
    // As Home mounts it: each month its own.
    key={month}
    hero={hero(text)}
    month={month as MonthKey}
    writeKey="k"
    onDetails={() => {}}
    onMove={() => {}}
    splashTarget={false}
  />
);

const sizeOf = (p: Props) => Number(flatten(p.style).fontSize);
const measureText = () =>
  (drawn.texts as Props[]).filter((p) => p.onTextLayout).at(-1);
/** The figure at each render: the hero-face texts that aren't the measure. */
const figures = () =>
  (drawn.texts as Props[]).filter(
    (p) =>
      !p.onTextLayout && flatten(p.style).fontFamily === "PocketHero-SemiBold",
  );
const figure = () => figures().at(-1);

/** The card's content in a 360dp window: 360 − 2 × 16 wide. */
const CARD = 328;
/** Less the card's 16dp and the swipe's 12dp a side. */
const ROOM = CARD - 32 - 24;

/** Lays the card out, then answers each measure with `widthAt(size)`. */
async function settle(text: string, widthAt: (size: number) => number) {
  drawn.texts = [];
  drawn.views = [];
  const root = await mount(draw(text));
  const content = (drawn.views as Props[]).find((p) => p.onLayout);
  await live(() =>
    content?.onLayout?.({ nativeEvent: { layout: { width: CARD } } }),
  );
  return { root, size: await measured(widthAt) };
}

/** Answers the pending measures, then the figure's settled size. */
async function measured(widthAt: (size: number) => number) {
  for (let i = 0; i < 12; i++) {
    const before = measureText();
    if (!before) throw new Error("nothing measures the figure");
    await live(() =>
      before.onTextLayout?.({
        nativeEvent: { lines: [{ width: widthAt(sizeOf(before)) }] },
      }),
    );
    if (measureText() === before) break;
  }
  const last = figure();
  if (!last) throw new Error("no figure");
  return sizeOf(last);
}

describe("the hero figure at large text", () => {
  beforeEach(() => {
    device.fontScale = 2;
  });

  it("goes under 44sp when 44sp doesn't fit, the cents still on its line", async () => {
    // 9dp wide for each sp: 396 at 44sp for 272 of room, 270 at 30sp.
    expect((await settle("−458 627,92 €", (s) => s * 9)).size).toBe(30);
    const { children } = figure() as { children: ReactNode[] };
    // The euros, then the cents' nested text: one line, not two texts.
    expect(children.at(-1)).not.toBe("");
  });

  it("measures each step: a smaller size can scale more than the one before", async () => {
    // As Android's curve: 5dp a sp at 64, growing as the size drops.
    const widthAt = (s: number) => s * (5 + (64 - s) * 0.04);
    const { size } = await settle("−3 190,95 €", widthAt);
    expect(widthAt(size)).toBeLessThanOrEqual(ROOM);
    expect(widthAt(size + 2)).toBeGreaterThan(ROOM);
  });

  it("keeps the full size when the figure fits", async () => {
    device.fontScale = 1;
    expect((await settle("785,65 €", (s) => s * 4)).size).toBe(64);
  });

  it("measures on one line: room for any figure, not the card's width", async () => {
    await mount(draw("−458 627,92 €"));
    const wide = (drawn.views as Props[]).some(
      (p) => Number(flatten(p.style).width) >= 2000,
    );
    expect(wide).toBe(true);
  });
});

// G-33: each change of figure drew it at full size again, then shrank it, the
// page under it moving twice.
describe("a figure that changes", () => {
  it("keeps the fitted size until the new one is known, then takes it at once", async () => {
    const { root, size } = await settle("−3 190,95 €", (s) => s * 8);
    expect(size).toBe(34);
    drawn.texts = [];
    await root.rerender(draw("−3 200,95 €"));
    await measured((s) => s * 8);
    expect(new Set(figures().map(sizeOf))).toEqual(new Set([34]));
    // Shorter, it grows: in one step, never through the full size.
    drawn.texts = [];
    await root.rerender(draw("−31,95 €"));
    await measured((s) => s * 5);
    expect([...new Set(figures().map(sizeOf))]).toEqual([34, 54]);
    await root.unmount();
  });

  it("measures the new figure from the full size", async () => {
    const { root } = await settle("−3 190,95 €", (s) => s * 8);
    drawn.texts = [];
    await root.rerender(draw("785,65 €"));
    const first = (drawn.texts as Props[]).find((p) => p.onTextLayout);
    expect(first && sizeOf(first)).toBe(64);
    await root.unmount();
  });
});

// A figure too wide for the size before it wrapped at that size, and a month
// change mounts a new hero: both drew it big, then small.
describe("a figure wider than the one before, or another month's", () => {
  beforeEach(() => {
    device.fontScale = 2;
  });

  it("stays on one line until its size is known", async () => {
    const { root, size } = await settle("785,65 €", (s) => s * 4);
    expect(size).toBe(64);
    drawn.texts = [];
    await root.rerender(draw("−3 190,95 €"));
    expect(figures().map((p) => [sizeOf(p), p.numberOfLines])).toEqual(
      figures().map(() => [64, 1]),
    );
    expect(await measured((s) => s * 8)).toBe(34);
    // Its size known, nothing may be cut.
    expect(figure()?.numberOfLines).toBeUndefined();
    await root.unmount();
  });

  it("another month's starts at the size the last one had, on one line", async () => {
    const { root, size } = await settle("−3 190,95 €", (s) => s * 8);
    expect(size).toBe(34);
    drawn.texts = [];
    await root.rerender(draw("−3 200,95 €", "2026-11"));
    expect(new Set(figures().map(sizeOf))).toEqual(new Set([34]));
    expect(figure()?.numberOfLines).toBe(1);
    await root.unmount();
  });
});

describe("the size read while the figure is laid out, before it shows", () => {
  /** Every Text 8dp wide a sp, the card `CARD` less its padding. */
  const widthOf = (p: unknown) => {
    const { fontSize } = flatten((p as Props).style);
    return fontSize === undefined ? CARD : Number(fontSize) * 8;
  };
  afterEach(() => {
    layout.widthOf = null;
  });

  it("a wider figure and another month's are drawn at their size, no event needed", async () => {
    device.fontScale = 2;
    layout.widthOf = (p) => {
      const at = flatten((p as Props).style).fontSize;
      return at === undefined ? CARD : Number(at) * 4;
    };
    const root = await mount(draw("785,65 €"));
    expect(sizeOf(figure() as Props)).toBe(64);
    layout.widthOf = widthOf;
    await root.rerender(draw("−3 190,95 €"));
    expect(sizeOf(figure() as Props)).toBe(34);
    expect(figure()?.numberOfLines).toBeUndefined();
    await root.rerender(draw("−3 200,95 €", "2026-11"));
    expect(sizeOf(figure() as Props)).toBe(34);
    expect(figure()?.numberOfLines).toBeUndefined();
    await root.unmount();
  });
});

describe("nextHeroSize", () => {
  it("is the 2sp steps of before down to 44sp", () => {
    expect(nextHeroSize(64, 300, 272)).toBe(58);
    expect(nextHeroSize(64, 272, 272)).toBe(64);
  });

  it("goes on past 44sp, to 22sp at the least", () => {
    expect(nextHeroSize(64, 500, 272)).toBe(34);
    expect(nextHeroSize(44, 280, 272)).toBe(42);
    expect(nextHeroSize(64, 9000, 272)).toBe(22);
  });

  it("stays put before anything is measured", () => {
    expect(nextHeroSize(64, 0, 272)).toBe(64);
    expect(nextHeroSize(64, 300, -24)).toBe(64);
  });
});
