import type { Group, Line, MonthKey, PlannedLine } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { notStartedYet } from "./copy";
import { groupLabel, negativeMargin, summaryRegionLabel } from "./labels";

const m = (s: string) => s as MonthKey;

const X = exampleIds;
const line = (id: string) => W.lines.find((l) => l.id === id) as Line;
const group = (id: string) => W.groups.find((g) => g.id === id) as Group;

const planned = (l: Line, extra: Partial<PlannedLine> = {}): PlannedLine => ({
  line: l,
  month: m("2026-12"),
  planned: l.amount,
  override: null,
  carried: 0,
  dueDate: null,
  ...extra,
});

const row = (p: PlannedLine) => ({
  planned: p,
  notDue: null,
  ignored: false,
});

describe("groupLabel (Group header § Accessibility)", () => {
  it("names the group, its line count and its planned total", () => {
    const logement = group(X.groups.logement);
    expect(
      groupLabel({
        group: logement,
        total: 84800,
        rows: [
          row(planned(line(X.lines.loyer))),
          row(planned(line(X.lines.electricite))),
        ],
      }),
    ).toBe("Logement, 2 lignes, 848 euros prévus.");
  });

  it("counts a yearly line not due this month among the lines (S3)", () => {
    expect(
      groupLabel({
        group: group(X.groups.transport),
        total: 8000,
        rows: [
          {
            planned: planned(line(X.lines.assuranceAuto)),
            notDue: { dueMonth: m("2027-07") },
            ignored: false,
          },
          row(planned(line(X.lines.carburant))),
        ],
      }),
    ).toBe("Transport, 2 lignes, 80 euros prévus.");
  });

  it("says 1 ligne, and 0 euro for an empty group", () => {
    const courses = group(X.groups.courses);
    expect(
      groupLabel({
        group: courses,
        total: 15500,
        rows: [row(planned(line(X.lines.courses), { planned: 15500 }))],
      }),
    ).toBe("Courses, 1 ligne, 155 euros prévus.");
    expect(groupLabel({ group: courses, total: 0, rows: [] })).toBe(
      "Courses, 0 ligne, 0 euro prévu.",
    );
  });
});

describe("summary region", () => {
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

describe("notStartedYet (plan.md § States, Future month)", () => {
  it("counts the lines and names the month", () => {
    expect(notStartedYet(2, "mars")).toBe("2 lignes ne commencent qu’en mars");
    expect(notStartedYet(1, "mars 2028")).toBe(
      "1 ligne ne commence qu’en mars 2028",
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
