import { describe, expect, it } from "vitest";
import {
  SYNC_MODE_COPY as C,
  dataHomeBody,
  deleteConfirmed,
  homeNotCaughtUp,
  homeStopped,
  keepBody,
  restartConfirmed,
  stoppedTitle,
  unsentCard,
  unsentCardHere,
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
      "Tes données sont sur ton téléphone Pixel 8 (vu il y a 2 jours). La synchronisation y est désactivée\u00a0: cet appareil ne peut pas les voir.",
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

  it("step 1's phone that isn't caught up, and the server's refusal of it", () => {
    expect(C.notCaughtUpMeta).toBe(
      "Pas à jour\u00a0: ouvre Pocket sur ce téléphone.",
    );
    expect(homeNotCaughtUp("Pixel 8")).toBe(
      "Pixel 8 n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.",
    );
    expect(homeStopped("Pixel 6")).toBe(
      "Pixel 6 ne peut plus garder ton budget. Choisis un autre téléphone.",
    );
  });

  it("sync turned off from this phone: its changes may not have reached the home", () => {
    expect(unsentCardHere(3, "Pixel 8")).toBe(
      "3 modifications n’ont peut-être pas atteint Pixel 8.",
    );
    expect(unsentCardHere(1, "Pixel 8")).toBe(
      "1 modification n’a peut-être pas atteint Pixel 8.",
    );
  });

  it("a stopped phone once sync is back on", () => {
    expect(C.backOn).toBe("La synchronisation est de nouveau activée.");
    expect(C.addThisDevice).toBe("Ajouter cet appareil");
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
