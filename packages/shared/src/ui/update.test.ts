// The in-app update's wording (Phase 6, lane apk-update): 09-content § App
// update (Android), in French typography.
import { describe, expect, it } from "vitest";
import {
  appVersionLabel,
  downloadPercent,
  downloadProgressLabel,
  UPDATE_COPY,
} from "./update";

/** U+202F, before `%`. */
const NN = "\u202F";

describe("UPDATE_COPY", () => {
  it("has 09-content's strings, with the typographic apostrophe", () => {
    expect(UPDATE_COPY).toEqual({
      dialogTitle: "Nouvelle version de Pocket",
      dialogBody:
        "Elle s’installe par-dessus l’actuelle. Tes données sont conservées.",
      install: "Installer",
      later: "Plus tard",
      upToDate: "À jour",
      available: "Nouvelle version disponible",
      check: "Rechercher une mise à jour",
      upToDateSnackbar: "Pocket est à jour.",
      downloadFailed: "Le téléchargement n’a pas abouti.",
      checkFailed:
        "Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé.",
      retry: "Réessayer",
      permissionNeeded:
        "Autorise Pocket à installer des applis pour finir la mise à jour.",
      openSettings: "Ouvrir les réglages",
      installerFailed:
        "L’installation n’a pas pu s’ouvrir. Rien n’a été installé.",
      onlineOnly: "Disponible en ligne",
    });
  });
});

describe("appVersionLabel", () => {
  it("reads Pocket [version] ([build])", () => {
    expect(appVersionLabel("0.1.0", 1234)).toBe("Pocket 0.1.0 (1234)");
  });
});

describe("downloadProgressLabel", () => {
  it("writes the percent with a narrow no-break space", () => {
    expect(downloadProgressLabel(42)).toBe(`Téléchargement… 42${NN}%`);
    expect(downloadProgressLabel(0)).toBe(`Téléchargement… 0${NN}%`);
  });
});

describe("downloadPercent", () => {
  it("is the whole percent written so far, never past 100", () => {
    expect(downloadPercent(0, 1000)).toBe(0);
    expect(downloadPercent(499, 1000)).toBe(49);
    expect(downloadPercent(1000, 1000)).toBe(100);
    expect(downloadPercent(1200, 1000)).toBe(100);
  });

  it("is 0 when the size is unknown", () => {
    expect(downloadPercent(500, -1)).toBe(0);
    expect(downloadPercent(500, 0)).toBe(0);
  });
});
