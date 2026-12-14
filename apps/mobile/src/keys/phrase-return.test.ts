// Where the words' screens go once the three words check out
// (recovery-phrase.md § Verify; backup.md § Saving: "the words first, then
// the save dialog").
import { describe, expect, it } from "vitest";
import {
  afterVerified,
  phraseAfter,
  phraseHref,
  verifyHref,
} from "./phrase-return";

function run(then: ReturnType<typeof phraseAfter>) {
  const done: string[] = [];
  afterVerified(then, {
    home: () => done.push("home"),
    back: (count) => done.push(`back ${count}`),
    save: () => done.push("save"),
  });
  return done;
}

describe("after the words are verified", () => {
  it("from Réglages or Home's banner: Home, as before", () => {
    expect(run(null)).toEqual(["home"]);
  });

  it("sent by Sauvegarder maintenant: back past the words and the check to where the save began, then the save dialog", () => {
    expect(run("backup")).toEqual(["back 2", "save"]);
  });
});

describe("the return travels with the words' screens", () => {
  it("only a known return is read; anything else is the plain flow", () => {
    expect(phraseAfter("backup")).toBe("backup");
    expect(phraseAfter(undefined)).toBeNull();
    expect(phraseAfter("elsewhere")).toBeNull();
    expect(phraseAfter(["backup", "backup"])).toBeNull();
  });

  it("the plain flow keeps its plain routes; the save's carries its return to the check", () => {
    expect(phraseHref(null)).toBe("/phrase");
    expect(verifyHref(null)).toBe("/phrase/verify");
    expect(phraseHref("backup")).toEqual({
      pathname: "/phrase",
      params: { after: "backup" },
    });
    expect(verifyHref("backup")).toEqual({
      pathname: "/phrase/verify",
      params: { after: "backup" },
    });
  });
});
