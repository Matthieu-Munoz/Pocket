import { ApiError } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { SIGN_IN_COPY, signInNote } from "./sign-in-copy";

describe("SIGN_IN_COPY (09-content § Sign-in)", () => {
  it("has the screen's lines, word for word", () => {
    expect(SIGN_IN_COPY).toMatchObject({
      tagline: "Ton budget personnel",
      google: "Continuer avec Google",
      privacy: "Confidentialité",
      cancelled: "Connexion annulée.",
      googleDown: "Google ne répond pas. Réessaie dans un instant.",
      closed: "Pocket n’accepte pas encore de nouveaux comptes.",
      full: "Pocket est complet pour le moment. Réessaie plus tard.",
      expired:
        "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
      deletionCancelled: "Ta demande de suppression est annulée.",
    });
  });
});

describe("signInNote: the one note slot above the button", () => {
  it("says sign-up is closed for an address off the allowlist", () => {
    expect(signInNote(new ApiError(403, "not_allowed", "x"))).toBe(
      "Pocket n’accepte pas encore de nouveaux comptes.",
    );
  });

  it("tells a suspended or deleted account so, not that sign-up is closed", () => {
    expect(signInNote(new ApiError(403, "account_closed", "x"))).toBe(
      "Ce compte est suspendu ou en cours de suppression.",
    );
  });

  it("says Pocket is full at the user cap", () => {
    expect(signInNote(new ApiError(403, "full", "x"))).toBe(
      "Pocket est complet pour le moment. Réessaie plus tard.",
    );
  });

  it("counts the minutes left after too many tries (429)", () => {
    expect(
      signInNote(
        new ApiError(429, "rate_limited", "x", { retryAfterSeconds: 600 }),
      ),
    ).toBe("Trop d’essais. Réessaie dans 10 minutes.");
    expect(
      signInNote(
        new ApiError(429, "rate_limited", "x", { retryAfterSeconds: 30 }),
      ),
    ).toBe("Trop d’essais. Réessaie dans 1 minute.");
    expect(signInNote(new ApiError(429, "rate_limited", "x"))).toBe(
      "Trop d’essais. Réessaie dans 15 minutes.",
    );
  });

  it("calls a refused Google token a cancelled sign-in", () => {
    expect(signInNote(new ApiError(401, "unauthorized", "x"))).toBe(
      "Connexion annulée.",
    );
  });

  it("says Google doesn't answer for anything else: no network, a server error, its script missing", () => {
    expect(signInNote(new ApiError(0, "network", "x"))).toBe(
      "Google ne répond pas. Réessaie dans un instant.",
    );
    expect(signInNote(new ApiError(500, "server", "x"))).toBe(
      "Google ne répond pas. Réessaie dans un instant.",
    );
    expect(signInNote(new Error("script"))).toBe(
      "Google ne répond pas. Réessaie dans un instant.",
    );
  });
});
