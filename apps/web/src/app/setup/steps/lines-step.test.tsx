import type { Cents, Line, MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildPlanView, planContext } from "@/ui/plan/plan-view";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { marginStrip, stepGroups } from "./lines-step";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("step 5's pinned margin (setup.md § Step 5, audit S4)", () => {
  it("the margin in pencil: _Marge prévue pour un mois complet 582,35 €_", () => {
    const strip = marginStrip(58235 as Cents);
    expect(strip).toEqual({
      label: "Marge prévue pour un mois complet",
      amount: 58235,
    });
  });

  it("below zero in words, never a minus on money", () => {
    const strip = marginStrip(-31100 as Cents);
    expect(strip.amount).toBeUndefined();
    expect(plain(strip.sentence ?? "")).toBe(
      "311 € de plus que les revenus prévus",
    );
    // Spoken with the amount's _prévus_ (decided between waves, point 5).
    expect(plain(strip.spoken ?? "")).toBe(
      "Marge prévue pour un mois complet : 311 euros prévus de plus que les revenus prévus.",
    );
    const html = plain(
      renderToStaticMarkup(<ResultStrip {...strip} kind="planned" />),
    );
    expect(html).toContain("Marge prévue pour un mois complet");
    expect(html).not.toContain("−");
  });
});

// setup.md § Step 5 draws the groups with no band headings (Revenus,
// Logement, Courses…): the owner's order (sortOrder), so a group doesn't
// jump to another band's place when its first line is saved.
describe("step 5's groups, in the owner's order", () => {
  const DEC = "2026-12" as MonthKey;
  const view = (lines: Line[]) =>
    buildPlanView({
      month: DEC,
      current: DEC,
      ctx: planContext({
        rules: exampleWorld.rules,
        groups: exampleWorld.groups,
        lines,
        overrides: [],
        accounts: exampleWorld.accounts,
      }),
      showNotStarted: true,
      showOffMonth: true,
    });
  const owner = [...exampleWorld.groups]
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => g.name);
  const names = (lines: Line[]) =>
    stepGroups(view(lines)).map(({ group }) => group.name);

  it("lists every group by sortOrder, not by band", () => {
    const lines = exampleWorld.lines.filter(
      (l) => l.id !== exampleIds.lines.ordinateur,
    );
    expect(names(lines)).toEqual(owner);
    // The bands order them otherwise: the test means something.
    expect(view(lines).groups.map(({ group }) => group.name)).not.toEqual(
      owner,
    );
  });

  it("a group keeps its place when its first line is saved", () => {
    expect(names([])).toEqual(owner);
  });
});
