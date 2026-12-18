// Activité's words live in its copy module (audit AS-12a, RC14): no French
// string in a component, so the locks and 09-content can't drift from what
// the screen says. Comments and test files aside.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = decodeURIComponent(new URL("./", import.meta.url).pathname);
/** A capitalised word or a phrase in quotes, or JSX text with a word. */
const FRENCH = [
  /"[A-ZÉÀÈ][a-zéèêàâîôûç’]+[^"]*"/,
  /`[A-ZÉÀ][a-zé][^`]*`/,
  /"[^"]*\b(?:de|du|la|le|les|et|à|en|sur|il|pour|moins)\b [^"]*"/,
  />\s*[A-Za-zÀ-ÿ’]{3,}[^<{}]*</,
];
const comment = /^\s*(?:\/\/|\*|\/\*)/;

describe("Activité's copy", () => {
  it("has no French string outside copy.ts, in a component or a model", () => {
    const found: string[] = [];
    for (const file of readdirSync(DIR)) {
      // Components and their models (`.ts`, AS-12a): copy.ts holds the words.
      if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
      if (file === "copy.ts") continue;
      readFileSync(DIR + file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (comment.test(line) || /^\s*import |from "/.test(line)) return;
          // JSX text only in a component: `=> Promise<void>` is a type.
          const rules = file.endsWith(".tsx") ? FRENCH : FRENCH.slice(0, -1);
          if (rules.some((re) => re.test(line)))
            found.push(`${file}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(found).toEqual([]);
  });
});
