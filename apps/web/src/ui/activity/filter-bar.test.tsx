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
});
