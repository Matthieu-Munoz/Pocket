import type { Group, Line, MonthKey, PlannedLine } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  groupLabel,
  lineLabel,
  monthDates,
  monthLabel,
  monthTitle,
  negativeMargin,
  summaryRegionLabel,
} from "./labels";

const m = (s: string) => s as MonthKey;

const X = exampleIds;
const line = (id: string) => W.lines.find((l) => l.id === id) as Line;
const group = (id: string) => W.groups.find((g) => g.id === id) as Group;
const at = { month: m("2026-12"), currentMonth: m("2026-12") } as const;

const planned = (l: Line, extra: Partial<PlannedLine> = {}): PlannedLine => ({
  line: l,
  month: m("2026-12"),
  planned: l.amount,
  override: null,
  carried: 0,
  dueDate: null,
  ...extra,
});

describe("groupLabel (Group header § Accessibility)", () => {
  it("names the group, its line count and its planned total", () => {
    const logement = group(X.groups.logement);
    expect(
      groupLabel({
        group: logement,
        total: 84800,
        lines: [
          planned(line(X.lines.loyer)),
          planned(line(X.lines.electricite)),
        ],
      }),
    ).toBe("Logement, 2 lignes, 848 euros prévus.");
  });

  it("says 1 ligne, and 0 euro for an empty group", () => {
    const courses = group(X.groups.courses);
    expect(
      groupLabel({
        group: courses,
        total: 15500,
        lines: [planned(line(X.lines.courses), { planned: 15500 })],
      }),
    ).toBe("Courses, 1 ligne, 155 euros prévus.");
    expect(groupLabel({ group: courses, total: 0, lines: [] })).toBe(
      "Courses, 0 ligne, 0 euro prévu.",
    );
  });
});

describe("lineLabel (plan.md § Accessibility)", () => {
  it("reads the amount and the schedule", () => {
    expect(lineLabel(planned(line(X.lines.loyer)), at)).toBe(
      "Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique.",
    );
  });

  it("reads a weekly line's weekly amount", () => {
    expect(
      lineLabel(planned(line(X.lines.courses), { planned: 15500 }), at),
    ).toBe("Courses, 155 euros prévus, 35 euros par semaine.");
  });

  it("reads a rollover carry", () => {
    expect(
      lineLabel(
        planned(line(X.lines.cadeaux), { planned: 12000, carried: 3000 }),
        at,
      ),
    ).toBe(
      "Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre.",
    );
  });

  it("elides de before a vowel in a rollover carry (_reportés d’octobre_)", () => {
    expect(
      lineLabel(
        planned(line(X.lines.cadeaux), {
          month: m("2026-11"),
          planned: 12000,
          carried: 3000,
        }),
        { month: m("2026-11"), currentMonth: m("2026-12") },
      ),
    ).toBe(
      "Cadeaux, 150 euros prévus en novembre, dont 30 reportés d’octobre.",
    );
  });

  it("reads an override with the usual amount", () => {
    expect(
      lineLabel(
        planned(line(X.lines.loyer), {
          month: m("2027-01"),
          planned: 0,
          override: 0,
        }),
        { month: m("2027-01"), currentMonth: m("2026-12") },
      ),
    ).toBe("Loyer, 0 euro prévu en janvier 2027, 780 euros d’habitude.");
  });
});

describe("month switcher", () => {
  it("titles the month, with the year when it isn't this year", () => {
    expect(monthTitle(m("2026-12"), m("2026-12"))).toBe("Décembre");
    expect(monthTitle(m("2027-01"), m("2026-12"))).toBe("Janvier 2027");
  });

  it("shows the dates only when the month doesn't follow the calendar", () => {
    expect(monthDates(m("2026-12"), W.rules)).toBe("5 déc. → 4 janv.");
    expect(
      monthDates(m("2026-12"), [{ fromMonth: m("2026-01"), startDay: 1 }]),
    ).toBe(null);
  });

  it("speaks the month with its dates and whether it's the current one", () => {
    expect(monthLabel(m("2026-12"), m("2026-12"), W.rules)).toBe(
      "Décembre, du 5 décembre au 4 janvier, en cours.",
    );
    expect(monthLabel(m("2027-01"), m("2026-12"), W.rules)).toBe(
      "Janvier 2027, du 5 janvier au 4 février.",
    );
    expect(
      monthLabel(m("2026-12"), m("2026-12"), [
        { fromMonth: m("2026-01"), startDay: 1 },
      ]),
    ).toBe("Décembre, en cours.");
  });

  it("labels the summary region", () => {
    expect(summaryRegionLabel(m("2026-12"), m("2026-12"))).toBe(
      "Plan de décembre",
    );
    expect(summaryRegionLabel(m("2027-01"), m("2026-12"))).toBe(
      "Plan de janvier 2027",
    );
    expect(summaryRegionLabel(m("2027-04"), m("2026-12"))).toBe(
      "Plan d’avril 2027",
    );
    expect(summaryRegionLabel(m("2026-08"), m("2026-12"))).toBe("Plan d’août");
    expect(summaryRegionLabel(m("2026-10"), m("2026-12"))).toBe(
      "Plan d’octobre",
    );
  });
});

describe("negativeMargin", () => {
  it("says by how much the plan goes over, with no sign", () => {
    expect(negativeMargin(-12000)).toBe(
      "Le plan dépasse les revenus de 120\u00a0€.",
    );
  });

  it("says nothing otherwise", () => {
    expect(negativeMargin(0)).toBe(null);
    expect(negativeMargin(58235)).toBe(null);
  });
});
