import { ApiError, OlderKeyError, RotationUnsureError } from "@pocket/shared";
import { expect, it } from "vitest";
import { keysErrorNote, ServerBehindError } from "./error-note";

it("a key that isn't taken or changed says why", () => {
  expect(keysErrorNote(new OlderKeyError())).toMatch(/^C’est une ancienne clé/);
  expect(keysErrorNote(new RotationUnsureError())).toMatch(
    /^Le changement de clé n’est pas terminé/,
  );
  expect(keysErrorNote(new ServerBehindError())).toMatch(
    /^Le serveur propose une ancienne clé/,
  );
});

it("the server's own words, else that it needs a connection", () => {
  expect(keysErrorNote(new ApiError(409, "conflict", "Complet."))).toBe(
    "Complet.",
  );
  expect(keysErrorNote(new ApiError(0, "network", "x"))).toBe(
    "Disponible en ligne",
  );
  expect(keysErrorNote(new Error("disk"))).toBe("Disponible en ligne");
});
