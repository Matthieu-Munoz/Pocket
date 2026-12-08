import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MonthList } from "./month-list";
import type { MonthListRow } from "./month-list-logic";

const row = (over: Partial<MonthListRow>): MonthListRow => ({
  month: "2026-11" as MonthListRow["month"],
  title: "Novembre",
  range: "5 nov. → 4 déc.",
  spoken: "Novembre, du 5 novembre au 4 décembre, clôturé",
  closed: true,
  isCurrent: false,
  selected: false,
  disabled: false,
  ...over,
});

const options = (rows: MonthListRow[]) =>
  renderToStaticMarkup(
    <MonthList
      open={false}
      onClose={() => {}}
      title="Choisir un mois"
      rows={rows}
      onSelect={() => {}}
    />,
  )
    .split('role="option"')
    .slice(1);

describe("MonthList selected row (02-color: content on a fill takes its on-colour)", () => {
  const [selectedClosed, selectedOpen, plain] = options([
    row({ selected: true }),
    row({
      month: "2026-10" as MonthListRow["month"],
      closed: false,
      selected: true,
    }),
    row({ month: "2026-09" as MonthListRow["month"] }),
  ]);

  it("draws the dates, Clôturé and the dot in on-secondary-container, not the unselected colours", () => {
    for (const html of [selectedClosed, selectedOpen]) {
      expect(html).toContain("bg-secondary-container");
      expect(html).not.toContain("text-on-surface-variant");
      expect(html).not.toContain("border-pencil-line");
      expect(html).not.toContain("bg-ink");
    }
    expect(selectedClosed).toMatch(/text-on-secondary-container[^>]*>5 nov\./);
    expect(selectedClosed).toMatch(/text-on-secondary-container[^>]*>Clôturé/);
    expect(selectedClosed).toContain("bg-on-secondary-container");
    expect(selectedOpen).toContain("border-on-secondary-container");
  });

  it("keeps the unselected colours on other rows", () => {
    expect(plain).toMatch(/text-on-surface-variant[^>]*>5 nov\./);
    expect(plain).toMatch(/text-on-surface-variant[^>]*>Clôturé/);
    expect(plain).toContain("bg-ink");
  });
});
