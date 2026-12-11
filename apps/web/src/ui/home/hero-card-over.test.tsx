// The hero past zero (round 2, item 7, option a): the yellow swipe gives way
// to a hatched swipe of the same shape (`pocket.onBrand` stripes at 38 %,
// 2.5px every 7px, a 2px outline at 55 %), the figure in `pocket.onBrand`,
// and the sentence moves from `pocket.brandPencil` to `pocket.onBrand` 600.
import type { HeroView, MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroCard } from "./hero-card";

const NB = " ";
const base: HeroView = {
  label: "Reste à dépenser",
  amount: 78565,
  text: `785,65${NB}€`,
  look: "swipe",
  summary: null,
  sentence: null,
  status: null,
  lateChange: null,
  button: null,
  shortfall: 0,
  spoken: "Reste à dépenser : 785 euros 65.",
  hint: "Voir le détail",
};

const html = (view: HeroView) =>
  renderToStaticMarkup(
    <HeroCard
      view={view}
      breakdown={null}
      month={"2026-12" as MonthKey}
      announcement=""
      onMove={() => {}}
    />,
  );

const negative: HeroView = {
  ...base,
  amount: -4800,
  text: `−48,00${NB}€`,
  look: "over",
  sentence: `48${NB}€ de plus que le plan ce mois-ci.`,
  button: "move",
  shortfall: 4800,
};

describe("HeroCard, negative", () => {
  const card = html(negative);

  it("draws the hatched swipe, no yellow", () => {
    expect(card).not.toContain("bg-hero-swipe");
    expect(card).toContain(
      "repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-on-brand) 38%, transparent) 0 2.5px, transparent 2.5px 7px)",
    );
    expect(card).toContain(
      "border:2px solid color-mix(in srgb, var(--color-on-brand) 55%, transparent)",
    );
    expect(card).toContain("-rotate-2");
  });

  it("puts the figure in onBrand", () => {
    expect(card).toMatch(
      /<span class="text-on-brand"><span class="text-amount-hero"[^>]*>−48<\/span>/,
    );
  });

  it("says the sentence in onBrand, weight 600", () => {
    expect(card).toMatch(
      /<p class="mt-5 text-body-large font-semibold text-on-brand">48.€ de plus que le plan ce mois-ci\.<\/p>/,
    );
  });
});

describe("HeroCard, zero and positive", () => {
  it("zero keeps its sentence in brandPencil, no hatch", () => {
    const card = html({
      ...base,
      amount: 0,
      text: `0,00${NB}€`,
      look: "ink",
      sentence: "Plus rien à dépenser jusqu’au 4 janvier.",
    });
    expect(card).toContain('class="mt-5 text-body-large text-brand-pencil"');
    expect(card).not.toContain("repeating-linear-gradient");
  });

  it("positive keeps the yellow swipe", () => {
    const card = html(base);
    expect(card).toContain("bg-hero-swipe");
    expect(card).not.toContain("repeating-linear-gradient");
  });
});
