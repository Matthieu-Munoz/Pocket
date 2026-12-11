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
      W.rules,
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
      W.rules,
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
      W.rules,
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
      W.rules,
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
      overrideSheetMonths(TODAY, W.rules, allClosed(), m("2026-12"), once),
    ).toEqual([]);
    expect(overrideOffered(TODAY, W.rules, allClosed(), once)).toBe(false);
    expect(
      overrideOffered(TODAY, W.rules, allClosed(), line("Assurance auto")),
    ).toBe(true);
  });
});

describe("overrideStripSentence (P15)", () => {
  it("a monthly line: the month's amount against the usual one", () => {
    expect(
      overrideStripSentence({
        line: line("Loyer"),
        month: m("2027-01"),
        amount: 82000,
        rules: W.rules,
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
          rules: W.rules,
        }),
      ).toBe(`Loyer${NBSP}: 780${NBSP}€ en janvier`);
    }
  });

  it("a weekly line: the extra on top of its month base", () => {
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: 2000,
        rules: W.rules,
      }),
    ).toBe(`Courses${NBSP}: 175${NBSP}€ en janvier au lieu de 155${NBSP}€`);
    expect(
      overrideStripSentence({
        line: line("Courses"),
        month: m("2027-01"),
        amount: null,
        rules: W.rules,
      }),
    ).toBe(`Courses${NBSP}: 155${NBSP}€ en janvier`);
  });
});
