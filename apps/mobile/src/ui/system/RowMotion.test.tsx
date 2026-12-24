import { motion } from "@pocket/tokens";
import { type ReactElement, useEffect } from "react";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  isDriven,
  layOut,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { noteOwnChange } from "../own-change";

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
vi.mock("./screen-shown", () => ({ useScreenShown: () => ({ ...screen }) }));

const { RowMotion, useRowMotion } = await import("./RowMotion");

const list = (...names: string[]) => (
  <RowMotion scope="2026-12">
    {names.map((name) => (
      <Text key={name}>{name}</Text>
    ))}
  </RowMotion>
);
const mounted: string[] = [];
const Row = ({ name }: { name: string }) => {
  useEffect(() => void mounted.push(name), [name]);
  return <Text>{name}</Text>;
};
/** A list that keeps its rows from one scope to another, but for `head`. */
const List = ({ of, names }: { of: string; names: string[] }) => {
  const rows: ReactElement[] = useRowMotion({
    scope: of,
    stays: (key) => key !== ".$head",
    children: names.map((name) => <Row key={name} name={name} />),
  });
  return rows;
};
const frames = () => drawn.filter((d) => d.type === "Animated.View");
/** Longer than anything a row plays. */
const later = () => live(() => vi.advanceTimersByTime(1000));

beforeEach(async () => {
  vi.useFakeTimers();
  // The last test's own change is over.
  vi.advanceTimersByTime(1000);
  reset();
  Object.assign(screen, { focused: true, chosen: true });
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("RowMotion", () => {
  it("rests on arrival and on a redraw", async () => {
    const root = await mount(list("a", "b"));
    await root.rerender(list("a", "b"));
    expect(moves).toEqual([]);
    await root.unmount();
  });

  // An animated style on every row of a long list costs each icon's drawing
  // a pass over all of them: seconds, on a month of 200 operations.
  it("a row at rest is a plain view, animated only once it leaves", async () => {
    const animated = () => frames().map((d) => isDriven(d.props));
    const root = await mount(list("a", "b"));
    await root.rerender(list("a", "b"));
    expect(new Set(animated())).toEqual(new Set([false]));
    await layOut(56);
    drawn.length = 0;
    noteOwnChange();
    await root.rerender(list("a"));
    expect(animated().slice(-2)).toEqual([false, true]);
    await root.unmount();
  });

  // Mounting a month's 200 rows again for a filter blanks the list for seconds.
  it("another scope mounts its rows anew, but for those that stay", async () => {
    const root = await mount(<List of="" names={["head", "a", "b"]} />);
    mounted.length = 0;
    await root.rerender(<List of="outings" names={["head", "b", "c"]} />);
    expect(mounted.sort()).toEqual(["c", "head"]);
    expect(moves).toEqual([]);
    expect(shownTexts().slice(-3)).toEqual(["head", "b", "c"]);
    await root.unmount();
  });

  it("the person's new row opens its height, then its content fades in", async () => {
    const root = await mount(list("a"));
    noteOwnChange();
    await root.rerender(list("a", "b"));
    await layOut(56);
    expect(played()).toEqual([
      ["set", 56],
      ["spring", 56],
      ["spring", 1, motion.webStandard.spatialFast.duration],
    ]);
    await root.unmount();
  });

  it("the person's removed row fades, then closes, within 150 ms", async () => {
    const root = await mount(list("a", "b"));
    await layOut(56);
    noteOwnChange();
    await root.rerender(list("a"));
    const out = moves.filter((m) => m.how === "timing");
    expect(out.map((m) => [m.to, m.after, m.config.duration])).toEqual([
      [0, 0, 75],
      [0, 75, 75],
    ]);
    expect(shownTexts().at(-1)).toBe("b");
    drawn.length = 0;
    await live(() => vi.advanceTimersByTime(150));
    expect(frames()).toHaveLength(1);
    await root.unmount();
  });

  it("a sync's rows only fade: in at their place, out over what replaced them", async () => {
    const root = await mount(list("a"));
    await root.rerender(list("a", "b"));
    expect(played()).toEqual([["spring", 1]]);
    expect(flatten(frames().at(-1)?.props.style).height).toBeUndefined();
    // b is laid out at its place, then the sync takes it away.
    const frame = frames().at(-1)?.props.onLayout as (e: unknown) => void;
    await live(() =>
      frame({
        nativeEvent: { layout: { x: 0, y: 56, width: 320, height: 56 } },
      }),
    );
    await layOut(56);
    await root.rerender(list("a"));
    expect(played()).toEqual([["spring", 0]]);
    expect(flatten(frames().at(-1)?.props.style)).toMatchObject({
      position: "absolute",
      top: 56,
      left: 0,
      width: 320,
      height: 56,
    });
    await root.unmount();
  });

  it("side by side, rows only fade, in the box they are given", async () => {
    const grid = (...names: string[]) => (
      <RowMotion scope="" cell={() => ({ width: "50%" })}>
        {names.map((name) => (
          <Text key={name}>{name}</Text>
        ))}
      </RowMotion>
    );
    const root = await mount(grid("a"));
    noteOwnChange();
    await root.rerender(grid("a", "b"));
    expect(played()).toEqual([["spring", 1]]);
    expect(flatten(frames().at(-1)?.props.style)).toMatchObject({
      width: "50%",
    });
    await root.unmount();
  });

  it.each([80, 40])(
    "an own row laid out at %i dp while covered has that height on return",
    async (tall) => {
      const root = await mount(list("a"));
      noteOwnChange();
      await root.rerender(list("a", "b"));
      await layOut(56);
      await later();
      screen.focused = false;
      await root.rerender(list("a", "b"));
      played();
      await layOut(tall);
      // At rest: nothing is left to play in view.
      expect(played()).toEqual([
        ["set", tall],
        ["set", tall],
      ]);
      screen.focused = true;
      await root.rerender(list("a", "b"));
      await later();
      expect(played()).toEqual([]);
      expect(flatten(frames().at(-1)?.props.style)).toMatchObject({
        height: tall,
        opacity: 1,
      });
      await root.unmount();
    },
  );

  it.each([
    ["before its exit shows", 0],
    ["halfway through it", 75],
  ])(
    "a removed row put back under another screen, %s, is in view on return",
    async (_, after) => {
      const root = await mount(list("a", "b"));
      await layOut(56);
      if (after === 0) screen.focused = false;
      noteOwnChange();
      await root.rerender(list("a"));
      await live(() => vi.advanceTimersByTime(after));
      screen.focused = false;
      await root.rerender(list("a"));
      await later();
      noteOwnChange();
      await root.rerender(list("a", "b"));
      screen.focused = true;
      await root.rerender(list("a", "b"));
      await later();
      drawn.length = 0;
      await root.rerender(list("a", "b"));
      expect(frames()).toHaveLength(2);
      const row = flatten(frames().at(-1)?.props.style);
      expect(row.opacity).toBe(1);
      expect(row.height ?? 56).toBe(56);
      await root.unmount();
    },
  );

  it("across a strip, the person's row opens and closes its width", async () => {
    const strip = (...names: string[]) => (
      <RowMotion scope="" across gap={8}>
        {names.map((name) => (
          <Text key={name}>{name}</Text>
        ))}
      </RowMotion>
    );
    const wide = () =>
      live(() => {
        for (const { type, props } of [...drawn])
          if (type === "View" && props.onLayout)
            (props.onLayout as (e: object) => void)({
              nativeEvent: { layout: { width: 180, height: 90 } },
            });
      });
    const root = await mount(strip("a"));
    noteOwnChange();
    await root.rerender(strip("a", "b"));
    expect(flatten(frames().at(-1)?.props.style)).toMatchObject({
      width: 0,
      marginRight: -8,
    });
    // Exactly 0 wide, Yoga lays its content out 0 wide: it would never open.
    expect(flatten(frames().at(-1)?.props.style).minWidth ?? 0).toBeGreaterThan(
      0,
    );
    await wide();
    expect(played()).toContainEqual(["spring", 180]);
    noteOwnChange();
    await root.rerender(strip("a"));
    const out = moves.filter((m) => m.how === "timing");
    expect(out.map((m) => [m.to, m.after])).toEqual([
      [0, 0],
      [0, 75],
    ]);
    await root.unmount();
  });

  // A day's strip holds its tickets' own: at a width it was given it would
  // follow them a frame late, and the next day would cover its last ticket.
  it("across a strip, a row that has opened has its content's own width", async () => {
    const strip = (...names: string[]) => (
      <RowMotion scope="" across gap={8}>
        {names.map((name) => (
          <Text key={name}>{name}</Text>
        ))}
      </RowMotion>
    );
    const frame = () => flatten(frames().at(-1)?.props.style);
    const root = await mount(strip("a"));
    noteOwnChange();
    await root.rerender(strip("a", "b"));
    await layOut(90, 180);
    expect(frame().width).not.toBe("auto");
    await later();
    expect(frame()).toMatchObject({ width: "auto", marginRight: 0 });
    // Taken away, it closes from the width it has.
    noteOwnChange();
    await root.rerender(strip("a"));
    expect(frame().width).not.toBe("auto");
    expect(moves.filter((m) => m.how === "timing").map((m) => m.to)).toEqual([
      0, 0,
    ]);
    await root.unmount();
  });

  it("under another screen, an own change waits for the list to show again", async () => {
    const root = await mount(list("a"));
    screen.focused = false;
    noteOwnChange();
    await root.rerender(list("a", "b"));
    await layOut(56);
    await later();
    expect(moves).toEqual([]);
    screen.focused = true;
    await root.rerender(list("a", "b"));
    expect(played()).toEqual([
      ["set", 56],
      ["spring", 56],
      ["spring", 1, motion.webStandard.spatialFast.duration],
    ]);
    await root.unmount();
  });

  it("on a tab that isn't shown, everything is in place at once", async () => {
    const root = await mount(list("a", "b"));
    await layOut(56);
    Object.assign(screen, { focused: false, chosen: false });
    noteOwnChange();
    drawn.length = 0;
    await root.rerender(list("a"));
    await root.rerender(list("a"));
    expect(moves.filter((m) => m.how !== "set")).toEqual([]);
    drawn.length = 0;
    await root.rerender(list("a"));
    expect(frames()).toHaveLength(1);
    await root.unmount();
  });

  it("reduced: rows fade in and out, nothing moves", async () => {
    phone.reduced = true;
    const root = await mount(list("a"));
    noteOwnChange();
    await root.rerender(list("a", "b"));
    await layOut(56);
    await root.rerender(list("a"));
    expect(moves.map((m) => [m.to, m.config.reduceMotion])).toEqual([
      [1, "never"],
      [0, "never"],
    ]);
    await root.unmount();
  });
});
