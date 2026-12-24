import { describe, expect, it } from "vitest";
import { runBudgetRemoved } from "@/data/signed-out";
import {
  addIntentPath,
  addWithPot,
  holdAdd,
  isAddLink,
  SHARED_TEXT_MAX,
  takeShared,
} from "./deep-link";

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

describe("the launcher's Revenu and Virement (LG-37)", () => {
  it("open Add on their type, as the shortcut", () => {
    expect(addIntentPath("pocket://ajouter?type=income")).toBe(
      "/add?type=income&via=shortcut",
    );
    expect(addIntentPath("pocket://ajouter?type=transfer")).toBe(
      "/add?type=transfer&via=shortcut",
    );
    // No other word reaches the route.
    expect(addIntentPath("pocket://ajouter?type=..%2Fsetup")).toBe(
      "/add?via=shortcut",
    );
  });

  it("never over an Add being typed", () => {
    const release = holdAdd(() => true);
    expect(addIntentPath("pocket://ajouter?type=income")).toBe("");
    release();
  });
});

describe("a text shared to Pocket (SY-76)", () => {
  const link = (text: string) =>
    `pocket://ajouter?texte=${encodeURIComponent(text)}`;
  const opened = (path: string) =>
    /^\/add\?share=(\d+)&via=shortcut$/.exec(path)?.[1] ?? "";

  it("Add takes it once; the address holds nothing of it", () => {
    const path = addIntentPath(link("CB 12,90 € & café+thé"));
    const id = opened(path);
    expect(id).not.toBe("");
    expect(takeShared("0")).toBeNull();
    expect(takeShared(id)).toBe("CB 12,90 € & café+thé");
    expect(takeShared(id)).toBeNull();
  });

  it("the latest wins; over an Add being typed it is dropped", () => {
    const first = opened(addIntentPath(link("Un")));
    const second = opened(addIntentPath(link("Deux")));
    expect(takeShared(first)).toBeNull();
    const release = holdAdd(() => true);
    expect(addIntentPath(link("Trois"))).toBe("");
    release();
    expect(takeShared(second)).toBe("Deux");
  });

  it("a long text is cut at what Add keeps, and none outlives the budget here", async () => {
    const long = opened(addIntentPath(link("a".repeat(5_000))));
    expect(takeShared(long)).toHaveLength(SHARED_TEXT_MAX);
    const waiting = opened(addIntentPath(link("Un")));
    await runBudgetRemoved();
    expect(takeShared(waiting)).toBeNull();
  });

  it("nothing readable: the plain shortcut", () => {
    expect(addIntentPath("pocket://ajouter?texte=")).toBe("/add?via=shortcut");
    expect(addIntentPath("pocket://ajouter?texte=%E0%A4%A")).toBe(
      "/add?via=shortcut",
    );
  });
});
