// The sign-in screen's note and the account section's wording (09-content §
// Sign-in, § Account: signing out and deleting, § Confirmation dialogs).
import { ApiError, type Id, type User } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  accountRows,
  sessionBannerFor,
  signInNote,
  signOutDialog,
} from "./account-model";

const NNBSP = " ";
const USER: User = {
  id: "00000000-0000-4000-8000-000000000001" as Id,
  name: "Matthieu",
  email: "owner@example.test",
  pictureUrl: null,
};

describe("The sign-in screen's note", () => {
  it("is empty by default", () => {
    expect(signInNote(null, { status: "signedOut" })).toBeNull();
  });

  it("says why the screen is back when the session expired", () => {
    expect(signInNote(null, { status: "expired", user: USER })).toBe(
      "Ta session a expiré. Reconnecte-toi pour envoyer tes modifications.",
    );
  });

  it("says a cancel, Google down, and the server's refusals", () => {
    const out = { status: "signedOut" } as const;
    expect(signInNote({ ok: false, reason: "cancelled" }, out)).toBe(
      "Connexion annulée.",
    );
    expect(signInNote({ ok: false, reason: "google" }, out)).toBe(
      "Google ne répond pas. Réessaie dans un instant.",
    );
    const server = (error: ApiError) =>
      signInNote({ ok: false, reason: "server", error }, out);
    expect(server(new ApiError(403, "not_allowed", "x"))).toBe(
      "Pocket n’accepte pas encore de nouveaux comptes.",
    );
    expect(server(new ApiError(403, "full", "x"))).toBe(
      "Pocket est complet pour le moment. Réessaie plus tard.",
    );
    expect(
      server(
        new ApiError(429, "rate_limited", "x", { retryAfterSeconds: 300 }),
      ),
    ).toBe("Trop d’essais. Réessaie dans 5 minutes.");
    expect(
      server(
        new ApiError(
          0,
          "network",
          "Le serveur ne répond pas. Réessaie dans un moment.",
        ),
      ),
    ).toBe("Le serveur ne répond pas. Réessaie dans un moment.");
  });

  it("refuses another Google account while this phone holds a budget", () => {
    expect(
      signInNote(
        { ok: false, reason: "otherAccount" },
        { status: "expired", user: USER },
      ),
    ).toMatch(/autre compte Google/);
  });

  it("clears once signed in", () => {
    expect(
      signInNote(
        { ok: true, user: USER, deletionCancelled: false },
        { status: "signedIn", user: USER },
      ),
    ).toBeNull();
  });
});

describe("Home's session banner", () => {
  it("shows when the session expired with sync on", () => {
    expect(
      sessionBannerFor({ status: "expired", user: USER }, { syncOn: true }),
    ).toEqual({
      icon: "login",
      headline: "Reconnecte-toi pour synchroniser",
      action: "Se reconnecter",
    });
  });

  it("doesn't show signed in, or with sync off (nothing to send)", () => {
    expect(
      sessionBannerFor({ status: "signedIn", user: USER }, { syncOn: true }),
    ).toBeNull();
    expect(
      sessionBannerFor({ status: "expired", user: USER }, { syncOn: false }),
    ).toBeNull();
  });
});

describe("_Se déconnecter_'s dialog", () => {
  it("with sync on and everything sent", () => {
    expect(
      signOutDialog({ kind: "cloud", unsent: 0, canExport: true }),
    ).toEqual({
      title: `Se déconnecter${NNBSP}?`,
      body: [
        "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils.",
      ],
      confirm: "Se déconnecter",
      confirmIsError: false,
      typed: false,
      backup: null,
      exportData: null,
    });
  });

  it("with unsent changes: listed, the plain export offered, SUPPRIMER typed", () => {
    const dialog = signOutDialog({ kind: "cloud", unsent: 3, canExport: true });
    expect(dialog.body[1]).toBe(
      "3 modifications ne sont pas encore envoyées. Reconnecte-toi en ligne d’abord, ou elles seront perdues.",
    );
    expect(dialog.confirmIsError).toBe(true);
    expect(dialog.typed).toBe(true);
    expect(dialog.exportData).toBe("Exporter mes données");
    expect(
      signOutDialog({ kind: "cloud", unsent: 1, canExport: false }),
    ).toMatchObject({
      body: [
        expect.any(String),
        "1 modification n’est pas encore envoyée. Reconnecte-toi en ligne d’abord, ou elle sera perdue.",
      ],
      typed: true,
      exportData: null,
    });
  });

  it("on the data home with sync off: backup first, then SUPPRIMER", () => {
    expect(signOutDialog({ kind: "dataHome", canBackUp: true })).toEqual({
      title: `Se déconnecter et effacer ton budget${NNBSP}?`,
      body: [
        "Ce téléphone en est la seule copie. Enregistre d’abord une sauvegarde chiffrée.",
      ],
      confirm: "Se déconnecter",
      confirmIsError: true,
      typed: true,
      backup: "Enregistrer une sauvegarde",
      exportData: null,
    });
    expect(
      signOutDialog({ kind: "dataHome", canBackUp: false }).backup,
    ).toBeNull();
  });
});

describe("The account section's rows", () => {
  it("all act when signed in and online", () => {
    expect(
      accountRows({ status: "signedIn", user: USER }, { online: true }),
    ).toEqual({
      signOut: { disabled: false },
      everywhere: { disabled: false },
      remove: { disabled: false },
    });
  });

  it("signing out works offline and expired; the server's actions wait", () => {
    for (const [state, online] of [
      [{ status: "signedIn", user: USER }, false],
      [{ status: "expired", user: USER }, true],
    ] as const) {
      expect(accountRows(state, { online })).toEqual({
        signOut: { disabled: false },
        everywhere: { disabled: true },
        remove: { disabled: true },
      });
    }
  });
});
