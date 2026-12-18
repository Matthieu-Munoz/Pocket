// web-objects' own sweep (findings ledger RC1, RC2, RC4, RC5, RC7, RC23,
// RC24 over ui/objects, ui/bars, its ui/pocket parts, the skeletons and the
// kit): roles and tokens, never a literal that bypasses them.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const src = new URL("../../", import.meta.url);
const DIRS = ["ui/objects/", "ui/bars/", "app/kit/"];
const FILES = [
  "ui/pocket/empty-state.tsx",
  "ui/pocket/line-bar.tsx",
  "ui/pocket/chart-marks.ts",
  "ui/home/home-skeleton.tsx",
  "ui/activity/activity-skeleton.tsx",
  "ui/subscriptions/subscriptions-skeleton.tsx",
  "app/(app)/plan/plan-skeleton.tsx",
  "app/(app)/accounts/accounts-skeleton.tsx",
];

const owned = [
  ...DIRS.flatMap((dir) =>
    readdirSync(new URL(dir, src), { recursive: true, encoding: "utf8" })
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => `${dir}${f}`),
  ),
  ...FILES,
].map((file) => ({
  file,
  text: readFileSync(new URL(file, src), "utf8"),
}));
const tsx = owned.filter(({ file }) => /\.tsx?$/.test(file));
const css = owned.filter(({ file }) => file.endsWith(".css"));

const hits = (files: typeof owned, pattern: RegExp) =>
  files.flatMap(({ file, text }) =>
    [...text.matchAll(pattern)].map((m) => `${file}: ${m[0]}`),
  );

describe("web-objects' files", () => {
  it("set text by role, never a rem size (RC4, WS-04a)", () => {
    expect(hits(tsx, /text-\[[.0-9]+rem\]/g)).toEqual([]);
    expect(hits(css, /font-size:\s*[.0-9]+(rem|px)/g)).toEqual([]);
  });

  it("break on the named widths, never a literal one (RC5, WS-07b)", () => {
    // The tokens' widths are written by name: narrow: (18.75rem) and
    // compact-small: (24.375rem), as viewport or container variants.
    expect(
      hits(tsx, /(?<![\w-])(min|max|@min|@max)-\[(18\.75|24\.375)rem\]/g),
    ).toEqual([]);
    expect(hits(css, /@media[^{]*(max|min)-width:\s*[\d.]+(px|rem)/g)).toEqual(
      [],
    );
    // Ratchet: the objects' own container widths, far from both tokens
    // (each measures a pocket or a card, not the window). No new one.
    const own = hits(
      tsx,
      /(?<![\w-])(min|max|@min|@max)-\[[\d.]+(px|rem)\]/g,
    ).map((hit) => hit.replace(/^([^:]+): (.*)$/, "$1 $2"));
    expect(new Set(own)).toEqual(
      new Set([
        "ui/objects/filled-pocket.tsx @min-[14.5rem]",
        "ui/objects/level-card.tsx @min-[17.5rem]",
        "ui/objects/pace-row.tsx @min-[15.5rem]",
        "ui/objects/pocket-account-row.tsx @min-[17.5rem]",
        "ui/objects/purchase-sheet.tsx @min-[17rem]",
        "ui/objects/purchase-sheet.tsx @max-[17rem]",
        "ui/objects/sheet-rows.tsx @min-[15rem]",
        "ui/objects/sheet-rows.tsx @max-[15rem]",
        "ui/objects/slip-stack.tsx @min-[17rem]",
        "ui/objects/spending-bar.tsx @min-[17.5rem]",
        "ui/objects/spending-bar.tsx @min-[15.5rem]",
        "ui/bars/dock.tsx @min-[12rem]",
        "ui/bars/dock.tsx @max-[12rem]",
        "ui/bars/dock.tsx @max-[16rem]",
      ]),
    );
  });

  it("use only the tokens' text, rounding and shadow classes (RC1)", () => {
    expect(
      hits(
        tsx,
        /(?<=["\s])(text-(xs|sm|base|lg|xl|[2-9]xl)|rounded(-(xs|sm|md|lg|xl|2xl|3xl))?|shadow(-(xs|sm|md|lg|xl|2xl))?)(?=["\s])/g,
      ),
    ).toEqual([]);
  });

  it("keep the page's focus ring (RC2)", () => {
    expect(
      tsx.filter(
        ({ text }) =>
          /outline-none/.test(text) && /focus-visible:outline-/.test(text),
      ),
    ).toEqual([]);
  });

  it("draw the 1.5dp stroke and the hatches from tokens (RC7)", () => {
    expect(hits(tsx, /\[1\.5px\]|\b1\.5px\b/g)).toEqual([]);
    expect(
      hits(
        tsx.filter(({ file }) => !file.endsWith("chart-marks.ts")),
        /repeating-linear-gradient/g,
      ),
    ).toEqual([]);
  });

  it("give a 24px link a 48dp target (RC23)", () => {
    expect(
      tsx
        .flatMap(({ file, text }) =>
          [...text.matchAll(/className="([^"]*\bmin-h-6\b[^"]*)"/g)].map(
            (m) => [file, m[1] ?? ""] as const,
          ),
        )
        .filter(([, cls]) => !cls.includes("touch-target"))
        .map(([file]) => file),
    ).toEqual([]);
  });

  it("let an amount wrap only when narrow, and only between words (RC24)", () => {
    expect(
      tsx.flatMap(({ file, text }) =>
        [...text.matchAll(/className="([^"]*)"/g)]
          .map((m) => m[1] ?? "")
          .filter((cls) => /\b(num-|text-amount-)/.test(cls))
          .filter((cls) =>
            /(^|\s)(wrap-anywhere|whitespace-normal)(\s|$)/.test(cls),
          )
          .map((cls) => `${file}: ${cls}`),
      ),
    ).toEqual([]);
  });
});

/** Compiles candidates as apps/web does (`tailwindcss`, then the tokens). */
async function build(candidates: string[]): Promise<string> {
  const require = createRequire(import.meta.url);
  const tokens = require.resolve("@pocket/tokens/css");
  const compiler = await compile(
    '@import "tailwindcss";\n@import "@pocket/tokens/css";\n',
    {
      base: dirname(tokens),
      async loadStylesheet(id) {
        const path =
          id === "@pocket/tokens/css"
            ? tokens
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

it("every text, ring, gap, rounding and shadow class there compiles to CSS (RC1)", async () => {
  const classes = new Set(
    tsx.flatMap(({ text }) =>
      [...text.matchAll(/"([^"]*)"/g)].flatMap((m) =>
        (m[1] ?? "").split(/\s+/),
      ),
    ),
  );
  const checked = [...classes].filter((c) =>
    /^(?:[\w@-]+:)*-?(text|ring|gap|py|px|rounded|shadow)-[\w./()[\]:-]+!?$/.test(
      c,
    ),
  );
  expect(checked.length).toBeGreaterThan(50);
  const base = (await build([])).length;
  const empty: string[] = [];
  for (const c of checked)
    if ((await build([c])).length === base) empty.push(c);
  expect(empty).toEqual([]);
});
