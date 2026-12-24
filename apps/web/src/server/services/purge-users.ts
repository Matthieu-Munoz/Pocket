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
import { deleteLegacyRows } from "../legacy/tables";

const {
  authAttempts,
  deletionJournal,
  identities,
  pairings,
  pocketMembers,
  pockets,
  syncOps,
  syncParts,
  users,
} = schema;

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

type Doomed = {
  id: Id;
  email: string;
  addresses: string[];
  /** Whether they own a Pocket. */
  owner: boolean;
};

/**
 * The users `where` selects, locked, with every address their account is
 * known by: the current one and the one each identity was linked with (a
 * returning sign-in replaces the current one with Google's). A row that no
 * longer matches once its lock is granted isn't returned.
 */
async function lockUsers(
  tx: Tx,
  where: ReturnType<typeof sql>,
): Promise<Doomed[]> {
  const rows = await tx
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(where)
    .for("update");
  if (rows.length === 0) return [];
  const links = await tx
    .select({ userId: identities.userId, email: identities.emailAtLink })
    .from(identities)
    .where(sql`${identities.userId} in ${rows.map((u) => u.id)}`);
  const owners = await tx
    .select({ userId: pocketMembers.userId })
    .from(pocketMembers)
    .where(
      sql`${pocketMembers.userId} in ${rows.map((u) => u.id)} and ${pocketMembers.role} = 'owner'`,
    );
  return rows.map(({ id, email }) => ({
    id,
    email: email.trim().toLowerCase(),
    owner: owners.some((o) => o.userId === id),
    addresses: [
      ...new Set(
        [
          email,
          ...links.filter((l) => l.userId === id).map((l) => l.email),
        ].map((address) => address.trim().toLowerCase()),
      ),
    ],
  }));
}

/**
 * Deletes locked users and what has no link to them: their invitations
 * (`admin.approvals`, docs/admin), kept by address, and, when the legacy
 * tables' owner is among them (as `isLegacyOwner`: the current address, on an
 * account that owns its Pocket), the budget in clear those tables hold.
 */
async function deleteUsers(
  tx: Tx,
  doomed: readonly Doomed[],
  legacyOwner: string | null,
): Promise<void> {
  if (doomed.length === 0) return;
  await tx.delete(users).where(sql`${users.id} in ${doomed.map((u) => u.id)}`);
  const addresses = [...new Set(doomed.flatMap((u) => u.addresses))];
  await tx.execute(
    sql`delete from admin.approvals where email in ${addresses}`,
  );
  if (!doomed.some((u) => u.owner && u.email === legacyOwner)) return;
  await deleteLegacyRows(tx);
  await tx.delete(syncOps);
}

export type PurgeOptions = {
  /** The legacy tables' owner, lower case: their purge clears the tables. Null clears nothing. */
  legacyOwner?: string | null;
};

/**
 * Deletes users who asked more than 30 days before `now`, journals them, then
 * their Pockets. The rows are locked first and only those are deleted and
 * journaled: a sign-in that clears the request while the purge runs keeps its
 * row, and must not be deleted later by `applyDeletionJournal`.
 */
export async function purgeDeletedUsers(
  db: Db,
  now: Date = new Date(),
  opts: PurgeOptions = {},
): Promise<PurgeCounts> {
  const cutoff = new Date(now.getTime() - DELETION_GRACE_MS);
  return db.transaction(async (tx) => {
    const doomed = await lockUsers(
      tx,
      sql`${users.deletionRequestedAt} < ${at(cutoff)}`,
    );
    await deleteUsers(tx, doomed, opts.legacyOwner ?? null);
    if (doomed.length > 0) {
      await tx
        .insert(deletionJournal)
        .values(doomed.map((u) => ({ userId: u.id, purgedAt: now })))
        .onConflictDoNothing();
    }
    return { users: doomed.length, pockets: await deleteOrphanPockets(tx) };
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
export async function applyDeletionJournal(
  db: Db,
  opts: PurgeOptions = {},
): Promise<PurgeCounts> {
  return db.transaction(async (tx) => {
    const doomed = await lockUsers(
      tx,
      sql`${users.id} in (select ${deletionJournal.userId} from ${deletionJournal})`,
    );
    await deleteUsers(tx, doomed, opts.legacyOwner ?? null);
    return { users: doomed.length, pockets: await deleteOrphanPockets(tx) };
  });
}

export type SweepCounts = { attempts: number; pairings: number; parts: number };

const dayBefore = (now: Date) => new Date(now.getTime() - 24 * 60 * 60 * 1000);

/** Sign-in attempts are kept 24 hours (the privacy page): run every 15 minutes with the account state's export. */
export async function sweepAttempts(
  db: Db,
  now: Date = new Date(),
): Promise<number> {
  const swept = await db.execute(
    sql`delete from ${authAttempts} where ${authAttempts.at} < ${at(dayBefore(now))}`,
  );
  return swept.count;
}

/**
 * What is kept for a short time only, deleted without waiting for the next
 * request to do it: sign-in attempts and unfinished uploads after 24 hours,
 * pairings once expired.
 */
export async function sweepExpired(
  db: Db,
  now: Date = new Date(),
): Promise<SweepCounts> {
  const dayAgo = dayBefore(now);
  const deleted = async (query: ReturnType<typeof sql>) =>
    (await db.execute(query)).count;
  return {
    attempts: await sweepAttempts(db, now),
    pairings: await deleted(
      sql`delete from ${pairings} where ${pairings.expiresAt} < ${at(now)}`,
    ),
    // Read through the row: before migration 0016 (a rollback) the table has
    // no `created_at`, and none of its rows is old.
    parts: await deleted(
      sql`delete from ${syncParts} where (to_jsonb(${syncParts}) - 'blob' ->> 'created_at')::timestamptz < ${at(dayAgo)}`,
    ),
  };
}
