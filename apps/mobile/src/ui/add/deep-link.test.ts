import { describe, expect, it } from "vitest";
import { addIntentPath, isAddLink } from "./deep-link";

describe("the quick-add deep link (R25: pocket://ajouter)", () => {
  it("recognises ajouter, with or without slashes and a query", () => {
    expect(isAddLink("pocket://ajouter")).toBe(true);
    expect(isAddLink("pocket:///ajouter?mode=expense")).toBe(true);
    expect(isAddLink("pocket://ajouter/")).toBe(true);
    expect(isAddLink("/ajouter")).toBe(true);
    expect(isAddLink("ajouter")).toBe(true);
  });

  it("nothing else, and no longer pocket://add", () => {
    expect(isAddLink("pocket://add")).toBe(false);
    expect(isAddLink("pocket://plan")).toBe(false);
    expect(isAddLink(null)).toBe(false);
  });

  it("rewrites it to the /add route, leaves other paths alone", () => {
    // Marked, so a warm start over Activity or Plan behaves like the cold one.
    expect(addIntentPath("pocket://ajouter")).toBe("/add?via=shortcut");
    expect(addIntentPath("/plan")).toBe("/plan");
  });
});
