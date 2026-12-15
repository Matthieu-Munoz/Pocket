// What @pocket/shared's package.json tells the bundlers with `sideEffects`: a
// module it doesn't name may be left out when nothing reads its exports,
// which keeps the barrel's unused modules off the web's pages (ledger F3-2).
// A module that does something as it loads has to be named, or a page could
// lose it with no error: messages.ts makes zod's default message French.
// (Tested here: the package itself has no Node types.)
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.join(import.meta.dirname, "../../../packages/shared");
const declared: unknown = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
).sideEffects;

const sources = globSync("src/**/*.ts", { cwd: root })
  .filter((file) => !/\.(test|d)\.ts$/.test(file))
  .sort()
  .map((file) => ({
    file,
    ast: ts.createSourceFile(
      file,
      readFileSync(path.join(root, file), "utf8"),
      ts.ScriptTarget.Latest,
    ),
  }));

/** What would change zod or the globals from inside a constant's initializer. */
const ACTS =
  /\bz\.config\(|\bglobalRegistry\b|\.register\(|\bglobalThis\.\w+\s*=[^=]/;

/**
 * A statement that only declares; anything else runs as the module loads. A
 * constant's initializer may build a schema or a table, not act (`ACTS`).
 */
function declares(statement: ts.Statement, source: ts.SourceFile): boolean {
  return (
    ts.isImportDeclaration(statement) ||
    ts.isExportDeclaration(statement) ||
    (ts.isVariableStatement(statement) &&
      !ACTS.test(statement.getText(source))) ||
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    // `void _check;`, a type's check at compile time.
    (ts.isExpressionStatement(statement) &&
      ts.isVoidExpression(statement.expression) &&
      ts.isIdentifier(statement.expression.expression))
  );
}

describe("@pocket/shared's sideEffects", () => {
  it("names every module that does something as it loads, and only those", () => {
    const acting = sources
      .filter(({ ast }) => !ast.statements.every((s) => declares(s, ast)))
      .map(({ file }) => `./${file}`);
    expect(acting).toEqual(["./src/domain/messages.ts"]);
    expect(declared).toEqual(acting);
  });

  it("names every module imported for its effect alone", () => {
    const targets = sources.flatMap(({ file, ast }) =>
      ast.statements
        .filter(ts.isImportDeclaration)
        .filter((statement) => !statement.importClause)
        .map((statement) => {
          const from = (statement.moduleSpecifier as ts.StringLiteral).text;
          return `./${path.join(path.dirname(file), from)}.ts`;
        }),
    );
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(declared).toContain(target);
  });
});
