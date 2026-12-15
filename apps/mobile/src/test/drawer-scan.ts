// What the app's drawers draw, read from the source (system-components § No
// drawer cuts its text). It starts at each native sheet or dialog and at what
// is put in a component that opens one (`FormSheet`'s children and action),
// and follows the components, helpers and local values from there, across
// files. So a sheet in a screen's file is read without its screen, and what a
// drawer renders is read wherever it lives.
import path from "node:path";
import ts from "typescript";

export type Source = { file: string; text: string };

export type Drawers = {
  /** The files that open a `ModalBottomSheet`. */
  sheets: string[];
  /** The components that open a drawer, `file Component`. */
  drawers: string[];
  /** Each line limit in a drawer, `file Component: numberOfLines={1}`. */
  clamps: string[];
  /** Each chip in a drawer without `wrap`. */
  chips: string[];
};

const NATIVE = /^@expo\/ui\//;
const NATIVE_DRAWERS = ["ModalBottomSheet", "AlertDialog", "BasicAlertDialog"];
const LIMITS = ["numberOfLines", "maxLines", "ellipsizeMode"];
/** One line unless `wrap`: each use is checked, so it isn't read itself. */
const CHIP = "ui/system/Chip.tsx Chip";

type Decl = { file: string; name: string; node: ts.Node };
type Module = {
  file: string;
  decls: Map<string, ts.Node>;
  /** A local name, and the module and name it comes from. */
  imports: Map<string, { from: string; name: string }>;
  stars: string[];
  root: ts.SourceFile;
};

function read({ file, text }: Source): Module {
  const root = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const m: Module = {
    file,
    decls: new Map(),
    imports: new Map(),
    stars: [],
    root,
  };
  for (const s of root.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) m.decls.set(s.name.text, s);
    else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations)
        if (ts.isIdentifier(d.name)) m.decls.set(d.name.text, d);
    } else if (ts.isImportDeclaration(s)) {
      const from = (s.moduleSpecifier as ts.StringLiteral).text;
      const named = s.importClause?.namedBindings;
      if (named && ts.isNamedImports(named))
        for (const e of named.elements)
          m.imports.set(e.name.text, {
            from,
            name: (e.propertyName ?? e.name).text,
          });
    } else if (ts.isExportDeclaration(s) && s.moduleSpecifier) {
      const from = (s.moduleSpecifier as ts.StringLiteral).text;
      if (!s.exportClause) m.stars.push(from);
      else if (ts.isNamedExports(s.exportClause))
        for (const e of s.exportClause.elements)
          m.imports.set(e.name.text, {
            from,
            name: (e.propertyName ?? e.name).text,
          });
    }
  }
  return m;
}

const isJsx = (n: ts.Node): n is ts.JsxElement | ts.JsxSelfClosingElement =>
  ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n);
const opening = (n: ts.JsxElement | ts.JsxSelfClosingElement) =>
  ts.isJsxElement(n) ? n.openingElement : n;

function some(node: ts.Node, test: (n: ts.Node) => boolean): boolean {
  return (
    test(node) ||
    ts.forEachChild(node, (c) => some(c, test) || undefined) === true
  );
}
const draws = (node: ts.Node) =>
  some(node, (n) => isJsx(n) || ts.isJsxFragment(n));

/** A name's own meaning is elsewhere: `a.name`, `<X name=`, `{ name: … }`. */
function isReference(id: ts.Identifier): boolean {
  const p = id.parent;
  if (ts.isJsxAttribute(p)) return false;
  if (ts.isPropertyAccessExpression(p)) return p.expression === id;
  if (ts.isPropertyAssignment(p)) return p.initializer === id;
  return !ts.isTypeNode(p);
}

/** The value `id` names in the functions around it, if it is drawn there. */
function local(id: ts.Identifier): ts.Node | null {
  for (let at: ts.Node | undefined = id.parent; at; at = at.parent) {
    if (!ts.isBlock(at)) continue;
    for (const s of at.statements) {
      if (ts.isFunctionDeclaration(s) && s.name?.text === id.text) return s;
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations)
          if (ts.isIdentifier(d.name) && d.name.text === id.text) return d;
    }
  }
  return null;
}

/** The component a node is written in. */
function owner(node: ts.Node): string {
  let name = "";
  for (let at: ts.Node | undefined = node; at; at = at.parent)
    if (
      (ts.isFunctionDeclaration(at) || ts.isVariableDeclaration(at)) &&
      at.name &&
      ts.isIdentifier(at.name)
    )
      name = at.name.text;
  return name;
}

export function scanDrawers(sources: Source[]): Drawers {
  const modules = new Map(sources.map((s) => [s.file, read(s)]));

  const moduleAt = (from: string, spec: string): Module | undefined => {
    const at = spec.startsWith("@/")
      ? spec.slice(2)
      : spec.startsWith(".")
        ? path.posix.join(path.posix.dirname(from), spec)
        : null;
    if (at === null) return undefined;
    return modules.get(`${at}.tsx`) ?? modules.get(`${at}/index.tsx`);
  };

  /** Where a name at the top of `file` is declared, through re-exports. */
  const declared = (file: string, name: string): Decl | string | null => {
    const m = modules.get(file);
    if (!m) return null;
    const node = m.decls.get(name);
    if (node) return { file, name, node };
    const link = m.imports.get(name);
    if (link) {
      if (NATIVE.test(link.from)) return link.name;
      const next = moduleAt(file, link.from);
      return next ? declared(next.file, link.name) : null;
    }
    for (const star of m.stars) {
      const next = moduleAt(file, star);
      const found = next ? declared(next.file, name) : null;
      if (found) return found;
    }
    return null;
  };

  const tagOf = (file: string, n: ts.JsxElement | ts.JsxSelfClosingElement) => {
    const tag = opening(n).tagName;
    return ts.isIdentifier(tag) ? declared(file, tag.text) : null;
  };
  const key = (d: Decl) => `${d.file} ${d.name}`;

  /** The components that put their `children` in a drawer. */
  const openers = new Set<string>();
  const opens = (file: string, n: ts.Node) => {
    if (!isJsx(n)) return false;
    const d = tagOf(file, n);
    if (typeof d === "string") return NATIVE_DRAWERS.includes(d);
    return d !== null && openers.has(key(d));
  };
  for (let grew = true; grew; ) {
    grew = false;
    for (const m of modules.values())
      for (const [name, node] of m.decls) {
        const id = `${m.file} ${name}`;
        if (openers.has(id)) continue;
        const holds = some(
          node,
          (n) =>
            opens(m.file, n) &&
            some(n, (c) => ts.isIdentifier(c) && c.text === "children"),
        );
        if (holds) {
          openers.add(id);
          grew = true;
        }
      }
  }

  const found = {
    sheets: new Set<string>(),
    drawers: new Set<string>(),
    clamps: new Set<string>(),
    chips: new Set<string>(),
  };
  const seen = new Set<ts.Node>();
  const visit = (file: string, node: ts.Node): void => {
    if (seen.has(node)) return;
    seen.add(node);
    const where = () => `${file} ${owner(node)}: `;
    const text = () => node.getText().replace(/\s+/g, " ");
    if (isJsx(node)) {
      const d = tagOf(file, node);
      if (d !== null && typeof d !== "string" && key(d) === CHIP) {
        const wraps = opening(node).attributes.properties.some(
          (a) =>
            ts.isJsxAttribute(a) &&
            a.name.getText() === "wrap" &&
            (!a.initializer || a.initializer.getText() === "{true}"),
        );
        if (!wraps) found.chips.add(where() + text());
      }
    }
    if (
      ts.isJsxAttribute(node) &&
      LIMITS.includes(node.name.getText()) &&
      node.initializer?.getText() !== "{undefined}"
    )
      found.clamps.add(where() + text());
    if (ts.isIdentifier(node) && isReference(node)) {
      const inner = local(node);
      if (inner) {
        if (draws(inner)) visit(file, inner);
      } else {
        const d = declared(file, node.text);
        if (d !== null && typeof d !== "string" && key(d) !== CHIP)
          if (draws(d.node)) visit(d.file, d.node);
      }
    }
    ts.forEachChild(node, (c) => visit(file, c));
  };
  const start = (file: string, node: ts.Node): void => {
    if (opens(file, node)) {
      found.drawers.add(`${file} ${owner(node)}`);
      if (isJsx(node) && tagOf(file, node) === "ModalBottomSheet")
        found.sheets.add(file);
      visit(file, node);
    }
    ts.forEachChild(node, (c) => start(file, c));
  };
  for (const m of modules.values()) start(m.file, m.root);

  const list = (s: Set<string>) => [...s].sort();
  return {
    sheets: list(found.sheets),
    drawers: list(found.drawers),
    clamps: list(found.clamps),
    chips: list(found.chips),
  };
}
