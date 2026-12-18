// API error messages that depend on what the request named.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import {
  ApiError,
  apiErrorBodySchema,
  ERROR_MESSAGES,
  ERROR_STATUS,
  errorCodeSchema,
  homeNotCaughtUpMessage,
  homeStoppedMessage,
  mayHaveLanded,
  monthClosedMessage,
  REQUEST_BODY_MAX_BYTES,
  rateLimitedMessage,
} from "./errors";

describe("local-first error codes (plan, Task K1)", () => {
  it("each new code has its status", () => {
    expect(ERROR_STATUS).toMatchObject({
      unauthorized: 401,
      migrated: 410,
      clock_skew: 409,
      sync_off: 409,
      epoch_stale: 409,
      too_large: 413,
      rate_limited: 429,
      full: 403,
      not_allowed: 403,
    });
    for (const code of Object.keys(ERROR_STATUS)) {
      expect(errorCodeSchema.safeParse(code).success, code).toBe(true);
    }
  });

  it("each code the server sends has a French message, but conflict (its own per case), rate_limited and the home's two (functions) and forbidden (developer-only)", () => {
    const own = [
      "conflict",
      "rate_limited",
      "forbidden",
      "home_not_caught_up",
      "home_stopped",
    ];
    for (const code of Object.keys(ERROR_STATUS)) {
      if (own.includes(code)) continue;
      expect(ERROR_MESSAGES, code).toHaveProperty(code);
    }
    expect(ERROR_MESSAGES.not_allowed).toBe(
      "Pocket n’accepte pas encore de nouveaux comptes.",
    );
    expect(ERROR_MESSAGES.unauthorized).toBe(
      "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
    );
  });

  it("the chosen home's refusals name it (409)", () => {
    expect(ERROR_STATUS.home_not_caught_up).toBe(409);
    expect(ERROR_STATUS.home_stopped).toBe(409);
    expect(homeNotCaughtUpMessage("Pixel 8")).toBe(
      "Pixel 8 n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.",
    );
    expect(homeStoppedMessage("Pixel 6")).toBe(
      "Pixel 6 ne peut plus garder ton budget. Choisis un autre téléphone.",
    );
  });

  it("rateLimitedMessage rounds up to whole minutes, at least 1", () => {
    expect(rateLimitedMessage(1)).toBe(
      "Trop d’essais. Réessaie dans 1 minute.",
    );
    expect(rateLimitedMessage(61)).toBe(
      "Trop d’essais. Réessaie dans 2 minutes.",
    );
  });

  it("the error body may carry the server's time (clock_skew)", () => {
    const body = {
      error: {
        code: "clock_skew",
        message: "La requête est invalide.",
        serverTime: "2026-12-12T10:00:00.000Z",
      },
    };
    expect(apiErrorBodySchema.parse(body)).toEqual(body);
    expect(
      apiErrorBodySchema.safeParse({
        error: { code: "clock_skew", message: "x", serverTime: "hier" },
      }).success,
    ).toBe(false);
  });

  it("the request body cap is 1 MB", () => {
    expect(REQUEST_BODY_MAX_BYTES).toBe(1_048_576);
  });

  it("ApiError carries Retry-After and the server's time when given", () => {
    const e = new ApiError(429, "rate_limited", "x", { retryAfterSeconds: 60 });
    expect(e.retryAfterSeconds).toBe(60);
    expect(e.serverTime).toBeUndefined();
  });
});

describe("monthClosedMessage", () => {
  it("names the month, capitalised, with U+00A0 before the colon (09-content)", () => {
    expect(monthClosedMessage("2026-11" as MonthKey)).toBe(
      "Novembre est clôturé : ses montants ne changeront pas.",
    );
    expect(monthClosedMessage("2027-08" as MonthKey)).toBe(
      "Août est clôturé : ses montants ne changeront pas.",
    );
  });
});

describe("mayHaveLanded (a non-idempotent write: retry only when it surely didn't land)", () => {
  it("no answer or a server error: the write may have landed", () => {
    expect(mayHaveLanded(new ApiError(0, "network", "x"))).toBe(true);
    expect(mayHaveLanded(new ApiError(500, "server", "x"))).toBe(true);
    expect(mayHaveLanded(new Error("fetch failed"))).toBe(true);
  });

  it("a refusal (4xx): nothing was written", () => {
    expect(mayHaveLanded(new ApiError(400, "invalid", "x"))).toBe(false);
    expect(mayHaveLanded(new ApiError(409, "conflict", "x"))).toBe(false);
    expect(mayHaveLanded(new ApiError(404, "not_found", "x"))).toBe(false);
  });
});
