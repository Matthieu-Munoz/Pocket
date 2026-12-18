// The month slide's direction is written when the month is chosen, before
// React renders the change (plan.months.choose, AS-16): the leaving content's
// exit reads it on the UI thread once Fabric removes that content, so a
// write from an effect after the commit came too late (the first change
// read 0 and left without its slide; later ones took the previous side).
import type { MonthKey } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { sessionStore } from "../session-store";
import { followMonthAxis, planMonth } from "./month-axis";

const bounds = {
  first: "2026-01" as MonthKey,
  last: "2027-12" as MonthKey,
  current: "2026-12" as MonthKey,
};

describe("the month slide's direction", () => {
  it("is written as the month is chosen, before any render", () => {
    const store = sessionStore<MonthKey | null>(null);
    let shown = planMonth(bounds, store.get());
    const write = vi.fn();
    const stop = followMonthAxis(
      store,
      () => shown,
      (picked) => planMonth(bounds, picked),
      write,
    );
    store.set("2027-01" as MonthKey);
    expect(write).toHaveBeenLastCalledWith(1);
    shown = "2027-01" as MonthKey;
    store.set("2026-12" as MonthKey);
    expect(write).toHaveBeenLastCalledWith(-1);
    shown = "2026-12" as MonthKey;
    stop();
    store.set("2027-02" as MonthKey);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("writes nothing when the shown month stays (back to now from now, out of range)", () => {
    const store = sessionStore<MonthKey | null>("2026-12" as MonthKey);
    const write = vi.fn();
    followMonthAxis(
      store,
      () => "2026-12" as MonthKey,
      (picked) => planMonth(bounds, picked),
      write,
    );
    store.set(null);
    store.set("2030-01" as MonthKey);
    expect(write).not.toHaveBeenCalled();
  });

  it("resolves the picked month as Plan shows it", () => {
    expect(planMonth(bounds, null)).toBe("2026-12");
    expect(planMonth(bounds, "2027-03" as MonthKey)).toBe("2027-03");
    expect(planMonth(bounds, "2025-01" as MonthKey)).toBe("2026-12");
    expect(planMonth(null, "2027-03" as MonthKey)).toBeNull();
  });
});

describe("Plan's wiring", () => {
  it("writes the direction at the pick, synchronously on the UI runtime", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(
      decodeURIComponent(new URL("./PlanScreen.tsx", import.meta.url).pathname),
      "utf8",
    );
    expect(source).toMatch(
      /followMonthAxis\([\s\S]*?runOnUISync\(writeAxis, axis, step\)/,
    );
    // A write after the commit (an effect) or queued (`axis.set`) is late.
    expect(source).not.toMatch(/axis\.set\(/);
    expect(source).not.toMatch(/useLayoutEffect/);
  });
});
