import { ApiError } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { apiErrorMessage } from "./api";

describe("apiErrorMessage", () => {
  it("returns the French message of an API error", () => {
    expect(
      apiErrorMessage(
        new ApiError(409, "conflict", "Ce groupe a encore des lignes"),
      ),
    ).toBe("Ce groupe a encore des lignes");
  });

  it("says the server doesn't answer for anything else", () => {
    expect(apiErrorMessage(new TypeError("boom"))).toBe(
      "Le serveur ne répond pas. Réessaie dans un moment.",
    );
  });
});
