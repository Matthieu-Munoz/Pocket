import { describe, expect, it } from "vitest";
import { sameValue } from "./same-value";

describe("sameValue", () => {
  it("compares plain data by what it holds", () => {
    const row = { a: 1, parts: [{ text: "Courses", icon: null }] };
    expect(sameValue(row, structuredClone(row))).toBe(true);
    expect(sameValue(row, { ...row, a: 2 })).toBe(false);
    expect(sameValue(row, { ...row, parts: [] })).toBe(false);
  });

  it("tells a missing key, null and an array apart", () => {
    expect(sameValue({ a: undefined }, { b: undefined })).toBe(false);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue([], {})).toBe(false);
  });
});
