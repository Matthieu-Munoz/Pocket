// RC15's guard: a count word or a day number is written by plural() and
// dayOrdinal() (./words.ts), never by a hand-written `n === 1 ? "…"` or
// `n > 1 ? "s"` rule. The scan covers every shared source file.
import { describe, expect, it } from "vitest";

declare global {
  interface ImportMeta {
    /** Vite's glob import (the shared package has no Node types). */
    glob<T>(
      patterns: string[],
      options: { eager: true; query: "?raw"; import: "default" },
    ): Record<string, T>;
  }
}

const SOURCES = import.meta.glob<string>(
  ["../**/*.ts", "!../**/*.test.ts", "!../**/*.testkit.ts", "!./words.ts"],
  { eager: true, query: "?raw", import: "default" },
);

/**
 * `n === 1 ? "…"`, `n !== 1 ? "…"`, `n > 1 ? "…"`, `n < 2 ? "…"`, `n >= 2 ? "…"`
 * with a quoted word after the `?`. Two whole sentences in templates
 * (`n === 1 ? \`Une ligne…\` : \`…\``) are copy variants, not a word rule.
 */
const HAND_RULE = /(?:[!=]==\s*1|>\s*1|<\s*2|>=\s*2)\s*\)?\s*\?\s*["']/g;

/**
 * Ratchet: the sites that predate the helpers, in files this lane does not
 * own. A count may only go down: move a site to plural()/dayOrdinal() and
 * lower (or drop) its entry. Never raise one or add a file.
 */
const KNOWN: Record<string, number> = {
  "api/errors.ts": 1, // minute${minutes > 1 ? "s" : ""}
  "keys/copy.ts": 4, // two 1er, non envoyée(s), quarantineLine
  "keys/devices.ts": 1, // vu le ${d === 1 ? "1er" : d}
  "views/activity-pocket.ts": 1, // ${word}${n > 1 ? "s" : ""}
  "views/close.ts": 1, // ${day === 1 ? "1er" : day}
  "views/renewals.ts": 3, // 1er, count > 1 ? "s"
};

function handRules(): Map<string, number> {
  const out = new Map<string, number>();
  for (const [path, src] of Object.entries(SOURCES)) {
    const n = [...src.matchAll(HAND_RULE)].length;
    if (n > 0) out.set(path.replace(/^\.\.\//, ""), n);
  }
  return out;
}

describe("plural and dayOrdinal guard (RC15)", () => {
  it("scans the shared sources", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
    expect(Object.keys(SOURCES)).not.toContain("./words.ts");
  });

  it("finds no new hand-written singular/plural or 1er rule", () => {
    const over = [...handRules()]
      .filter(([file, n]) => n > (KNOWN[file] ?? 0))
      .map(([file, n]) => `${file}: ${n} (allowed ${KNOWN[file] ?? 0})`);
    expect(over).toEqual([]);
  });

  it("catches the shapes it is meant to catch", () => {
    for (const bad of [
      'd === 1 ? "1er" : d',
      'n === 1 ? "compte" : "comptes"',
      '"minute" + (minutes > 1 ? "s" : "")',
      "n !== 1 ? 's' : ''",
      '(count === 1) ? "jour" : "jours"',
    ]) {
      expect([...bad.matchAll(HAND_RULE)].length, bad).toBe(1);
    }
    expect([...'plural(n, "compte")'.matchAll(HAND_RULE)]).toEqual([]);
    expect([..."n === 10 ? a : b".matchAll(HAND_RULE)]).toEqual([]);
    expect([
      ..."n === 1 ? `Une ligne.` : `Des lignes.`".matchAll(HAND_RULE),
    ]).toEqual([]);
  });
});
