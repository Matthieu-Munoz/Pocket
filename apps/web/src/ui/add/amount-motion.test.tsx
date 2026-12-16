import { describe, expect, it } from "vitest";
import { amountEdit } from "./amount-motion";

describe("the amount painted over the editable input", () => {
  it("moves only the appended characters after French grouping", () => {
    expect(amountEdit("12", "1200")).toEqual({
      prefix: "1 2",
      glyphs: "00",
      leaving: false,
    });
    expect(amountEdit("4", "4,", "insertText")).toEqual({
      prefix: "4",
      glyphs: ",",
      leaving: false,
    });
  });
  it("takes the departing digit from the old grouping and clears together on hold", () => {
    expect(amountEdit("1234", "123", "deleteContentBackward")).toEqual({
      prefix: "1 23",
      glyphs: "4",
      leaving: true,
    });
    expect(amountEdit("12345", "")).toEqual({
      prefix: "",
      glyphs: "12 345",
      leaving: true,
    });
    expect(amountEdit("42,2", "")).toEqual({
      prefix: "",
      glyphs: "42,2",
      leaving: true,
    });
  });
  it("keeps pasted, unchanged and mid-string edits native", () => {
    expect(amountEdit("4", "42", "insertFromPaste")).toBeNull();
    expect(amountEdit("4", "4")).toBeNull();
    expect(amountEdit("42", "432", "insertText")).toBeNull();
    expect(amountEdit("42", "4", "deleteByCut")).toBeNull();
  });
});
