import { motion } from "@pocket/tokens";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const phone = vi.hoisted(() => ({ reduced: false }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));

const { useCount } = await import("./useCount");

let seen: number[] = [];
function Figure(p: { cents: number; cause: string; plays?: boolean }) {
  const shown = useCount(p.cents, p.cause, p.plays);
  seen.push(shown);
  return <Text>{shown}</Text>;
}
const pass = (ms: number) => live(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  phone.reduced = false;
  seen = [];
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (run: () => void) =>
    setTimeout(run, 16),
  );
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("useCount", () => {
  it("counts in whole cents to the new value for a new cause", async () => {
    const root = await mount(<Figure cents={1000} cause="a" />);
    expect(seen).toEqual([1000]);
    await root.rerender(<Figure cents={2001} cause="b" />);
    await pass(motion.budget.plan / 2);
    const mid = seen.at(-1) ?? 0;
    expect(mid).toBeGreaterThan(1000);
    expect(mid).toBeLessThan(2001);
    expect(seen.every(Number.isInteger)).toBe(true);
    await pass(motion.budget.plan);
    expect(seen.at(-1)).toBe(2001);
    await root.unmount();
  });

  it("lands at once with the same cause, held back, or reduced", async () => {
    const root = await mount(<Figure cents={1000} cause="a" />);
    await root.rerender(<Figure cents={2000} cause="a" />);
    expect(seen.at(-1)).toBe(2000);
    await root.rerender(<Figure cents={3000} cause="b" plays={false} />);
    expect(seen.at(-1)).toBe(3000);
    phone.reduced = true;
    await root.rerender(<Figure cents={4000} cause="c" />);
    expect(seen.at(-1)).toBe(4000);
    await pass(1000);
    expect(seen.at(-1)).toBe(4000);
    await root.unmount();
  });

  it("another change on the way counts on from what shows", async () => {
    const root = await mount(<Figure cents={1000} cause="a" />);
    await root.rerender(<Figure cents={2000} cause="b" />);
    await pass(motion.budget.plan / 2);
    const mid = seen.at(-1) ?? 0;
    seen = [];
    await root.rerender(<Figure cents={0} cause="c" />);
    expect(seen).toEqual([mid]);
    await pass(motion.budget.plan * 2);
    expect(seen.at(-1)).toBe(0);
    await root.unmount();
  });
});
