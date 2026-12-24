import { motion } from "@pocket/tokens";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  animatedView,
  drawn,
  isDriven,
  moves,
  phone,
  played,
  reset,
} from "@/test/motion-host";

const screen = vi.hoisted(() => ({
  focused: true,
  chosen: true,
  back: false,
}));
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
  useBackNow: () => () => screen.back,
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

type Root = Awaited<ReturnType<typeof mount>>;
/** Another tab is chosen; `faded`, and has taken this one's place. */
async function leave(root: Root, rows: number, faded = true) {
  Object.assign(screen, { focused: false, chosen: false });
  await root.rerender(page(rows));
  if (faded) await live(() => vi.advanceTimersByTime(300));
}
async function comeBack(
  root: Root,
  rows: number,
  how: { focused?: boolean; back?: boolean; ready?: boolean } = {},
) {
  const { ready, ...shown } = how;
  Object.assign(screen, { focused: true, chosen: true }, shown);
  await root.rerender(page(rows, ready));
}
/** Where each row is: its opacity and how far below its place. */
async function places(root: Root, rows: number, ready?: boolean) {
  drawn.length = 0;
  await root.rerender(page(rows, ready));
  return drawn
    .filter((d) => d.type === "Animated.View")
    .map((d) => {
      const [, at] = d.props.style as [
        unknown,
        { opacity: number; transform: [{ translateY: number }] },
      ];
      return [at.opacity, at.transform[0].translateY];
    });
}
const all = (rows: number, place: [number, number]) =>
  Array.from({ length: rows }, () => place);
const REST: [number, number] = [1, 0];
const START: [number, number] = [0, motion.offset.arrive];

beforeEach(() => {
  vi.useFakeTimers();
  reset();
  Object.assign(screen, { focused: true, chosen: true, back: false });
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
    await leave(root, 200);
    played();
    await comeBack(root, 200);
    expect(moves.filter((m) => m.how === "spring")).toHaveLength(16);
    await root.unmount();
  });

  // Each row with an animated style costs every icon's drawing one more.
  it("a row far below the screen is a plain view, always at its place", async () => {
    const root = await mount(page(30));
    const rows = () => drawn.slice(-30).map((d) => isDriven(d.props));
    const plain = Array.from({ length: 30 }, (_, i) => i < 24);
    expect(rows()).toEqual(plain);
    await leave(root, 30);
    await comeBack(root, 30);
    expect(rows()).toEqual(plain);
    await root.unmount();
  });

  it("stays the kind it mounted as when rows come above it", async () => {
    const list = (from: number) => (
      <Arrival>
        {Array.from({ length: 30 - from }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows of a test
          <Arrive key={i + from} index={i}>
            {null}
          </Arrive>
        ))}
      </Arrival>
    );
    const root = await mount(list(10));
    drawn.length = 0;
    await root.rerender(list(0));
    // The twenty first drawn keep their motion, down to the thirtieth place.
    expect(drawn.slice(-20).every((d) => isDriven(d.props))).toBe(true);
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
    await leave(root, 21);
    expect(await places(root, 21)).toEqual(all(21, START));
    await comeBack(root, 21);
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
    await leave(root, 1);
    played();
    await comeBack(root, 1);
    expect(played()).toEqual([
      ["spring", 1],
      ["spring", 0],
    ]);
    await root.unmount();
  });

  // A row 8 dp down and transparent as its tab fades in has nothing to undo
  // on screen; one left there would be a blank page.
  describe("a tab come back to", () => {
    it("by the dock: ready out of sight, it only rises", async () => {
      const root = await mount(page(12));
      await leave(root, 12, false);
      expect(await places(root, 12)).toEqual(all(12, REST));
      await live(() => vi.advanceTimersByTime(300));
      expect(await places(root, 12)).toEqual(all(12, START));
      played();
      await comeBack(root, 12);
      expect(moves.filter((m) => m.how === "set")).toEqual([]);
      expect(moves).toHaveLength(16);
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });

    it.each<[string, Parameters<typeof comeBack>[2] & object]>([
      ["by back", { back: true }],
      ["under another screen", { focused: false }],
      ["to its skeleton", { ready: false }],
    ])("%s: at rest at once, nothing plays", async (_, how) => {
      const root = await mount(page(12));
      await leave(root, 12);
      played();
      await comeBack(root, 12, how);
      expect(moves.every((m) => m.how === "set")).toBe(true);
      expect(await places(root, 12, how.ready)).toEqual(all(12, REST));
      // Nor does it play once the rest is there.
      await comeBack(root, 12);
      expect(moves.every((m) => m.how === "set")).toBe(true);
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });

    it("in the middle of the fade: it never left its place", async () => {
      const root = await mount(page(12));
      played();
      await leave(root, 12, false);
      await live(() => vi.advanceTimersByTime(100));
      await comeBack(root, 12);
      await live(() => vi.advanceTimersByTime(1000));
      expect(moves).toEqual([]);
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });

    it("rows a sync added while it was hidden wait with the others", async () => {
      const root = await mount(page(6));
      await leave(root, 6);
      // One of its own, then some in the tail.
      expect(await places(root, 7)).toEqual(all(7, START));
      expect(await places(root, 12)).toEqual(all(12, START));
      played();
      await comeBack(root, 12);
      expect(moves.filter((m) => m.how === "set")).toEqual([]);
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });

    it("and are at rest with them when nothing arrives", async () => {
      const root = await mount(page(6));
      await leave(root, 6);
      await root.rerender(page(12));
      await comeBack(root, 12, { back: true });
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });

    it("with a row that comes in the same commit", async () => {
      const root = await mount(page(6));
      await leave(root, 6);
      await comeBack(root, 12, { back: true });
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });

    it("reduced: only the opacity waits, then one fade", async () => {
      phone.reduced = true;
      const root = await mount(page(12));
      await leave(root, 12);
      expect(await places(root, 12)).toEqual(all(12, [0, 0]));
      played();
      await comeBack(root, 12);
      expect(moves).toHaveLength(8);
      expect(moves.every((m) => m.how === "timing" && m.to === 1)).toBe(true);
      await root.unmount();
    });

    it("reduced since: nothing stays below its place", async () => {
      const root = await mount(page(12));
      await leave(root, 12);
      phone.reduced = true;
      await comeBack(root, 12);
      expect(await places(root, 12)).toEqual(all(12, REST));
      await root.unmount();
    });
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
    expect(drawn.map((d) => d.type)).toEqual(["View"]);
    await root.unmount();
  });
});
