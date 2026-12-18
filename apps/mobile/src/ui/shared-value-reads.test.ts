// No shared value is read with `.value` outside a worklet. The React Compiler
// turns such a read inside a component's callback into a memo dependency, so
// the component reads the shared value on every render, and Reanimated warns
// "Reading from `value` during component render" (Home's month step did, in
// Screen's reselect callback). Outside worklets, read with `.get()`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = decodeURIComponent(new URL("..", import.meta.url).pathname);

/** Hooks and helpers whose function arguments run as worklets. */
const WORKLET_CALLS = new Set([
  "useAnimatedStyle",
  "useAnimatedProps",
  "useDerivedValue",
  "useAnimatedReaction",
  "useAnimatedScrollHandler",
  "useFrameCallback",
  "runOnUI",
  "scheduleOnUI",
  "withCallback",
]);

/** Hooks that create shared values. */
const SHARED_VALUE_HOOKS =
  /^use(SharedValue|ScrollViewOffset|ScreenScrollY|AnimatedRef)$/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function calleeName(call: ts.CallExpression): string | undefined {
  const c = call.expression;
  if (ts.isIdentifier(c)) return c.text;
  if (ts.isPropertyAccessExpression(c)) return c.name.text;
  return undefined;
}

/** A gesture callback (`Gesture.Pan().onUpdate(…)`): a worklet too. */
function isGestureCallback(call: ts.CallExpression): boolean {
  let e: ts.Expression = call.expression;
  while (ts.isPropertyAccessExpression(e) || ts.isCallExpression(e)) {
    if (ts.isPropertyAccessExpression(e)) {
      if (ts.isIdentifier(e.expression) && e.expression.text === "Gesture")
        return true;
      e = e.expression;
    } else e = e.expression;
  }
  return false;
}

function hasWorkletDirective(fn: ts.Node): boolean {
  const body =
    ts.isFunctionDeclaration(fn) ||
    ts.isFunctionExpression(fn) ||
    ts.isArrowFunction(fn)
      ? fn.body
      : undefined;
  if (!body || !ts.isBlock(body)) return false;
  const first = body.statements[0];
  return (
    first !== undefined &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "worklet"
  );
}

function inWorklet(node: ts.Node): boolean {
  for (let n = node.parent; n; n = n.parent) {
    if (hasWorkletDirective(n)) return true;
    if (ts.isCallExpression(n)) {
      const name = calleeName(n);
      if (name && WORKLET_CALLS.has(name)) return true;
      if (isGestureCallback(n)) return true;
    }
  }
  return false;
}

function isWrite(access: ts.PropertyAccessExpression): boolean {
  const p = access.parent;
  return (
    ts.isBinaryExpression(p) &&
    p.left === access &&
    // `+=` and the like read too: only a plain `=` is a write alone.
    p.operatorToken.kind === ts.SyntaxKind.EqualsToken
  );
}

function reads(path: string): string[] {
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const shared = new Set<string>();
  const found: string[] = [];
  const collect = (n: ts.Node) => {
    if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      ts.isCallExpression(n.initializer)
    ) {
      const name = calleeName(n.initializer);
      if (name && SHARED_VALUE_HOOKS.test(name)) shared.add(n.name.text);
    }
    ts.forEachChild(n, collect);
  };
  collect(file);
  const visit = (n: ts.Node) => {
    if (
      ts.isPropertyAccessExpression(n) &&
      n.name.text === "value" &&
      ts.isIdentifier(n.expression) &&
      shared.has(n.expression.text) &&
      !isWrite(n) &&
      !inWorklet(n)
    ) {
      const { line } = file.getLineAndCharacterOfPosition(n.getStart());
      found.push(`${relative(ROOT, path)}:${line + 1} ${n.getText()}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
  return found;
}

/** The function a node runs in: its name, when it is a component or a hook. */
function renderingFunction(node: ts.Node): string | null {
  for (let n = node.parent; n; n = n.parent) {
    if (
      ts.isFunctionDeclaration(n) ||
      ts.isFunctionExpression(n) ||
      ts.isArrowFunction(n) ||
      ts.isMethodDeclaration(n)
    ) {
      let name: string | undefined;
      if (ts.isFunctionDeclaration(n) && n.name) name = n.name.text;
      else if (
        n.parent &&
        ts.isVariableDeclaration(n.parent) &&
        ts.isIdentifier(n.parent.name)
      )
        name = n.parent.name.text;
      return name && /^([A-Z]|use[A-Z])/.test(name) ? name : null;
    }
  }
  return null;
}

/**
 * Shared values written in a component's or a hook's own body, as it
 * renders (`x.value = …`, `x.set(…)`): Reanimated warns, and the write runs
 * on every render (AS-16). Write in an effect or an event instead.
 */
function renderWrites(path: string): string[] {
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const shared = new Set<string>();
  const collect = (n: ts.Node) => {
    if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      ts.isCallExpression(n.initializer)
    ) {
      const name = calleeName(n.initializer);
      if (name && SHARED_VALUE_HOOKS.test(name)) shared.add(n.name.text);
    }
    ts.forEachChild(n, collect);
  };
  collect(file);
  const found: string[] = [];
  const visit = (n: ts.Node) => {
    const target =
      ts.isPropertyAccessExpression(n) &&
      ts.isIdentifier(n.expression) &&
      shared.has(n.expression.text) &&
      ((n.name.text === "value" && isWrite(n)) ||
        (n.name.text === "set" &&
          ts.isCallExpression(n.parent) &&
          n.parent.expression === n));
    if (target && renderingFunction(n)) {
      const { line } = file.getLineAndCharacterOfPosition(n.getStart());
      found.push(`${relative(ROOT, path)}:${line + 1} ${n.parent.getText()}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
  return found;
}

/** How many arguments each hook takes on native: a dependency list after them is web-only. */
const NATIVE_ARITY: Record<string, number> = {
  useAnimatedStyle: 1,
  useAnimatedProps: 1,
  useDerivedValue: 1,
  useAnimatedReaction: 2,
};

function dependencyLists(path: string): string[] {
  const text = readFileSync(path, "utf8");
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const name = calleeName(n);
      const arity = name ? NATIVE_ARITY[name] : undefined;
      if (arity !== undefined && n.arguments.length > arity) {
        const { line } = file.getLineAndCharacterOfPosition(n.getStart());
        found.push(`${relative(ROOT, path)}:${line + 1} ${name}`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
  return found;
}

describe("Reanimated hooks on native", () => {
  // Reanimated warns "Dependencies should only be used on the web": native
  // ignores the list and rebuilds the worklet on every render.
  it("take no dependency list", () => {
    expect(sources(ROOT).flatMap(dependencyLists)).toEqual([]);
  });
});

describe("shared values while rendering", () => {
  it("are never written in a component's or a hook's body", () => {
    expect(sources(ROOT).flatMap(renderWrites)).toEqual([]);
  });
});

describe("shared values outside worklets", () => {
  it("are read with .get(), never .value", () => {
    expect(sources(ROOT).flatMap(reads)).toEqual([]);
  });

  it("flags a .value read in a plain callback, not in a worklet", () => {
    const tmp = ts.createSourceFile(
      "x.tsx",
      `const y = useSharedValue(0);
       const a = useAnimatedStyle(() => ({ top: y.value }));
       const b = () => y.value <= 0;
       y.value = 1;`,
      ts.ScriptTarget.Latest,
      true,
    );
    const hits: number[] = [];
    const visit = (n: ts.Node) => {
      if (
        ts.isPropertyAccessExpression(n) &&
        n.name.text === "value" &&
        !isWrite(n) &&
        !inWorklet(n)
      )
        hits.push(tmp.getLineAndCharacterOfPosition(n.getStart()).line);
      ts.forEachChild(n, visit);
    };
    visit(tmp);
    expect(hits).toEqual([2]);
  });
});
