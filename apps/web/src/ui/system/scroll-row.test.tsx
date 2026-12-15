import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScrollRow, scrollHints } from "./scroll-row";

describe("scrollHints (G-2)", () => {
  const box = (scrollLeft: number) => ({
    scrollLeft,
    scrollWidth: 500,
    clientWidth: 390,
  });

  it("says which sides hold more", () => {
    expect(scrollHints(box(0))).toEqual({ start: false, end: true });
    expect(scrollHints(box(60))).toEqual({ start: true, end: true });
    expect(scrollHints(box(110))).toEqual({ start: true, end: false });
  });

  it("says none when the row fits, a rounding pixel aside", () => {
    expect(
      scrollHints({ scrollLeft: 0, scrollWidth: 391, clientWidth: 390 }),
    ).toEqual({ start: false, end: false });
  });
});

describe("ScrollRow", () => {
  it("draws its row alone until it has measured it", () => {
    const html = renderToStaticMarkup(
      <ScrollRow>
        <span>Ligne</span>
      </ScrollRow>,
    );
    expect(html).toContain("overflow-x-auto");
    expect(html).not.toContain("chevron");
  });
});
