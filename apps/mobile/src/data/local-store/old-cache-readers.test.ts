// Nothing reads the old cache any more but the owner's migration
// (local-first, Task RMT1): every screen, the header's sync status, the
// Comptes badge, the reminders and the updater read the local store. The
// old store (`dataStore()` over `pocket.db`, data/device.ts) and its sync
// stay only for keys/** (the migration flushes the Phase 6 queue through
// them) and the old store's own modules and tests.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "..");

/** The old store and what it is made of: allowed to import each other. */
const OLD_STORE = new Set([
  "data/device.ts",
  "data/sync.ts",
  "data/store.ts",
  "data/queue.ts",
  "data/storage.ts",
  "data/sqlite-storage.ts",
]);

/** The old store's entry points: `dataStore()`, its sync, its hooks, its writes. */
const OLD_ENTRY = new Set(
  ["device", "sync", "mutations", "local", "month", "accounts", "habits"].map(
    (m) => `data/${m}`,
  ),
);

/** What a file imports, as paths from src/ (`@/` and relative ones). */
function importsOf(file: string, source: string): string[] {
  return [...source.matchAll(/from "([^"]+)"/g)].flatMap(([, spec = ""]) => {
    if (spec.startsWith("@/")) return [spec.slice(2)];
    if (spec.startsWith(".")) return [join(dirname(file), spec)];
    return [];
  });
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("the old cache's readers", () => {
  it("are only the migration (keys/**) and the old store itself", () => {
    const readers = files(SRC).flatMap((path) => {
      const file = relative(SRC, path);
      if (file.startsWith("keys/") || OLD_STORE.has(file)) return [];
      if (/\.test\.tsx?$/.test(file)) return [];
      const source = readFileSync(path, "utf8");
      const old = importsOf(file, source).filter((m) => OLD_ENTRY.has(m));
      if (/\bdataStore\(\)/.test(source)) old.push("dataStore()");
      return old.map((m) => `${file}: ${m}`);
    });
    expect(readers).toEqual([]);
  });
});
