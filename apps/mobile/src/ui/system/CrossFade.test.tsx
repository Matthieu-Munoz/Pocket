import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, moves, phone, played, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { noteOwnChange } from "../own-change";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));

const { CrossFade } = await import("./CrossFade");

const amount = (cents: number, props: object = {}) => (
  <CrossFade value={cents} {...props}>
    <Text>{`${cents}`}</Text>
  </CrossFade>
);
/** The layers of the last drawing, oldest first. */
const layers = (n: number) =>
  drawn
    .filter((d) => d.type === "Animated.View")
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
    expect(layers(1)[0]).toMatchObject({
      hidden: false,
      style: { opacity: 1 },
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

  it("a change made here also moves 4 dp the way it went", async () => {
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
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
      ["spring", 0],
    ]);
    await root.unmount();
  });

  it.each([
    ["quiet", { quiet: true }, false],
    ["reduced", {}, true],
  ])("%s: an own change only fades", async (_, props, reduced) => {
    phone.reduced = reduced;
    const root = await mount(amount(100, props));
    noteOwnChange();
    await root.rerender(amount(250, props));
    for (const m of moves) expect(m.config.reduceMotion).toBe("never");
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });

  it("another scope is another figure, not a change", async () => {
    const root = await mount(amount(100, { scope: "2026-12" }));
    drawn.length = 0;
    await root.rerender(amount(250, { scope: "2027-01" }));
    expect(moves).toEqual([]);
    expect(layers(5)).toHaveLength(1);
    await root.unmount();
  });
});
