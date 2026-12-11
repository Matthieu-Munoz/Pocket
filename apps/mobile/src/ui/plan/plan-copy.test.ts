import { describe, expect, it } from "vitest";
import { spokenResult } from "../pocket/result-strip";
import {
  archiveGroupTitle,
  deleteLineBody,
  deleteLineTitle,
  marginStrip,
} from "./plan-copy";

const N = " ";

describe("Plan's dialog copy (09-content § Confirmation dialogs, R1)", () => {
  it("_Supprimer « Courses » ?_ with narrow no-break spaces", () => {
    expect(deleteLineTitle("Courses")).toBe(`Supprimer «${N}Courses${N}»${N}?`);
  });

  it("the body agrees with the count", () => {
    expect(deleteLineBody(46)).toBe(
      "Ses 46 opérations passeront hors plan. Pour garder l’historique, archive-la plutôt.",
    );
    expect(deleteLineBody(1)).toBe(
      "Son opération passera hors plan. Pour garder l’historique, archive-la plutôt.",
    );
  });

  it("_Archiver « Sorties » et ses 2 lignes ?_", () => {
    expect(archiveGroupTitle("Sorties", 2)).toBe(
      `Archiver «${N}Sorties${N}» et ses 2 lignes${N}?`,
    );
    expect(archiveGroupTitle("Sorties", 1)).toBe(
      `Archiver «${N}Sorties${N}» et sa ligne${N}?`,
    );
  });
});

describe("setup step 5's margin strip (setup.md § States, audit S4)", () => {
  const label = "Marge prévue en décembre";

  it("shows the margin as a figure from zero up", () => {
    expect(marginStrip(58235, label)).toEqual({ label, amount: 58235 });
    expect(marginStrip(0, label)).toEqual({ label, amount: 0 });
  });

  it("says a margin below zero in words, never with a minus", () => {
    const strip = marginStrip(-31100, label);
    expect(strip).toEqual({
      label,
      sentence: "311\u00A0€ de plus que les revenus prévus",
    });
    expect(spokenResult({ ...strip, kind: "planned" })).toBe(
      "Marge prévue en décembre : 311 euros prévus de plus que les revenus prévus",
    );
  });
});
