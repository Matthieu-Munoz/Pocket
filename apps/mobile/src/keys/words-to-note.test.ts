// Home's first banner (home.md § Banners, priority 1; recovery-phrase.md §
// When): the 12 words, while sync is on, until they are noted.
import { describe, expect, it } from "vitest";
import { wordsToNote } from "./words-to-note";

describe("the 12 words' banner on Home", () => {
  it("shows while the words kept here aren't noted, sync on", () => {
    expect(wordsToNote({ kept: { noted: false }, syncState: "idle" })).toBe(
      true,
    );
    expect(wordsToNote({ kept: { noted: false }, syncState: "offline" })).toBe(
      true,
    );
  });

  it("not once noted, not before they are read, not on a phone without them", () => {
    expect(wordsToNote({ kept: { noted: true }, syncState: "idle" })).toBe(
      false,
    );
    expect(wordsToNote({ kept: undefined, syncState: "idle" })).toBe(false);
    expect(wordsToNote({ kept: null, syncState: "idle" })).toBe(false);
  });

  it("not with sync off (this phone only: no words)", () => {
    expect(wordsToNote({ kept: { noted: false }, syncState: "local" })).toBe(
      false,
    );
  });
});
