// The year grid's over mark (owner round 2, item 7; pocket-components § Year
// grid, Markers): a cell whose real is over its plan draws a 4px band of the
// ink hatch under its figures and its real at weight 600; no colour of its
// own, so it reads in greyscale. On the example world, novembre's Électricité
// (71,20 € on 68 €) is over and Courses isn't.
import {
  type AheadYearResponse,
  buildMonthInput,
  type IsoDate,
  type MonthKey,
  yearGrid,
  yearGridColumns,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { YearGrid } from "./year-grid";
import { yearGridView } from "./year-grid-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }) }));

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
const html = renderToStaticMarkup(<YearGrid view={view} />);

/** The markup of a row's novembre cell (the 5th month column). */
function novembreCell(rowLabel: string): string {
  const row = html.split("<tr").find((tr) => tr.includes(`>${rowLabel}<`));
  const cells = row?.split("<td").slice(1) ?? [];
  return cells[4] ?? "";
}

describe("YearGrid: a cell over its plan", () => {
  it("Électricité in novembre: the real at weight 600 and the hatch band under it, hidden from screen readers", () => {
    const cell = novembreCell("Électricité");
    expect(cell).toMatch(/font-semibold[^"]*"[^>]*>71/);
    expect(cell).toMatch(
      /<span aria-hidden="true" data-over-band="" class="[^"]*h-1[^"]*bg-over-track/,
    );
    expect(cell).toContain("repeating-linear-gradient(135deg");
    expect(cell).toContain("de plus que prévu");
  });

  it("Courses in novembre, under its plan: no band, the real at its usual weight", () => {
    const cell = novembreCell("Courses");
    expect(cell).not.toContain("data-over-band");
    expect(cell).not.toContain("font-semibold");
    expect(
      view.rows.find((r) => r.key === `line-${X.lines.courses}`),
    ).toBeDefined();
  });
});

// Phase 7, WA1 (10-accessibility, the year grid as an ARIA grid): every row
// says where it is, headers included, and the grid its size, so a screen
// reader names the row and the column it moves to.
describe("the grid's positions (aria-rowindex, aria-colindex)", () => {
  const rows = [...html.matchAll(/<tr[^>]*>/g)].map((m) => m[0]);
  it("counts its rows and columns", () => {
    expect(html).toMatch(
      new RegExp(
        `<table role="grid" aria-rowcount="${view.rows.length + 2}" aria-colcount="${view.columns.length + 1}"`,
      ),
    );
  });

  it("numbers every row from 1, the two header rows first", () => {
    expect(rows).toHaveLength(view.rows.length + 2);
    rows.forEach((tr, i) => {
      expect(tr).toContain(`aria-rowindex="${i + 1}"`);
    });
  });

  it("numbers each cell's column, the line column first", () => {
    const first = /<tr[^>]*aria-rowindex="3"[^>]*>([\s\S]*?)<\/tr>/.exec(
      html,
    )?.[1];
    expect(first).toMatch(/<th[^>]*aria-colindex="1"/);
    expect(first).toMatch(
      /role="gridcell"[^>]*aria-colindex="2"|aria-colindex="2"[^>]*role="gridcell"/,
    );
  });
});

describe("the totals (audit Y1)", () => {
  const row = (label: string) =>
    html.split("<tr").find((tr) => tr.includes(`>${label}<`)) ?? "";

  it("a group's row is a total row: titleSmall, amount.body at 600", () => {
    expect(row("Logement")).toContain("text-title-small");
    // A `font-normal` would win over the role's own weight.
    const label = /<th[^>]*class="([^"]*)"/.exec(row("Logement"))?.[1];
    expect(label).not.toContain("font-normal");
    expect(novembreCell("Logement")).toMatch(
      /text-amount-body font-semibold[^"]*"[^>]*>851/,
    );
    // Its lines stay a step under it.
    expect(novembreCell("Loyer")).toMatch(/text-amount-small[^"]*"[^>]*>780/);
  });

  it("Fin du mois is heavier, under a rule, opaque while it sticks", () => {
    const total = row("Fin du mois");
    expect(total).toContain("text-title-medium");
    const cells = total.split(/<t[dh]/).slice(1);
    expect(cells.length).toBe(view.columns.length + 1);
    for (const cell of cells) {
      const classes = /class="([^"]*)"/.exec(cell)?.[1] ?? "";
      expect(classes).toContain("border-t");
      expect(classes).toContain("sticky bottom-0");
      // One opaque fill, the current month's column included.
      expect(classes.match(/\bbg-[\w-]+/g)).toHaveLength(1);
    }
    expect(novembreCell("Fin du mois")).toMatch(
      /text-amount-body font-semibold[^"]*"[^>]*>126/,
    );
  });
});

describe("YearGrid roving focus", () => {
  it("keeps a single tab stop when a shorter timeline replaces the selected month", () => {
    const short = {
      ...view,
      columns: view.columns.slice(0, 2),
      rows: view.rows.map((row) => ({ ...row, cells: row.cells.slice(0, 2) })),
    };
    const grid = renderToStaticMarkup(<YearGrid view={short} />);
    expect(grid.match(/tabindex="0"/g)).toHaveLength(1);
    expect(grid).toContain('aria-colindex="3" tabindex="0"');
  });
});
