// Every amount in JSX goes through MoneyText or MoneyInText (03-typography §
// Money, audit RC8): a `formatMoney(…)` or `euros(…)` that reaches a Text's
// child, bare, in a template or in a concatenated string, skips the widened
// thousands separator. Allowed: inside the child of MoneyInText or of
// plan's Meaning (which widens its string children), inside
// `widenSeparators(…)`, or as a prop's value (the component sets it; its own
// render test meets the native host's guard). Strict.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx$/.test(entry) && !/\.test\.tsx$/.test(entry) ? [path] : [];
  });
}

const MONEY = new Set(["formatMoney", "euros"]);
/** Parts that widen the strings they are given. */
const WIDENING = new Set(["MoneyInText", "Meaning"]);

function callee(call: ts.CallExpression): string | undefined {
  const c = call.expression;
  if (ts.isIdentifier(c)) return c.text;
  if (ts.isPropertyAccessExpression(c)) return c.name.text;
  return undefined;
}

function tagOf(element: ts.Node): string | undefined {
  if (ts.isJsxElement(element)) return element.openingElement.tagName.getText();
  return undefined;
}

/** Does `node` hold an amount call that isn't widened? Stops at nested JSX. */
function holdsBareMoney(node: ts.Node): boolean {
  if (
    ts.isJsxElement(node) ||
    ts.isJsxSelfClosingElement(node) ||
    ts.isJsxFragment(node)
  )
    return false;
  if (ts.isCallExpression(node)) {
    const name = callee(node);
    if (name === "widenSeparators") return false;
    if (name && MONEY.has(name)) return true;
  }
  return Boolean(
    ts.forEachChild(node, (child) => holdsBareMoney(child) || undefined),
  );
}

/** The lines of each JSX child that sets an amount outside MoneyInText. */
function bareMoney(source: string): number[] {
  const file = ts.createSourceFile(
    "x.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const lines: number[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)) &&
      !WIDENING.has(tagOf(node.parent) ?? "") &&
      holdsBareMoney(node.expression)
    )
      lines.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return lines;
}

describe("amounts in JSX", () => {
  it("reads a child, in any form, not a prop", () => {
    const count = (s: string) => bareMoney(s).length;
    expect(count("<Text>{formatMoney(1)}</Text>")).toBe(1);
    expect(count("<Text>\n  {euros(1)}\n</Text>")).toBe(1);
    expect(count("<Text>Sur {a}, {formatMoney(1)} le</Text>")).toBe(1);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: JSX source under test
    expect(count("<Text>{`Au lieu de ${formatMoney(1)}.`}</Text>")).toBe(1);
    expect(count('<Text>{"au moins " + formatMoney(1) + "."}</Text>')).toBe(1);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: JSX source under test
    expect(count("<Text>{x ? `${formatMoney(1)}` : null}</Text>")).toBe(1);
    expect(count("<T a={formatMoney(1)} b={euros(2)} />")).toBe(0);
    expect(count("<MoneyInText>{formatMoney(1)}</MoneyInText>")).toBe(0);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: JSX source under test
    expect(count("<MoneyInText>{`Sur ${formatMoney(1)}`}</MoneyInText>")).toBe(
      0,
    );
    // biome-ignore lint/suspicious/noTemplateCurlyInString: JSX source under test
    expect(count("<Meaning>{p}{`, soit ${euros(1)}`}</Meaning>")).toBe(0);
    expect(count("<Text>{widenSeparators(formatMoney(1), s)}</Text>")).toBe(0);
    expect(
      count(
        "<Text>{xs.map((x) => <MoneyInText>{euros(x)}</MoneyInText>)}</Text>",
      ),
    ).toBe(0);
  });

  it("sets none outside MoneyInText", () => {
    const bad = sources(SRC).flatMap((path) =>
      bareMoney(readFileSync(path, "utf8")).map(
        (line) => `${relative(SRC, path)}:${line}`,
      ),
    );
    expect(bad).toEqual([]);
  });
});
