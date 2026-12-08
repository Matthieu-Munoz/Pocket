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
