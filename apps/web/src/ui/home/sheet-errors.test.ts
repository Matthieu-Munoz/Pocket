// Home's sheets draw a failed save one way, SheetError's (findings ledger
// RW4, RC20; patterns § Saving states 4).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (file: string) =>
  readFileSync(new URL(file, import.meta.url), "utf8");

describe.each(["./cover-sheet.tsx", "./bill-sheet.tsx"])("%s", (file) => {
  it("shows apiErrorMessage through SheetError, no alert of its own", () => {
    const text = source(file);
    expect(text).toContain('<SheetError message={error ?? ""}');
    expect(text).toContain("apiErrorMessage(cause)");
    expect(text).not.toContain('role="alert"');
  });
});
