// The line bar's overspend (round 2, item 7, option a: plan § Approved
// designs › Item 7): the ink hatch, 2px lines every 5px, on a segment that
// bulges to `size.progressOver`, square on its plan-mark side and round at
// its end; the plan mark `size.planMark` tall with a `surface` halo.
import type { Cents } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineBar, OverSwatch } from "./line-bar";

const c = (n: number) => n as Cents;
const html = (spent: number, planned: number) =>
  renderToStaticMarkup(
    <LineBar
      spent={c(spent)}
      planned={c(planned)}
      carried={c(0)}
      color="ardoise"
    />,
  );

/** The element carrying `marker` in its class list. */
function element(markup: string, marker: string): string {
  const found = markup
    .split("<div")
    .find((tag) => tag.includes(marker) && tag.includes("class="));
  if (!found) throw new Error(`no element with ${marker}`);
  return found.slice(0, found.indexOf(">"));
}

describe("LineBar over its plan (Sorties, 80 € of 60 €)", () => {
  const bar = html(8000, 6000);

  it("hatches the segment in ink, 2px lines every 5px at 135°", () => {
    const over = element(bar, "bg-over-track");
    expect(over).toContain(
      "repeating-linear-gradient(135deg, var(--color-over) 0 2px, transparent 2px 5px)",
    );
  });

  it("the segment bulges to progressOver, centred, square at the mark, round at its end", () => {
    const over = element(bar, "bg-over-track");
    expect(over).toContain("h-progress-over");
    expect(over).toContain("top-1/2");
    expect(over).toContain("-translate-y-1/2");
    expect(over).toContain("rounded-e-full");
    expect(over).not.toMatch(/ rounded-full/);
  });

  it("the plan mark is planMark tall, 2px wide, ink, with a surface halo", () => {
    const mark = element(bar, "h-plan-mark");
    expect(mark).toContain("w-0.5");
    expect(mark).toContain("bg-on-surface");
    expect(mark).toContain("0 0 0 1.5px var(--color-surface)");
  });
});

describe("LineBar with a zero plan and spending (38 € of 0 €)", () => {
  it("is all segment, round at both ends", () => {
    const over = element(html(3800, 0), "bg-over-track");
    expect(over).toContain("rounded-full");
    expect(over).toContain("h-progress-over");
  });
});

describe("LineBar under its plan", () => {
  it("draws no overspend and no plan mark", () => {
    const bar = html(5000, 8000);
    expect(bar).not.toContain("bg-over-track");
    expect(bar).not.toContain("h-plan-mark");
  });
});

describe("OverSwatch", () => {
  it("is a 12px hatch square with a 3px corner, decorative", () => {
    const s = renderToStaticMarkup(<OverSwatch />);
    expect(s).toContain('aria-hidden="true"');
    expect(s).toContain("size-3");
    expect(s).toContain("bg-over-track");
    expect(s).toContain("border-radius:3px");
    expect(s).toContain("var(--color-over) 0 2px");
  });
});
