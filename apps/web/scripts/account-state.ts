// The account state kept outside the database and its dumps (security round,
// SD9; src/server/services/account-state.ts). Run by
// deploy/admin/account-state.sh, on the VPS:
//
//   node scripts/account-state.ts export <file> [--replace]
//   node scripts/account-state.ts apply <file>
//
// `export` writes the file whole or not at all, readable by its owner only.
// It refuses, and leaves the file, when the database is older than the file
// (a restore not finished): `apply` comes first. `--replace` writes anyway.
//
// `apply` moves a restored database forward to the file, keeps the file it
// used beside the new one (`<file>.applied-<date>`, 30 days), then exports.
// Another restore, of another dump, also takes from those files what the
// newest no longer lists. Logs counts only.
import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { registerHooks } from "node:module";
import { basename, dirname, join } from "node:path";

// As purge-accounts.ts: extensionless imports under plain Node.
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

const { createDb } = await import("@pocket/db");
const {
  applyAccountState,
  formatAccountState,
  losses,
  parseAccountState,
  readAccountState,
  readPurgedIds,
  withEarlier,
} = await import("../src/server/services/account-state");

const APPLIED_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const [command, file, ...flags] = process.argv.slice(2);
const replace = flags.includes("--replace");
if (
  (command !== "export" && command !== "apply") ||
  !file ||
  flags.some((f) => f !== "--replace")
) {
  fail("usage: account-state.ts export <file> [--replace] | apply <file>");
}
const url = process.env.DATABASE_URL;
if (!url) fail("DATABASE_URL is not set");

/** The whole file at once, on disk before it takes the name. */
function writeWhole(path: string, text: string): void {
  const temp = `${path}.tmp`;
  rmSync(temp, { force: true });
  const fd = openSync(temp, "wx", 0o600);
  try {
    writeFileSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temp, path);
}

const read = (path: string) => parseAccountState(readFileSync(path, "utf8"));

/** The files earlier restores applied, the newest first. */
function appliedFiles(path: string): string[] {
  const prefix = `${basename(path)}.applied-`;
  return readdirSync(dirname(path))
    .filter((name) => name.startsWith(prefix))
    .sort()
    .reverse()
    .map((name) => join(dirname(path), name));
}

/** Drops the applied files past their 30 days. */
function dropOldApplied(path: string): void {
  for (const kept of appliedFiles(path)) {
    if (Date.now() - statSync(kept).mtimeMs > APPLIED_KEPT_MS) rmSync(kept);
  }
}

const db = createDb(url);
try {
  if (command === "apply") {
    if (!existsSync(file)) fail(`No account state at ${file}: nothing applied`);
    const counts = await applyAccountState(
      db,
      withEarlier(read(file), appliedFiles(file).map(read)),
    );
    const stamp = new Date().toISOString().replace(/[:.]/g, "");
    copyFileSync(file, `${file}.applied-${stamp}`);
    const after = await readAccountState(db);
    if (after) writeWhole(file, formatAccountState(after));
    console.log(`account-state applied: ${JSON.stringify(counts)}`);
  } else {
    const state = await readAccountState(db);
    if (!state) fail("The database has no accounts table: not exported");
    if (!replace && existsSync(file)) {
      const lost = losses(read(file), state, await readPurgedIds(db));
      if (lost.users + lost.epochs + lost.devices > 0) {
        fail(
          `The database is older than ${file} (${JSON.stringify(lost)}): not exported. After a restore, run apply first.`,
        );
      }
    }
    writeWhole(file, formatAccountState(state));
    dropOldApplied(file);
    console.log(
      `account-state exported: ${state.users.length} users, ${state.pockets.length} Pockets, ${state.devices.length} devices`,
    );
  }
} finally {
  await db.$client.end();
}
