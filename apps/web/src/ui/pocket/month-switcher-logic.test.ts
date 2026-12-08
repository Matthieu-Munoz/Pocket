import type { DateRange, IsoDate, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { monthSwitcherState, monthTitle } from "./month-switcher-logic";

const m = (s: string) => s as MonthKey;
const range = (start: string, end: string): DateRange => ({
  start: start as IsoDate,
  end: end as IsoDate,
});

describe("monthTitle", () => {
  it("capitalises and adds the year only outside the current year", () => {
    expect(monthTitle(m("2026-12"), m("2026-12"))).toBe("Décembre");
    expect(monthTitle(m("2026-07"), m("2026-12"))).toBe("Juillet");
    expect(monthTitle(m("2027-01"), m("2026-12"))).toBe("Janvier 2027");
  });
});

describe("monthSwitcherState", () => {
  const base = {
    current: m("2026-12"),
    min: m("2026-07"),
    max: m("2027-12"),
  };

  it("disables the chevrons at either end of the range", () => {
    expect(monthSwitcherState({ ...base, month: m("2026-07") })).toMatchObject({
      prev: null,
      next: "2026-08",
    });
    expect(monthSwitcherState({ ...base, month: m("2027-12") })).toMatchObject({
      prev: "2027-11",
      next: null,
    });
  });

  it("shows the range only when the month doesn't start on the 1st", () => {
    expect(
      monthSwitcherState({
        ...base,
        month: m("2026-12"),
        range: range("2026-12-05", "2027-01-04"),
      }).dates,
    ).toBe("5 déc. → 4 janv.");
    expect(
      monthSwitcherState({
        ...base,
        month: m("2026-12"),
        range: range("2026-12-01", "2026-12-31"),
      }).dates,
    ).toBeNull();
  });

  it("offers Ce mois-ci only away from the current month", () => {
    expect(monthSwitcherState({ ...base, month: m("2026-12") }).isCurrent).toBe(
      true,
    );
    expect(monthSwitcherState({ ...base, month: m("2027-02") }).isCurrent).toBe(
      false,
    );
  });

  it("builds the spoken label of pocket-components § Month switcher", () => {
    expect(
      monthSwitcherState({
        ...base,
        month: m("2026-12"),
        range: range("2026-12-05", "2027-01-04"),
      }).spoken,
    ).toBe("Décembre, du 5 décembre au 4 janvier, en cours");
    expect(
      monthSwitcherState({
        ...base,
        month: m("2026-11"),
        range: range("2026-11-05", "2026-12-04"),
        closed: true,
      }).spoken,
    ).toBe("Novembre, du 5 novembre au 4 décembre, clôturé");
  });
});
