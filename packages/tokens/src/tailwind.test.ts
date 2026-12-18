import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const tokensPath = fileURLToPath(new URL("../css/tokens.css", import.meta.url));

/** Compiles `@import "tailwindcss"; @import "@pocket/tokens/css";` as apps/web does. */
async function build(candidates: string[]): Promise<string> {
  const compiler = await compile(
    '@import "tailwindcss";\n@import "@pocket/tokens/css";\n',
    {
      base: dirname(tokensPath),
      async loadStylesheet(id) {
        const path =
          id === "@pocket/tokens/css"
            ? tokensPath
            : require.resolve(
                id === "tailwindcss" ? "tailwindcss/index.css" : id,
              );
        return {
          path,
          base: dirname(path),
          content: readFileSync(path, "utf8"),
        };
      },
    },
  );
  return compiler.build(candidates);
}

/** The body of the first rule whose selector is exactly `selector`. */
function ruleBody(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`unclosed rule for ${selector}`);
}

describe("tokens.css compiled by Tailwind 4", () => {
  it("makes shadow-level1..4 follow the dark (half-opacity) shadows", async () => {
    const levels = [1, 2, 3, 4];
    const out = await build(levels.map((n) => `shadow-level${n}`));
    const dark = out.slice(out.indexOf("@media (prefers-color-scheme: dark)"));
    for (const n of levels) {
      const body = ruleBody(out, `.shadow-level${n}`);
      // the utility reads the custom property, never an inlined light value
      expect(body).not.toMatch(/rgb\(/);
      expect(body).toMatch(new RegExp(`var\\(--[\\w-]*shadow-level${n}\\b`));
      // and that property is redefined at half opacity in dark
      const name = body.match(/var\((--[\w-]*shadow-level\d)\b/)?.[1];
      expect(name).toBeDefined();
      expect(dark).toContain(`${name}: `);
    }
  });

  it("composes shadow-level2 with ring utilities", async () => {
    const body = ruleBody(await build(["shadow-level2"]), ".shadow-level2");
    expect(body).toContain("--tw-shadow: var(--elevation-shadow-level2);");
    expect(body).toMatch(
      /box-shadow: .*var\(--tw-ring-shadow\b.*var\(--tw-shadow\)/,
    );
  });

  it("generates no Tailwind default shadow utilities", async () => {
    const out = await build(["shadow-sm", "shadow-md", "shadow-lg"]);
    expect(out).not.toContain(".shadow-sm");
    expect(out).not.toContain(".shadow-md");
    expect(out).not.toContain(".shadow-lg");
  });
});

describe("breakpoints (04-layout § Window size classes)", () => {
  it("replaces Tailwind's sm/md/lg with the window size classes", async () => {
    const out = await build([
      "medium:flex",
      "expanded:flex",
      "large:flex",
      "extra-large:flex",
      "max-large:hidden",
      "md:flex",
      "lg:flex",
    ]);
    expect(out).toMatch(/@media \(width >= 37\.5rem\)/);
    expect(out).toMatch(/@media \(width >= 52\.5rem\)/);
    expect(out).toMatch(/@media \(width >= 75rem\)/);
    expect(out).toMatch(/@media \(width >= 100rem\)/);
    expect(out).toMatch(/@media \(width < 75rem\)/);
    expect(out).not.toContain(".md\\:flex");
    expect(out).not.toContain(".lg\\:flex");
    // In size order, so a wider class wins.
    const at = (w: string) => out.indexOf(`(width >= ${w})`);
    expect(at("37.5rem")).toBeLessThan(at("52.5rem"));
    expect(at("52.5rem")).toBeLessThan(at("75rem"));
  });
});

describe("the polish round's utilities (findings ledger RC4 to RC6)", () => {
  it("has narrow: and compact-small: for the viewport and for containers (RC5)", async () => {
    const out = await build([
      "max-narrow:hidden",
      "compact-small:flex",
      "@max-narrow:hidden",
      "@compact-small:flex",
    ]);
    expect(out).toMatch(/@media \(width < 18\.75rem\)/);
    expect(out).toMatch(/@media \(width >= 24\.375rem\)/);
    expect(out).toMatch(/@container \(width < 18\.75rem\)/);
    expect(out).toMatch(/@container \(width >= 24\.375rem\)/);
  });

  it("has a text utility per object type role (RC4)", async () => {
    const out = await build(["text-object-label", "text-object-section-title"]);
    const label = ruleBody(out, ".text-object-label");
    expect(label).toContain("font-size: var(--text-object-label)");
    expect(label).toContain("var(--text-object-label--line-height)");
    expect(label).toContain("var(--text-object-label--font-weight)");
  });

  it("makes shadow-tray follow the scheme (RC6)", async () => {
    const out = await build(["shadow-tray"]);
    const body = ruleBody(out, ".shadow-tray");
    expect(body).toContain("--tw-shadow: var(--elevation-shadow-tray);");
    const dark = out.slice(out.indexOf("@media (prefers-color-scheme: dark)"));
    expect(dark).toContain("--elevation-shadow-tray: ");
  });
});

describe("motion defaults (06-motion-haptics)", () => {
  it("a bare transition-* runs on Pocket's effects curve, not Tailwind's 150 ms ease", async () => {
    const out = await build(["transition-colors", "transition-transform"]);
    const theme = ruleBody(out, ":root, :host");
    expect(theme).toContain("--default-transition-duration: 165ms;");
    expect(theme).toMatch(/--default-transition-timing-function: linear\(/);
    expect(out).not.toContain("cubic-bezier(0.4, 0, 0.2, 1)");
    expect(out).not.toContain(".15s");
  });

  it("removes Tailwind's easings and animations, keeps Pocket's curves and the loader spin", async () => {
    const out = await build([
      "ease-in-out",
      "ease-out",
      "animate-ping",
      "animate-pulse",
      "animate-bounce",
      "ease-effects-fast",
      "ease-spatial-default",
      "animate-spin",
    ]);
    expect(out).not.toContain(".ease-in-out");
    expect(out).not.toContain(".animate-ping");
    expect(out).not.toContain(".animate-pulse");
    expect(out).not.toContain(".animate-bounce");
    expect(ruleBody(out, ".ease-effects-fast")).toMatch(
      /--tw-ease: var\(--ease-effects-fast\)/,
    );
    expect(ruleBody(out, ".ease-spatial-default")).toContain(
      "var(--ease-spatial-default)",
    );
    expect(ruleBody(out, ".animate-spin")).toContain("var(--animate-spin)");
    expect(out).toContain("--duration-loader-spin: 1000ms;");
    expect(out).toMatch(/--animate-spin: spin 1000ms linear infinite;/);
    expect(out).toMatch(/@keyframes spin/);
  });
});
