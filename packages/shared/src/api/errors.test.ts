// API error messages that depend on what the request named.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { monthClosedMessage } from "./errors";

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
