import type { MonthKey } from "@pocket/shared";
import { useLayoutEffect } from "react";
import type { ScrollViewInstance } from "react-native";
import { expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { type PlanPosition, usePlanScroll } from "./plan-scroll";

const position: PlanPosition = { current: null };
const dec = "2026-12" as MonthKey;
const jan = "2027-01" as MonthKey;
const scrollTo = vi.fn();
const initialY = vi.fn();
let y = 0;
const offset = {
  get: () => y,
  set: (value: number) => {
    y = value;
  },
};
function Lines({ month }: { month: MonthKey }) {
  const { ref, restore, initial } = usePlanScroll(month, position, offset);
  useLayoutEffect(() => {
    initialY(initial?.y);
    ref.current = { scrollTo } as unknown as ScrollViewInstance;
    restore();
    restore();
  });
  return null;
}

it("returns to the same month once, without imposing its offset on another month", async () => {
  const route = await mount(<Lines month={dec} />);
  y = 1378;
  await route.rerender(null);
  y = 0;
  await route.rerender(<Lines month={dec} />);
  expect(initialY.mock.calls).toEqual([[undefined], [1378]]);
  expect(scrollTo.mock.calls).toEqual([[{ y: 1378, animated: false }]]);
  // contentOffset need not deliver an onScroll when the list is mounted.
  expect(offset.get()).toBe(1378);
  await route.rerender(null);
  y = 0;
  await route.rerender(<Lines month={dec} />);
  expect(initialY).toHaveBeenLastCalledWith(1378);
  await route.rerender(<Lines month={jan} />);
  expect(offset.get()).toBe(0);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
  await route.unmount();
});
