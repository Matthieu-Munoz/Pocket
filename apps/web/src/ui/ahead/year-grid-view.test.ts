// The year grid on the example world (ahead.md § Web layout: year grid;
// pocket-components § Year grid), today 10 December 2026: one timeline from
// juillet 2026 to décembre 2027, the column headers and their states, cells
// rounded to the euro with their exact names, novembre's changed Hors plan,
// the Fin du mois row, cell links, and the grid keys.
import {
  type AheadYearResponse,
  buildMonthInput,
  type IsoDate,
  type MonthKey,
  NARROW_NBSP,
  NBSP,
  yearGrid,
  yearGridColumns,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { gridKey, mergeYears, yearGridView } from "./year-grid-view";

const TODAY = W.today as IsoDate;
const world = buildMonthInput(W, "2026-12" as MonthKey);
const years: AheadYearResponse[] = [2026, 2027].map((year) => ({
  year,
  columns: yearGridColumns(world, year, TODAY),
  rows: yearGrid(world, year, TODAY),
}));
const view = yearGridView(years, {
  groups: world.groups,
  lines: world.lines,
  closes: world.closes,
});
const NOV = 4;
const DEC = 5;

const rowOf = (key: string) => view.rows.find((r) => r.key === key);

describe("yearGridView: columns", () => {
  it("one timeline from juillet 2026 to décembre 2027, a year row above", () => {
    expect(view.columns).toHaveLength(18);
    expect(view.columns[0]?.label).toBe("juil.");
    expect(view.columns[17]?.month).toBe("2027-12");
    expect(view.years).toEqual([
      { year: 2026, span: 6 },
      { year: 2027, span: 12 },
    ]);
  });

  it("states: closed dot, the current month highlighted, novembre changed after close", () => {
    expect(view.columns[NOV]).toMatchObject({
      status: "closed",
      lateChange: `Modifié après clôture${NBSP}: −12${NBSP}€`,
      spoken: `Novembre, clôturé, modifié après clôture${NBSP}: moins 12 euros`,
    });
    expect(view.columns[DEC]).toMatchObject({
      status: "current",
      spoken: "Décembre, mois en cours",
    });
    expect(view.columns[6]).toMatchObject({
      status: "future",
      spoken: "Janvier 2027",
    });
    expect(view.current).toBe(DEC);
  });
});

describe("yearGridView: rows and cells", () => {
  it("rows in plan order, Hors plan, then Fin du mois", () => {
    const kinds = view.rows.map((r) => r.kind);
    expect(kinds.at(-1)).toBe("total");
    expect(kinds.at(-2)).toBe("unplanned");
    expect(rowOf("unplanned")?.label).toBe("Hors plan");
    expect(rowOf("total")?.label).toBe("Fin du mois");
    expect(rowOf(`line-${X.lines.courses}`)?.label).toBe("Courses");
  });

  it("a group with one line of its own name shows only the line", () => {
    expect(rowOf(`group-${X.groups.courses}`)).toBeUndefined();
    expect(rowOf(`group-${X.groups.logement}`)?.kind).toBe("group");
  });

  it("that line is its own row at group level, not nested under the group above", () => {
    const courses = rowOf(`line-${X.lines.courses}`);
    expect(courses?.nested).toBe(false);
    expect(courses?.avatar).toEqual({
      color: "menthe",
      icon: "shopping_cart",
    });
    expect(rowOf(`line-${X.lines.loyer}`)?.nested).toBe(true);
    expect(rowOf(`group-${X.groups.logement}`)?.nested).toBe(false);
    expect(rowOf("unplanned")?.nested).toBe(false);
  });

  it("closed months: real above planned, rounded; future months planned only", () => {
    const salaire = rowOf(`line-${X.lines.salaire}`);
    expect(salaire?.cells[NOV]).toMatchObject({
      actual: `2${NARROW_NBSP}400`,
      planned: `2${NARROW_NBSP}400`,
      future: false,
    });
    expect(salaire?.cells[6]).toMatchObject({
      actual: null,
      planned: `2${NARROW_NBSP}400`,
      future: true,
    });
  });

  it("décembre's bills not yet confirmed are due: planned only, with the dashed outline", () => {
    const electricite = rowOf(`line-${X.lines.electricite}`);
    expect(electricite?.cells[DEC]).toMatchObject({
      actual: null,
      planned: "68",
      due: true,
    });
    // Paid already (Loyer), a past month, a future one: not due.
    expect(rowOf(`line-${X.lines.loyer}`)?.cells[DEC]?.due).toBe(false);
    expect(electricite?.cells[NOV]?.due).toBe(false);
    expect(electricite?.cells[6]?.due).toBe(false);
    expect(rowOf("total")?.cells[DEC]?.due).toBe(false);
  });

  it("décembre below zero: Il manque, as on Home", () => {
    const [first, ...rest] = years;
    if (!first) throw new Error("no year");
    const short = yearGridView(
      [
        {
          ...first,
          columns: first.columns.map((c) =>
            c.month === "2026-12" ? { ...c, endOfMonthActual: -5215 } : c,
          ),
        },
        ...rest,
      ],
      { groups: world.groups, lines: world.lines, closes: world.closes },
    );
    const cell = short.rows.find((r) => r.key === "total")?.cells[DEC];
    expect(cell?.tooltip[0]).toBe(`Il manque 52,15${NBSP}€`);
    expect(cell?.label).toContain("il manque 52 euros 15");
  });

  it("novembre's Hors plan carries edit_calendar; the line cells don't", () => {
    expect(rowOf("unplanned")?.cells[NOV]?.changed).toBe(true);
    expect(rowOf(`line-${X.lines.salaire}`)?.cells[NOV]?.changed).toBe(false);
    expect(rowOf("unplanned")?.cells[NOV]?.tooltip).toContain(
      "Modifié après clôture",
    );
  });

  it("Fin du mois: novembre 126 over 587, décembre now over its margin, janvier 582", () => {
    const total = rowOf("total");
    expect(total?.cells[NOV]).toMatchObject({ actual: "126" });
    expect(total?.cells[NOV]?.tooltip[0]).toBe(`Reste du mois 126,40${NBSP}€`);
    expect(total?.cells[DEC]?.tooltip[0]).toMatch(/^Reste à dépenser /);
    expect(total?.cells[6]).toMatchObject({ actual: null, planned: "582" });
    expect(total?.cells[6]?.tooltip[0]).toBe(`Marge prévue 582,35${NBSP}€`);
  });

  it("a cell whose real is over its plan is marked over (round 2, item 7): Électricité in novembre, and its group", () => {
    const electricite = rowOf(`line-${X.lines.electricite}`);
    expect(electricite?.cells[NOV]?.over).toBe(true);
    expect(electricite?.cells[NOV]?.label).toContain("de plus que prévu");
    expect(rowOf(`group-${X.groups.logement}`)?.cells[NOV]?.over).toBe(true);
    // Under or equal, due, future, real only, the totals row: not over.
    expect(rowOf(`line-${X.lines.courses}`)?.cells[NOV]?.over).toBe(false);
    expect(rowOf(`line-${X.lines.salaire}`)?.cells[NOV]?.over).toBe(false);
    expect(electricite?.cells[DEC]?.over).toBe(false);
    expect(electricite?.cells[6]?.over).toBe(false);
    expect(rowOf("unplanned")?.cells[NOV]?.over).toBe(false);
    expect(rowOf("total")?.cells.some((c) => c.over)).toBe(false);
  });

  it("more income than planned isn't overspending: no over mark", () => {
    const more = years.map((y) => ({
      ...y,
      rows: y.rows.map((r) =>
        r.lineId === X.lines.salaire || r.groupId === X.groups.revenus
          ? {
              ...r,
              cells: r.cells.map((c) =>
                c.month === "2026-11" && c.actual !== null
                  ? { ...c, actual: c.actual + 10000 }
                  : c,
              ),
            }
          : r,
      ),
    }));
    const v = yearGridView(more, {
      groups: world.groups,
      lines: world.lines,
      closes: world.closes,
    });
    const salaire = v.rows.find((r) => r.key === `line-${X.lines.salaire}`);
    expect(salaire?.cells[NOV]?.label).toContain("de plus que prévu");
    expect(salaire?.cells[NOV]?.over).toBe(false);
    expect(
      v.rows.find((r) => r.key === `group-${X.groups.revenus}`)?.cells[NOV]
        ?.over,
    ).toBe(false);
  });

  it("cell names use exact values; future: _… prévus_", () => {
    const courses = rowOf(`line-${X.lines.courses}`);
    expect(courses?.cells[6]?.label).toBe(
      "Courses, janvier 2027, 155 euros prévus",
    );
    expect(rowOf(`line-${X.lines.salaire}`)?.cells[NOV]?.label).toBe(
      "Salaire, novembre, réel 2400 euros, prévu 2400 euros",
    );
  });

  it("a real cell opens Activity for that line and month; a planned one the line editor at that month", () => {
    const courses = rowOf(`line-${X.lines.courses}`);
    expect(courses?.cells[DEC]?.href).toBe(
      `/activity?month=2026-12&focus=${X.lines.courses}&period=counted`,
    );
    expect(courses?.cells[6]?.href).toBe(
      `/plan?month=2027-01&line=${X.lines.courses}`,
    );
    expect(rowOf("unplanned")?.cells[NOV]?.href).toBe(
      "/activity?month=2026-11&period=counted&unplanned=1",
    );
  });
});

describe("mergeYears", () => {
  it("rows only in a later year take their place after their predecessor", () => {
    const row = (lineId: string) => ({
      kind: "line" as const,
      groupId: null,
      lineId,
      cells: [],
    });
    const a = { year: 2026, columns: [], rows: [row("a"), row("c")] };
    const b = { year: 2027, columns: [], rows: [row("a"), row("b"), row("c")] };
    expect(
      mergeYears([a, b] as unknown as AheadYearResponse[]).rows.map(
        (r) => r.lineId,
      ),
    ).toEqual(["a", "b", "c"]);
  });
});

describe("mergeYears: rows past the horizon", () => {
  // Today in décembre 2026: the grid stops at décembre 2027 (current + 12).
  const column = (month: string, status: string) => ({
    month,
    status,
    lateChange: null,
    endOfMonthActual: null,
    endOfMonthPlanned: 0,
  });
  const cell = (month: string, planned: number | null) => ({
    month,
    planned,
    actual: null,
  });
  const row = (lineId: string, cells: ReturnType<typeof cell>[]) => ({
    kind: "line" as const,
    groupId: null,
    lineId,
    cells,
  });
  const merged = mergeYears([
    {
      year: 2026,
      columns: [column("2026-12", "current")],
      rows: [row("kept", [cell("2026-12", 5000)]), row("empty", [])],
    },
    {
      year: 2027,
      columns: [column("2027-12", "future")],
      rows: [
        row("kept", [cell("2027-12", 5000)]),
        row("empty", []),
        row("beyond", []),
      ],
    },
    {
      year: 2028,
      columns: [column("2028-01", "future"), column("2028-02", "future")],
      rows: [
        row("kept", [cell("2028-01", 5000)]),
        row("beyond", [cell("2028-01", null), cell("2028-02", 9000)]),
        row("nothing", [cell("2028-01", null)]),
      ],
    },
  ] as unknown as AheadYearResponse[]);

  it("cuts the columns at current + 12", () => {
    expect(merged.columns.map((c) => c.month)).toEqual(["2026-12", "2027-12"]);
  });

  it("drops a row whose only figures fall after the horizon (onlyBeyond)", () => {
    expect(merged.rows.map((r) => r.lineId)).not.toContain("beyond");
  });

  it("keeps a row with a figure inside the horizon, and one with no figure anywhere", () => {
    expect(merged.rows.map((r) => r.lineId)).toEqual([
      "kept",
      "empty",
      "nothing",
    ]);
    expect(merged.rows[0]?.cells.map((c) => c.planned)).toEqual([5000, 5000]);
  });
});

describe("gridKey", () => {
  const size = { rows: 4, columns: 5 };
  it("arrows move one cell and stop at the edges", () => {
    expect(gridKey({ row: 1, column: 1 }, "ArrowRight", false, size)).toEqual({
      row: 1,
      column: 2,
    });
    expect(gridKey({ row: 0, column: 0 }, "ArrowUp", false, size)).toEqual({
      row: 0,
      column: 0,
    });
    expect(gridKey({ row: 3, column: 4 }, "ArrowDown", false, size)).toEqual({
      row: 3,
      column: 4,
    });
  });
  it("Home and End: the row's first and last month; Ctrl+Home the first cell", () => {
    expect(gridKey({ row: 2, column: 2 }, "Home", false, size)).toEqual({
      row: 2,
      column: 0,
    });
    expect(gridKey({ row: 2, column: 2 }, "End", false, size)).toEqual({
      row: 2,
      column: 4,
    });
    expect(gridKey({ row: 2, column: 2 }, "Home", true, size)).toEqual({
      row: 0,
      column: 0,
    });
    expect(gridKey({ row: 2, column: 2 }, "End", true, size)).toEqual({
      row: 3,
      column: 4,
    });
  });
  it("other keys: null", () => {
    expect(gridKey({ row: 0, column: 0 }, "a", false, size)).toBeNull();
  });
});

describe("yearGridView: the timeline stops 12 months ahead", () => {
  // Today 15 janvier 2027: janvier 2027 is current, so the grid runs to
  // janvier 2028 although GET ahead/year 2028 returns all of 2028.
  const today = "2027-01-15" as IsoDate;
  const jan = buildMonthInput(W, "2027-01" as MonthKey);
  const later: AheadYearResponse[] = [2026, 2027, 2028].map((year) => ({
    year,
    columns: yearGridColumns(jan, year, today),
    rows: yearGrid(jan, year, today),
  }));
  const grid = yearGridView(later, {
    groups: jan.groups,
    lines: jan.lines,
    closes: jan.closes,
  });

  it("columns from juillet 2026 to janvier 2028, 12 after the current one", () => {
    expect(grid.columns[grid.current]?.month).toBe("2027-01");
    expect(grid.columns[0]?.month).toBe("2026-07");
    expect(grid.columns.at(-1)?.month).toBe("2028-01");
    expect(grid.columns.length - 1 - grid.current).toBe(12);
    expect(grid.years.at(-1)).toEqual({ year: 2028, span: 1 });
  });

  it("every row has one cell per column, in the same months", () => {
    const months = grid.columns.map((c) => c.month);
    for (const row of grid.rows) {
      expect(row.cells.map((c) => c.month)).toEqual(months);
    }
  });
});
