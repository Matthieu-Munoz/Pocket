// Account deletion's second half (accounts design § Leaving; local-first
// design §8.5, §16.19). `POST me/delete` only marks the user; 30 days later
// the purge (`scripts/purge-accounts.ts`, daily) deletes them, then every
// Pocket left with no member: its devices, ciphertext, key envelopes and
// pairings go with it. Cascades run parent to child only, so the Pocket
// delete is explicit. The purged ids go to `deletion_journal`, which the
// script re-applies first, so a restored dump can't bring an account back.
//
// Runs under plain Node in the purge script: no `server-only`, no `@/` paths.
import { type Db, schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";

const { users, pockets, pocketMembers, deletionJournal } = schema;

/** A deletion is purged once it is more than this old. */
export const DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

export type PurgeCounts = { users: number; pockets: number };

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const at = (date: Date) => sql`${date.toISOString()}::timestamptz`;

/** Deletes every Pocket nobody is a member of any more. */
async function deleteOrphanPockets(tx: Tx): Promise<number> {
  const deleted = await tx
    .delete(pockets)
    .where(
      sql`not exists (select 1 from ${pocketMembers} where ${pocketMembers.pocketId} = ${pockets.id})`,
    )
    .returning({ id: pockets.id });
  return deleted.length;
}

/**
 * A purged person's invitation goes too (`admin.approvals`, docs/admin): it
 * holds their address and has no link to the user.
 */
async function deleteApprovals(tx: Tx, deleted: readonly { email: string }[]) {
  for (const { email } of deleted) {
    await tx.execute(
      sql`delete from admin.approvals where email = ${email.trim().toLowerCase()}`,
    );
  }
}

/**
 * Deletes users who asked more than 30 days before `now`, journals them, then
 * their Pockets. Only the ids the delete returned are journaled: a sign-in
 * that clears the request while the purge runs keeps its row (the delete
 * re-checks it), and must not be deleted later by `applyDeletionJournal`.
 */
export async function purgeDeletedUsers(
  db: Db,
  now: Date = new Date(),
): Promise<PurgeCounts> {
  const cutoff = new Date(now.getTime() - DELETION_GRACE_MS);
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(users)
      .where(sql`${users.deletionRequestedAt} < ${at(cutoff)}`)
      .returning({ id: users.id, email: users.email });
    if (deleted.length > 0) {
      await deleteApprovals(tx, deleted);
      await tx
        .insert(deletionJournal)
        .values(deleted.map((u) => ({ userId: u.id, purgedAt: now })))
        .onConflictDoNothing();
    }
    return { users: deleted.length, pockets: await deleteOrphanPockets(tx) };
  });
}

export type JournalEntry = typeof deletionJournal.$inferSelect;

/** Every journaled id, oldest purge first. */
export async function readJournal(db: Db): Promise<JournalEntry[]> {
  return db
    .select()
    .from(deletionJournal)
    .orderBy(deletionJournal.purgedAt, deletionJournal.userId);
}

/**
 * Puts the script's own copy of the journal back into the table (a restored
 * dump may predate some purges). Returns how many rows were missing.
 */
export async function mergeJournal(
  db: Db,
  entries: readonly JournalEntry[],
): Promise<number> {
  if (entries.length === 0) return 0;
  const inserted = await db
    .insert(deletionJournal)
    .values([...entries])
    .onConflictDoNothing()
    .returning({ userId: deletionJournal.userId });
  return inserted.length;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The file copy: one `userId purgedAt` line per purged user (ids only, no email). */
export function formatJournal(entries: readonly JournalEntry[]): string {
  return entries
    .map((e) => `${e.userId} ${e.purgedAt.toISOString()}\n`)
    .join("");
}

/** Reads `formatJournal`'s text back; blank lines and `#` comments are skipped. Throws on a bad line. */
export function parseJournal(text: string): JournalEntry[] {
  const entries: JournalEntry[] = [];
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const [userId = "", at = "", ...rest] = line.split(/\s+/);
    const purgedAt = new Date(at);
    if (!UUID.test(userId) || Number.isNaN(purgedAt.getTime()) || rest.length) {
      throw new Error(`Deletion journal, line ${index + 1}: unreadable`);
    }
    entries.push({ userId: userId.toLowerCase() as Id, purgedAt });
  }
  return entries;
}

/** After a restore: deletes again every user the journal lists, then their Pockets. */
export async function applyDeletionJournal(db: Db): Promise<PurgeCounts> {
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(users)
      .where(
        sql`${users.id} in (select ${deletionJournal.userId} from ${deletionJournal})`,
      )
      .returning({ id: users.id, email: users.email });
    await deleteApprovals(tx, deleted);
    return { users: deleted.length, pockets: await deleteOrphanPockets(tx) };
  });
}
