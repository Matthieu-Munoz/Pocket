import { describe, expect, it } from "vitest";
import {
  archiveGroupTitle,
  deleteLineBody,
  deleteLineTitle,
  notStartedText,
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
    // Archived already: nothing left to advise.
    expect(deleteLineBody(46, true)).toBe(
      "Ses 46 opérations passeront hors plan.",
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

  it("_2 lignes ne commencent qu’en mars_", () => {
    expect(notStartedText(2, "mars")).toBe("2 lignes ne commencent qu’en mars");
    expect(notStartedText(1, "mars")).toBe("1 ligne ne commence qu’en mars");
    expect(notStartedText(0, "mars")).toBe("0 ligne ne commence qu’en mars");
  });
});
