import type { Cents, MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AheadTableSection, ComingRow } from "./ahead-view";
import { AheadTable, MarginStrip } from "./coming-months";

const plain = (s: string) => s.replace(/[  ]/g, " ");

const row = (label: string, emphasis = false) => ({
  key: label,
  anchor: null,
  label,
  emphasis,
  cells: [],
});

/** Each row header's opening tag, by its label. */
function rowHeaders(html: string): Map<string, string> {
  return new Map(
    [...html.matchAll(/(<th scope="row"[^>]*>)([^<]+)</g)].map((m) => [
      m[2] ?? "",
      m[1] ?? "",
    ]),
  );
}

// ahead.md § Content hierarchy, audit H1: the margin per month is the
// figure; the totals under it are its detail, indented.
describe("the coming months' table: Marge prévue first, the totals its detail", () => {
  const sections: AheadTableSection[] = [
    {
      title: null,
      rows: [
        row("Marge prévue", true),
        row("Revenus"),
        row("Dépenses à date fixe"),
        row("Épargne"),
        row("Dépenses au fil du mois"),
      ],
    },
    { title: "Poches", rows: [row("Voyage")] },
  ];
  const headers = rowHeaders(
    renderToStaticMarkup(<AheadTable columns={[]} sections={sections} />),
  );

  it("indents the totals under Marge prévue", () => {
    for (const label of [
      "Revenus",
      "Dépenses à date fixe",
      "Épargne",
      "Dépenses au fil du mois",
    ])
      expect(headers.get(label)).toMatch(/\bps-4\b/);
  });

  it("Marge prévue itself is not indented, and heavier", () => {
    expect(headers.get("Marge prévue")).not.toMatch(/\bps-4\b/);
    expect(headers.get("Marge prévue")).toMatch(/text-title-small/);
  });

  it("a section with no margin row (Poches) is not indented", () => {
    expect(headers.get("Voyage")).not.toMatch(/\bps-4\b/);
  });
});

describe("the margin strip's bars carry their values (audit H1)", () => {
  const bar = { zero: 0, start: 0, width: 0.5 };
  const coming = (month: string, margin: number): ComingRow => ({
    month: month as MonthKey,
    title: month,
    margin: margin as Cents,
    income: 0 as Cents,
    outgoings: 0 as Cents,
    bar,
    chips: [],
    more: null,
    notes: [],
    spoken: "",
    href: "/",
  });

  it("each month's margin, rounded to the euro as in the table, in pencil", () => {
    const html = plain(
      renderToStaticMarkup(
        <MarginStrip
          rows={[coming("2027-01", 58235), coming("2027-07", 78235)]}
        />,
      ),
    );
    expect(html).toMatch(/text-pencil[^>]*>582</);
    expect(html).toMatch(/text-pencil[^>]*>782</);
  });
});
