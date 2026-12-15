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

describe("DayHeader (G-21)", () => {
  it("separates what went out from what came in", () => {
    expect(text(day({}))).toContain("|780,00 €|·|2 580,00 € entrés|");
  });
  it("draws the dot in the gap after the first figure, past the line's end, so a wrapped line clips it", () => {
    const html = renderToStaticMarkup(<DayHeader day={day({})} />);
    expect(html).toMatch(/class="[^"]*overflow-x-clip[^"]*justify-end/);
    expect(html).toMatch(/class="absolute start-full[^"]*"[^>]*>·</);
  });
  it("one figure alone has no separator", () => {
    expect(text(day({ income: null }))).not.toContain("·");
    expect(text(day({ spent: null }))).not.toContain("·");
  });
});
