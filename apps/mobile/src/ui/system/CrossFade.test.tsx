import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  asked,
  drawn,
  isDriven,
  layOut,
  leavingTexts,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { noteOwnChange } from "../own-change";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));

vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { CrossFade } = await import("./CrossFade");

const amount = (cents: number, props: object = {}) => (
  <CrossFade value={cents} {...props}>
    <Text>{`${cents}`}</Text>
  </CrossFade>
);
const marks = () => drawn.filter((d) => d.props.testID === "amount-mark");
/** The layers of the last drawing, oldest first. */
const layers = (n: number) =>
  drawn
    .filter(
      (d) => d.type === "Animated.View" && d.props.testID !== "amount-mark",
    )
    .slice(-n)
    .map((d) => ({
      hidden: d.props.importantForAccessibility === "no-hide-descendants",
      style: flatten(d.props.style),
    }));

beforeEach(() => {
  reset();
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

describe("CrossFade", () => {
  it("is still on arrival and when it draws the same value again", async () => {
    const root = await mount(amount(100));
    await root.rerender(amount(100));
    expect(moves).toEqual([]);
    expect(drawn.at(-1)?.props.importantForAccessibility).toBeUndefined();
    await root.unmount();
  });

  // Each amount of a long list would cost every icon's drawing one more.
  it("a value at rest is a plain view, animated once it changes", async () => {
    const driven = () =>
      drawn
        .filter((d) => d.type === "Animated.View")
        .map((d) => isDriven(d.props));
    const root = await mount(amount(100));
    expect(driven()).toEqual([]);
    expect(asked.styles).toBe(0);
    await root.rerender(amount(250));
    expect(driven().slice(-2)).toEqual([true, true]);
    await root.unmount();
  });

  it("a value that was at rest leaves with its own words, at its own width", async () => {
    const root = await mount(amount(100));
    await layOut(20, 72);
    await root.rerender(amount(250));
    expect(leavingTexts()).toEqual(["100"]);
    expect(layers(2)[0]?.style).toMatchObject({
      position: "absolute",
      width: 72,
    });
    await root.unmount();
  });

  it("fades the old value out over the new one, in place, out of TalkBack", async () => {
    const root = await mount(amount(100));
    await root.rerender(amount(250));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    const [old, now] = layers(2);
    expect(old).toMatchObject({
      hidden: true,
      style: { position: "absolute" },
    });
    expect(now?.hidden).toBe(false);
    expect(now?.style.position).toBeUndefined();
    drawn.length = 0;
    await live(() =>
      vi.advanceTimersByTime(motion.web.effectsDefault.duration),
    );
    expect(layers(5)).toHaveLength(1);
    await root.unmount();
  });

  it("a change made here also moves 4 dp the way it went, highlighted", async () => {
    const root = await mount(amount(100));
    noteOwnChange();
    drawn.length = 0;
    await root.rerender(amount(250));
    // The new one starts below and comes up.
    expect(
      drawn.some(
        (d) =>
          JSON.stringify(flatten(d.props.style).transform) ===
          JSON.stringify([{ translateY: motion.offset.change }]),
      ),
    ).toBe(true);
    // The mark is there at once, waits for the fade, then goes.
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 0, motion.web.effectsDefault.duration],
      ["spring", 1],
      ["spring", 0],
    ]);
    expect(flatten(marks()[0]?.props.style)).toMatchObject({
      backgroundColor: themeFor("light").pocket.highlight,
      opacity: 1,
    });
    await root.unmount();
  });

  it("quiet: an own change only fades, unmarked", async () => {
    const root = await mount(amount(100, { quiet: true }));
    noteOwnChange();
    await root.rerender(amount(250, { quiet: true }));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    expect(marks()).toEqual([]);
    await root.unmount();
  });

  it("reduced: an own change fades and its mark shows, nothing moves", async () => {
    phone.reduced = true;
    const root = await mount(amount(100));
    noteOwnChange();
    await root.rerender(amount(250));
    for (const m of moves) expect(m.config.reduceMotion).toBe("never");
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 0, motion.web.effectsDefault.duration],
      ["spring", 1],
    ]);
    expect(marks()).not.toEqual([]);
    await root.unmount();
  });

  it("another scope is another figure, not a change", async () => {
    const root = await mount(amount(100, { scope: "2026-12" }));
    drawn.length = 0;
    await root.rerender(amount(250, { scope: "2027-01" }));
    expect(moves).toEqual([]);
    expect(leavingTexts()).toEqual([]);
    expect(shownTexts().at(-1)).toBe("250");
    await root.unmount();
  });
});
