// The daily account purge (accounts design § Leaving; local-first design
// §16.19). Run by the VPS cron:
//
//   node --env-file-if-exists=../../.env scripts/purge-accounts.ts
//
// 1. puts its own copy of the deletion journal back into the table (a
//    restored dump may predate some purges),
// 2. deletes again every journaled user a restore brought back,
// 3. purges users who asked for deletion more than 30 days ago,
// 4. writes the journal back to its copy.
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
} = await import("../src/server/services/purge-users");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const journalFile = process.env.POCKET_DELETION_JOURNAL?.trim() || null;

const db = createDb(url);
try {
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
  const again = await applyDeletionJournal(db);
  const purged = await purgeDeletedUsers(db, new Date());

  if (journalFile !== null) {
    const temp = `${journalFile}.tmp`;
    writeFileSync(temp, formatJournal(await readJournal(db)), { mode: 0o600 });
    renameSync(temp, journalFile);
  }
  console.log(
    `accounts:purge journal restored ${restored}, re-deleted ${again.users} users and ${again.pockets} Pockets, purged ${purged.users} users and ${purged.pockets} Pockets`,
  );
} finally {
  await db.$client.end();
}
