// The name of a transaction row (pocket-components § Transaction row). Owner
// round, Task S3; quick add, Task S2: a name titles its row, with or without
// a line (docs/superpowers/specs/2026-12-10-quick-add-design.md § Names
// everywhere).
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
  it("a line, a name and an emoji: the name titles the row, the line leads the second line", () => {
    expect(
      rowName({ lineId: "l" as Id, name: "Carrefour", emoji: "🛒" }, "Courses"),
    ).toEqual({
      primary: "Carrefour",
      emoji: "🛒",
      lead: "Courses",
      nameAsSecondary: null,
    });
  });

  it("a line and a name, no emoji: the name, then the line", () => {
    expect(rowName(tx(LINE, "Pharmacie"), "Santé")).toEqual({
      primary: "Pharmacie",
      emoji: null,
      lead: "Santé",
      nameAsSecondary: null,
    });
  });

  it("a line, no name: the line's name, nothing else", () => {
    expect(rowName(tx(LINE, null), "Courses")).toEqual({
      primary: "Courses",
      emoji: null,
      lead: null,
      nameAsSecondary: null,
    });
  });

  it("a line, no name, an emoji: the emoji belongs to a name, so it isn't shown", () => {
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

  it("no line, no name, an emoji: Hors plan with the emoji in the avatar, as today", () => {
    expect(rowName(tx(null, null, "🥖"), null)).toEqual({
      primary: "Hors plan",
      emoji: "🥖",
      lead: null,
      nameAsSecondary: null,
    });
  });

  it("no line, a name: the name, then Hors plan leads the second line", () => {
    expect(rowName(tx(null, "Boulangerie"), null)).toEqual({
      primary: "Boulangerie",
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
    expect(rowName(tx(LINE, "Parking", "🅿️"), "Transport").emoji).toBe("🅿️");
  });

  it("a line that is gone (no line name): the name, Hors plan leading the second line", () => {
    expect(rowName(tx(LINE, "Pharmacie", "💊"), null)).toEqual({
      primary: "Pharmacie",
      emoji: "💊",
      lead: "Hors plan",
      nameAsSecondary: null,
    });
  });

  it("a name of spaces is no name; a name is shown trimmed", () => {
    expect(rowName(tx(LINE, "   ", "💊"), "Santé")).toEqual({
      primary: "Santé",
      emoji: null,
      lead: null,
      nameAsSecondary: null,
    });
    expect(rowName(tx(null, "  "), null).primary).toBe("Hors plan");
    expect(rowName(tx(null, " Boulangerie "), null).primary).toBe(
      "Boulangerie",
    );
  });

  it("is exported from @pocket/shared", () => {
    expect(shared.rowName).toBe(rowName);
  });
});
