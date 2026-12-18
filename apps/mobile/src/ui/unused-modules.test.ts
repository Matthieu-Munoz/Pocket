// No module is left with nothing importing it but its tests (audit RC17,
// AS-21): a part from an earlier design is deleted, not kept. Routes in
// `app/` are entry points. Ratchet: the list names the modules Wave B's
// lanes still remove; it only shrinks, and a new orphan fails at once.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);

/** Orphans a Wave B lane still deletes or adopts (name: the lane). */
const PENDING: Record<string, string> = {
  "ui/plan/Arrival.tsx": "android-plan (AP-09)",
  "ui/plan/BandHeader.tsx": "android-plan (AP-09)",
  "ui/plan/PlanSummaryFigures.tsx": "android-plan (AP-09)",
  "ui/subscriptions/SubscriptionRowItem.tsx": "android-plan",
  "ui/system/FieldRow.tsx": "android-today and android-plan adopt it (AS-09)",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(entry) && !/\.d\.ts$/.test(entry) ? [path] : [];
  });
}

const SPEC =
  /(?:from\s+|import\s+|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/g;
/** Test support, imported by tests only: `test-fixtures`, `testing`. */
const TEST_SUPPORT = /(^|\/)(test-[^/]+|testing|first-month-store)\.tsx?$/;

function resolveSpec(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const path = base + ext;
    try {
      if (statSync(path).isFile()) return path;
    } catch {}
  }
  return null;
}

function orphans(): string[] {
  const all = files(SRC);
  const imported = new Set<string>();
  for (const file of all) {
    if (/\.test\.tsx?$/.test(file)) continue;
    for (const m of readFileSync(file, "utf8").matchAll(SPEC)) {
      const target = resolveSpec(file, m[1] ?? "");
      if (target) imported.add(target);
    }
  }
  return all
    .filter((f) => !/\.test\.tsx?$/.test(f))
    .map((f) => relative(SRC, f))
    .filter((f) => !f.startsWith("app/") && !f.startsWith("test/"))
    .filter((f) => !TEST_SUPPORT.test(f))
    .filter((f) => !imported.has(join(SRC, f)))
    .sort();
}

describe("modules", () => {
  it("each have an importer that is not a test", () => {
    expect(orphans().filter((f) => !(f in PENDING))).toEqual([]);
  });

  it("lists no orphan that is gone", () => {
    const now = new Set(orphans());
    expect(Object.keys(PENDING).filter((f) => !now.has(f))).toEqual([]);
  });
});
