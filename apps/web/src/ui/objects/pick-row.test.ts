// PickRow against the lock (prototypes/plan/plan.css): the 116px name column
// narrows to 100px under 350px, the `slim` breakpoint (D10), not 390px.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./objects.css", import.meta.url), "utf8");
const pick = /\.obj-pick \{[\s\S]*?\n {2}\}/.exec(css)?.[0] ?? "";

describe(".obj-pick's narrow column", () => {
  it("switches at max-slim (350px), as the lock does", () => {
    expect(pick).toMatch(
      /@variant max-slim \{\s*grid-template-columns: 6\.25rem minmax\(0, 1fr\) 1\.5rem;/,
    );
    expect(pick).not.toContain("max-compact-small");
  });
});
