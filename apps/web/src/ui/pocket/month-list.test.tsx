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
  isFuture: false,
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

  it("draws the dates and Clôturé in on-secondary-container, not the unselected colours", () => {
    for (const html of [selectedClosed, selectedOpen]) {
      expect(html).toContain("bg-secondary-container");
      expect(html).not.toContain("text-on-surface-variant");
    }
    expect(selectedClosed).toMatch(/text-on-secondary-container[^>]*>5 nov\./);
    expect(selectedClosed).toMatch(/text-on-secondary-container[^>]*>Clôturé/);
  });

  it("keeps the unselected colours on other rows", () => {
    expect(plain).toMatch(/text-on-surface-variant[^>]*>5 nov\./);
    expect(plain).toMatch(/text-on-surface-variant[^>]*>Clôturé/);
  });
});

describe("MonthList month states (bars spec § Month states)", () => {
  const [future, current, closed, past] = options([
    row({
      month: "2027-01" as MonthListRow["month"],
      title: "Janvier 2027",
      closed: false,
      isFuture: true,
    }),
    row({
      month: "2026-12" as MonthListRow["month"],
      title: "Décembre",
      closed: false,
      isCurrent: true,
    }),
    row({}),
    row({ month: "2026-09" as MonthListRow["month"], closed: false }),
  ]);

  it("has no status dot any more", () => {
    for (const html of [future, current, closed, past])
      expect(html).not.toContain("size-status-dot");
  });

  it("says the state as words: À venir, En cours, Clôturé; nothing for an open past month", () => {
    expect(future).toContain(">À venir<");
    expect(current).toContain(">En cours<");
    expect(closed).toContain(">Clôturé<");
    expect(past).not.toMatch(/>(À venir|En cours|Clôturé)</);
  });

  it("writes a future month in pencil and keeps the highlighter fill on the current one", () => {
    expect(future).toMatch(/month-pencil[^>]*>Janvier 2027</);
    expect(current).toMatch(/bg-highlight[^>]*>Décembre</);
  });
});
