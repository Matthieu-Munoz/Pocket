// The kit reads every breakpoint, size and motion value from @pocket/tokens
// (11-platforms § One source of tokens): these scans keep raw values out of
// the files ds-web-kit owns.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compile } from "tailwindcss";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const src = new URL("../../", import.meta.url);
const OWNED = ["ui/system/", "ui/pocket/", "app/kit/"];

function sources(): { file: string; text: string }[] {
  return OWNED.flatMap((dir) =>
    readdirSync(new URL(dir, src), { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => ({
        file: `${dir}${f}`,
        text: readFileSync(new URL(`${dir}${f}`, src), "utf8"),
      })),
  );
}

const offenders = (pattern: RegExp) =>
  sources()
    .filter(({ text }) => pattern.test(text))
    .map(({ file }) => file);

describe("kit files use the token breakpoints and sizes", () => {
  it("write medium:, expanded:, large: instead of raw pixel breakpoints", () => {
    expect(offenders(/\b(min|max)-\[\d+px\]:/)).toEqual([]);
  });

  it("have no Tailwind default breakpoints (sm:, md:, lg:, xl:)", () => {
    expect(offenders(/["\s](sm|md|lg|xl|2xl):[a-z]/)).toEqual([]);
  });

  it("name fixed sizes by their token (h-navigation-bar, min-h-list-one-line, touch target, button)", () => {
    expect(
      offenders(/["\s](h-16|min-h-14|pointer-coarse:h-12|size-10)["\s]/),
    ).toEqual([]);
  });

  it("set no raw duration or delay (motion tokens only)", () => {
    expect(offenders(/["\s](duration|delay)-\d+["\s]/)).toEqual([]);
  });

  it("hard-code no pencil weight: it comes from the pencil amount variables", () => {
    expect(offenders(/font-\[\d+\]/)).toEqual([]);
  });

  it("draw the Add button's bar in pocket.heroSwipe, not the raw M3 role", () => {
    expect(offenders(/bg-tertiary-fixed/)).toEqual([]);
  });
});

describe("kit copy follows French spacing (03-typography § Punctuation, R1)", () => {
  /** Every string literal, template part and JSX text in the owned files. */
  const copy = (file: string, text: string): string[] => {
    const out: string[] = [];
    const visit = (node: ts.Node) => {
      if (
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
      )
        out.push(node.text);
      else if (ts.isJsxText(node)) out.push(node.text.replace(/\s+/g, " "));
      ts.forEachChild(node, visit);
    };
    visit(
      ts.createSourceFile(
        file,
        text,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      ),
    );
    return out;
  };
  const offending = (pattern: RegExp) =>
    sources()
      .filter(({ file, text }) => copy(file, text).some((s) => pattern.test(s)))
      .map(({ file }) => file);

  it("has no plain space before : ; ? ! in copy", () => {
    expect(offending(/ [:;?!](\s|$)/)).toEqual([]);
  });

  it("has no plain space inside « »", () => {
    expect(offending(/« | »/)).toEqual([]);
  });
});

describe("globals.css reads only variables that exist", () => {
  // A var() naming nothing makes its declaration invalid at computed-value
  // time: `box-shadow: var(--shadow-level1)` draws no shadow at all.
  const globals = readFileSync(new URL("app/globals.css", src), "utf8");
  const tokens = readFileSync(
    new URL("../../../packages/tokens/css/tokens.css", src),
    "utf8",
  );
  const declared = new Set(
    [...`${globals}\n${tokens}`.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
  );
  /** Set at runtime: next/font's variables, and inline styles in kit components. */
  const runtime = [
    "--font-google-sans-flex",
    "--font-material-symbols",
    "--i",
    "--icon-",
    // The hero's roll (ui/objects/figure-motion).
    "--from",
    "--to",
    "--roll-delay",
    "--swipe-start",
    "--swipe-end",
    // An amount changing in place (ui/system/cross-fade).
    "--change-delay",
    "--direction",
  ];

  it("declares every var() it reads in globals.css or tokens.css", () => {
    const unknown = [...globals.matchAll(/var\(\s*(--[\w-]+)/g)]
      .map((m) => m[1] ?? "")
      .filter((name) => !declared.has(name))
      .filter(
        (name) =>
          !runtime.some(
            (r) => name === r || (r.endsWith("-") && name.startsWith(r)),
          ),
      );
    expect([...new Set(unknown)]).toEqual([]);
  });

  it("sets the runtime variables somewhere in the app", () => {
    const app = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => readFileSync(new URL(f, src), "utf8"))
      .join("\n");
    for (const name of runtime) expect(app).toContain(`"${name}`);
  });
});

// ---------------------------------------------------------------------------
// App-wide scans (polish round, AUDIT/findings.md § Root causes). Each runs
// over every non-test source in apps/web/src. A "ratchet" carries the
// instances Wave B still has to remove, by file and count: a new instance
// fails at once, a removed one must be taken off the list.

type Source = { file: string; text: string };

function appSources(ext = /\.tsx?$/): Source[] {
  return readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => ext.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => ({ file: f, text: readFileSync(new URL(f, src), "utf8") }));
}

/** Every string literal and template part of a TS/TSX file (class strings live there). */
function strings({ file, text }: Source): string[] {
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    )
      out.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    ),
  );
  return out;
}

/**
 * The class strings that end up on one element: each `cx(…)` call and each
 * `className` attribute, all its string parts joined; and every literal alone.
 */
function classGroups({ file, text }: Source): string[] {
  const out: string[] = [];
  const parts = (node: ts.Node): string[] => {
    const found: string[] = [];
    const visit = (n: ts.Node) => {
      if (
        ts.isStringLiteral(n) ||
        ts.isNoSubstitutionTemplateLiteral(n) ||
        ts.isTemplateHead(n) ||
        ts.isTemplateMiddle(n) ||
        ts.isTemplateTail(n)
      )
        found.push(n.text);
      ts.forEachChild(n, visit);
    };
    visit(node);
    return found;
  };
  const visit = (node: ts.Node) => {
    if (
      (ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "cx") ||
      (ts.isJsxAttribute(node) && node.name.getText() === "className")
    ) {
      // MoneyText draws an amount: its classes are an amount's.
      const amount =
        ts.isJsxAttribute(node) &&
        (ts.isJsxOpeningElement(node.parent.parent) ||
          ts.isJsxSelfClosingElement(node.parent.parent)) &&
        node.parent.parent.tagName.getText() === "MoneyText";
      out.push(`${amount ? "num-money " : ""}${parts(node).join(" ")}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    ),
  );
  return [...out, ...strings({ file, text })];
}

/** file → number of matches of `pattern` (global) in what `pick` returns. */
function tally(
  sources: Source[],
  pick: (s: Source) => string[],
  pattern: RegExp,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sources) {
    const n = pick(s).reduce(
      (sum, str) => sum + (str.match(pattern)?.length ?? 0),
      0,
    );
    if (n > 0) out[s.file] = n;
  }
  return out;
}

const whole = (s: Source) => [s.text];

/** The base utility of a class token: its variants and `!` stripped. */
const baseOf = (token: string) =>
  token.replace(/^.*:(?![^[]*\])/, "").replace(/^!|!$/g, "");

describe("RC1: no Tailwind class in the reset namespaces that yields no CSS", () => {
  // tokens.css resets --text-*, --radius-*, --shadow-*: `text-sm`,
  // `rounded-xs`, `shadow-lg` compile to nothing and the element silently
  // falls back to the inherited size, a square corner, no elevation.
  it("compiles every text-*, rounded-*, shadow-* class in apps/web/src", async () => {
    const globals = fileURLToPath(new URL("app/globals.css", src));
    const compiler = await compile(readFileSync(globals, "utf8"), {
      base: dirname(globals),
      async loadStylesheet(id, base) {
        const path = id.startsWith(".")
          ? fileURLToPath(new URL(id, pathToFileURL(`${base}/`)))
          : require.resolve(
              id === "tailwindcss" ? "tailwindcss/index.css" : id,
            );
        return {
          path,
          base: dirname(path),
          content: readFileSync(path, "utf8"),
        };
      },
    });
    const found = new Map<string, Set<string>>();
    for (const s of appSources()) {
      for (const str of strings(s)) {
        for (const token of str.split(/\s+/)) {
          const base = baseOf(token);
          if (!/^-?(text|rounded|shadow)-[\w[\]./%#()-]+$/.test(base)) continue;
          if (!found.has(base)) found.set(base, new Set());
          found.get(base)?.add(s.file);
        }
      }
    }
    const css = compiler.build([...found.keys()]);
    const dead = [...found]
      .filter(([candidate]) => {
        const escaped = candidate
          .replace(/[^a-zA-Z0-9_-]/g, (m) => `\\${m}`)
          .replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
        return !new RegExp(`\\.${escaped}(?![\\w-])`).test(css);
      })
      .map(([candidate, files]) => `${candidate} in ${[...files].join(", ")}`);
    expect(dead).toEqual([]);
  });
});

describe("RC2: no class string cancels the focus ring it means to draw", () => {
  // Tailwind 4's `outline-none` sets outline-style: none, and
  // `focus-visible:outline-2` only sets the width: no ring (WCAG 2.4.7).
  // Rows rely on the global :focus-visible ring and `focus-inset`.
  it("never pairs outline-none with a focus-visible:outline-* ring", () => {
    const cancelled = (str: string) =>
      /(^|\s)outline-none(\s|$)/.test(str) &&
      /focus-visible:-?outline-(?!none\b|hidden\b)/.test(str);
    const offenders = appSources()
      .filter((s) => classGroups(s).some(cancelled))
      .map((s) => s.file);
    // web-objects removes its own (Wave A, WA1).
    expect(offenders).toEqual(["ui/objects/amount-entry.tsx"]);
  });
});

describe("RC19: flush text buttons use Button's flush prop", () => {
  // `-ms-3` against a 16px padding left every flush button 4px off the column.
  it("puts no hand-written -ms-3 / -me-3 on a Button", () => {
    const offenders: string[] = [];
    for (const s of appSources(/\.tsx$/)) {
      const visit = (node: ts.Node) => {
        if (
          (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
          node.tagName.getText() === "Button"
        ) {
          for (const attr of node.attributes.properties) {
            if (
              ts.isJsxAttribute(attr) &&
              attr.name.getText() === "className" &&
              /(^|[\s"'`])-m[se]-3(?=[\s"'`]|$)/.test(attr.getText())
            )
              offenders.push(s.file);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(
        ts.createSourceFile(
          s.file,
          s.text,
          ts.ScriptTarget.Latest,
          true,
          ts.ScriptKind.TSX,
        ),
      );
    }
    expect(offenders).toEqual([]);
  });
});

describe("RC24: amounts keep their nowrap at every width", () => {
  // `num-*` sets nowrap so a figure never splits; `wrap-anywhere` or a bare
  // `whitespace-normal` on the same element split it (and ignore the NBSP).
  // Wrapping is for 200 % zoom only: `max-narrow:whitespace-normal
  // max-narrow:break-words`.
  it("never forces an amount to wrap unconditionally", () => {
    const forced = (group: string) => {
      const tokens = group.split(/\s+/);
      return (
        tokens.some((t) => /^(num-|text-amount-|tabular$)/.test(t)) &&
        tokens.some((t) => /^!?(wrap-anywhere|whitespace-normal)!?$/.test(t))
      );
    };
    const offenders = appSources()
      .filter((s) => classGroups(s).some(forced))
      .map((s) => s.file)
      .sort();
    // web-objects removes its own (Wave A, RW13).
    expect(offenders).toEqual([
      // À venir's page container, not an amount: its wrap goes with WM1
      // (web-money, Wave B).
      "ui/ahead/layout.ts",
      "ui/objects/filled-pocket.tsx",
      "ui/objects/pace-row.tsx",
    ]);
  });
});

describe("WS-18: what is pinned or floats stacks on the named layers", () => {
  // 04-layout § Layers: --z-raised, --z-sticky, --z-dock, --z-snackbar,
  // --z-gate in globals.css. An element's own stack (relative z-10 inside a
  // row, an object's −2…4) stays local and keeps its numbers.
  it("gives no sticky or fixed element a numeric z-index in TSX", () => {
    const pinned = (group: string) => {
      const tokens = group.split(/\s+/).map(baseOf);
      return (
        tokens.some((t) => t === "sticky" || t === "fixed") &&
        tokens.some((t) => /^-?z-\d+$/.test(t))
      );
    };
    const offenders = appSources(/\.tsx$/)
      .filter((s) => classGroups(s).some(pinned))
      .map((s) => s.file)
      .sort();
    // web-objects moves its own to the layers (Wave A).
    expect(offenders).toEqual([
      "ui/bars/back-to-now.tsx",
      "ui/bars/dock.tsx",
      "ui/bars/month-header.tsx",
      "ui/objects/sheet-keypad.tsx",
    ]);
  });

  it("gives no sticky or fixed rule a numeric z-index in the CSS modules", () => {
    const offenders = appSources(/\.css$/)
      .filter((s) => !s.file.startsWith("ui/objects/"))
      .filter((s) =>
        s.text
          .split("}")
          .some(
            (block) =>
              /position:\s*(sticky|fixed)/.test(block) &&
              /z-index:\s*-?\d/.test(block),
          ),
      )
      .map((s) => s.file);
    expect(offenders).toEqual([]);
  });

  it("names the five layers once, from the lowest", () => {
    const globals = readFileSync(new URL("app/globals.css", src), "utf8");
    const order = ["raised", "sticky", "dock", "snackbar", "gate"].map((n) =>
      Number(globals.match(new RegExp(`--z-${n}:\\s*(\\d+)`))?.[1]),
    );
    expect(order.every((n) => Number.isFinite(n))).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("RC11: screens use a part's props, not its insides", () => {
  it("reaches into no part by child position or by its class", () => {
    const reach = /\[&>div|nth-child\(|\[&_\.plan-figure\]/;
    const offenders = appSources()
      .filter((s) => !s.file.startsWith("ui/system/"))
      .filter((s) => classGroups(s).some((g) => reach.test(g)))
      .map((s) => s.file)
      .sort();
    // TotalFigure's tone prop lands with web-objects; its adoption is WT20
    // (web-today) and WM's (web-money), Wave B.
    expect(offenders).toEqual([
      "ui/activity/activity-pocket.tsx",
      "ui/ahead/forecast.tsx",
    ]);
  });

  it("imports Plan's stylesheet only in Plan", () => {
    const offenders = appSources()
      .filter((s) =>
        /["']@\/ui\/plan\/plan\.css["']|["']\.\/plan\.css["']/.test(s.text),
      )
      .map((s) => s.file)
      .filter(
        (f) => !f.startsWith("ui/plan/") && !f.startsWith("app/(app)/plan/"),
      )
      .sort();
    // Wave B (WT20, RW12): with TotalFigure's own rules in objects.css.
    expect(offenders).toEqual([
      "ui/activity/activity-pocket.tsx",
      "ui/ahead/forecast.tsx",
    ]);
  });
});

describe("RC20: a failed write shows apiErrorMessage, never an error's own text", () => {
  // The store's errors are English (`local store: no leader tab…`); the
  // French sentence for any failure is lib/api.ts's apiErrorMessage.
  it("renders or snackbars no caught error's .message in a screen", () => {
    const offenders = appSources()
      .filter((s) => /^(ui|app|keys|sync-mode)\//.test(s.file))
      .filter((s) => !s.file.startsWith("app/api/"))
      .filter((s) =>
        /\b(e|err|error|cause|reason)\.message\b/.test(
          s.text.replace(/\/\/.*$/gm, ""),
        ),
      )
      .map((s) => s.file);
    expect(offenders).toEqual([]);
  });
});

describe("RC17: every ui module is used by the app, not only by its test", () => {
  it("has a non-test importer for each module under ui/", () => {
    const all = appSources(/\.(tsx?|css)$/);
    const key = (path: string) =>
      path.replace(/\.(tsx?|css)$/, "").replace(/\/index$/, "");
    const imported = new Set<string>();
    for (const { file, text } of all) {
      const dir = file.split("/").slice(0, -1).join("/");
      for (const m of text.matchAll(
        /(?:from\s+|import\s*\(?\s*|@import\s+|@reference\s+)["']([^"']+)["']/g,
      )) {
        const spec = m[1] ?? "";
        if (spec.startsWith("@/")) imported.add(key(spec.slice(2)));
        else if (spec.startsWith(".")) {
          const parts = [...dir.split("/"), ...spec.split("/")];
          const out: string[] = [];
          for (const p of parts) {
            if (p === "" || p === ".") continue;
            if (p === "..") out.pop();
            else out.push(p);
          }
          imported.add(key(out.join("/")));
        }
      }
    }
    const unused = all
      .map((s) => s.file)
      .filter((f) => f.startsWith("ui/") && !/\.(testing|offline)\./.test(f))
      .filter((f) => !imported.has(key(f)))
      .sort();
    // Ratchet (Wave A): what Wave B deletes in its own folders.
    expect(unused).toEqual([
      // The accounts tests' fixture: a test helper, to become *.testing.ts.
      "ui/accounts/seed-data.ts",
      // web-today: the search highlight left by the Activité redesign.
      "ui/activity/highlight.ts",
      // web-money (WM5): the old Vue année.
      "ui/ahead/ahead-header.tsx",
      "ui/ahead/year-grid-view.ts",
      // web-plan: parts of the Plan before its redesign.
      "ui/plan/group-header.tsx",
      "ui/plan/plan-band.tsx",
      "ui/plan/plan-summary.tsx",
      // web-plan: Abonnements before its redesign.
      "ui/subscriptions/subscription-row.tsx",
      "ui/subscriptions/subscriptions-local.ts",
    ]);
  });
});

describe("RC4: text sizes come from the type roles (03-typography)", () => {
  it("writes no text-[…rem] size in TSX", () => {
    const found = tally(appSources(/\.tsx$/), strings, /text-\[[.0-9]+rem\]/g);
    // web-objects moves its own to the object roles (Wave A, WS-04a).
    for (const file of Object.keys(found))
      expect(file, file).toMatch(/^ui\/objects\//);
  });

  it("writes no raw font-size in the ui stylesheets", () => {
    const found = tally(
      appSources(/\.css$/).filter((s) => s.file.startsWith("ui/")),
      whole,
      /font-size:\s*[0-9.]+(rem|px)/g,
    );
    const { "ui/objects/objects.css": _objects, ...rest } = found;
    // No role at these sizes yet (contract request: an amount step 20/24
    // and the editor's 46px amount at large); the select's 20px chevron.
    expect(rest).toEqual({
      "ui/accounts/comptes-detail.module.css": 2,
      "ui/plan/editor.module.css": 2,
    });
  });
});

describe("RC5: widths are the token breakpoints (narrow, compact-small, medium…)", () => {
  // Ratchet: near values that need a 320/360/390 check before they move
  // (Wave B, each in its screen's lane), and web-objects' own (Wave A).
  it("writes no literal min-/max-[…] width variant beyond these", () => {
    expect(
      tally(appSources(), whole, /(?:min|max|@min|@max)-\[[\d.]+(?:px|rem)\]/g),
    ).toEqual({
      "ui/activity/activity-pocket.tsx": 2,
      "ui/activity/editor.tsx": 4,
      "ui/activity/transaction-row.tsx": 2,
      "ui/add/what-list.tsx": 1,
      "ui/bars/dock.tsx": 6,
      "ui/bars/month-header.tsx": 14,
      "ui/bars/title-header.tsx": 4,
      "ui/home/cover-sheet.tsx": 2,
      "ui/objects/filled-pocket.tsx": 1,
      "ui/objects/level-card.tsx": 2,
      "ui/objects/pace-row.tsx": 1,
      "ui/objects/pocket-account-row.tsx": 4,
      "ui/objects/purchase-sheet.tsx": 3,
      "ui/objects/sheet-rows.tsx": 3,
      "ui/objects/slip-stack.tsx": 3,
      "ui/objects/spending-bar.tsx": 3,
      "ui/pocket/home-line-row.tsx": 8,
      "ui/system/menu.tsx": 1,
    });
  });

  it("writes no literal width media query in the ui stylesheets (@variant instead)", () => {
    expect(
      tally(
        appSources(/\.css$/).filter((s) => s.file.startsWith("ui/")),
        whole,
        /@media[^{]*\b(?:max-width|min-width|width\s*[<>]=?)\s*:?\s*[\d.]+(?:px|rem)/g,
      ),
    ).toEqual({
      // Comptes' narrow balance at 349px: WM's check (Wave B).
      "ui/accounts/comptes-detail.module.css": 1,
    });
  });
});

describe("colours and the object stroke come from the tokens (RC6, RC7, WS-19b)", () => {
  it("writes no raw hex colour outside web-objects' folders", () => {
    const offenders = appSources(/\.(tsx?|css)$/)
      .filter((s) => !/^(ui\/objects|ui\/bars|app\/kit)\//.test(s.file))
      .filter((s) =>
        /#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(
          s.text.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ""),
        ),
      )
      .map((s) => s.file);
    expect(offenders).toEqual([]);
  });

  it("draws no 1.5px stroke by hand in a border, ring or outline", () => {
    const offenders = appSources(/\.(tsx?|css)$/)
      .filter((s) => !/^(ui\/objects|ui\/bars|app\/kit)\//.test(s.file))
      .filter((s) =>
        /(border|ring|outline)(-[a-z]+)?-\[1\.5px\]|border:\s*1\.5px|- 1\.5px\)/.test(
          s.text,
        ),
      )
      .map((s) => s.file);
    expect(offenders).toEqual([]);
  });
});
