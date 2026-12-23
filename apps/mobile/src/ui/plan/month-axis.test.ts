import type { MonthKey } from "@pocket/shared";
import { expect, it } from "vitest";
import { planMonth } from "./month-axis";

const bounds = {
  first: "2026-01" as MonthKey,
  last: "2027-12" as MonthKey,
  current: "2026-12" as MonthKey,
};

it("resolves the picked month as Plan shows it", () => {
  expect(planMonth(bounds, null)).toBe("2026-12");
  expect(planMonth(bounds, "2027-03" as MonthKey)).toBe("2027-03");
  expect(planMonth(bounds, "2025-01" as MonthKey)).toBe("2026-12");
  expect(planMonth(null, "2027-03" as MonthKey)).toBeNull();
});
