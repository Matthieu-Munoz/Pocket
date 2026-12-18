// RC15's guard on the web app, twin of packages/shared/src/format/
// words-guard.test.ts: a count word or a day number is written by plural()
// and dayOrdinal() from @pocket/shared, never by a hand-written
// `n === 1 ? "…"` or `day === 1 ? "1er"` rule. Every non-test source in
// apps/web/src.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = new URL("../", import.meta.url);

const SOURCES = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((file) => ({ file, text: readFileSync(new URL(file, src), "utf8") }));

/**
 * A comparison with 1 or 2, then a quoted word or a template: a whole
 * sentence picked by hand (`n === 1 ? \`…\` : \`…\``) is plural() too, its
 * verb and participle included (D14).
 */
const HAND_RULE = /(?:[!=]==\s*1|>\s*1|<\s*2|>=\s*2)\s*\)?\s*\?\s*["'`]/g;

/**
 * Comparisons that pick no word for a count. Never raise a count or add a
 * file for a count word or a day number.
 */
const KNOWN: Record<string, number> = {
  // The month's start day as a radio value ("1", "5" or "other").
  "ui/settings/start-day-dialog.tsx": 1,
  "app/setup/steps/start-day-step.tsx": 1,
  // A stepper's direction (+1 or −1): its label and its sign.
  "ui/plan/editor-parts.tsx": 2,
  // Says nothing for one field: no count word for one.
  "ui/system/form-errors.ts": 1,
};

describe("plural and dayOrdinal guard on the web app (RC15)", () => {
  it("scans the web sources", () => {
    expect(SOURCES.length).toBeGreaterThan(200);
  });

  it("catches the shapes it is meant to catch, templates too", () => {
    for (const bad of [
      'd === 1 ? "1er" : d',
      'n === 1 ? "compte" : "comptes"',
      "n !== 1 ? 's' : ''",
      "n === 1\n    ? `Supprimer cette modification` : `Supprimer ces modifications`",
      'lines > 1 ? `et ses lignes` : "et sa ligne"',
    ]) {
      expect([...bad.matchAll(HAND_RULE)].length, bad).toBe(1);
    }
    expect([...'plural(n, "compte")'.matchAll(HAND_RULE)]).toEqual([]);
    expect([..."n === 10 ? `a` : b".matchAll(HAND_RULE)]).toEqual([]);
  });

  it("finds no hand-written singular/plural or 1er rule", () => {
    const over = SOURCES.map(
      ({ file, text }) => [file, [...text.matchAll(HAND_RULE)].length] as const,
    )
      .filter(([file, n]) => n > (KNOWN[file] ?? 0))
      .map(([file, n]) => `${file}: ${n} (allowed ${KNOWN[file] ?? 0})`);
    expect(over).toEqual([]);
  });
});
