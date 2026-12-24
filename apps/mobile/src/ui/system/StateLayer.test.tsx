import { motion } from "@pocket/tokens";
import { beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import {
  animatedView,
  asked,
  drawn,
  isDriven,
  moves,
  reset,
} from "@/test/motion-host";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);

const { StateLayer } = await import("./StateLayer");
const layer = (state: object = {}) => (
  <StateLayer color="black" radius={12} {...state} />
);

beforeEach(reset);

it("starts clear, over the whole face, and never takes the touch", async () => {
  const root = await mount(layer());
  await root.rerender(layer({ pressed: true }));
  expect(animatedView()).toMatchObject({
    pointerEvents: "none",
    style: {
      position: "absolute",
      opacity: 0,
      backgroundColor: "black",
      borderRadius: 12,
    },
  });
  await root.unmount();
});

// Every row of a long list has one: at rest it costs nothing.
it("is there from the first press on, not before", async () => {
  const driven = () => isDriven(drawn.at(-1)?.props ?? {});
  const root = await mount(layer());
  expect(drawn).toEqual([]);
  expect(asked.styles).toBe(0);
  await root.rerender(layer({ pressed: true }));
  expect(driven()).toBe(true);
  await root.rerender(layer());
  expect(driven()).toBe(true);
  await root.unmount();
});

it("fades to 10 % while pressed or focused and back, kept by Remove animations", async () => {
  const root = await mount(layer());
  await root.rerender(layer({ pressed: true }));
  await root.rerender(layer({ pressed: true, focused: true }));
  await root.rerender(layer());
  await root.rerender(layer({ focused: true }));
  expect(moves.map((m) => m.to)).toEqual([
    motion.stateLayer.pressed,
    0,
    motion.stateLayer.focus,
  ]);
  for (const m of moves)
    expect(m).toMatchObject({
      how: "spring",
      config: {
        stiffness: motion.expressive.effectsFast.stiffness,
        reduceMotion: "never",
      },
    });
  await root.unmount();
});
