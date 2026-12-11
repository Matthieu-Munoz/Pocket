import type { MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanSummaryFigures } from "./plan-summary";

const DEC = "2026-12" as MonthKey;
const plain = (s: string) => s.replace(/[  ]/g, " ");
const text = (html: string) => plain(html.replace(/<[^>]+>/g, ""));

const html = (income: number, expenses: number) =>
  renderToStaticMarkup(
    <PlanSummaryFigures
      summary={{ income, expenses, margin: income - expenses }}
      month={DEC}
      current={DEC}
    />,
  );

describe("PlanSummaryFigures, the receipt (plan.md § Android layout notes, P1)", () => {
  const out = html(258000, 202765);

  it("reads as a receipt: income, minus expenses, a rule, the margin", () => {
    expect(text(out)).toContain(
      "Revenus prévus2 580 €Dépenses prévues− 2 027,65 €Marge prévue552,35 €",
    );
    expect(out).toContain("bg-outline-variant");
  });

  it("the margin is the screen's figure: amount.display, pencil; the rows amount.title", () => {
    expect(out).toMatch(/text-amount-display[^"]*num-pencil/);
    expect(out.match(/text-amount-title [^"]*num-pencil/g)).toHaveLength(2);
    expect(out).toMatch(/text-title-medium[^"]*">Marge prévue</);
  });

  it("is one stop in the receipt's order, labelled with its month", () => {
    expect(out).toContain('aria-label="Plan de décembre"');
    expect(plain(out)).toContain(
      '<p class="sr-only">Revenus prévus 2580 euros, dépenses prévues 2027 euros 65, marge prévue 552 euros 35.</p>',
    );
    expect(out).toMatch(/<div aria-hidden="true"/);
  });

  it("is sized to its content on a white object", () => {
    expect(out).toContain("w-fit");
    expect(out).toContain("bg-object");
  });

  it("a negative margin keeps its minus and says so in words, no colour", () => {
    const neg = html(100000, 112000);
    expect(text(neg)).toContain("Marge prévue−120 €");
    expect(text(neg)).toContain("Le plan dépasse les revenus de 120 €.");
    expect(neg).not.toMatch(/text-error|pocket-over/);
  });
});
