// Activité's pocket and its breakdown, against the lock (activite
// `cpt.css`, `act.css`, `app.js`; findings ledger WT8, WT10, WT17, WT20).
import { readFileSync } from "node:fs";
import { ACTIVITY_COPY } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ActivityData } from "./activity-local";
import { Breakdown, SearchIdeas } from "./activity-pocket";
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
    expect(source).toContain("duplicateMeta(");
    expect(source).not.toContain('"./detail"');
  });
});
