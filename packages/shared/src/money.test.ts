import { describe, expect, it } from "vitest";
import { formatMoney, fromCents, toCents } from "./money";

describe("money", () => {
  it("converts to integer cents without float drift", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
  });

  it("round-trips cents", () => {
    expect(fromCents(toCents(42.5))).toBe(42.5);
  });

  it("formats in euros by default", () => {
    expect(formatMoney(123456)).toMatch(/1\s?234,56\s?€/);
  });
});
