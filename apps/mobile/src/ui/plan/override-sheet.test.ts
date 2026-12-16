// _Changer pour un mois_'s months and its result (plan.md § Month overrides;
// audit P15, P16): the open months from the current one for a year, the past
// open ones before them; the strip says what the month becomes against what
// it would have been, a weekly line's extra on top of its month base.
import {
  type IsoDate,
  type Line,
  type MonthClose,
  type MonthKey,
  NBSP,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { describe, expect, it } from "vitest";
import {
  overrideOffered,
  overrideSheetMonths,
  overrideStripSentence,
} from "./override-sheet";

const m = (s: string) => s as MonthKey;
const line = (name: string) => W.lines.find((l) => l.name === name) as Line;
const TODAY = "2026-12-10" as IsoDate;

describe("overrideSheetMonths (P16)", () => {
  const closed = (month: string) =>
    ({ month: m(month), reopenedAt: null }) as MonthClose;

  it("offers décembre first when every past month is closed, then a year of months", () => {
    const closes = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map(
      closed,
    );
    const options = overrideSheetMonths(
      TODAY,
      W,
      closes,
      m("2026-12"),
      line("Loyer"),
    );
    expect(options[0]).toEqual({ value: "2026-12", label: "Décembre 2026" });
    expect(options.map((o) => o.value)).toHaveLength(12);
    expect(options.at(-1)?.value).toBe("2027-11");
    expect(options.map((o) => o.value)).not.toContain("2026-11");
  });

  it("puts a past open month before the current one, never one before the first rule", () => {
    const closes = ["2026-07", "2026-08", "2026-10", "2026-11"].map(closed);
    const values = overrideSheetMonths(
      TODAY,
      W,
      closes,
      m("2026-12"),
      line("Loyer"),
    ).map((o) => o.value);
    expect(values.slice(0, 2)).toEqual(["2026-09", "2026-12"]);
    expect(values).not.toContain("2026-06");
  });

  it("keeps the month the sheet opened on, in order", () => {
    const closes = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map(
      closed,
    );
    const values = overrideSheetMonths(
      TODAY,
      W,
      closes,
      m("2028-03"),
      line("Loyer"),
    ).map((o) => o.value);
    expect(values).toContain("2028-03");
    expect(values).toEqual([...values].sort());
  });

  // A month the line doesn't plan has nothing to change (`plannedIn`).
  const allClosed = () =>
    ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map(closed);

  it("offers only the months the line plans: a yearly bill its due month", () => {
    const values = overrideSheetMonths(
      TODAY,
      W,
      allClosed(),
      m("2026-12"),
      line("Assurance auto"),
    ).map((o) => o.value);
    expect(values).toEqual(["2027-07"]);
  });

  it("offers nothing, and no action, when the line plans none of the months", () => {
    const once = {
      ...line("Loyer"),
      frequency: "once",
      anchorMonth: m("2026-10"),
    } as Line;
    expect(
      overrideSheetMonths(TODAY, W, allClosed(), m("2026-12"), once),
    ).toEqual([]);
    expect(overrideOffered(TODAY, W, allClosed(), once)).toBe(false);
    expect(overrideOffered(TODAY, W, allClosed(), line("Assurance auto"))).toBe(
      true,
    );
  });
});

describe("overrideStripSentence (P15)", () => {
  it("a monthly line: the month's amount against the usual one", () => {
    expect(
      overrideStripSentence({
        line: line("Loyer"),
        month: m("2027-01"),
        amount: 82000,
        calendar: W,
      }),
    ).toBe(`Loyer${NBSP}: 820${NBSP}€ en janvier au lieu de 780${NBSP}€`);
  });

  it("the field empty or at the usual amount: the usual amount alone", () => {
    for (const amount of [null, 78000]) {
      expect(
        overrideStripSentence({
          line: line("Loyer"),
          month: m("2027-01"),
          amount,
          calendar: W,
        }),
      ).toBe(`Loyer${NBSP}: 780${NBSP}€ en janvier`);
    }
  });

  it("counts only days since setup when previewing a weekly change from Home", () => {
    const start = {
      at: "2026-12-15T12:00:00Z",
      day: "2026-12-15" as IsoDate,
      opening: 0,
      passed: [],
      later: [],
      held: [],
    };
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2026-12"),
        amount: 2000,
        calendar: {
          accounts: W.accounts,
          rules: [{ fromMonth: m("2026-12"), startDay: 5, start }],
        },
        monthPlan: { planned: 10500, carried: 0 },
      }),
    ).toBe(`Courses${NBSP}: 125${NBSP}€ en décembre au lieu de 105${NBSP}€`);
  });
  it("a weekly line: the extra on top of its month base", () => {
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: 2000,
        calendar: W,
      }),
    ).toBe(`Courses${NBSP}: 175${NBSP}€ en janvier au lieu de 155${NBSP}€`);
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: null,
        calendar: W,
      }),
    ).toBe(`Courses${NBSP}: 155${NBSP}€ en janvier`);
  });

  it("a weekly line on an account with its own month counts its own days", () => {
    const world = ownMonthWorld(2);
    const courses = world.lines.find((l) => l.name === "Courses") as Line;
    const strip = (calendar: typeof world) =>
      overrideStripSentence({
        line: courses,
        month: m("2026-12"),
        amount: 2000,
        calendar,
      });
    // 5 Wednesdays from 2 December to 1 January, the budget's 4.
    expect(strip(world)).toBe(
      `Courses${NBSP}: 195${NBSP}€ en décembre au lieu de 175${NBSP}€`,
    );
    expect(strip(W)).toBe(
      `Courses${NBSP}: 160${NBSP}€ en décembre au lieu de 140${NBSP}€`,
    );
  });

  // MP-P4: a weekly line's extra below minus its base clamps at 0, as the
  // engine does (`schedule.ts`: max(0, base + extra)), the carry on top.
  it("a weekly line's extra below minus its base: the month is 0 €, as the engine says", () => {
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: -50000,
        calendar: W,
      }),
    ).toBe(`Courses${NBSP}: 0${NBSP}€ en janvier au lieu de 155${NBSP}€`);
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: -50000,
        calendar: W,
        monthPlan: { planned: 15500, carried: 1000 },
      }),
    ).toBe(`Courses${NBSP}: 10${NBSP}€ en janvier au lieu de 165${NBSP}€`);
  });

  // Audit question 9 (decided 15 December): _au lieu de_ compares with what
  // the month plans before the change, carry included, not with the usual
  // amount. Cadeaux plans 120 € a month; décembre 150 € with 30 € carried.
  // The engine adds the carry on top of an override, so the strip says what
  // the month becomes after the save: the typed amount plus the carry, as
  // for a weekly line.
  it("compares with the month's plan, carry included (audit question 9)", () => {
    const cadeaux = { ...line("Loyer"), name: "Cadeaux", amount: 12000 };
    const monthPlan = { planned: 12000, carried: 3000 };
    const strip = (amount: number | null) =>
      overrideStripSentence({
        line: cadeaux,
        month: m("2026-12"),
        amount,
        calendar: W,
        monthPlan,
      });
    expect(strip(20000)).toBe(
      `Cadeaux${NBSP}: 230${NBSP}€ en décembre au lieu de 150${NBSP}€`,
    );
    // Typing what the month already plans still changes it: 150 + 30.
    expect(strip(15000)).toBe(
      `Cadeaux${NBSP}: 180${NBSP}€ en décembre au lieu de 150${NBSP}€`,
    );
    for (const amount of [null, 12000]) {
      expect(strip(amount)).toBe(`Cadeaux${NBSP}: 150${NBSP}€ en décembre`);
    }
  });

  it("a month already changed compares with its changed amount", () => {
    expect(
      overrideStripSentence({
        line: line("Loyer"),
        month: m("2027-01"),
        amount: 78000,
        calendar: W,
        monthPlan: { planned: 82000, carried: 0 },
      }),
    ).toBe(`Loyer${NBSP}: 780${NBSP}€ en janvier au lieu de 820${NBSP}€`);
  });

  it("a weekly line: its new extra on the base, the carry kept, against the month's plan", () => {
    // Courses' janvier base is 155 €; 10 € carried, an earlier +5 € extra.
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: 2000,
        calendar: W,
        monthPlan: { planned: 16000, carried: 1000 },
      }),
    ).toBe(`Courses${NBSP}: 185${NBSP}€ en janvier au lieu de 170${NBSP}€`);
  });
});
