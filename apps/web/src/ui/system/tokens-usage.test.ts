// The kit reads every breakpoint, size and motion value from @pocket/tokens
// (11-platforms § One source of tokens): these scans keep raw values out of
// the files ds-web-kit owns.
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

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
