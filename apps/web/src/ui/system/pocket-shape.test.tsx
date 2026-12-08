import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PocketShape, pocketCardDepth, pocketRadius } from "./pocket-shape";

describe("PocketShape depth (05-shape-elevation § Drawing it)", () => {
  it("defaults a card's depth to about a quarter of its height (300 × 160 → 40)", () => {
    expect(pocketCardDepth(160)).toBe(40);
  });

  it("draws a quarter of the height before it has measured itself", () => {
    const html = renderToStaticMarkup(<PocketShape tone="object" />);
    expect(html).toContain(
      "border-radius:16px 16px 50% 50% / 16px 16px 25% 25%",
    );
  });

  it("keeps an explicit depth", () => {
    expect(pocketRadius({ topRadius: 16, depth: 20 })).toBe(
      "16px 16px 50% 50% / 16px 16px 20px 20px",
    );
  });
});
