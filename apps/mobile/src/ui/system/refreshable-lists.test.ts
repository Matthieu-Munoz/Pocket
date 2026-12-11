import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Pull to refresh is Compose's PullToRefreshBox around an RN scroll view: it
// only sees the pull through nested scrolling. Home's list didn't pass
// nestedScrollEnabled, so pulling did nothing (the emulator check, Task F4).
describe("every list under Refreshable scrolls nested", () => {
  const SRC = join(import.meta.dirname, "..", "..");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return files(path);
      return name.endsWith(".tsx") ? [path] : [];
    });

  it("passes nestedScrollEnabled to the scroll view right inside <Refreshable>", () => {
    const missing = files(SRC).flatMap((path) => {
      const source = readFileSync(path, "utf8");
      return [...source.matchAll(/<Refreshable>\s*<(\w+)([^>]*)>/g)]
        .filter((m) => !/\bnestedScrollEnabled\b/.test(m[2] ?? ""))
        .map((m) => `${path.slice(SRC.length + 1)}: <${m[1]}>`);
    });
    expect(missing).toEqual([]);
  });
});
