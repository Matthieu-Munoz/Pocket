// A step's spoken title (setup.md § Accessibility): _Étape 5 sur 6, Ton
// plan._; a question keeps its own mark, no _?._ (ledger MF-1).
import { describe, expect, it } from "vitest";
import { SETUP_COPY, STEP_HELP, titleLabel, usedByLines } from "./copy";

describe("titleLabel", () => {
  it("ends a plain title with a period", () => {
    expect(titleLabel("Étape 5 sur 6", "Ton plan")).toBe(
      "Étape 5 sur 6, Ton plan.",
    );
  });

  it("leaves a question's mark alone", () => {
    expect(titleLabel("Étape 1 sur 6", "Quand commence ton mois ?")).toBe(
      "Étape 1 sur 6, Quand commence ton mois ?",
    );
  });
});

// Step 4: why a stored group can't be unchecked (audit S10).
describe("usedByLines", () => {
  it("counts the lines", () => {
    expect(usedByLines(2)).toBe("Utilisé par 2 lignes");
    expect(usedByLines(1)).toBe("Utilisé par 1 ligne");
  });
});

// Owner round 4: nothing before today is asked for, and the plan's margin is
// an ordinary month's (a first month's share would look wrong beside it).
describe("steps 2 and 5 (09-content § Setup)", () => {
  it("say that nothing from before is needed", () => {
    expect(STEP_HELP.accounts).toBe(
      "Le solde affiché par ta banque maintenant. Rien à noter de ce qui s’est passé avant.",
    );
    expect(STEP_HELP.lines).toBe(
      "Ce que tu prévois pour un mois complet\u00a0: paie, loyer, courses… Rien à noter de ce qui s’est passé avant aujourd’hui.",
    );
  });

  it("step 5's margin is a full month's", () => {
    expect(SETUP_COPY.margin).toBe("Marge prévue pour un mois complet");
  });
});
