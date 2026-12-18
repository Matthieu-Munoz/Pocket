// Counts in Activité's words (09-content § Numbers): 0 and 1 are singular.
import { describe, expect, it } from "vitest";
import { operationsCount } from "./copy";

describe("operationsCount", () => {
  it("is singular at 0 and 1, plural from 2", () => {
    expect(operationsCount(0)).toBe("0 opération");
    expect(operationsCount(1)).toBe("1 opération");
    expect(operationsCount(12)).toBe("12 opérations");
  });
});
