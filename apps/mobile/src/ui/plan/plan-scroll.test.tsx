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
const offset = { get: () => 1378 };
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
  await route.rerender(null);
  await route.rerender(<Lines month={dec} />);
  expect(initialY.mock.calls).toEqual([[undefined], [1378]]);
  expect(scrollTo.mock.calls).toEqual([[{ y: 1378, animated: false }]]);
  await route.rerender(<Lines month={jan} />);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
  await route.unmount();
});
