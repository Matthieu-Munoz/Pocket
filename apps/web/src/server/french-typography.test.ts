// French typography in every UI string (repass R1, 03-typography § French
// typography details): a no-break space (U+00A0) before `:`, a narrow
// no-break space (U+202F) before `;` `!` `?` and inside « ». The copy library
// writes plain spaces for readability; code writes the real characters.
// Scans string literals, template text and JSX text of both apps and this
// package with the TypeScript parser, so code like `a ? b : c` never counts.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const SOURCES = ["apps/web/src", "apps/mobile/src", "packages/shared/src"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "node_modules" ? [] : files(path);
    }
    if (!/\.(ts|tsx)$/.test(name) || /\.(test|spec)\.tsx?$/.test(name)) {
      return [];
    }
    return [path];
  });
}

/** The text a person could read: string literals, template parts, JSX text. */
function texts(path: string): { text: string; line: number }[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const out: { text: string; line: number }[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isLiteralTypeNode(node)
    ) {
      return;
    }
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      const line =
        source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      out.push({ text: node.text, line });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

/** Only text that reads as French words, not CSS, selectors, URLs, SQL or code. */
const looksLikeCopy = (text: string) =>
  /[A-Za-zÀ-ÿ]{2,}/.test(text) &&
  !/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|DROP|PRAGMA)\b/.test(text) &&
  !/\bORDER BY\b/.test(text) &&
  !/[{};]\s*$|^[.#@[]|:\/\/|var\(|^\s*[a-z-]+:\s|=>/.test(text);

const RULES: { name: string; pattern: RegExp }[] = [
  { name: "plain space before : (needs U+00A0)", pattern: /[^\s] [:](?=\s|$)/ },
  {
    name: "plain space before ; ! ? (needs U+202F)",
    pattern: /[^\s] [;!?](?=\s|$|["»)])/,
  },
  { name: "plain space after « (needs U+202F)", pattern: /« / },
  { name: "plain space before » (needs U+202F)", pattern: / »/ },
];

describe("French typography in UI strings (R1)", () => {
  it("uses no-break spaces before : ; ! ? and inside « »", () => {
    const problems: string[] = [];
    for (const dir of SOURCES) {
      for (const path of files(join(ROOT, dir))) {
        for (const { text, line } of texts(path)) {
          if (!looksLikeCopy(text)) continue;
          for (const rule of RULES) {
            if (rule.pattern.test(text)) {
              problems.push(
                `${relative(ROOT, path)}:${line} ${rule.name}: ${JSON.stringify(text)}`,
              );
            }
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("catches the mistakes it is meant to catch", () => {
    const bad = [
      "Abandonner les modifications ?",
      "Livret A : 6 200 €",
      "Retirer « courses bio »",
    ];
    for (const text of bad) {
      expect(RULES.some((r) => r.pattern.test(text))).toBe(true);
    }
    const good = [
      "Abandonner les modifications ?",
      "Livret A : 6 200 €",
      "Retirer « courses bio »",
    ];
    for (const text of good) {
      expect(RULES.some((r) => r.pattern.test(text))).toBe(false);
    }
  });
});
