// _Lignes ↔ À venir_ is a shared axis X (ahead.md § Motion): the segment
// records which way the switch went, and the view it opens takes it once,
// when its content mounts. Lignes → À venir comes in from the right (+1),
// back from the left (−1); a view opened any other way doesn't slide.
import { motion } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-reanimated", () => ({
  ReduceMotion: { Never: "never" },
  withSpring: (value: unknown) => value,
}));

const { noteViewSwitch, takeViewSwitch, viewEntering } = await import(
  "./view-switch"
);

describe("the view switch's direction", () => {
  it("Lignes to À venir slides forward, back slides backward, taken once", () => {
    noteViewSwitch("lines", "ahead");
    expect(takeViewSwitch()).toBe(1);
    expect(takeViewSwitch()).toBe(0);
    noteViewSwitch("ahead", "lines");
    expect(takeViewSwitch()).toBe(-1);
  });

  it("the same view again: nothing slides", () => {
    noteViewSwitch("ahead", "ahead");
    expect(takeViewSwitch()).toBe(0);
  });
});

/** The entering animation's first frame for a switch in `direction`. */
function enter(direction: number, reduced: boolean) {
  const run = viewEntering(direction, reduced);
  if (!run) throw new Error("no entering animation");
  return run({} as never);
}

describe("viewEntering", () => {
  it("comes in from offset-shared-axis on the side of the move, fading", () => {
    const from = enter(1, false);
    expect(from.initialValues).toEqual({
      opacity: 0,
      transform: [{ translateX: motion.offset.sharedAxis }],
    });
    expect(enter(-1, false).initialValues).toEqual({
      opacity: 0,
      transform: [{ translateX: -motion.offset.sharedAxis }],
    });
  });

  it("reduced motion: the fade alone; no switch: nothing", () => {
    expect(enter(1, true).initialValues).toEqual({
      opacity: 0,
    });
    expect(viewEntering(0, false)).toBeUndefined();
  });
});
