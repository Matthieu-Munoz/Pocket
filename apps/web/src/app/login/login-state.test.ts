import { ApiError, rateLimitedMessage } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { loginFailure, validatePassword } from "./login-state";

const NOW = 1_800_000_000_000;

describe("validatePassword", () => {
  it("asks for the password when the field is empty", () => {
    expect(validatePassword("")).toBe("Indique ton mot de passe");
  });

  it("accepts any non-empty password, spaces included", () => {
    expect(validatePassword(" ")).toBeNull();
    expect(validatePassword("mot de passe")).toBeNull();
  });
});

describe("loginFailure", () => {
  it("puts a wrong password under the field and selects it", () => {
    const failure = loginFailure(
      new ApiError(401, "bad_password", "Mot de passe incorrect"),
      NOW,
    );
    expect(failure).toEqual({
      fieldError: "Mot de passe incorrect",
      selectField: true,
    });
  });

  it("puts the rate limit under the field and locks the button until Retry-After", () => {
    const failure = loginFailure(
      new ApiError(429, "rate_limited", rateLimitedMessage(240), 240),
      NOW,
    );
    expect(failure).toEqual({
      fieldError: "Trop d’essais. Réessaie dans 4 minutes.",
      lockedUntil: NOW + 240_000,
    });
  });

  it("locks for five minutes when the server gives no Retry-After", () => {
    const failure = loginFailure(
      new ApiError(429, "rate_limited", rateLimitedMessage(300)),
      NOW,
    );
    expect(failure).toMatchObject({ lockedUntil: NOW + 300_000 });
  });

  it("shows server down under the button, with Réessayer, for network and server errors", () => {
    const expected = {
      formError: "Le serveur ne répond pas. Réessaie dans un moment.",
      retry: true,
    };
    expect(
      loginFailure(
        new ApiError(
          0,
          "network",
          "Le serveur ne répond pas. Réessaie dans un moment.",
        ),
        NOW,
      ),
    ).toEqual(expected);
    expect(
      loginFailure(
        new ApiError(
          500,
          "server",
          "Le serveur ne répond pas. Réessaie dans un moment.",
        ),
        NOW,
      ),
    ).toEqual(expected);
    expect(loginFailure(new TypeError("Failed to fetch"), NOW)).toEqual(
      expected,
    );
  });
});
