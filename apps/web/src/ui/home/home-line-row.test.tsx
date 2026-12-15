// The line row over its plan (round 2, item 7, option a): the `+20 €` tag
// before _sur 60 €_, the sentence in ink weight 600 led by the hatch swatch;
// the spoken label unchanged.
import type {
  Group,
  Line,
  LineProgress,
  LineProgressView,
  MonthKey,
} from "@pocket/shared";
import { lineProgressView } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeLineRow } from "./home-line-row";

const NB = "\u00a0";
const sorties = { id: "l-sorties", name: "Sorties" } as unknown as Line;
const group = {
  id: "g-courantes",
  name: "Dépenses au fil du mois",
  color: "ardoise",
  icon: "cottage",
} as unknown as Group;
const ctx = { kind: "current" as const, month: "2026-12" as MonthKey };

const progress = (spent: number, planned: number): LineProgress =>
  ({
    lineId: sorties.id,
    planned,
    spent,
    carried: 0,
    over: Math.max(0, spent - planned),
    week: null,
  }) as unknown as LineProgress;

const html = (view: LineProgressView) =>
  renderToStaticMarkup(
    <HomeLineRow
      line={sorties}
      group={group}
      view={view}
      href="/activity?line=x"
      onMove={() => {}}
    />,
  );

describe("HomeLineRow over its plan (Sorties, 80 € of 60 €)", () => {
  const view = lineProgressView(progress(8000, 6000), sorties, ctx);
  const row = html(view);

  it("shows the tag before sur 60 €, ink weight 600 on surfaceContainerHigh", () => {
    const tag = `+20${NB}€`;
    expect(row.indexOf(tag)).toBeGreaterThan(-1);
    expect(row.indexOf(tag)).toBeLessThan(row.indexOf(`sur 60${NB}€`));
    const open = row.lastIndexOf("<span", row.indexOf(tag));
    const element = row.slice(open, row.indexOf(tag));
    for (const c of [
      "text-over",
      "font-semibold",
      "bg-surface-container-high",
      "rounded-small",
      "text-amount-small",
    ])
      expect(element).toContain(c);
  });

  it("leads the sentence with the hatch swatch, in ink weight 600", () => {
    const text = `20${NB}€ de plus que prévu`;
    const at = row.indexOf(text);
    const open = row.lastIndexOf('<span class="flex', at);
    const sentence = row.slice(open, at);
    expect(sentence).toContain("font-semibold");
    expect(sentence).toContain("text-over");
    expect(sentence).toContain("bg-over-track");
  });

  it("keeps the spoken label as it was", () => {
    expect(row).toContain(
      'aria-label="Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu."',
    );
  });
});

describe("HomeLineRow under its plan", () => {
  it("has no tag and no swatch", () => {
    const row = html(lineProgressView(progress(5000, 6000), sorties, ctx));
    expect(row).not.toContain("+");
    expect(row).not.toContain("bg-over-track");
  });
});

describe("HomeLineRow with a zero plan and spending", () => {
  it("puts +38 € before sur 0 €", () => {
    const row = html(lineProgressView(progress(3800, 0), sorties, ctx));
    expect(row.indexOf(`+38${NB}€`)).toBeGreaterThan(-1);
    expect(row.indexOf(`+38${NB}€`)).toBeLessThan(row.indexOf(`sur 0${NB}€`));
  });
});
