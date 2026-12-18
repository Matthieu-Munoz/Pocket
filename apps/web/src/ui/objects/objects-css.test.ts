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

it("every var is a token or one the parts set", () => {
  const set = new Set([
    // On the element, by the part (look.ts and each component).
    ...["euros", "cents", "fill", "on-fill", "track", "box", "edge"],
    ...["chars", "level", "keyboard-inset", "digits"],
  ]);
  const declared = new Set(
    [...`${tokens}${css}`.matchAll(/--([\w-]+):/g)].map((m) => m[1]),
  );
  const read = [...css.matchAll(/var\(\s*--([\w-]+)/g)].map((m) => m[1] ?? "");
  expect(read.filter((v) => !declared.has(v) && !set.has(v))).toEqual([]);
});

it("animates only the projected level when motion is allowed", () => {
  expect(css).toContain("var(--duration-pot-projection)");
  expect(css.indexOf("var(--duration-pot-projection)")).toBeGreaterThan(
    css.indexOf("@media (prefers-reduced-motion: no-preference)"),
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
  // Wave B (WP-07) adopts Tray and empties this allow-list.
  const allowed = [
    ".tray fieldset {",
    ".tray [aria-pressed] {",
    ".tray [aria-pressed]:last-child {",
    '.tray [aria-pressed="true"] {',
    ".tray fieldset {",
    ".tray fieldset button {",
  ];
  expect(handMade.filter((rule) => !allowed.includes(rule))).toEqual([]);
  expect(handMade.length).toBeLessThanOrEqual(allowed.length);
});
