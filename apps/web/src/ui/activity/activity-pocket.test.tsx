// Activité's pocket and its breakdown, against the lock (activite
// `cpt.css`, `act.css`, `app.js`; findings ledger WT8, WT10, WT17, WT20).
import { readFileSync } from "node:fs";
import { ACTIVITY_COPY } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ActivityData } from "./activity-local";
import {
  Breakdown,
  barParts,
  SearchIdeas,
  SegmentBar,
} from "./activity-pocket";
import { EMPTY_QUERY } from "./query";

const none = () => {};
const pocket = (segments: unknown[] = [], bills: unknown[] = []) =>
  ({ pocket: { segments, bills } }) as unknown as ActivityData;
const segment = {
  key: "a",
  name: "Courses",
  amount: 4200,
  group: null,
  share: 1,
};

describe("Où va l’argent (WT8, WT10)", () => {
  it("is the lock's .dt h4 (headline-small); its sub-heads the pane subhead", () => {
    const out = renderToStaticMarkup(
      <Breakdown
        data={pocket([segment], [segment])}
        query={EMPTY_QUERY}
        filter={none}
      />,
    );
    expect(out).toMatch(
      /<h2 class="[^"]*text-headline-small[^"]*">Où va l’argent/,
    );
    expect(out).toMatch(
      /<h3 class="[^"]*text-object-pane-subhead[^"]*">Au fil du mois/,
    );
    expect(out).toMatch(
      /<h3 class="[^"]*text-object-pane-subhead[^"]*">À date fixe/,
    );
    expect(out).not.toContain('font-semibold">Au fil');
  });

  it("with nothing spent, says the lock's sentence", () => {
    const out = renderToStaticMarkup(
      <Breakdown data={pocket()} query={EMPTY_QUERY} filter={none} />,
    );
    expect(out).toContain(ACTIVITY_COPY.breakdownEmpty);
  });
});

describe("the search's ideas (WT8)", () => {
  it("heads each list with the pane subhead", () => {
    const out = renderToStaticMarkup(
      <SearchIdeas
        data={
          {
            tags: [{ id: "t", name: "Vacances" }],
            lines: [],
            accounts: [],
            groups: [],
          } as unknown as ActivityData
        }
        choose={none}
      />,
    );
    expect(out).toMatch(
      /<h2 class="[^"]*text-object-pane-subhead[^"]*">Étiquettes/,
    );
  });
});

describe("the pocket's parts (WT17, WT20, RA-06)", () => {
  const source = readFileSync(
    new URL("./activity-pocket.tsx", import.meta.url),
    "utf8",
  );
  it("closes a reading with PocketClose, not a raw button", () => {
    expect(source).toContain("<PocketClose");
    expect(source).not.toMatch(/aria-label="Tout afficher"/);
  });
  it("draws its total in ink through TotalFigure's props, with no Plan stylesheet", () => {
    expect(source).toMatch(/<TotalFigure[^>]*tone="ink"/);
    expect(source).not.toContain("plan.css");
    expect(source).not.toContain("plan-figure");
  });
  it("words the duplicate sheet from the shared copy", () => {
    expect(source).toContain("ACTIVITY_COPY.duplicate");
    expect(source).toContain("duplicateRowMeta(");
    expect(source).not.toContain('"./detail"');
  });
});

describe("the pocket's bar (D16.1, FA-01 to FA-04)", () => {
  const line = (key: string, amount: number) => ({
    key,
    name: key,
    amount,
    group: { color: "menthe", icon: "shopping_cart" },
    share: amount / 100,
  });
  const rest = {
    key: "unplanned",
    name: "Hors plan",
    amount: 20,
    group: null,
    share: 0.2,
  };
  const order = (s: unknown[]) =>
    barParts(s as never).map(({ part, cut }) => [part.key, cut.start, cut.end]);

  it("puts Hors plan last, after the lines largest first", () => {
    expect(order([line("a", 30), rest, line("b", 50)])).toEqual([
      ["b", "end", "slant"],
      ["a", "slant", "slant"],
      ["unplanned", "straight", "end"],
    ]);
  });

  it("cuts every inner line on both sides, the last line rounded", () => {
    expect(order([line("a", 50), line("b", 30), line("c", 20)])).toEqual([
      ["a", "end", "slant"],
      ["b", "slant", "slant"],
      ["c", "slant", "end"],
    ]);
  });

  it("leaves one part whole, and drops what has no share", () => {
    expect(
      order([
        { ...rest, share: 1 },
        { ...line("z", 0), share: 0 },
      ]),
    ).toEqual([["unplanned", "end", "end"]]);
  });

  it("draws the lines in their row tiles' tone, Hors plan as the outlined tile", () => {
    const out = renderToStaticMarkup(
      <SegmentBar
        data={pocket([rest, line("a", 50), line("b", 30)])}
        query={EMPTY_QUERY}
        filter={none}
        animate={false}
      />,
    );
    expect(out).toContain("--fill:var(--color-group-menthe-fill)");
    expect(out).not.toContain("--segment-");
    expect(out).toContain("inset-ring-(length:--spacing-stroke-object)");
    // Every line part slanted on its end, the one before Hors plan too
    // (FV-13); Hors plan's tile starts straight and holds its "…" (FV-02).
    expect(out).toContain(
      "clip-path:polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%)",
    );
    expect(out).toContain("min-w-8");
    expect(out).toContain(
      "clip-path:polygon(0 0, 100% 0, calc(100% - 4px) 100%, 0 100%)",
    );
  });

  it("holds an empty track in the bar's slot when nothing is spent", () => {
    const out = renderToStaticMarkup(
      <SegmentBar
        data={pocket([])}
        query={EMPTY_QUERY}
        filter={none}
        animate={false}
      />,
    );
    expect(out).toContain("data-empty-track");
    expect(out).toContain("rounded-small bg-current/24");
  });
});
