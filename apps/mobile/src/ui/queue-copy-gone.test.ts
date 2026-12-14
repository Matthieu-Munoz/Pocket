// The Phase 6 queue's copy went with the queue (local-first): every write
// works offline and the close sends first. Nothing in the app says it again.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe("the Phase 6 queue's copy is gone", () => {
  it("says neither that the plan nor the first steps need a connection, nor the close's queue note", () => {
    const gone = [
      "Le plan se modifie en ligne",
      "Les premiers pas se font en ligne",
      "unsentNote",
    ];
    for (const file of sources(SRC)) {
      const text = readFileSync(file, "utf8");
      for (const words of gone) expect(text, file).not.toContain(words);
    }
  });
});
