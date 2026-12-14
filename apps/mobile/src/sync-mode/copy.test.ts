import { describe, expect, it } from "vitest";
import {
  dataHomeBody,
  deleteConfirmed,
  keepBody,
  restartConfirmed,
  stoppedTitle,
  unsentCard,
  unsentDeleteTitle,
  uploadProgress,
} from "./copy";

describe("the sync mode's words on Android", () => {
  it("name the other phone", () => {
    expect(stoppedTitle("Pixel 8")).toBe(
      "Synchronisation désactivée sur Pixel 8",
    );
    expect(keepBody("Pixel 9")).toBe(
      "La synchronisation sera activée ici. Le budget commencé sur Pixel 9 sera supprimé.",
    );
    expect(dataHomeBody("Pixel 8", "vu il y a 2 jours")).toBe(
      "Ton Pocket est sur ton téléphone Pixel 8 (vu il y a 2 jours). La synchronisation est désactivée, donc cet appareil ne peut pas les voir.",
    );
  });

  it("count the unsent changes, the singular following its plural", () => {
    expect(unsentCard(3, "Pixel 8")).toBe(
      "3 modifications n’ont pas pu être envoyées : la synchronisation a été désactivée sur Pixel 8.",
    );
    expect(unsentCard(1, "Pixel 8")).toBe(
      "1 modification n’a pas pu être envoyée : la synchronisation a été désactivée sur Pixel 8.",
    );
    expect(unsentDeleteTitle(3)).toBe("Supprimer ces 3 modifications ?");
  });

  it("the upload's progress", () => {
    expect(uploadProgress(0.42)).toBe("Envoi chiffré de tes données… 42 %");
  });

  it("the typed words: SUPPRIMER exactly; RECOMMENCER with accents and case ignored", () => {
    expect(deleteConfirmed(" SUPPRIMER ")).toBe(true);
    expect(deleteConfirmed("supprimer")).toBe(false);
    expect(restartConfirmed("recommencer")).toBe(true);
    expect(restartConfirmed("Récommencer ")).toBe(true);
    expect(restartConfirmed("RECOMMENCE")).toBe(false);
  });
});
