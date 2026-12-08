import { describe, expect, it } from "vitest";
import { neighbourAfterRemoval, nextRowId } from "./list-nav";

const ids = ["a", "b", "c"];

describe("nextRowId (patterns § List-detail, Keyboard; R32)", () => {
  it("↓ and ↑ move one row, stopping at the ends", () => {
    expect(nextRowId(ids, "a", "ArrowDown")).toBe("b");
    expect(nextRowId(ids, "c", "ArrowDown")).toBe("c");
    expect(nextRowId(ids, "b", "ArrowUp")).toBe("a");
    expect(nextRowId(ids, "a", "ArrowUp")).toBe("a");
  });

  it("Home and End jump to the first and last rows", () => {
    expect(nextRowId(ids, "b", "Home")).toBe("a");
    expect(nextRowId(ids, "b", "End")).toBe("c");
  });

  it("other keys are not list keys", () => {
    expect(nextRowId(ids, "b", "Enter")).toBeNull();
    expect(nextRowId([], null, "ArrowDown")).toBeNull();
  });

  it("from no active row, ↓ starts at the first", () => {
    expect(nextRowId(ids, null, "ArrowDown")).toBe("a");
  });
});

describe("neighbourAfterRemoval (patterns § List-detail, Rules)", () => {
  it("selects the next row, or the previous at the end", () => {
    expect(neighbourAfterRemoval(ids, "a")).toBe("b");
    expect(neighbourAfterRemoval(ids, "c")).toBe("b");
    expect(neighbourAfterRemoval(["a"], "a")).toBeNull();
    expect(neighbourAfterRemoval(ids, "z")).toBeNull();
  });
});
