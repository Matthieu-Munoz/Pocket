// API error messages that depend on what the request named.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { ApiError, mayHaveLanded, monthClosedMessage } from "./errors";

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
