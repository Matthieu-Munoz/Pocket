import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DayHeader } from "./day-header";
import type { DayGroup } from "./days";

const day = (over: Partial<DayGroup>) =>
  ({
    key: "2026-12-05",
    label: "Samedi 5 décembre",
    spoken: "Samedi 5 décembre, 780 euros dépensés, 2580 euros entrés.",
    spent: 78000,
    income: 258000,
    transactions: [],
    ...over,
  }) as unknown as DayGroup;
const text = (d: DayGroup) =>
  renderToStaticMarkup(<DayHeader day={d} />)
    .replace(/<span class="sr-only">.*?<\/span>/, "")
    .replace(/<[^>]+>/g, "|")
    .replace(/[  ]/g, " ")
    .replace(/\|+/g, "|");

describe("DayHeader", () => {
  it("speaks the date and the displayed total as one sentence", () => {
    const markup = renderToStaticMarkup(
      <DayHeader day={day({ countedEntries: 2 })} />,
    );
    expect(markup).toContain("Samedi 5 décembre, 780 euros dépensés.");
    expect(markup).not.toContain("entrés");
  });
  it("shows a total only when more than one expense contributes", () => {
    expect(text(day({ countedEntries: 2 }))).toContain("780,00 €");
    expect(text(day({ countedEntries: 1 }))).not.toContain("780,00 €");
    expect(text(day({ countedEntries: 0 }))).not.toContain("780,00 €");
    expect(text(day({ countedEntries: 2 }))).not.toContain("entrés");
  });
});
