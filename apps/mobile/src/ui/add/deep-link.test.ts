import { describe, expect, it } from "vitest";
import { addIntentPath, addWithPot, holdAdd, isAddLink } from "./deep-link";

describe("the shortcut over an Add being typed (AN-39)", () => {
  it("leaves it as it is, and opens a new one once it is gone", () => {
    let typed = true;
    const release = holdAdd(() => typed);
    // An empty address: expo-router goes nowhere.
    expect(addIntentPath("pocket://ajouter")).toBe("");
    // Nor for the pot it names: what was typed comes first.
    expect(
      addIntentPath(
        "pocket://ajouter?pot=01939a00-0000-7000-8000-000000000405",
      ),
    ).toBe("");
    typed = false;
    expect(addIntentPath("pocket://ajouter")).toBe("/add?via=shortcut");
    typed = true;
    release();
    expect(addIntentPath("pocket://ajouter")).toBe("/add?via=shortcut");
  });
});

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

  it("_Payer avec cette poche_: pocket://ajouter?pot=<id> opens Add with the pot, not as the shortcut", () => {
    const pot = "01939a00-0000-7000-8000-000000000201";
    expect(addIntentPath(`pocket://ajouter?pot=${pot}`)).toBe(
      `/add?pot=${pot}`,
    );
    expect(addIntentPath(`pocket:///ajouter?x=1&pot=${pot}`)).toBe(
      `/add?pot=${pot}`,
    );
    // Not an id: the plain shortcut.
    expect(addIntentPath("pocket://ajouter?pot=..%2Fsetup")).toBe(
      "/add?via=shortcut",
    );
    expect(addWithPot(pot)).toEqual({ pathname: "/add", params: { pot } });
  });
});
