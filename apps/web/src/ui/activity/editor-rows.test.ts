// The editor's rows are the shared pick rows (findings ledger WT3, RC9):
// Add's options and the editor draw one row.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./editor.tsx", import.meta.url), "utf8");

describe("the Activité editor's rows", () => {
  it("are PickRow, with no local Field", () => {
    expect(source).not.toMatch(/function Field\b/);
    expect(source).not.toContain("<Field ");
    expect(source).toContain("<PickRow");
  });
  it("draw Étiquettes' disclosure on the same row grid", () => {
    expect(source).toMatch(/<summary\s+className=\{cx\(\s*"obj-pick /);
    expect(source).not.toContain("max-[21rem]");
  });
  // PickRow doesn't stack yet: at 200 % zoom the editor's rows put the value
  // under the name, as its own Field did (WCAG 1.4.10, compact-width.spec).
  it("stack under the narrow width, every row", () => {
    expect(source).toMatch(
      /const STACK_ROW =\s*\n?\s*"max-narrow:grid-cols-1 /,
    );
    expect(source).toMatch(/const STACK = `\$\{STACK_ROW\} /);
    const rows = source.match(/<PickRow\b[^>]*>/g) ?? [];
    expect(rows.length).toBeGreaterThan(5);
    for (const row of rows) expect(row).toContain("className={STACK}");
    expect(source).toMatch(
      /<summary\s+className=\{cx\(\s*"obj-pick [^"]*",[^)]*STACK_ROW,/,
    );
  });
});
