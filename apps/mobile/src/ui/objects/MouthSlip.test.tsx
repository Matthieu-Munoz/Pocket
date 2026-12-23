// The one slip of Plan, À venir and Abonnements (`plan.slip.fall-short`,
// `ahead.slip.leave`): up from behind the pocket and back down on the
// person's own change, a fade on a sync's, at rest otherwise.
import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  animatedView,
  drawn,
  layOut,
  leavingTexts,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { MouthSlip } from "./MouthSlip";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));

const { slipFall, slipLift } = motion.budget;
const mouth = (words: string | null, own = true, scope = "2026-12") => (
  <MouthSlip scope={scope} own={own}>
    {words ? <Text>{words}</Text> : null}
  </MouthSlip>
);
const pass = (ms: number) => live(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("there on arrival, or in another month, it is at rest", async () => {
  const root = await mount(mouth("Mars"));
  await layOut(60);
  await root.rerender(mouth(null, true, "2027-01"));
  await root.rerender(mouth("Avril", true, "2027-02"));
  expect(moves).toEqual([]);
  expect(leavingTexts()).toEqual([]);
  await root.unmount();
});

it("comes up in 350 ms, whole: the pocket covers it, nothing fades", async () => {
  const root = await mount(mouth(null));
  await root.rerender(mouth("Mars"));
  await layOut(60);
  // Its height first, for the parent's gap; then opaque from the start.
  expect(moves).toMatchObject([
    { how: "set", to: 60 },
    { how: "timing", to: 60, config: { duration: slipLift } },
    { how: "set", to: 1 },
  ]);
  // Cut at the pocket's edge until it is up.
  await pass(slipLift - 1);
  expect(animatedView().style.overflow).toBe("hidden");
  await pass(1);
  expect(animatedView().style.overflow).toBeUndefined();
  await root.unmount();
});

it("goes back down in 260 ms with its words, out of reach", async () => {
  const root = await mount(mouth("Mars"));
  await layOut(60);
  await root.rerender(mouth(null));
  expect(moves.filter((m) => m.how !== "set")).toMatchObject([
    { how: "timing", to: 0, config: { duration: slipFall } },
  ]);
  expect(moves.filter((m) => m.to === 0)).toHaveLength(1);
  expect(leavingTexts()).toContain("Mars");
  await pass(slipFall - 1);
  drawn.length = 0;
  const words = shownTexts().length;
  await root.rerender(mouth(null));
  expect(shownTexts().length).toBeGreaterThan(words);
  await pass(1);
  drawn.length = 0;
  await root.rerender(mouth(null));
  expect(drawn).toEqual([]);
  await root.unmount();
});

it("a sync only fades it, its room kept until it is gone", async () => {
  const root = await mount(mouth(null, false));
  await root.rerender(mouth("Mars", false));
  await layOut(60);
  expect(played()).toEqual([["spring", 1]]);
  await root.rerender(mouth(null, false));
  expect(played()).toEqual([["spring", 0]]);
  expect(leavingTexts()).toContain("Mars");
  expect(animatedView().style.position).toBeUndefined();
  await root.unmount();
});

it("reduced: fades alone, both ways", async () => {
  phone.reduced = true;
  const root = await mount(mouth(null));
  await root.rerender(mouth("Mars"));
  await layOut(60);
  expect(played()).toEqual([["spring", 1]]);
  await root.rerender(mouth(null));
  expect(played()).toEqual([["timing", 0]]);
  await root.unmount();
});
