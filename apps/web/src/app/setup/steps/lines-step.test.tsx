import type { Cents } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { marginStrip } from "./lines-step";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("step 5's pinned margin (setup.md § Step 5, audit S4)", () => {
  it("the margin in pencil: _Marge prévue en décembre 582,35 €_", () => {
    const strip = marginStrip(58235 as Cents, "décembre");
    expect(strip).toEqual({
      label: "Marge prévue en décembre",
      amount: 58235,
    });
  });

  it("below zero in words, never a minus on money", () => {
    const strip = marginStrip(-31100 as Cents, "décembre");
    expect(strip.amount).toBeUndefined();
    expect(plain(strip.sentence ?? "")).toBe(
      "311 € de plus que les revenus prévus",
    );
    // Spoken with the amount's _prévus_ (decided between waves, point 5).
    expect(plain(strip.spoken ?? "")).toBe(
      "Marge prévue en décembre : 311 euros prévus de plus que les revenus prévus.",
    );
    const html = plain(
      renderToStaticMarkup(<ResultStrip {...strip} kind="planned" />),
    );
    expect(html).toContain("Marge prévue en décembre");
    expect(html).not.toContain("−");
  });
});
