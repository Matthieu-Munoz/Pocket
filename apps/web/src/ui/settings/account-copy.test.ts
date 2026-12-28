import { NARROW_NBSP as N } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { ACCOUNT_COPY } from "./account-copy";
import {
  ACCOUNT_DIALOGS,
  DELETE_WORD,
  deleteConfirmed,
  signOutUnsentLine,
} from "./account-dialogs-copy";

describe("ACCOUNT_COPY (09-content § Account, § Confirmation dialogs)", () => {
  it("has the section, its actions and its dialogs, word for word", () => {
    expect({ ...ACCOUNT_COPY, ...ACCOUNT_DIALOGS }).toMatchObject({
      section: "Compte Google",
      signOut: "Se déconnecter",
      signOutEverywhere: "Se déconnecter partout",
      deleteAccount: "Supprimer mon compte",
      signOutTitle: `Se déconnecter${N}?`,
      signOutBody:
        "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils.",
      deleteTitle: `Supprimer ton compte${N}?`,
      deleteBody:
        "Ton compte et la copie chiffrée de ton budget seront supprimés dans 30 jours. Reconnecte-toi avant pour annuler.",
      deleteField: "Écris SUPPRIMER pour confirmer",
      deleteConfirm: "Supprimer",
      cancel: "Annuler",
    });
  });
});

describe("signOutUnsentLine", () => {
  it("is absent when everything is sent", () => {
    expect(signOutUnsentLine(0)).toBeNull();
  });

  it("counts the unsent changes", () => {
    expect(signOutUnsentLine(3)).toBe(
      "3 modifications ne sont pas encore envoyées. Attends d’être en ligne pour les envoyer, sinon elles seront effacées avec le reste.",
    );
    expect(signOutUnsentLine(1)).toBe(
      "1 modification n’est pas encore envoyée. Attends d’être en ligne pour l’envoyer, sinon elle sera effacée avec le reste.",
    );
  });
});

describe("deleteConfirmed: Supprimer is enabled once the word matches", () => {
  it("takes SUPPRIMER exactly, spaces around it aside", () => {
    expect(DELETE_WORD).toBe("SUPPRIMER");
    expect(deleteConfirmed("SUPPRIMER")).toBe(true);
    expect(deleteConfirmed(" SUPPRIMER ")).toBe(true);
    expect(deleteConfirmed("supprimer")).toBe(false);
    expect(deleteConfirmed("SUPPRIME")).toBe(false);
    expect(deleteConfirmed("")).toBe(false);
  });
});
