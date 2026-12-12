// reportsBundle over the local state: the services' getMonthlyReport and
// getGroupsReport, their ranges and refusals, the two reports agreeing.
import { describe, expect, it } from "vitest";
import {
  reportsGroupsResponseSchema,
  reportsMonthlyResponseSchema,
} from "../api/reports";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { groupsReportOf, monthlyReportOf, reportsBundle } from "./reports";
import { TestStore } from "./testing";

const today = "2026-12-10" as IsoDate;
const state = stateFromWorld(W);
const m = (k: string) => k as MonthKey;

describe("reportsBundle", () => {
  it("report 1: the last 6 months to today's, from the first month on, each closed month's leftover", () => {
    const b = reportsBundle(state, { today });
    if (!b || "error" in b.monthly) throw new Error("refused");
    expect(reportsMonthlyResponseSchema.parse(b.monthly)).toEqual(b.monthly);
    const months = b.monthly.months;
    expect(months.at(-1)).toMatchObject({
      month: "2026-12",
      current: true,
      leftover: null,
    });
    expect(months.find((x) => x.month === "2026-11")).toMatchObject({
      leftover: 12640,
      lateChange: -1200,
      current: false,
    });
    expect(months).toHaveLength(6);
  });

  it("report 2: the last month ended by default, novembre from its snapshot, agreeing with report 1", () => {
    const b = reportsBundle(state, { today });
    if (!b || "error" in b.groups || "error" in b.monthly)
      throw new Error("refused");
    expect(reportsGroupsResponseSchema.parse(b.groups)).toEqual(b.groups);
    expect(b.groups.month).toBe("2026-11");
    const spent =
      b.groups.unplanned + b.groups.groups.reduce((a, g) => a + g.amount, 0);
    expect(spent).toBe(
      b.monthly.months.find((x) => x.month === "2026-11")?.spending,
    );
    // An open month reads its live figures.
    const dec = groupsReportOf(state, { month: m("2026-12") }, today);
    expect(dec).toMatchObject({ month: "2026-12" });
  });

  it("refusals: report 1 past today's month or from after to: 400; report 2 before the first month: 404, after today's: 400", () => {
    expect(monthlyReportOf(state, { to: m("2027-01") }, today)).toMatchObject({
      error: "invalid",
    });
    expect(
      monthlyReportOf(state, { from: m("2026-12"), to: m("2026-11") }, today),
    ).toMatchObject({
      error: "invalid",
    });
    expect(groupsReportOf(state, { month: m("2020-01") }, today)).toMatchObject(
      { error: "not_found" },
    );
    expect(groupsReportOf(state, { month: m("2027-01") }, today)).toMatchObject(
      { error: "invalid" },
    );
  });

  it("before setup's start day: none", () => {
    expect(
      reportsBundle(new TestStore(null, today).state, { today }),
    ).toBeNull();
  });
});
