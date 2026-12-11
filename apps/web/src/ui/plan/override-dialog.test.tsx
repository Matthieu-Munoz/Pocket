import type { Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OverrideDialog } from "./overrides-section";

const DEC = "2026-12" as MonthKey;
const sorties = exampleWorld.lines.find((l) => l.name === "Sorties") as Line;

const courses = exampleWorld.lines.find((l) => l.name === "Courses") as Line;

const render = (fixed: boolean, line: Line = sorties) =>
  renderToStaticMarkup(
    <OverrideDialog
      open
      fixed={fixed}
      line={line}
      month={DEC}
      current={DEC}
      onClose={() => {}}
      onSave={async () => {}}
    />,
  );
const monthSelect = (html: string) =>
  /<select[^>]*>[\s\S]*?<\/select>/.exec(html)?.[0] ?? "";

describe("the month override dialog (plan.md § Month overrides)", () => {
  it("from Plan: Changer pour un mois, the month a choice", () => {
    const html = render(false);
    expect(html).toContain("Changer pour un mois<");
    expect(monthSelect(html)).not.toMatch(/\sdisabled=""/);
  });

  it("from anywhere else: Changer pour ce mois seulement, with the month fixed", () => {
    const html = render(true);
    expect(html).toContain("Changer pour ce mois seulement");
    const select = monthSelect(html);
    expect(select).toMatch(/\sdisabled=""/);
    expect(select).toMatch(/<option value="2026-12" selected="">/);
  });

  // Audit P15: Courses' amount is on top of its weekly base, and says so.
  it("a weekly line asks for an extra for that month, signed", () => {
    const html = render(false, courses);
    expect(html).toContain(">En plus ou en moins en décembre<");
    expect(html).toMatch(/placeholder="\+0"/);
    expect(html).not.toMatch(/>Montant</);
  });

  it("a monthly line asks for the month's amount", () => {
    const html = render(false);
    expect(html).toContain(">Montant<");
    expect(html).not.toContain("En plus ou en moins");
  });
});
