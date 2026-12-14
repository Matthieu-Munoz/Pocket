import { readFileSync } from "node:fs";
import { google } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { G_PATHS } from "./google-mark";

const source = (name: string) =>
  readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

describe("Google's G (sign-in.md § Android layout)", () => {
  it("draws its four parts in the `google` token group's colours", () => {
    expect(G_PATHS.map((p) => p.fill)).toEqual([
      google.red,
      google.blue,
      google.yellow,
      google.green,
    ]);
  });

  it("has no raw colour left in the button or the mark", () => {
    for (const file of ["GoogleButton.tsx", "google-mark.ts"]) {
      expect(source(file)).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    }
  });
});
