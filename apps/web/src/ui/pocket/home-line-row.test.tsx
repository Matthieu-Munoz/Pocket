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
const ctx = {
  home: true,
  kind: "current" as const,
  month: "2026-12" as MonthKey,
};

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

describe("HomeLineRow", () => {
  it("shows the line's own icon on its group's colour, else the group's (D14.6)", () => {
    const view = lineProgressView(progress(5000, 6000), sorties, ctx);
    expect(html(view)).toContain(">cottage<");
    const own = renderToStaticMarkup(
      <HomeLineRow
        line={{ ...sorties, icon: "movie" }}
        group={group}
        view={view}
        href="/activity?line=x"
        onMove={() => {}}
      />,
    );
    expect(own).toContain(">movie<");
    expect(own).not.toContain(">cottage<");
  });

  it.each([
    [5000, 6000],
    [8000, 6000],
    [3800, 0],
    [0, 6000],
  ])(
    "leads with what is left or over (%i of %i), then spending and plan",
    (spent, planned) => {
      const view = lineProgressView(progress(spent, planned), sorties, ctx);
      const row = html(view);
      if (!view.remaining || !view.plan) throw new Error("current line");
      expect(row).toContain(`aria-label="${view.spoken}"`);
      const lead = row.indexOf(`>${view.remaining.text}<`);
      expect(lead).toBeGreaterThan(-1);
      expect(row.indexOf(`>${view.trailing.text}<`)).toBeGreaterThan(lead);
      expect(row.indexOf(`>${view.plan}<`)).toBeGreaterThan(lead);
      expect(row.includes("bg-over-track")).toBe(spent > planned);
    },
  );

  it("keeps the final amounts and overspend tag for a past month", () => {
    const row = html(
      lineProgressView(progress(8000, 6000), sorties, {
        ...ctx,
        kind: "pastOpen",
      }),
    );
    expect(row).toContain(`+20${NB}€`);
    expect(row).toContain(`20${NB}€ de plus que prévu`);
    expect(row).not.toContain("line-remaining");
  });
});
