// Where the words' screen goes after _C’est noté_ (recovery-phrase.md §
// Interactions; backup.md § Saving: "the words first, then the save dialog").
import { describe, expect, it } from "vitest";
import { afterNoted, phraseAfter, phraseHref } from "./phrase-return";

function run(then: ReturnType<typeof phraseAfter>, noted = true) {
  const done: string[] = [];
  afterNoted(then, noted, {
    home: () => done.push("home"),
    back: (count) => done.push(`back ${count}`),
    save: () => done.push("save"),
  });
  return done;
}

describe("after the words are noted", () => {
  it("from the first run, Réglages or Home's banner: Home (Premiers pas when setup hasn't begun)", () => {
    expect(run(null)).toEqual(["home"]);
  });

  it("sent by Sauvegarder maintenant: back past the words to where the save began, then the save dialog", () => {
    expect(run("backup")).toEqual(["back 1", "save"]);
  });

  it("sent by turning sync off: back past the words, whose own button saves", () => {
    expect(run("back")).toEqual(["back 1"]);
    expect(run("back", false)).toEqual(["back 1"]);
  });

  it("not kept as noted: no save, which would only open the words again; Home all the same", () => {
    expect(run("backup", false)).toEqual(["back 1"]);
    expect(run(null, false)).toEqual(["home"]);
  });
});

describe("the return travels with the words' screen", () => {
  it("only a known return is read; anything else is the plain flow", () => {
    expect(phraseAfter("backup")).toBe("backup");
    expect(phraseAfter("back")).toBe("back");
    expect(phraseAfter(undefined)).toBeNull();
    expect(phraseAfter("elsewhere")).toBeNull();
    expect(phraseAfter(["backup", "backup"])).toBeNull();
  });

  it("the plain flow keeps its plain route; the save's carries its return", () => {
    expect(phraseHref(null)).toBe("/phrase");
    expect(phraseHref("backup")).toEqual({
      pathname: "/phrase",
      params: { after: "backup" },
    });
  });
});
