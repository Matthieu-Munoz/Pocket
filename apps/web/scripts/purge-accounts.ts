// The daily account purge (accounts design § Leaving; local-first design
// §16.19). Run by the VPS cron:
//
//   node --env-file-if-exists=../../.env scripts/purge-accounts.ts
//
// 1. puts its own copy of the deletion journal back into the table (a
//    restored dump may predate some purges),
// 2. deletes again every journaled user a restore brought back,
// 3. purges users who asked for deletion more than 30 days ago,
// 4. deletes sign-in attempts and unfinished uploads older than a day, and
//    expired pairings,
// 5. writes the journal back to its copy.
//
// When the legacy tables' owner (`POCKET_LEGACY_OWNER`) is purged, those tables
// are emptied too; without that variable they are left alone.
//
// Nothing is purged unless the database is the one the account state's file was
// written from (account-state.ts), nor while a restore is open. That file and
// the `restoring` mark are beside the journal, or where `POCKET_ACCOUNT_STATE`
// says; without either variable there is nothing to check, and no purge.
//
// The copy is `POCKET_DELETION_JOURNAL` (a file path, kept outside the
// database and its backups; ids and dates only). Without it the script says
// so and relies on the table alone. Logs counts only, never an email.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";

// Plain Node with type stripping resolves only full paths; the workspace
// packages use extensionless imports (bundler style). Retry with `.ts` and
// `/index.ts`, as scripts/e2e.ts does.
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
  applyDeletionJournal,
  formatJournal,
  mergeJournal,
  parseJournal,
  purgeDeletedUsers,
  readJournal,
  sweepExpired,
} = await import("../src/server/services/purge-users");
const { mismatch, parseAccountState, readAccountState, readPurgedIds } =
  await import("../src/server/services/account-state");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const journalFile = process.env.POCKET_DELETION_JOURNAL?.trim() || null;

const stateFile =
  process.env.POCKET_ACCOUNT_STATE?.trim() ||
  (journalFile && join(dirname(journalFile), "account-state.json"));

/** Opened, not only looked up: a shared folder may still list a file just removed. */
function restoreOpen(mark: string): boolean {
  try {
    readFileSync(mark);
    return true;
  } catch (error) {
    return (error as { code?: string }).code !== "ENOENT";
  }
}

/** Why the purge can't tell that this is the live database; null when it is. */
async function refusal(): Promise<string | null> {
  if (!stateFile) {
    return "neither POCKET_DELETION_JOURNAL nor POCKET_ACCOUNT_STATE is set";
  }
  if (restoreOpen(join(dirname(stateFile), "restoring"))) {
    return "a restore is open";
  }
  if (!existsSync(stateFile)) return `there is no ${stateFile}`;
  let known: ReturnType<typeof parseAccountState>;
  try {
    known = parseAccountState(readFileSync(stateFile, "utf8"));
  } catch {
    return `${stateFile} is damaged`;
  }
  const held = await readAccountState(db);
  if (!held) return "the database has no accounts";
  const reason = mismatch(known, held, await readPurgedIds(db));
  return reason && `${stateFile}: ${reason}`;
}

const db = createDb(url);
try {
  const refused = await refusal();
  if (refused) {
    console.error(
      `Nothing purged: ${refused}. See deploy/README.md, section 5.`,
    );
    process.exit(1);
  }
  let restored = 0;
  if (journalFile === null) {
    console.warn(
      "POCKET_DELETION_JOURNAL is not set: the journal lives only in the database.",
    );
  } else if (existsSync(journalFile)) {
    restored = await mergeJournal(
      db,
      parseJournal(readFileSync(journalFile, "utf8")),
    );
  }
  const now = new Date();
  const legacyOwner =
    process.env.POCKET_LEGACY_OWNER?.trim().toLowerCase() || null;
  const again = await applyDeletionJournal(db, { legacyOwner });
  const purged = await purgeDeletedUsers(db, now, { legacyOwner });
  const swept = await sweepExpired(db, now);

  if (journalFile !== null) {
    const temp = `${journalFile}.tmp`;
    writeFileSync(temp, formatJournal(await readJournal(db)), { mode: 0o600 });
    renameSync(temp, journalFile);
  }
  console.log(
    `accounts:purge journal restored ${restored}, re-deleted ${again.users} users and ${again.pockets} Pockets, purged ${purged.users} users and ${purged.pockets} Pockets, swept ${swept.attempts} attempts, ${swept.pairings} pairings and ${swept.parts} upload parts`,
  );
} finally {
  await db.$client.end();
}
