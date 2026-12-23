// objects.css draws with the tokens only.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./objects.css", import.meta.url), "utf8");
const tokens = readFileSync(
  createRequire(import.meta.url).resolve("@pocket/tokens/css"),
  "utf8",
);

it("no raw color, no raw duration", () => {
  expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|oklch\(/i);
  expect(css).not.toMatch(/\b[1-9]\d*m?s\b/);
});

it("reserves the sign button's width inside the signed amount container", () => {
  const checkIn = readFileSync(
    new URL("../checkin/checkin-screen.tsx", import.meta.url),
    "utf8",
  );
  expect(checkIn).toContain(
    "[container-type:inline-size] [--entry-width:calc(100cqi-5rem)]",
  );
  expect(css).toContain("var(--entry-width, calc(100vw - 3rem))");
});

it("every var is a token or one the parts set", () => {
  const set = new Set([
    // On the element, by the part (look.ts and each component).
    ...["euros", "cents", "fill", "on-fill", "track", "box", "edge"],
    ...["chars", "level", "keyboard-inset", "digits"],
    "entry-width",
  ]);
  const declared = new Set(
    [...`${tokens}${css}`.matchAll(/--([\w-]+):/g)].map((m) => m[1]),
  );
  const read = [...css.matchAll(/var\(\s*--([\w-]+)/g)].map((m) => m[1] ?? "");
  expect(read.filter((v) => !declared.has(v) && !set.has(v))).toEqual([]);
});

it("animates only the projected level when motion is allowed", () => {
  // The fill's own rules are BarFill's, out of any layer (globals.css).
  const bars = readFileSync(
    new URL("../../app/globals.css", import.meta.url),
    "utf8",
  );
  expect(bars).toMatch(
    /no-preference\) \{\s*\.m-bar,(?:(?!\n\}\n)[\s\S])*\[data-pot-size="detail"\] > \.obj-pot-later \{\s*transition-duration: var\(--duration-pot-projection\)/,
  );
  expect(css).toContain("var(--spacing-pot-page)");
  expect(css).toContain("var(--spacing-pot-lid)");
});

it("draws the 1.5dp stroke from its token, never a literal (WS-19a, RC7)", () => {
  expect(css).not.toMatch(/\b1\.5px\b|\b3px\b/);
  expect(css).toContain("var(--spacing-stroke-object)");
});

it("draws every hatch from its named token (08-data-viz § Hatches, RC7)", () => {
  const gradients = [
    ...css.matchAll(/repeating-linear-gradient\(([^;]*?)\);/g),
  ].map((m) => m[1] ?? "");
  expect(gradients.length).toBeGreaterThan(0);
  for (const g of gradients)
    expect(g).toMatch(
      /var\(--hatch-([\w-]+)-angle\)[\s\S]*var\(--hatch-\1-line\)[\s\S]*var\(--hatch-\1-period\)/,
    );
});

it("the lock's one tray lives here; no screen draws its own (RC10, ratchet)", () => {
  expect(css).toContain(".obj-tray {");
  expect(css).toContain("var(--elevation-shadow-tray)");
  const editor = readFileSync(
    new URL("../plan/editor.module.css", import.meta.url),
    "utf8",
  );
  const handMade = [
    ...editor.matchAll(/\.tray (fieldset|\[aria-pressed)[^{]*\{/g),
  ].map((m) => m[0].trim());
  expect(handMade).toEqual([]);
});

it("puts the focus ring inside only for the ticket strip's objects, between medium and expanded (WT7)", () => {
  const rule = css.match(
    /@variant max-expanded \{\s*([^{]+)\{\s*outline-offset:/,
  );
  expect(rule?.[1]?.trim()).toBe(
    ".obj-ticket-strip :is(.obj-object, .obj-ticket):focus-visible",
  );
  expect(css).not.toContain(":has(> .obj-lift):focus-visible");
});

it("only Home's pots draw their level line, in the group's edge (FX-12)", () => {
  expect(css).toMatch(
    /\.obj-pot\[data-pot-size="home"\] > \.obj-pot-level\[data-some\]:not\(\[data-full\]\) \{\s*border-block-start: 2px solid var\(--edge\);/,
  );
  expect(css).not.toMatch(/\n {2}\.obj-pot-level \{[^}]*border/);
});

it("a pocket's total is tracked at its drawn size, not its paragraph's (FX-08)", () => {
  const total = css.slice(css.indexOf(".obj-total {"));
  const [paragraph = "", digits = ""] = total.split("> span[aria-hidden] {");
  expect(paragraph).not.toContain("letter-spacing:");
  expect(digits.slice(0, digits.indexOf("\n    }"))).toContain(
    "letter-spacing: var(--text-amount-pocket-figure--letter-spacing)",
  );
});
