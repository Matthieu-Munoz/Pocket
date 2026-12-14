// What the backup rows and the close's offer say (backup.md § States).
import { describe, expect, it } from "vitest";
import { date } from "@/data/test-fixtures";
import { backupRowValue, closeBackupLine } from "./backup-model";

describe("Réglages' Sauvegarde chiffrée", () => {
  it("never saved: Jamais", () => {
    expect(backupRowValue(null)).toBe("Jamais");
  });

  it("saved: Dernière\u00a0: le 1er déc., the day as rows write it", () => {
    expect(backupRowValue(date("2026-12-01"))).toBe(
      "Dernière\u00a0: le 1er déc.",
    );
    expect(backupRowValue(date("2026-11-11"))).toBe(
      "Dernière\u00a0: le 11 nov.",
    );
  });
});

describe("the close's last step", () => {
  it("never saved: Aucune sauvegarde pour l’instant.", () => {
    expect(closeBackupLine(null, date("2026-12-11"))).toBe(
      "Aucune sauvegarde pour l’instant.",
    );
  });

  it("saved: how many days ago", () => {
    expect(closeBackupLine(date("2026-11-07"), date("2026-12-11"))).toBe(
      "Dernière sauvegarde\u00a0: il y a 34 jours.",
    );
    expect(closeBackupLine(date("2026-12-09"), date("2026-12-11"))).toBe(
      "Dernière sauvegarde\u00a0: il y a 2 jours.",
    );
    // Across a year, and a clock set back reads as today.
    expect(closeBackupLine(date("2025-12-11"), date("2026-12-11"))).toBe(
      "Dernière sauvegarde\u00a0: il y a 365 jours.",
    );
  });

  it("saved yesterday: hier, never il y a 1 jour", () => {
    expect(closeBackupLine(date("2026-12-10"), date("2026-12-11"))).toBe(
      "Dernière sauvegarde\u00a0: hier.",
    );
    // Across a month and a year.
    expect(closeBackupLine(date("2026-11-30"), date("2026-12-01"))).toBe(
      "Dernière sauvegarde\u00a0: hier.",
    );
    expect(closeBackupLine(date("2025-12-31"), date("2026-01-01"))).toBe(
      "Dernière sauvegarde\u00a0: hier.",
    );
  });

  it("saved today: aujourd’hui, never 0 jours", () => {
    expect(closeBackupLine(date("2026-12-11"), date("2026-12-11"))).toBe(
      "Dernière sauvegarde\u00a0: aujourd’hui.",
    );
    expect(closeBackupLine(date("2026-12-12"), date("2026-12-11"))).toBe(
      "Dernière sauvegarde\u00a0: aujourd’hui.",
    );
  });
});
