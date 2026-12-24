// `Unfold.onOpened` (home.lines.open; Home's reveal above the dock, D14.4):
// told once per opening by a tap, with the height it opens to; never for
// content drawn open, never again for a relayout while it stays open, and
// again for the next opening, whether its height is already known or not.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, motionOff } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", () =>
  import("./testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));

const { Unfold } = await import("./Unfold");

function unfold(open: boolean, onOpened: (h: number) => void): ReactNode {
  return (
    <Unfold open={open} onOpened={onOpened}>
      {null}
    </Unfold>
  );
}

/** The content lays out at `height`. */
async function laysOut(height: number) {
  const content = drawn.findLast((d) => typeof d.props.onLayout === "function");
  if (!content) throw new Error("no content drawn");
  await live(() =>
    (content.props.onLayout as (e: unknown) => void)({
      nativeEvent: { layout: { height } },
    }),
  );
}

beforeEach(() => {
  drawn.length = 0;
  motionOff.current = false;
});

describe("Unfold.onOpened", () => {
  it("an opening by a tap says its height once, not again on a relayout", async () => {
    const opened = vi.fn<(h: number) => void>();
    const root = await mount(unfold(false, opened));
    await root.rerender(unfold(true, opened));
    expect(opened).not.toHaveBeenCalled();
    await laysOut(120);
    expect(opened).toHaveBeenCalledExactlyOnceWith(120);
    await laysOut(160);
    expect(opened).toHaveBeenCalledTimes(1);
    await root.unmount();
  });

  it("content drawn open is no opening", async () => {
    const opened = vi.fn<(h: number) => void>();
    const root = await mount(unfold(true, opened));
    await laysOut(120);
    await laysOut(140);
    expect(opened).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("closed and opened again before it is gone: told again, with the known height", async () => {
    const opened = vi.fn<(h: number) => void>();
    const root = await mount(unfold(false, opened));
    await root.rerender(unfold(true, opened));
    await laysOut(120);
    await root.rerender(unfold(false, opened));
    await root.rerender(unfold(true, opened));
    expect(opened).toHaveBeenCalledTimes(2);
    expect(opened).toHaveBeenLastCalledWith(120);
    await root.unmount();
  });

  it("reduced: drawn open, closed, then opened by a tap: told", async () => {
    motionOff.current = true;
    const opened = vi.fn<(h: number) => void>();
    const root = await mount(unfold(true, opened));
    await laysOut(120);
    await root.rerender(unfold(false, opened));
    await root.rerender(unfold(true, opened));
    // Still fading out, it turns round at the height it had.
    expect(opened).toHaveBeenCalledExactlyOnceWith(120);
    await root.unmount();
  });
});

// Two that trade places start in one render: the new one is measured first.
describe("Unfold.waits", () => {
  const pair = (
    open: boolean,
    waits: boolean,
    says: { ready: () => void; opened: () => void },
  ) => (
    <Unfold
      open={open}
      waits={waits}
      onReady={says.ready}
      onOpened={says.opened}
    >
      {null}
    </Unfold>
  );

  it("says when it has its size, and opens once it no longer waits", async () => {
    const says = { ready: vi.fn(), opened: vi.fn() };
    const root = await mount(pair(false, false, says));
    await root.rerender(pair(true, true, says));
    expect(says.ready).not.toHaveBeenCalled();
    await laysOut(120);
    expect(says.ready).toHaveBeenCalledOnce();
    expect(says.opened).not.toHaveBeenCalled();
    await root.rerender(pair(true, false, says));
    expect(says.opened).toHaveBeenCalledExactlyOnceWith(120);
    await root.unmount();
  });

  it("asked back while it leaves, it is ready at once", async () => {
    const says = { ready: vi.fn(), opened: vi.fn() };
    const root = await mount(pair(true, false, says));
    await laysOut(120);
    await root.rerender(pair(false, false, says));
    await root.rerender(pair(true, true, says));
    expect(says.ready).toHaveBeenCalledOnce();
    await root.unmount();
  });
});
