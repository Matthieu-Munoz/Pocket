// Home's first banner (home.md § Banners, priority 1; recovery-phrase.md §
// When): the 12 words, while sync is on, until they are checked.
import { describe, expect, it } from "vitest";
import { phraseBannerShows } from "./phrase-banner";

describe("the 12 words' banner on Home", () => {
  it("shows while the words kept here aren't checked, sync on", () => {
    expect(
      phraseBannerShows({ kept: { noted: false }, syncState: "idle" }),
    ).toBe(true);
    expect(
      phraseBannerShows({ kept: { noted: false }, syncState: "offline" }),
    ).toBe(true);
  });

  it("not once checked, not before they are read, not on a phone without them", () => {
    expect(
      phraseBannerShows({ kept: { noted: true }, syncState: "idle" }),
    ).toBe(false);
    expect(phraseBannerShows({ kept: undefined, syncState: "idle" })).toBe(
      false,
    );
    expect(phraseBannerShows({ kept: null, syncState: "idle" })).toBe(false);
  });

  it("not with sync off (this phone only: no words)", () => {
    expect(
      phraseBannerShows({ kept: { noted: false }, syncState: "local" }),
    ).toBe(false);
  });
});
