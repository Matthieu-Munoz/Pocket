import { describe, expect, it } from "vitest";
import type { Cents, IsoDate } from "../domain/primitives";
import {
  approveTitle,
  dayMonthYear,
  deviceRevoked,
  kitCreated,
  migrationPassed,
  notInList,
  notThatWord,
  percentText,
  quarantineLine,
  rotationProgress,
  syncStatusMeta,
  wordLabel,
} from "./copy";

const nbsp = (s: string) => s.replace(/[  ]/g, " ");

describe("the keys' strings", () => {
  it("fills 09-content's patterns", () => {
    expect(wordLabel(3)).toBe("Mot n° 3");
    expect(notThatWord(7)).toBe("Ce n’est pas le mot n° 7.");
    expect(notInList("abeil")).toBe("« abeil » n’est pas dans la liste.");
    expect(approveTitle("Firefox sur Mac")).toBe(
      "Ajouter « Firefox sur Mac » à ton Pocket ?",
    );
    expect(deviceRevoked("Pixel 6", false)).toBe("Pixel 6 retiré");
    expect(deviceRevoked("Pixel 6", true)).toBe(
      "Pixel 6 retiré, nouvelle clé en place",
    );
    expect(rotationProgress(42)).toBe(
      "Nouvelle clé : rechiffrement de ton budget… 42 %",
    );
    expect(percentText(0.429)).toBe("42 %");
    expect(kitCreated(dayMonthYear("2026-12-11" as IsoDate))).toBe(
      "Créé le 11 décembre 2026",
    );
  });

  it("says the migration's check passed with the hero figure", () => {
    expect(nbsp(migrationPassed(78565 as Cents, "2027-01-04" as IsoDate))).toBe(
      "Tout est là : 785,65 € à dépenser jusqu’au 4 janvier, comme avant.",
    );
  });
});

describe("the sync status", () => {
  it("says the range line's states, with the counts", () => {
    expect(syncStatusMeta("idle", 0)).toBe("Chiffrée de bout en bout · à jour");
    expect(syncStatusMeta("syncing", 2)).toBe(
      "Chiffrée de bout en bout · envoi…",
    );
    expect(syncStatusMeta("sending", 2)).toBe(
      "Chiffrée de bout en bout · envoi…",
    );
    expect(syncStatusMeta("offline", 3)).toBe(
      "Chiffrée de bout en bout · hors ligne · 3 en attente",
    );
    expect(syncStatusMeta("offline", 0)).toBe(
      "Chiffrée de bout en bout · hors ligne",
    );
    expect(syncStatusMeta("failed", 3)).toBe(
      "Chiffrée de bout en bout · 3 non envoyées",
    );
    expect(syncStatusMeta("failed", 1)).toBe(
      "Chiffrée de bout en bout · 1 non envoyée",
    );
    expect(quarantineLine(3)).toBe(
      "3 éléments attendent une mise à jour de Pocket.",
    );
    expect(quarantineLine(1)).toBe(
      "1 élément attend une mise à jour de Pocket.",
    );
  });
});
