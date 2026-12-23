// A `Text` can't be hidden with `color: "transparent"`: React Native's Android
// text reads the colour 0 as none given and draws black, so Add's figure was
// seen twice at each key (seen on the emulator, 23 December). `unseenText`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { themeFor, unseenText } from "./theme-map";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);
/** Not a text's: the ripple's colour. */
const NOT_TEXT = ["ui/system/FocusRing.tsx"];
const CLEAR = /(?<![A-Za-z])color:\s*[^,;{}]*"transparent"/;

it("no text is coloured transparent", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
    (f) => /\.tsx?$/.test(f) && !f.includes(".test.") && !NOT_TEXT.includes(f),
  );
  expect(files.length).toBeGreaterThan(100);
  expect(
    files.filter((f) => CLEAR.test(readFileSync(join(SRC, f), "utf8"))),
  ).toEqual([]);
});

it.each(["light", "dark", "highContrastLight", "highContrastDark"] as const)(
  "unseen letters have a colour, with no opacity (%s)",
  (scheme) => {
    const colour = unseenText(themeFor(scheme));
    expect(colour).toMatch(/^#[0-9A-F]{6}00$/i);
    expect(Number.parseInt(colour.slice(1), 16)).toBeGreaterThan(0);
  },
);
