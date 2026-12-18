import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

describe("globals.css", () => {
  it("imports Tailwind, then the Pocket tokens", () => {
    const tailwind = css.indexOf('@import "tailwindcss"');
    const tokens = css.indexOf('@import "@pocket/tokens/css"');
    expect(tailwind).toBeGreaterThanOrEqual(0);
    expect(tokens).toBeGreaterThan(tailwind);
  });

  it("has no raw hex color (colors come from @pocket/tokens only)", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("has no raw rgb/hsl/oklch color either", () => {
    expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch|oklab)\(/);
  });

  it("sets the page on surface (the tinted Papier page) with the token font", () => {
    expect(css).toMatch(/@apply bg-surface text-on-surface/);
    // next/font's family first, then the token's own stack (no copy of it here).
    expect(css).toContain(
      "font-family: var(--font-google-sans-flex), var(--font-sans);",
    );
    expect(css).not.toMatch(/"Roboto Flex"/);
  });

  it("takes the icon axes from the icon tokens (no hand-written grade or weight)", () => {
    expect(css).not.toMatch(/--icon-grade:\s*-?\d/);
    const icon = block("@utility icon {");
    expect(icon).toContain('"FILL" var(--icon-fill, var(--icon-fill-default))');
    expect(icon).toContain(
      '"wght" var(--icon-weight, var(--icon-weight-default))',
    );
    expect(icon).toContain('"GRAD" var(--icon-grade)');
  });

  it("reads the amount axes and the pencil modifier from the tokens", () => {
    expect(block("@utility num-ink {")).toContain(
      "var(--text-amount-body--font-variation-settings)",
    );
    expect(block("@utility num-pencil {")).toContain(
      "var(--pencil-amount-body-font-variation-settings)",
    );
    expect(css).not.toMatch(/"slnt" -10|"ROND" 60/);
  });

  it("writes no object type role by hand: text-object-* comes from the tokens (WS-06)", () => {
    expect(css).not.toMatch(/@utility text-object-/);
  });

  it("has no text wordmark style: the wordmark is the outlined SVG", () => {
    expect(css).not.toContain("@utility wordmark");
  });

  it("fades state layers on the effects-fast spring, not its cubic fallback", () => {
    const layer = block("@utility state-layer {");
    expect(layer).toContain("var(--easing-effects-fast)");
    expect(layer).not.toContain("fallback");
  });

  it("applies the ROND axis of every display and headline role", () => {
    for (const role of [
      "display-large",
      "display-medium",
      "display-small",
      "headline-large",
      "headline-medium",
      "headline-small",
    ]) {
      expect(css).toContain(
        `@utility text-${role} {\n  font-variation-settings: var(--text-${role}--font-variation-settings);`,
      );
    }
    expect(block("@utility text-headline-small-compact {")).toContain(
      "--text-headline-small-compact--font-variation-settings",
    );
  });

  it("draws the press base from the press depth and the base tokens", () => {
    const press = block("@utility press {");
    expect(press).toContain("var(--spacing-press-depth)");
    expect(press).toContain(":active");
    for (const base of ["primary", "secondary", "key"]) {
      expect(block(`@utility press-base-${base} {`)).toContain(
        `var(--color-press-base-${base})`,
      );
    }
  });

  it("only moves the press without reduced motion", () => {
    expect(block("@utility press-animate {")).toContain(
      "@media (prefers-reduced-motion: no-preference)",
    );
  });

  it("slides the switch thumb only without reduced motion; its colours always fade", () => {
    const thumb = block("@utility switch-thumb {");
    const [reduced, moving] = thumb.split(
      "@media (prefers-reduced-motion: no-preference)",
    );
    expect(reduced).toContain("background-color var(--duration-effects-fast)");
    expect(reduced).not.toMatch(/translate|width|height/);
    expect(moving).toContain("translate var(--duration-spatial-fast)");
  });

  it("has no press shape morph: buttons press down, the rest show a state layer (D29)", () => {
    expect(css).not.toContain("@utility morph");
    const src = new URL("../", import.meta.url);
    const morphing = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .filter((file) =>
        /["\s]morph["\s]/.test(readFileSync(new URL(file, src), "utf8")),
      );
    expect(morphing).toEqual([]);
  });

  it("draws the check and scales the radio dot only without reduced motion; both fade", () => {
    for (const [name, moves] of [
      ["check-mark", "stroke-dashoffset"],
      ["radio-dot", "scale"],
    ] as const) {
      const [reduced, moving] = block(`@utility ${name} {`).split(
        "@media (prefers-reduced-motion: no-preference)",
      );
      expect(reduced, name).toContain("opacity var(--duration-effects");
      expect(reduced, name).not.toContain(moves);
      expect(moving, name).toContain(moves);
    }
  });

  it("sets amounts in fields in the amount styles (03-typography § Amount styles)", () => {
    // Other amount fields: amount.title (22/28, 600).
    const field = block("@utility amount-field {");
    expect(field).toContain("font-size: var(--text-amount-title);");
    expect(field).toContain(
      "font-weight: var(--text-amount-title--font-weight);",
    );
    // A form's main amount: amount.display's weight at headlineSmall size.
    const main = block("@utility amount-field-main {");
    expect(main).toContain("font-size: var(--text-headline-small);");
    expect(main).toContain(
      "font-weight: var(--text-amount-display--font-weight);",
    );
  });

  it("builds the container motion classes the motion book names (06 § Containers, R31)", () => {
    for (const name of [
      ".pocket-dialog",
      ".pocket-snackbar",
      ".pocket-tooltip",
      ".pocket-arrive",
      ".pocket-menu",
      ".pocket-picker",
    ])
      expect(css, name).toMatch(new RegExp(`\\${name}\\b`));
  });

  it("fades containers under reduced motion and moves them only without it", () => {
    const [reduced, moving] = motionSplit();
    // reduced form: opacity only, with the Pocket curves
    for (const name of ["dialog", "snackbar", "tooltip", "menu"])
      expect(reduced, name).toMatch(
        new RegExp(`\\.pocket-${name}[^{]*\\{[^}]*opacity`),
      );
    expect(reduced).toMatch(/\.pocket-arrive \{\s*animation: pocket-fade-in /);
    expect(reduced).not.toMatch(
      /\.pocket-(dialog|snackbar|tooltip|menu|arrive)[^{]*\{[^}]*(scale|translate):\s*(?!none|1\b)/,
    );
    // movement: the choreography tokens
    expect(moving).toContain("var(--scale-dialog-enter)");
    expect(moving).toContain("var(--offset-snackbar)");
    expect(moving).toContain("var(--scale-tooltip-enter)");
    expect(moving).toContain("1 var(--scale-menu-enter)");
    expect(moving).toContain(
      "pocket-rise var(--duration-standard-spatial-default)",
    );
    expect(css).toMatch(
      /@keyframes pocket-rise \{\s*from \{\s*translate: 0 var\(--offset-arrive\);/,
    );
    expect(moving).toContain("var(--stagger-menu)");
    expect(moving).toContain("var(--stagger-list)");
    expect(moving).toContain("var(--stagger-cap)");
  });

  it("leaves containers on the exit curve", () => {
    for (const name of ["dialog", "snackbar", "menu"])
      expect(css, name).toMatch(
        new RegExp(
          `\\.pocket-${name}[^{]*\\{[^}]*var\\(--duration-exit\\) var\\(--easing-exit\\)`,
        ),
      );
  });

  it("lights an amount the person changed, and moves it only without reduced motion (06 § Other changes)", () => {
    const [reduced, moving] = motionSplit();
    expect(block(".m-amount-change {")).toMatch(
      /pocket-amount-lit var\(--duration-effects-slow\)[^;]*var\(--duration-effects-default\)\) backwards/,
    );
    expect(reduced).not.toMatch(/animation:[^;]*pocket-amount-move/);
    expect(moving).toMatch(
      /\.m-amount-change > \.m-crossfade \{[^}]*pocket-amount-move var\(--duration-standard-spatial-fast\)/,
    );
    expect(block("@keyframes pocket-amount-move {")).toContain(
      "var(--direction) * var(--offset-change)",
    );
  });

  it("grows the focus ring on spatial-fast, only without reduced motion (06 § Focus ring)", () => {
    const [, moving] = motionSplit();
    expect(moving).toMatch(
      /:focus-visible\s*\{[^}]*animation: focus-ring-grow var\(--duration-spatial-fast\)\s+var\(--easing-spatial-fast\)/,
    );
    expect(css).toMatch(
      /@keyframes focus-ring-grow \{\s*from \{\s*outline-width: 0;/,
    );
  });

  it("keeps the press base inside the control's box and rings the object with its base", () => {
    const press = block("@utility press {");
    expect(press).toContain("margin-block-end: var(--spacing-press-depth);");
    expect(press).toMatch(
      /&:focus-visible::after \{[^}]*inset: 0 0 calc\(-1 \* var\(--spacing-press-depth\)\) 0;[^}]*outline: 2px solid/,
    );
  });

  it("gives every control a 48px target on touch without growing its face", () => {
    const target = block("@utility touch-target {");
    expect(target).toContain("@media (pointer: coarse)");
    expect(target).toContain("var(--spacing-touch-target)");
    expect(block("@utility press {")).toContain("@media (pointer: coarse)");
  });

  it("draws the month list as a bottom sheet at compact, a listbox under its trigger from medium", () => {
    const picker = block(".pocket-picker {");
    // compact: bottom sheet (system-components § Bottom sheets)
    expect(picker).toContain(
      "background-color: var(--color-surface-container-low)",
    );
    expect(picker).toMatch(
      /border-radius: var\(--radius-extra-large\) var\(--radius-extra-large\) 0 0/,
    );
    expect(picker).toContain("max-height: 90vh");
    // medium and up: the menu surface, anchored, no scrim
    expect(picker).toContain("@variant medium");
    expect(picker).toContain(
      "background-color: var(--color-surface-container)",
    );
    expect(picker).toContain("border-radius: var(--radius-medium)");
    expect(picker).toContain("position-area: block-end span-inline-end");
    expect(picker).toMatch(/&::backdrop \{\s*background: transparent/);
    // never taller than the side it opens on, the one with more room
    expect(picker).toContain("calc(100% - 0.25rem)");
    expect(picker).toContain("position-try-order: most-block-size");
  });

  it("slides the sheet up and fades it, moving only without reduced motion", () => {
    const [reduced, moving] = motionSplit();
    expect(reduced).toMatch(/\.pocket-picker \{[^}]*opacity/);
    expect(css).toMatch(
      /\.pocket-picker \{[^}]*var\(--duration-exit\) var\(--easing-exit\)/,
    );
    expect(moving).toMatch(
      /\.pocket-picker\[open\][\s\S]*translate var\(--duration-standard-spatial-slow\)/,
    );
    expect(moving).toContain("translate: 0 100%");
  });

  // navigation.header.keep-the-page-colour (D47; system-components § The
  // quiet header, everywhere): the month header, the month strip and the
  // small bar, the only headers that stick.
  describe("the quiet header", () => {
    const bars = () => block(".app-bar-scrolled,\n.month-header {");

    it("never turns grey: no header rule sets a background colour", () => {
      for (const [, body] of css.matchAll(
        /\.(?:app-bar-scrolled|month-header)[^{]*\{([\s\S]*?)\n\}\n/g,
      ))
        expect(body).not.toMatch(/background-color|surface-container/);
    });

    it("fades from surface to clear over 18 just below it, once content is under it", () => {
      const bar = bars();
      expect(bar).toContain("top: 100%;");
      expect(bar).toContain("height: var(--spacing-header-fade);");
      expect(bar).toMatch(
        /linear-gradient\(\s*var\(--color-surface\),\s*transparent\s*\)/,
      );
      expect(bar).toContain("pointer-events: none;");
      expect(bar).toMatch(/&::after \{[^}]*opacity: 0;/);
      expect(bar).toMatch(/&\[data-scrolled\]::after \{\s*opacity: 1;/);
      expect(css).not.toContain("animation-timeline: scroll()");
    });

    it("eases the fade on effects-default, at once under reduced motion", () => {
      const [always, moving] = bars().split(
        "@media (prefers-reduced-motion: no-preference)",
      );
      expect(always).not.toContain("transition");
      expect(moving).toMatch(
        /transition: opacity var\(--duration-effects-default\)\s+var\(--easing-effects-default\)/,
      );
    });

    it("draws a 1px outline line instead in high contrast and forced colours", () => {
      expect(bars()).toMatch(
        /@media \(prefers-contrast: more\), \(forced-colors: active\) \{\s*&::after \{[^}]*height: 0;[^}]*border-block-start: var\(--spacing-hairline\) solid\s+var\(--color-outline\);[^}]*background-image: none;/,
      );
    });

    it("stays off from medium, where no header sticks", () => {
      expect(bars()).toMatch(
        /@media \(width >= 37\.5rem\) \{\s*&::after \{\s*content: none;/,
      );
    });
  });

  it("turns the highlighter into Mark / MarkText under forced colors (10-accessibility)", () => {
    const forced = block("@media (forced-colors: active) {");
    for (const selector of [
      ".bg-highlight",
      ".month-swipe::before",
      ".bg-nav-indicator",
    ])
      expect(forced, selector).toContain(selector);
    expect(forced).toContain("background-color: Mark;");
    expect(forced).toContain("color: MarkText;");
    expect(forced).toContain("forced-color-adjust: none;");
  });

  it("draws the current month's swipe with the highlighter, as a state (no draw-in)", () => {
    const swipe = block("@utility month-swipe {");
    expect(swipe).toContain("var(--color-highlight)");
    expect(swipe).toContain("top: 44%;");
    expect(swipe).toContain("bottom: 2%;");
    expect(swipe).toContain("skewX(-10deg) rotate(-1.2deg)");
    expect(swipe).not.toContain("animation");
  });

  it("gives the dock its level 1 and its hairline, surfaceContainerHigh in dark", () => {
    const dock = block(".pocket-dock {");
    expect(dock).toContain("var(--elevation-shadow-level1)");
    expect(dock).toContain("var(--color-outline) 22%");
    expect(dock).toContain("var(--color-surface-container-high)");
    expect(dock).toContain("var(--color-on-surface-variant) 10%");
  });

  it("caps the dock's label at 1.15 times its size", () => {
    expect(block(".pocket-dock-label {")).toContain(
      "min(var(--text-label-medium), calc(12px * 1.15))",
    );
  });
});

/** globals.css cut at its motion opt-ins: what runs everywhere, what only moves without reduced motion. */
function motionSplit(): [string, string] {
  const parts = css.split("@media (prefers-reduced-motion: no-preference)");
  const moving = parts
    .slice(1)
    .map((p) => {
      let depth = 0;
      for (let i = 0; i < p.length; i++) {
        if (p[i] === "{") depth++;
        if (p[i] === "}" && --depth === 0) return p.slice(0, i);
      }
      return p;
    })
    .join("\n");
  const reduced = parts
    .map((p, i) => (i === 0 ? p : p.slice(p.indexOf("}\n}") + 3)))
    .join("\n");
  return [reduced, moving];
}

/** The text of a top-level block, from its opening line to its closing brace. */
function block(opening: string): string {
  const start = css.indexOf(opening);
  expect(start, opening).toBeGreaterThanOrEqual(0);
  const end = css.indexOf("\n}\n", start);
  return css.slice(start, end);
}
