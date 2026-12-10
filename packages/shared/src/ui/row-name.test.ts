// Owner round, Task S3: the name of a transaction row (pocket-components §
// Transaction row; the plan's Decisions, Item 4, the row, and Settled point 1).
import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import * as shared from "../index";
import { rowName } from "./row-name";

const LINE = "01939a00-0000-7000-8000-000000000403" as Id;
const tx = (
  lineId: Id | null,
  name: string | null,
  emoji: string | null = null,
) => ({ lineId, name, emoji });

describe("rowName", () => {
  it("a line, no name: the line's name, nothing else", () => {
    expect(rowName(tx(LINE, null), "Courses")).toEqual({
      primary: "Courses",
      emoji: null,
      lead: null,
      nameAsSecondary: null,
    });
  });

  it("a line and a name: the line's name, the expense's name on the second line", () => {
    expect(rowName(tx(LINE, "Pharmacie"), "Santé")).toEqual({
      primary: "Santé",
      emoji: null,
      lead: null,
      nameAsSecondary: "Pharmacie",
    });
  });

  it("a line, a name and an emoji: the emoji isn't shown while it has a line", () => {
    expect(rowName(tx(LINE, "Pharmacie", "💊"), "Santé")).toEqual({
      primary: "Santé",
      emoji: null,
      lead: null,
      nameAsSecondary: "Pharmacie",
    });
    expect(rowName(tx(LINE, null, "💊"), "Santé")).toEqual({
      primary: "Santé",
      emoji: null,
      lead: null,
      nameAsSecondary: null,
    });
  });

  it("no line, no name: Hors plan, as today", () => {
    expect(rowName(tx(null, null), null)).toEqual({
      primary: "Hors plan",
      emoji: null,
      lead: null,
      nameAsSecondary: null,
    });
  });

  it("no line, no name, an emoji: Hors plan with the emoji in the avatar", () => {
    expect(rowName(tx(null, null, "🥖"), null)).toEqual({
      primary: "Hors plan",
      emoji: "🥖",
      lead: null,
      nameAsSecondary: null,
    });
  });

  it("no line, a name: the name, then Hors plan leads the second line", () => {
    expect(rowName(tx(null, "Pharmacie"), null)).toEqual({
      primary: "Pharmacie",
      emoji: null,
      lead: "Hors plan",
      nameAsSecondary: null,
    });
  });

  it("no line, a name and an emoji (variation selector kept)", () => {
    expect(rowName(tx(null, "Pharmacie", "💊"), null)).toEqual({
      primary: "Pharmacie",
      emoji: "💊",
      lead: "Hors plan",
      nameAsSecondary: null,
    });
    expect(rowName(tx(null, "Courses du marché", "🛍️"), null).emoji).toBe("🛍️");
  });

  it("is exported from @pocket/shared", () => {
    expect(shared.rowName).toBe(rowName);
  });

  it("a line that is gone (no line name): hors plan again under its own name and emoji", () => {
    expect(rowName(tx(LINE, "Pharmacie", "💊"), null)).toEqual({
      primary: "Pharmacie",
      emoji: "💊",
      lead: "Hors plan",
      nameAsSecondary: null,
    });
  });
});
