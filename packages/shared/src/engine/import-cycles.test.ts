// Metro warns at every Android start about a require cycle (AS-17): the
// engine's modules must import each other in one direction only.
import { describe, expect, it } from "vitest";

declare global {
  interface ImportMeta {
    /** Vite's glob import (the shared package has no Node types). */
    glob<T>(
      patterns: string[],
      options: { eager: true; query: "?raw"; import: "default" },
    ): Record<string, T>;
  }
}

const SOURCES = import.meta.glob<string>(
  ["./*.ts", "!./*.test.ts", "!./*.testkit.ts"],
  { eager: true, query: "?raw", import: "default" },
);

/** Each engine module → the engine modules it imports (values and types alike). */
function graph(): Map<string, string[]> {
  const files = Object.keys(SOURCES).map((p) => p.slice(2));
  const out = new Map<string, string[]>();
  for (const f of files) {
    const src = SOURCES[`./${f}`] as string;
    const deps = [
      ...src.matchAll(
        /^(?:import|export)\s(?!type\b)[^;]*?from\s+"\.\/([\w-]+)"/gms,
      ),
    ]
      .map((m) => `${m[1]}.ts`)
      .filter((d) => files.includes(d));
    out.set(f, deps);
  }
  return out;
}

function cycles(g: Map<string, string[]>): string[][] {
  const found: string[][] = [];
  const visit = (node: string, path: string[]) => {
    for (const next of g.get(node) ?? []) {
      const at = path.indexOf(next);
      if (at !== -1) found.push([...path.slice(at), next]);
      else visit(next, [...path, next]);
    }
  };
  for (const start of g.keys()) visit(start, [start]);
  return found;
}

describe("engine imports", () => {
  it("have no cycle at run time (type-only imports are erased)", () => {
    const g = graph();
    expect(g.get("first-month.ts")).toContain("due-date.ts");
    expect(g.get("schedule.ts")).toContain("first-month.ts");
    expect(cycles(g)).toEqual([]);
  });
});
