import { describe, expect, it } from "vitest";
import type { AheadTableSection } from "@/ui/ahead/ahead-view";
import { marginFirst } from "./margin-first";

const row = (label: string, emphasis = false) => ({
  key: label,
  anchor: null,
  label,
  emphasis,
  cells: [],
});

describe("marginFirst (ahead.md § Content hierarchy, audit H1)", () => {
  it("puts _Marge prévue_ first, the totals after it as its detail", () => {
    const sections: AheadTableSection[] = [
      {
        title: null,
        rows: [
          row("Revenus"),
          row("Charges"),
          row("Épargne"),
          row("Dépenses courantes"),
          row("Marge prévue", true),
        ],
      },
      { title: "Poches", rows: [row("Voyage")] },
    ];
    expect(
      marginFirst(sections).map((s) => [s.title, s.rows.map((r) => r.label)]),
    ).toEqual([
      [
        null,
        ["Marge prévue", "Revenus", "Charges", "Épargne", "Dépenses courantes"],
      ],
      ["Poches", ["Voyage"]],
    ]);
  });

  it("leaves a section with no emphasised row as it is", () => {
    const sections = [{ title: "Prêts", rows: [row("Prêt auto")] }];
    expect(marginFirst(sections)).toEqual(sections);
  });
});
