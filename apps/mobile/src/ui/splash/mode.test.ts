import { describe, expect, it } from "vitest";
import { splashMode } from "./mode";

const android = (initialUrl: string | null, reducedMotion = false) =>
  splashMode({ platform: "android", initialUrl, reducedMotion });

describe("splashMode", () => {
  it("animates a plain Android launch", () => {
    expect(android(null)).toBe("animate");
    expect(android("pocket://")).toBe("animate");
    expect(android("pocket://plan")).toBe("animate");
    expect(
      android(
        "exp+pocket://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081",
      ),
    ).toBe("animate");
  });

  it("skips on other platforms", () => {
    expect(
      splashMode({ platform: "ios", initialUrl: null, reducedMotion: false }),
    ).toBe("skip");
    expect(
      splashMode({ platform: "web", initialUrl: null, reducedMotion: false }),
    ).toBe("skip");
  });

  it("skips when the Add shortcut opened the app", () => {
    expect(android("pocket://ajouter")).toBe("skip");
    expect(android("pocket:///ajouter?mode=expense")).toBe("skip");
    expect(android("pocket://ajouter/", true)).toBe("skip");
  });

  it("animates for the old pocket://add link (R25: the link is pocket://ajouter)", () => {
    expect(android("pocket://add")).toBe("animate");
  });

  it("holds still with reduced motion", () => {
    expect(android(null, true)).toBe("still");
    expect(android("pocket://plan", true)).toBe("still");
  });
});
