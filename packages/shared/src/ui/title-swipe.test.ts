import { describe, expect, it } from "vitest";
import { splitTitleSwipe } from "./title-swipe";

describe("splitTitleSwipe", () => {
  it("swipes the first word of a title", () => {
    expect(splitTitleSwipe("Plan")).toEqual(["Plan", ""]);
    expect(splitTitleSwipe("Lignes archivées")).toEqual([
      "Lignes",
      " archivées",
    ]);
    expect(splitTitleSwipe("Les mois à venir")).toEqual([
      "Les",
      " mois à venir",
    ]);
  });

  it("takes the next word along when the first has fewer than 2 letters", () => {
    expect(splitTitleSwipe("À venir")).toEqual(["À venir", ""]);
    expect(splitTitleSwipe("À venir cette année")).toEqual([
      "À venir",
      " cette année",
    ]);
  });

  it("keeps a lone short word, and an empty title", () => {
    expect(splitTitleSwipe("À")).toEqual(["À", ""]);
    expect(splitTitleSwipe("")).toEqual(["", ""]);
  });
});
