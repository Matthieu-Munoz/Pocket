// A step's spoken title (setup.md § Accessibility): _Étape 3 sur 4, Ton
// plan._; a question keeps its own mark, no _?._ (ledger MF-1).
import { describe, expect, it } from "vitest";
import { titleLabel } from "./copy";

describe("titleLabel", () => {
  it("ends a plain title with a period", () => {
    expect(titleLabel("Étape 3 sur 4", "Ton plan")).toBe(
      "Étape 3 sur 4, Ton plan.",
    );
  });

  it("leaves a question's mark alone", () => {
    expect(titleLabel("Étape 1 sur 4", "Quand commence ton mois ?")).toBe(
      "Étape 1 sur 4, Quand commence ton mois ?",
    );
  });
});
