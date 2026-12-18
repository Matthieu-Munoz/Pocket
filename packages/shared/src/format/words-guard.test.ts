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
 * with a quoted word or a template after the `?`. Two whole sentences
 * (`n === 1 ? \`Une ligne…\` : \`…\``) are plural() too, the verb and the
 * participle included (D14): only the variants listed in KNOWN stay.
 */
const HAND_RULE = /(?:[!=]==\s*1|>\s*1|<\s*2|>=\s*2)\s*\)?\s*\?\s*["'`]/g;

/**
 * Sentence variants, not word rules (every word rule moved to plural() and
 * dayOrdinal() in the polish round). Never raise a count or add a file.
 */
const KNOWN: Record<string, number> = {
  // Whole-sentence variants the regex can't tell from a word rule:
  "keys/copy.ts": 1, // quarantineLine: n === 1 ? "1 élément ne peut pas…"
  "views/renewals.ts": 1, // n === 1 ? "demain" : …
  // Templates (D14), in the orchestrator's copy files; to move to plural():
  "ui/close.ts": 2, // dueBodyText's sentence; `${n} lignes` against a name
  "ui/comptes/sheets.ts": 1, // a pot's account, only when two share a name
  "ui/subscriptions.ts": 1, // stopAll: Arrêter Netflix / Arrêter ces 3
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
    // A whole sentence in templates is caught too (D14).
    expect([
      ..."n === 1 ? `Une ligne.` : `Des lignes.`".matchAll(HAND_RULE),
    ]).toHaveLength(1);
  });
});
