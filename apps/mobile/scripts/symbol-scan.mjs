// The Material Symbols the sources name: every quoted word in
// apps/mobile/src and packages/shared/src that is a key of `catalog`, sorted.
// Shared by scripts/symbol-points.mjs and its test.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function sources(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, out);
    else if (/\.tsx?$/.test(entry.name) && entry.name !== "symbol-points.ts")
      out.push(path);
  }
  return out;
}

/** `mobile`: the apps/mobile folder. */
export function namedSymbols(mobile, catalog) {
  const found = new Set();
  const roots = [
    join(mobile, "src"),
    join(mobile, "../../packages/shared/src"),
  ];
  for (const root of roots) {
    for (const file of sources(root)) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/["'`]([a-z0-9_]+)["'`]/g)) {
        const word = match[1];
        if (Object.hasOwn(catalog, word)) found.add(word);
      }
    }
  }
  return [...found].sort();
}
