import type { HeroView, MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { afterCloseHref } from "@/ui/activity/query";
import { HeroCard } from "./hero-card";

const closed: HeroView = {
  label: "Reste du mois",
  amount: 4200,
  text: "42,00 €",
  look: "ink",
  summary: null,
  sentence: null,
  status: "Clôturé",
  lateChange: "Modifié après clôture : −12 €",
  button: null,
  shortfall: 0,
  spoken: "Reste du mois : 42 euros.",
  hint: "",
};

const NOVEMBER = "2026-11" as MonthKey;

const classesOf = (tag: string) =>
  (/class="([^"]*)"/.exec(tag)?.[1] ?? "").split(/\s+/);

describe("HeroCard's alignment (audit M6)", () => {
  const html = renderToStaticMarkup(
    <HeroCard
      view={{
        ...closed,
        look: "swipe",
        status: null,
        lateChange: null,
        summary: {
          perDay: "30,21 €",
          week: "120,86 €",
          spoken: "30 euros 21 par jour",
        } as HeroView["summary"],
      }}
      breakdown={null}
      month={NOVEMBER}
      announcement=""
      onMove={() => {}}
    />,
  );

  it("is centered on compact web, as on Android, and starts at the edge from 600px", () => {
    expect(html).toMatch(/items-center[^"]*text-center[^"]*medium:items-start/);
    expect(html).toMatch(/medium:text-start/);
    // Each figure over its label, centered in its column.
    expect(html).toMatch(
      /items-center[^"]*medium:flex-row[^"]*"><span[^>]*>30,21/,
    );
  });
});

describe("HeroCard's Modifié après clôture link (pocket-controls § On a brand surface)", () => {
  const html = renderToStaticMarkup(
    <HeroCard
      view={closed}
      breakdown={null}
      month={NOVEMBER}
      announcement=""
      onMove={() => {}}
      link={{ label: "Voir la clôture", href: "/close/2026-11" }}
    />,
  );
  const href = afterCloseHref(NOVEMBER).replaceAll("&", "&amp;");
  const tag =
    html.match(/<a [^>]*>/g)?.find((a) => a.includes(`href="${href}"`)) ?? "";

  it("is an on-brand text button, like the hero's other actions", () => {
    expect(tag).not.toBe("");
    const classes = classesOf(tag);
    expect(classes).toContain("text-on-brand");
    expect(classes).toContain("focus-visible:outline-on-brand");
    expect(classes).not.toContain("text-brand-pencil");
  });

  it("has a button's height and 48px touch target, not a 20px text line", () => {
    const classes = classesOf(tag);
    expect(classes).toContain("h-button");
    expect(classes).toContain("touch-target");
  });

  it("keeps the edit_calendar icon and the copy", () => {
    expect(html).toContain("edit_calendar");
    expect(html).toContain("Modifié après clôture : −12 €");
  });
});
