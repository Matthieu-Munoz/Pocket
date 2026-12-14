// legacy:import: loads an export.json into the legacy tables (local-first
// design §11.5, the rollback; plan, Task B1). The file is Phase 6's export or
// one made on a device from the local store, in the same format; every row
// keeps its id. The tables must be empty; `--replace` deletes their rows
// first, in the same transaction (take a backup first: deploy/backup.sh).
//
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file-if-exists=.env \
//     scripts/legacy-import.ts <export.json> [--replace]
//
// (DATABASE_URL from the environment or `.env`.)
//
// The logic and its tests: apps/web/src/server/legacy/load.ts.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// Plain Node with type stripping resolves only full paths; the workspace
// packages use extensionless imports (bundler style). Retry with `.ts` and
// `/index.ts`, as apps/web/scripts/e2e.ts does.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const relative = specifier.startsWith(".") || specifier.startsWith("/");
      const code = (error as { code?: string }).code;
      if (
        !relative ||
        (code !== "ERR_MODULE_NOT_FOUND" &&
          code !== "ERR_UNSUPPORTED_DIR_IMPORT")
      ) {
        throw error;
      }
      for (const suffix of [".ts", "/index.ts"]) {
        try {
          return nextResolve(`${specifier}${suffix}`, context);
        } catch {}
      }
      throw error;
    }
  },
});

const { createDb } = await import("../packages/db/src/index.ts");
const { LegacyTablesNotEmpty, loadLegacyExport } = await import(
  "../apps/web/src/server/legacy/load.ts"
);

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const files = args.filter((a) => !a.startsWith("--"));
const unknown = args.filter((a) => a.startsWith("--") && a !== "--replace");

if (files.length !== 1 || unknown.length > 0) {
  console.error(
    "Usage: DATABASE_URL=… node scripts/legacy-import.ts <export.json> [--replace]",
  );
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(2);
}

const db = createDb(url);
try {
  const json: unknown = JSON.parse(readFileSync(files[0] as string, "utf8"));
  const counts = await loadLegacyExport(db, json, { replace });
  console.log(
    `Loaded into the legacy tables${replace ? " (replacing their rows)" : ""}:`,
  );
  for (const [table, n] of Object.entries(counts)) {
    console.log(`  ${table}: ${n}`);
  }
} catch (error) {
  if (error instanceof LegacyTablesNotEmpty) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    throw error;
  }
} finally {
  await db.$client.end();
}
