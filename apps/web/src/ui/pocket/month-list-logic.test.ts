import type { IsoDate, MonthKey, MonthStartRule } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { listboxMove, monthListRows } from "./month-list-logic";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;
/** Budget months start on the 5th. */
const FIFTH: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];
const TODAY = d("2026-12-10");

describe("monthListRows (system-components § Date and time pickers, Month list)", () => {
  const rows = monthListRows({
    from: m("2026-10"),
    to: m("2027-01"),
    selected: m("2026-11"),
    current: m("2026-12"),
    today: TODAY,
    rules: FIFTH,
    closedMonths: [m("2026-10"), m("2026-11")],
  });

  it("lists budget months newest first, the year only outside the current one", () => {
    expect(rows.map((r) => r.title)).toEqual([
      "Janvier 2027",
      "Décembre",
      "Novembre",
      "Octobre",
    ]);
  });

  it("gives every row its dates, as in the switcher", () => {
    expect(rows.map((r) => r.range)).toEqual([
      "5 janv. → 4 févr.",
      "5 déc. → 4 janv.",
      "5 nov. → 4 déc.",
      "5 oct. → 4 nov.",
    ]);
  });

  it("marks the current, the selected and the closed months", () => {
    expect(rows.find((r) => r.isCurrent)?.month).toBe("2026-12");
    expect(rows.filter((r) => r.selected).map((r) => r.month)).toEqual([
      "2026-11",
    ]);
    expect(rows.filter((r) => r.closed).map((r) => r.month)).toEqual([
      "2026-11",
      "2026-10",
    ]);
  });

  it("speaks each row as the switcher does, without « Choisir un mois. »", () => {
    expect(rows[2]?.spoken).toBe(
      "Novembre, du 5 novembre au 4 décembre, clôturé",
    );
    expect(rows[1]?.spoken).toBe(
      "Décembre, du 5 décembre au 4 janvier, en cours",
    );
  });

  it("keeps months that can't be chosen, disabled", () => {
    const some = monthListRows({
      from: m("2026-10"),
      to: m("2026-12"),
      selected: m("2026-12"),
      current: m("2026-12"),
      today: TODAY,
      rules: FIFTH,
      closedMonths: [m("2026-10")],
      choosable: (month) => month !== "2026-10",
    });
    expect(some.map((r) => [r.month, r.disabled])).toEqual([
      ["2026-12", false],
      ["2026-11", false],
      ["2026-10", true],
    ]);
  });

  it("leaves dates out without rules (calendar months), and still names the state", () => {
    const plain = monthListRows({
      from: m("2026-11"),
      to: m("2026-12"),
      selected: m("2026-12"),
      current: m("2026-12"),
      closedMonths: [m("2026-11")],
    });
    expect(plain.map((r) => [r.title, r.range, r.spoken])).toEqual([
      ["Décembre", null, "Décembre, en cours"],
      ["Novembre", null, "Novembre, clôturé"],
    ]);
  });
});

describe("listboxMove (aria-activedescendant listbox keys)", () => {
  it("moves one row with the arrows, without wrapping", () => {
    expect(listboxMove("ArrowDown", 0, 4)).toBe(1);
    expect(listboxMove("ArrowDown", 3, 4)).toBe(3);
    expect(listboxMove("ArrowUp", 0, 4)).toBe(0);
    expect(listboxMove("ArrowUp", 2, 4)).toBe(1);
  });

  it("jumps to the ends with Home and End, and a page with PageUp / PageDown", () => {
    expect(listboxMove("Home", 2, 30)).toBe(0);
    expect(listboxMove("End", 2, 30)).toBe(29);
    expect(listboxMove("PageDown", 2, 30)).toBe(12);
    expect(listboxMove("PageUp", 5, 30)).toBe(0);
  });

  it("leaves other keys alone", () => {
    expect(listboxMove("Tab", 2, 4)).toBeNull();
    expect(listboxMove("a", 2, 4)).toBeNull();
  });
});
