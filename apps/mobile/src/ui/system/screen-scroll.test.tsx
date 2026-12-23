// `useRevealAboveDock` (home.lines.reveal-above-the-dock, D14.4): it
// measures the screen's scroll view and the opened line in the window and
// scrolls by `revealBy`, smoothly, or at once under reduced motion; off a
// screen, or when the line fits, it does nothing.
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const reduced = vi.hoisted(() => ({ current: false }));
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => reduced.current,
}));

const {
  ScreenScrollContext,
  SheetScrollContext,
  useRevealAboveDock,
  useScrollToOptions,
} = await import("./screen-scroll");
type ScreenScroll = import("./screen-scroll").ScreenScroll;

type Box = [number, number, number, number];
const node = (top: number) => ({
  measureInWindow: (done: (...b: Box) => void) => done(0, top, 360, 60),
});
function screen(scrollTo = vi.fn()): ScreenScroll {
  return {
    scrollY: { get: () => 40, value: 40 },
    bottomPadding: 120,
    scroller: {
      current: {
        scrollTo,
        measureInWindow: (done: (...b: Box) => void) => done(0, 100, 360, 700),
      },
    },
    bar: 0,
    setBar: () => {},
  } as unknown as ScreenScroll;
}

/** A line closing above: its bar, and what its panel still shows now. */
const closing = (bar: number, left: number) => ({
  node: {
    measureInWindow: (done: (...b: Box) => void) =>
      done(0, 200, 360, bar + left),
  },
  bar,
});
function Opener({
  top,
  tall,
  above,
}: {
  top: number;
  tall: number;
  above?: ReturnType<typeof closing>;
}) {
  const reveal = useRevealAboveDock();
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as an opening
  useEffect(() => reveal(node(top), tall, above), []);
  return null;
}

beforeEach(() => {
  reduced.current = false;
});

describe("useRevealAboveDock", () => {
  it("scrolls by the overrun plus space.4, smoothly", async () => {
    const scrollTo = vi.fn();
    const root = await mount(
      <ScreenScrollContext.Provider value={screen(scrollTo)}>
        <Opener top={450} tall={300} />
      </ScreenScrollContext.Provider>,
    );
    expect(scrollTo).toHaveBeenCalledWith({ y: 40 + 86, animated: true });
    await root.unmount();
  });

  it("scrolls at once under reduced motion", async () => {
    reduced.current = true;
    const scrollTo = vi.fn();
    const root = await mount(
      <ScreenScrollContext.Provider value={screen(scrollTo)}>
        <Opener top={450} tall={300} />
      </ScreenScrollContext.Provider>,
    );
    expect(scrollTo).toHaveBeenCalledWith({ y: 40 + 86, animated: false });
    await root.unmount();
  });

  it("does nothing when the line fits, or a closing panel above makes room", async () => {
    const scrollTo = vi.fn();
    const root = await mount(
      <ScreenScrollContext.Provider value={screen(scrollTo)}>
        <Opener top={300} tall={300} />
        <Opener top={450} tall={300} above={closing(60, 200)} />
      </ScreenScrollContext.Provider>,
    );
    expect(scrollTo).not.toHaveBeenCalled();
    await root.unmount();
  });

  // Reduced motion: the line above has already closed when the opened one
  // is measured (its top is the settled one), so nothing more leaves.
  it("subtracts only what the closing panel above still shows", async () => {
    const scrollTo = vi.fn();
    const root = await mount(
      <ScreenScrollContext.Provider value={screen(scrollTo)}>
        <Opener top={450} tall={300} above={closing(60, 0)} />
      </ScreenScrollContext.Provider>,
    );
    expect(scrollTo).toHaveBeenCalledWith({ y: 40 + 86, animated: true });
    await root.unmount();
  });

  it("does nothing off a screen", async () => {
    const root = await mount(<Opener top={450} tall={300} />);
    await root.unmount();
  });
});

function Options({ top, tall }: { top: number; tall: number }) {
  const { row, scroll } = useScrollToOptions();
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as an opening
  useEffect(() => {
    row.current = node(top) as never;
    scroll(tall);
  }, []);
  return null;
}

describe("useScrollToOptions", () => {
  it("scrolls the screen by what runs past its bottom, less space.4", async () => {
    const scrollTo = vi.fn();
    const root = await mount(
      <ScreenScrollContext.Provider value={screen(scrollTo)}>
        <Options top={600} tall={300} />
      </ScreenScrollContext.Provider>,
    );
    // 600 + 60 + 300 past 100 + 700 less 16.
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
      y: 40 + 176,
      animated: true,
    });
    await root.unmount();
  });

  /** A sheet over a screen: its area is `now` tall and can get to `most`. */
  const inSheet = async (now: number, most: number, tall: number) => {
    const behind = vi.fn();
    const scrollTo = vi.fn();
    const view = {
      scrollTo,
      measureInWindow: (done: (...b: Box) => void) => done(0, 200, 360, now),
    };
    const root = await mount(
      <ScreenScrollContext.Provider value={screen(behind)}>
        <SheetScrollContext.Provider
          value={
            { view: { current: view }, offset: { current: 30 }, most } as never
          }
        >
          <Options top={440} tall={tall} />
        </SheetScrollContext.Provider>
      </ScreenScrollContext.Provider>,
    );
    expect(behind).not.toHaveBeenCalled();
    await root.unmount();
    return scrollTo;
  };

  it("in a sheet scrolls the sheet, from where it is, never the screen behind", async () => {
    // 440 + 60 + 300 past 200 + 500 less 16.
    expect(await inSheet(500, 500, 300)).toHaveBeenCalledExactlyOnceWith({
      y: 30 + 116,
      animated: true,
    });
  });

  it("counts the room the sheet still grows by", async () => {
    // 300 taller, it is 600 at most: 440 + 60 + 300 past 200 + 600 less 16.
    expect(await inSheet(320, 600, 300)).toHaveBeenCalledExactlyOnceWith({
      y: 30 + 16,
      animated: true,
    });
    expect(await inSheet(320, 900, 300)).not.toHaveBeenCalled();
  });

  it("does nothing off a screen", async () => {
    const root = await mount(<Options top={600} tall={300} />);
    await root.unmount();
  });
});
