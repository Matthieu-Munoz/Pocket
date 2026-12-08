import { ApiError } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { IDLE, loginFeedback } from "./login-form";

describe("loginFeedback", () => {
  it("starts with nothing to say and the normal label", () => {
    expect(IDLE).toEqual({
      fieldError: null,
      belowButton: null,
      buttonLabel: "Se connecter",
      lockedForSeconds: null,
    });
  });

  it("puts the empty-field message under the field", () => {
    const error = new ApiError(0, "invalid", "Indique ton mot de passe");
    expect(loginFeedback(error)).toEqual({
      ...IDLE,
      fieldError: "Indique ton mot de passe",
    });
  });

  it("puts a wrong password under the field", () => {
    const error = new ApiError(401, "bad_password", "Mot de passe incorrect");
    expect(loginFeedback(error)).toEqual({
      ...IDLE,
      fieldError: "Mot de passe incorrect",
    });
  });

  it("says when to retry after too many attempts and locks the button until then", () => {
    const error = new ApiError(429, "rate_limited", "x", 290);
    expect(loginFeedback(error)).toEqual({
      ...IDLE,
      fieldError: "Trop d’essais. Réessaie dans 5 minutes.",
      lockedForSeconds: 290,
    });
  });

  it("assumes five minutes when the server doesn't say", () => {
    const error = new ApiError(429, "rate_limited", "x");
    expect(loginFeedback(error).lockedForSeconds).toBe(300);
  });

  it.each([
    new ApiError(0, "network", "x"),
    new ApiError(500, "server", "x"),
    new ApiError(200, "bad_response", "x"),
    new Error("boom"),
  ])("shows a server that doesn't answer under the button (%s)", (error) => {
    expect(loginFeedback(error)).toEqual({
      ...IDLE,
      belowButton: "Le serveur ne répond pas. Réessaie dans un moment.",
      buttonLabel: "Réessayer",
    });
  });
});
