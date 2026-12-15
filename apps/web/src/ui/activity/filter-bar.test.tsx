import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FilterBar } from "./filter-bar";
import { type ActivityQuery, EMPTY_QUERY } from "./query";

const bar = (query: Partial<ActivityQuery>) =>
  renderToStaticMarkup(
    <FilterBar
      query={{ ...EMPTY_QUERY, ...query }}
      lines={[]}
      groups={[]}
      accounts={[]}
      pots={[]}
      tags={[]}
      onChange={() => {}}
    />,
  );

/** The unset chips' names, in order. */
const chips = (html: string) =>
  [...html.matchAll(/inline-flex items-center gap-1">([^<]+)<span/g)].map(
    (m) => m[1],
  );

describe("FilterBar's Période (bars spec, B9 as amended)", () => {
  it("leaves the month view's chips: the header sets the period there", () => {
    expect(chips(bar({}))).toEqual(["Ligne", "Étiquette", "Compte", "Type"]);
  });

  it("comes first while a search or another filter is active (every month)", () => {
    expect(chips(bar({ q: "véto" }))[0]).toBe("Période");
    expect(chips(bar({ types: ["expense"] }))[0]).toBe("Période");
  });

  it("stays while a period alone is set, so it can be cleared", () => {
    const html = bar({ period: "year" });
    expect(html).toContain("Période\u00a0: Cette année");
    expect(html.indexOf("Période\u00a0:")).toBeLessThan(
      html.indexOf(">Ligne<"),
    );
  });

  it("names the month a figure's link counts the rows for", () => {
    const html = bar({
      month: "2027-01" as never,
      period: "counted",
      unplanned: true,
    });
    expect(html).toContain("Période\u00a0: janvier 2027");
    expect(html).toContain("Ligne\u00a0: Hors plan");
    expect(html).toContain("Effacer les filtres");
  });
});

// Wave 5d, decision 1: opened from _Modifié après clôture_.
describe("FilterBar's Ajoutée après clôture", () => {
  it("shows as a set chip, first; the month is fixed, so no Période", () => {
    const html = bar({ month: "2026-11" as never, afterClose: true });
    expect(html).toContain(">Ajoutée après clôture<");
    expect(html).not.toContain("Période");
    expect(html.indexOf("Ajoutée après clôture")).toBeLessThan(
      html.indexOf(">Ligne<"),
    );
  });

  it("isn't offered otherwise", () => {
    expect(bar({ types: ["expense"] })).not.toContain("Ajoutée après clôture");
  });
});
