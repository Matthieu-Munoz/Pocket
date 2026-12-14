// What the restore screen says, and where (backup.md § States).
import { ApiError } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { BackupError } from "./backup-file";
import { pickedFileNote, restoreNote, restoringText } from "./restore-model";

describe("the restore's notes", () => {
  it("not a backup: under step 1", () => {
    expect(restoreNote(new BackupError("notBackup"))).toEqual({
      at: "file",
      text: "Ce fichier n’est pas une sauvegarde Pocket.",
    });
  });

  it("another account's Pocket: under step 1, as a file that isn't this Pocket's backup", () => {
    expect(restoreNote(new BackupError("otherPocket")).at).toBe("file");
  });

  it("words that don't open it: under the fields", () => {
    expect(restoreNote(new BackupError("wrongWords"))).toEqual({
      at: "words",
      text: "Ces mots n’ouvrent pas cette sauvegarde.",
    });
  });

  it("the phone can't register (offline): Disponible en ligne, on the page", () => {
    expect(restoreNote(new ApiError(0, "network", "offline"))).toEqual({
      at: "page",
      text: "Disponible en ligne",
    });
  });

  it("a picked file that isn't a Pocket file is said at once", () => {
    expect(pickedFileNote(new TextEncoder().encode('{"accounts":[]}'))).toBe(
      "Ce fichier n’est pas une sauvegarde Pocket.",
    );
  });

  it("Restauration… 42 %", () => {
    expect(restoringText(0.425)).toBe("Restauration… 42 %");
  });
});
