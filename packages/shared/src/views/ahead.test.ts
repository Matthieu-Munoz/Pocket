// aheadBundle and the reports over the local state against the services'
// JSON on the seeded database (fixtures/ahead.json: getAhead, getAheadYear,
// getMonthlyReport and getGroupsReport on insertBaselineWorld, 10 December
// 2026, after their automatic entries were logged, as the store does).
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { aheadBundle, aheadOf, aheadYearOf } from "./ahead";
import fixture from "./fixtures/ahead.json";
import { groupsReportOf, monthlyReportOf } from "./reports";
import { logAutomaticForTest, TestStore } from "./testing";

const today = fixture.today as IsoDate;
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));
const store = new TestStore(W, today);
logAutomaticForTest(store, today);

describe("aheadBundle", () => {
  it("equals load-ahead.ts's reads on the seeded database (getAhead, getAheadYear)", () => {
    const b = aheadBundle(store.state, { today });
    if (!b) throw new Error("none");
    expect(json(b.ahead)).toEqual(fixture.ahead);
    expect(json(b.years)).toEqual(fixture.years);
    expect(b.current).toBe("2026-12");
  });

  it("the services' refusals: a count out of range, a month before today's, a year out of range", () => {
    expect(aheadOf(store.state, { count: 0 }, today)).toMatchObject({
      error: "invalid",
    });
    expect(aheadOf(store.state, { count: 61 }, today)).toMatchObject({
      error: "invalid",
    });
    expect(
      aheadOf(store.state, { from: "2026-11" as never }, today),
    ).toMatchObject({
      error: "invalid",
    });
    expect(aheadYearOf(store.state, { year: 2025 }, today)).toMatchObject({
      error: "invalid",
    });
    expect(aheadYearOf(store.state, { year: 2028 }, today)).toMatchObject({
      error: "invalid",
    });
    expect(aheadBundle(new TestStore(null, today).state, { today })).toBeNull();
  });
});

describe("the reports on the seeded database", () => {
  it("getMonthlyReport and getGroupsReport's JSON", () => {
    expect(json(monthlyReportOf(store.state, {}, today))).toEqual(
      fixture.monthly,
    );
    expect(json(groupsReportOf(store.state, {}, today))).toEqual(
      fixture.groups,
    );
  });
});
