// The account state kept outside the database and its dumps (security round,
// SD9; src/server/services/account-state.ts). Run by
// deploy/admin/account-state.sh, on the VPS:
//
//   node scripts/account-state.ts export <file> [--replace]
//   node scripts/account-state.ts apply <file>
//
// `export` writes the file whole or not at all, readable by its owner only,
// and gives the file and the database the same new mark. It refuses, and
// leaves the file, when the database isn't the one the file was written from
// (a restore not finished, a file lost or damaged). `--replace` writes anyway.
// It also deletes the sign-in attempts older than 24 hours, every 15 minutes.
//
// `apply` moves a restored database forward to the file and marks it, in one
// transaction; it leaves a database that wasn't restored as it is. It keeps
// the file it used beside the new one (`<file>.applied-<date>`, 30 days):
// another restore, of another dump, also takes from those what the newest no
// longer lists. Logs counts only.
//
// One run at a time in a database (an advisory lock). The next file is on disk (`<file>.next`) before the database gets its mark,
// so a run stopped midway is finished by the next one.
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
  carryOver,
  fillCarried,
  formatAccountState,
  isSource,
  leaveOutUnknown,
  mismatch,
  newestOfEach,
  nextMark,
  parseAccountState,
  readAccountState,
  readPurgedIds,
  readState,
  writeMark,
} = await import("../src/server/services/account-state");
const { sweepAttempts } = await import("../src/server/services/purge-users");
type AccountState = import("../src/server/services/account-state").AccountState;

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

function read(path: string): AccountState {
  try {
    return parseAccountState(readFileSync(path, "utf8"));
  } catch (error) {
    // Never the parser's own words: they may quote the file.
    const reason =
      error instanceof SyntaxError ? "not JSON" : (error as Error).message;
    fail(
      `${path} is damaged (${reason}): nothing done. See deploy/README.md, section 5, "When the account state is damaged".`,
    );
  }
}

/** The file as `--replace` finds it: null when it can't be read. */
function readable(path: string): AccountState | null {
  try {
    return parseAccountState(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/** Ends a run that stopped after the database took the next file's mark. */
async function finishLast(db: Db, path: string): Promise<void> {
  const next = `${path}.next`;
  if (!existsSync(next)) return;
  let state: AccountState;
  try {
    state = parseAccountState(readFileSync(next, "utf8"));
  } catch {
    return; // Cut off while it was written: the database has no such mark.
  }
  const held = await readAccountState(db);
  if (held && isSource(state, held)) renameSync(next, path);
}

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
type Db = typeof db;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The next file on disk, then its mark in the database: the caller renames once committed. */
async function markNext(
  tx: Tx,
  path: string,
  state: AccountState,
  previous: AccountState | null,
): Promise<void> {
  state.mark = nextMark(previous, state);
  writeWhole(`${path}.next`, formatAccountState(state));
  await writeMark(tx, state.mark);
}

async function apply(path: string): Promise<void> {
  if (!existsSync(path)) fail(`No account state at ${path}: nothing applied`);
  await finishLast(db, path);
  const file = read(path);
  const held = await readAccountState(db);
  if (!held) {
    fail("The database has no accounts: run the migrations first");
  }
  if (isSource(file, held)) {
    if (!file.applied) {
      fail(
        "The database is the live one, not a restored one: nothing applied. Name the restored one with POCKET_DB (deploy/README.md, section 5).",
      );
    }
    console.log("Already applied: nothing more to do");
    return;
  }
  const files = newestOfEach([file, ...appliedFiles(path).map(read)]);
  const stamp = new Date().toISOString().replace(/[:.]/g, "");
  copyFileSync(path, `${path}.applied-${stamp}`);
  const counts = await applyAccountState(db, files, async (tx) => {
    const after = await readState(tx);
    if (!after) throw new Error("account-state: no accounts");
    for (const earlier of files) carryOver(earlier, after);
    after.applied = true;
    await markNext(tx, path, after, file);
  });
  renameSync(`${path}.next`, path);
  console.log(`account-state applied: ${JSON.stringify(counts)}`);
}

async function exportTo(path: string): Promise<void> {
  if (!(await readAccountState(db))) {
    if (existsSync(path)) {
      fail(
        `The database has no accounts, and ${path} does: not exported. After a restore, run apply first.`,
      );
    }
    console.log("The database has no accounts yet: nothing to export");
    return;
  }
  await sweepAttempts(db);
  await finishLast(db, path);
  const previous = replace
    ? readable(path)
    : existsSync(path)
      ? read(path)
      : null;
  const purged = await readPurgedIds(db);
  const state = await db.transaction(
    async (tx) => {
      const state = await readState(tx);
      if (!state) throw new Error("account-state: no accounts");
      if (!replace && !previous && state.mark) {
        fail(
          `The database was exported before, and ${path} is gone: not exported. See deploy/README.md, section 5, "When the account state is damaged".`,
        );
      }
      if (previous) {
        const reason = replace ? null : mismatch(previous, state, purged);
        if (reason) {
          fail(
            `${path}: ${reason}. Not exported. After a restore, run account-state.sh begin-restore, then apply (deploy/README.md, section 5).`,
          );
        }
        await fillCarried(tx, previous, state);
        carryOver(previous, state);
      } else if (replace) {
        leaveOutUnknown(state);
      }
      await markNext(tx, path, state, previous);
      return state;
    },
    { isolationLevel: "repeatable read" },
  );
  renameSync(`${path}.next`, path);
  dropOldApplied(path);
  console.log(
    `account-state exported: ${state.users.length} users, ${state.pockets.length} Pockets, ${state.devices.length} devices`,
  );
}

/** Takes the lock of every run; answers its release. */
async function onlyRun(): Promise<() => void> {
  const connection = await db.$client.reserve();
  const [row] = await connection<{ free: boolean }[]>`
    select pg_try_advisory_lock(hashtextextended('pocket/account-state', 0)) as free`;
  if (!row?.free) {
    fail(
      "Another export or apply of the account state is running: nothing done. Run it again once it has ended.",
    );
  }
  return () => connection.release();
}

try {
  const release = await onlyRun();
  try {
    await (command === "apply" ? apply(file) : exportTo(file));
  } finally {
    release();
  }
} finally {
  await db.$client.end();
}
