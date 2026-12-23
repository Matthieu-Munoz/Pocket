import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { drawn, moves, phone, played, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));

const { SharedAxis } = await import("./SharedAxis");

const month = (at: number, props: object = {}) => (
  <SharedAxis at={at} direction={(from, to) => (to > from ? 1 : -1)} {...props}>
    <Text>{`${at}`}</Text>
  </SharedAxis>
);
type Exit = (v: object) => {
  initialValues: object;
  animations: {
    opacity: { to: number; config: Record<string, unknown> };
    transform?: { translateX: { to: number } }[];
  };
};
const exits = () =>
  drawn.flatMap((d) =>
    d.props.exiting ? [(d.props.exiting as Exit)({})] : [],
  );
const slidFrom = (x: number) =>
  drawn.some(
    (d) =>
      JSON.stringify(flatten(d.props.style).transform) ===
      JSON.stringify([{ translateX: x }]),
  );

beforeEach(reset);

describe("SharedAxis", () => {
  it("is still when first drawn, and leaves with its screen without a motion", async () => {
    const root = await mount(month(1));
    expect(moves).toEqual([]);
    expect(exits()).toEqual([]);
    await root.unmount();
  });

  it.each([
    [2, 30],
    [0, -30],
  ])(
    "to %s: comes in from %s, the old one leaves the other way",
    async (to, x) => {
      const root = await mount(month(1));
      drawn.length = 0;
      await root.rerender(month(to));
      expect(slidFrom(x)).toBe(true);
      expect(moves.map((m) => [m.to, m.config.stiffness])).toEqual([
        [1, motion.expressive.effectsDefault.stiffness],
        [0, motion.expressive.spatialDefault.stiffness],
      ]);
      // The old content was told its way out before it went, still its own.
      const [exit] = exits();
      expect(exit?.animations.transform?.[0]?.translateX.to).toBe(-x);
      expect(exit?.animations.opacity).toMatchObject({
        to: 0,
        config: { duration: 150, reduceMotion: "never" },
      });
      await root.unmount();
    },
  );

  it("the leaving content is the old one, inert", async () => {
    const root = await mount(month(1));
    drawn.length = 0;
    await root.rerender(month(2));
    const leaving = drawn.find((d) => d.props.exiting);
    expect(leaving?.props.pointerEvents).toBe("none");
    expect(leaving?.props.importantForAccessibility).toBe(
      "no-hide-descendants",
    );
    await root.unmount();
  });

  it("reduced: both fade, neither slides", async () => {
    phone.reduced = true;
    const root = await mount(month(1));
    drawn.length = 0;
    await root.rerender(month(2));
    expect(slidFrom(30)).toBe(false);
    expect(moves.map((m) => [m.to, m.config.reduceMotion])).toEqual([
      [1, "never"],
    ]);
    expect(exits()[0]?.animations.transform).toBeUndefined();
    await root.unmount();
  });

  it("a view opened by a switch comes in from its side, once", async () => {
    const root = await mount(month(1, { enters: 1 }));
    expect(slidFrom(30)).toBe(true);
    expect(played()).toEqual([
      ["spring", 1],
      ["spring", 0],
    ]);
    await root.rerender(month(1));
    expect(moves).toEqual([]);
    await root.unmount();
  });
});
