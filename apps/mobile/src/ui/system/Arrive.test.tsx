import { motion } from "@pocket/tokens";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import {
  animatedView,
  drawn,
  moves,
  phone,
  played,
  reset,
} from "@/test/motion-host";

const screen = vi.hoisted(() => ({ focused: true, chosen: true }));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("./screen-shown", () => ({
  useScreenShown: () => ({ ...screen }),
  useBackNow: () => () => false,
}));

const { Arrival, Arrive } = await import("./Arrive");

const page = (rows: number, ready = true) => (
  <Arrival ready={ready}>
    {Array.from({ length: rows }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: rows of a test
      <Arrive key={i} index={i}>
        {null}
      </Arrive>
    ))}
  </Arrival>
);

beforeEach(() => {
  reset();
  Object.assign(screen, { focused: true, chosen: true });
});
afterEach(() => void vi.useRealTimers());

describe("Arrive", () => {
  it("rows rise 8 dp and fade in, 20 ms apart", async () => {
    const root = await mount(page(2));
    expect(moves.map((m) => [m.to, m.after, m.config.stiffness])).toEqual([
      [1, 0, motion.expressive.effectsDefault.stiffness],
      [0, 0, motion.standard.spatialDefault.stiffness],
      [1, 20, motion.expressive.effectsDefault.stiffness],
      [0, 20, motion.standard.spatialDefault.stiffness],
    ]);
    await root.unmount();
  });

  it("the ninth row and the next arrive with the eighth", async () => {
    const root = await mount(page(10));
    expect(Math.max(...moves.map((m) => m.after))).toBe(140);
    await root.unmount();
  });

  it("two hundred rows start what eight do: those after the eighth share its motion", async () => {
    const root = await mount(page(200));
    expect(moves).toHaveLength(16);
    played();
    Object.assign(screen, { focused: false, chosen: false });
    await root.rerender(page(200));
    Object.assign(screen, { focused: true, chosen: true });
    await root.rerender(page(200));
    expect(moves.filter((m) => m.how === "spring")).toHaveLength(16);
    await root.unmount();
  });

  it("a late row past the eighth is at its place, then arrives with the tab", async () => {
    const root = await mount(page(20));
    played();
    drawn.length = 0;
    await root.rerender(page(21));
    expect(moves).toEqual([]);
    expect(animatedView().style).toMatchObject({
      opacity: 1,
      transform: [{ translateY: 0 }],
    });
    Object.assign(screen, { focused: false, chosen: false });
    await root.rerender(page(21));
    Object.assign(screen, { focused: true, chosen: true });
    await root.rerender(page(21));
    expect(moves.filter((m) => m.how === "spring")).toHaveLength(16);
    await root.unmount();
  });

  it("reduced: rows past the eighth share one fade, still", async () => {
    phone.reduced = true;
    const root = await mount(page(30));
    expect(moves.filter((m) => m.how !== "set")).toHaveLength(8);
    expect(moves.every((m) => m.to === 1 || m.how === "set")).toBe(true);
    expect(animatedView().style).toMatchObject({
      transform: [{ translateY: 0 }],
    });
    await root.unmount();
  });

  it("a row that comes later (a scroll, a sync) is at its place", async () => {
    const root = await mount(page(1));
    played();
    await root.rerender(page(2));
    expect(moves).toEqual([]);
    expect(animatedView().style).toMatchObject({ opacity: 1 });
    await root.unmount();
  });

  it("nothing plays on the way back; a change of tab plays all of it again", async () => {
    const root = await mount(page(1));
    played();
    screen.focused = false;
    await root.rerender(page(1));
    screen.focused = true;
    await root.rerender(page(1));
    expect(moves).toEqual([]);
    Object.assign(screen, { focused: false, chosen: false });
    await root.rerender(page(1));
    Object.assign(screen, { focused: true, chosen: true });
    await root.rerender(page(1));
    expect(played()).toEqual([
      ["set", 0],
      ["set", motion.offset.arrive],
      ["spring", 1],
      ["spring", 0],
    ]);
    await root.unmount();
  });

  it("arrives once the content is ready, in the skeleton's place", async () => {
    const root = await mount(page(1, false));
    expect(moves).toEqual([]);
    await root.rerender(page(1));
    expect(played()).toEqual([
      ["set", 0],
      ["set", motion.offset.arrive],
      ["spring", 1],
      ["spring", 0],
    ]);
    await root.unmount();
  });

  it("reduced: every row fades together over 150 ms, none moves", async () => {
    phone.reduced = true;
    const root = await mount(page(3));
    expect(moves).toHaveLength(3);
    for (const m of moves)
      expect(m).toMatchObject({
        to: 1,
        after: 0,
        config: { duration: 150, reduceMotion: "never" },
      });
    await root.unmount();
  });

  it("outside an Arrival it is a plain row", async () => {
    const root = await mount(<Arrive index={0}>{null}</Arrive>);
    expect(moves).toEqual([]);
    expect(animatedView().style).toMatchObject({ opacity: 1 });
    await root.unmount();
  });
});
