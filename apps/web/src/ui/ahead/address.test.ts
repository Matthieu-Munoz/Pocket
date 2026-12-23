import { describe, expect, it } from "vitest";
import { fromAddress, withParam } from "./address";

const AT = "https://pocket.test/ahead?month=2027-03#pot-1";

describe("À venir's address", () => {
  it("adds, changes and drops one key, the others and the hash kept", () => {
    expect(withParam(AT, "read", "2027-05")).toBe(
      "https://pocket.test/ahead?month=2027-03&read=2027-05#pot-1",
    );
    expect(withParam(AT, "month", "2027-04")).toBe(
      "https://pocket.test/ahead?month=2027-04#pot-1",
    );
    expect(withParam(AT, "month", null)).toBe(
      "https://pocket.test/ahead#pot-1",
    );
  });
  it("has nothing to read on the server", () => {
    expect(fromAddress("read")).toBeNull();
  });
});
