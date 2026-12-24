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
// With `POCKET_ACCOUNT_STATE` (the account state's file, account-state.ts),
// nothing is purged unless the database is the one that file was written from.
//
// The copy is `POCKET_DELETION_JOURNAL` (a file path, kept outside the
// database and its backups; ids and dates only). Without it the script says
// so and relies on the table alone. Logs counts only, never an email.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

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
const { isSource, parseAccountState, readAccountState } = await import(
  "../src/server/services/account-state"
);

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const journalFile = process.env.POCKET_DELETION_JOURNAL?.trim() || null;

const stateFile = process.env.POCKET_ACCOUNT_STATE?.trim() || null;

const db = createDb(url);
try {
  if (stateFile !== null) {
    const held = await readAccountState(db);
    const known =
      existsSync(stateFile) &&
      parseAccountState(readFileSync(stateFile, "utf8"));
    if (!held || !known || !isSource(known, held)) {
      console.error(
        `The database is not the one ${stateFile} was written from: nothing purged. After a restore, run account-state.sh begin-restore, then apply (deploy/README.md, section 5).`,
      );
      process.exit(1);
    }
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
