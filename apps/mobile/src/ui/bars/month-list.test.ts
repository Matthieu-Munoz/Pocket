import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  closedMonths,
  formMonthRows,
  MONTH_LIST_COPY,
  monthListRows,
} from "./month-list";

// The fifth of each month, as the example world: December runs 5 déc. → 4 janv.
const mk = (m: string) => m as MonthKey;
const rules: MonthStartRule[] = [{ fromMonth: mk("2026-07"), startDay: 5 }];
const today = "2026-12-10" as IsoDate;
const bounds = {
  first: mk("2026-07"),
  current: mk("2026-12"),
  last: mk("2027-02"),
};
const none = new Set<MonthKey>();

describe("the month list (bars spec § Android build, Choisir un mois)", () => {
  it("lists every month from the last to the first, newest first", () => {
    const list = monthListRows({
      bounds,
      selected: mk("2026-12"),
      today,
      rules,
      closed: none,
    });
    expect(list.rows.map((r) => r.month)).toEqual([
      "2027-02",
      "2027-01",
      "2026-12",
      "2026-11",
      "2026-10",
      "2026-09",
      "2026-08",
      "2026-07",
    ]);
  });

  it("gives each row its name, dates and state word", () => {
    const list = monthListRows({
      bounds,
      selected: mk("2026-12"),
      today,
      rules,
      closed: new Set([mk("2026-10")]),
    });
    const by = (m: string) => list.rows.find((r) => r.month === m);
    expect(by("2026-12")).toMatchObject({
      title: "Décembre",
      range: "5 déc. → 4 janv.",
      word: MONTH_LIST_COPY.current,
      mark: "highlight",
      selected: true,
    });
    expect(by("2026-10")).toMatchObject({
      word: "Clôturé",
      mark: "closed",
      selected: false,
    });
    expect(by("2026-11")).toMatchObject({ word: null, mark: "none" });
    expect(by("2027-01")).toMatchObject({
      title: "Janvier 2027",
      word: "À venir",
      mark: "pencil",
    });
    expect(by("2026-10")?.spoken).toBe(
      "Octobre, du 5 octobre au 4 novembre, clôturé",
    );
  });

  it("opens at the selected month", () => {
    const list = monthListRows({
      bounds,
      selected: mk("2026-09"),
      today,
      rules,
      closed: none,
    });
    expect(list.rows[list.selectedIndex]?.month).toBe("2026-09");
  });

  it("offers Revenir à ce mois-ci at the top only while away", () => {
    const at = (selected: string) =>
      monthListRows({
        bounds,
        selected: mk(selected),
        today,
        rules,
        closed: none,
      }).backToNow;
    expect(at("2026-09")).toBe(true);
    expect(at("2026-12")).toBe(false);
    expect(MONTH_LIST_COPY.title).toBe("Choisir un mois");
    expect(MONTH_LIST_COPY.backToNow).toBe("Revenir à ce mois-ci");
  });
});

describe("closedMonths", () => {
  it("keeps the months closed and not reopened", () => {
    const set = closedMonths([
      { month: mk("2026-10"), reopenedAt: null },
      { month: mk("2026-09"), reopenedAt: "2026-11-02T10:00:00Z" },
    ]);
    expect([...set]).toEqual(["2026-10"]);
  });
});

describe("month fields", () => {
  it("keeps the selected year across December, gaps and the no-end option", () => {
    const rows = formMonthRows(
      [
        { value: "none", label: "Sans fin" },
        { value: "2026-01", label: "Janvier 2026" },
        { value: "2026-12", label: "Décembre 2026" },
        { value: "2027-01", label: "Janvier 2027" },
      ],
      "2027-01",
      mk("2026-12"),
    );
    expect(rows.map((r) => r.month)).toEqual([
      "none",
      "2027-01",
      "2026-12",
      "2026-01",
    ]);
    expect(rows[0]?.word).toBeNull();
    expect(rows[1]).toMatchObject({
      selected: true,
      spoken: "Janvier 2027, à venir",
    });
    expect(rows[2]).toMatchObject({ selected: false, mark: "highlight" });
    expect(rows[3]).toMatchObject({ selected: false, word: null });
  });
});

it("includes the Plan margin in the visible and spoken picker values", () => {
  const list = monthListRows({
    bounds,
    selected: mk("2026-12"),
    today,
    rules,
    closed: none,
    marginFor: (key) => (key === mk("2026-12") ? 0 : -1234),
  });
  expect(list.rows[list.selectedIndex]?.margin).toBe("0,00 €");
  expect(list.rows[0]?.margin).toBe("−12,34 €");
  expect(list.rows[0]?.spoken).toContain("de marge");
});

it("shows actual spending only for Activité, the current month highlighted as in Plan (AS-24)", () => {
  const list = monthListRows({
    bounds,
    selected: bounds.current,
    today,
    rules,
    closed: none,
    activityTotals: new Map([[bounds.current, 29470]]),
  });
  const current = list.rows[list.selectedIndex];
  expect(current?.margin).toBeUndefined();
  expect(current?.spent?.replace(/[  ]/g, " ")).toBe("294,70 €");
  expect(current?.spoken).toContain("dépensés au fil du mois");
  expect(current?.mark).toBe("highlight");
  expect(list.rows[0]?.spent).toBeUndefined();
});
