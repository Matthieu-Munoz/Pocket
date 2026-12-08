import { ApiError } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { apiErrorOutcome } from "./api";

describe("apiErrorOutcome", () => {
  it("sends a 401 to login with the current page and the expired note", () => {
    expect(
      apiErrorOutcome(
        new ApiError(
          401,
          "unauthorized",
          "Ta session a expiré. Reconnecte-toi.",
        ),
        "/plan?month=2026-12",
      ),
    ).toEqual({
      redirect: "/login?next=%2Fplan%3Fmonth%3D2026-12&expired=1",
    });
  });

  it("returns the French message for other API errors", () => {
    expect(
      apiErrorOutcome(
        new ApiError(409, "conflict", "Ce groupe a encore des lignes"),
        "/plan",
      ),
    ).toEqual({ message: "Ce groupe a encore des lignes" });
  });

  it("says the server doesn't answer for anything else", () => {
    expect(apiErrorOutcome(new TypeError("boom"), "/plan")).toEqual({
      message: "Le serveur ne répond pas. Réessaie dans un moment.",
    });
  });
});
