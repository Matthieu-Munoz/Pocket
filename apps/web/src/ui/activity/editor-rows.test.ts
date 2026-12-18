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
    expect(source).toMatch(/<summary className="obj-pick /);
    expect(source).not.toContain("max-[21rem]");
  });
});
