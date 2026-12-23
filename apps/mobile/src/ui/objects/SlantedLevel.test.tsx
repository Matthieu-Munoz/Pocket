// A level slides for the person's own change; any other fades in where the
// old one fades out (06-motion, principles 1 and 2; motion round, M4).
import { motion } from "@pocket/tokens";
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
vi.mock("react-native-svg", () => import("./testing").then((m) => m.svg));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { levelOffset, SlantedLevel } = await import("./SlantedLevel");

const bar = (level: number, props: object = {}) => (
  <SlantedLevel level={level} color="green" slant={8} {...props} />
);
const at = (level: number, width = 200) => levelOffset(level, width, 8);
/** The levels drawn last, oldest first. */
const levels = (n: number) =>
  drawn
    .filter((d) => d.type === "Animated.View")
    .slice(-n)
    .map((d) => flatten(d.props.style).transform);
async function laidOut(level: number, props?: object) {
  const root = await mount(bar(level, props));
  await wide(200);
  reset();
  return root;
}
const wide = (width: number) =>
  live(() => {
    const track = drawn.findLast((d) => d.props.onLayout);
    if (!track) throw new Error("no track");
    (track.props.onLayout as (e: object) => void)({
      nativeEvent: { layout: { width, height: 40 } },
    });
  });

beforeEach(() => {
  vi.useFakeTimers();
  // The last test's own change is over.
  vi.advanceTimersByTime(1000);
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("SlantedLevel", () => {
  it("rests on arrival, and in a track of another size", async () => {
    const root = await mount(bar(0.5));
    await wide(200);
    await wide(300);
    expect(moves.filter((m) => m.how !== "set")).toEqual([]);
    await root.unmount();
  });

  it("the person's own change slides there, with no overshoot", async () => {
    const root = await laidOut(0.5);
    noteOwnChange();
    await root.rerender(bar(0.25));
    const [slide, ...rest] = moves.filter((m) => m.how !== "set");
    expect(rest).toEqual([]);
    expect(slide).toMatchObject({
      how: "spring",
      to: at(0.25),
      config: {
        stiffness: motion.standard.spatialDefault.stiffness,
        overshootClamping: true,
      },
    });
    await root.unmount();
  });

  it("a sync's fades in where the old one fades out", async () => {
    const root = await laidOut(0.5);
    await root.rerender(bar(0.25));
    expect(played().filter(([how]) => how === "spring")).toEqual([
      ["spring", 1],
      ["spring", 0],
    ]);
    expect(levels(2)).toEqual([
      [{ translateX: at(0.5) }],
      [{ translateX: at(0.25) }],
    ]);
    drawn.length = 0;
    await live(() =>
      vi.advanceTimersByTime(motion.web.effectsDefault.duration),
    );
    expect(levels(5)).toHaveLength(1);
    await root.unmount();
  });

  it("the screen can say whose it is; reduced, even an own one fades", async () => {
    const own = await laidOut(0.5, { own: true });
    await own.rerender(bar(0.25, { own: true }));
    expect(moves.filter((m) => m.how === "spring")).toHaveLength(1);
    await own.unmount();
    reset();
    phone.reduced = true;
    const root = await laidOut(0.5, { own: true });
    phone.reduced = true;
    await root.rerender(bar(0.25, { own: true }));
    const fades = moves.filter((m) => m.how === "spring");
    expect(fades.map((m) => m.to).sort()).toEqual([0, 1]);
    for (const m of fades) expect(m.config.reduceMotion).toBe("never");
    await root.unmount();
  });
});
