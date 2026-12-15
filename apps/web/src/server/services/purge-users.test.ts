// The purge (accounts plan, Task A3; local-first design §16.19): users who
// asked for deletion more than 30 days ago go, with their Pocket and its
// ciphertext; their ids go to `deletion_journal`, which deletes them again
// after a restore.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  applyDeletionJournal,
  formatJournal,
  type JournalEntry,
  mergeJournal,
  parseJournal,
  purgeDeletedUsers,
  readJournal,
} from "./purge-users";

const NOW = new Date("2026-12-12T03:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

async function requestDeletion(account: TestAccount, at: Date) {
  await t.db
    .update(schema.users)
    .set({ deletionRequestedAt: at })
    .where(sql`${schema.users.id} = ${account.userId}`);
}

/** An account with everything a Pocket can hold on the server. */
async function fullAccount(): Promise<TestAccount> {
  const account = await createTestAccount(t.db, {
    device: { platform: "android", label: "Pixel 8" },
    client: "mobile",
  });
  const blob = new Uint8Array([1, 2, 3, 4]);
  await t.db.insert(schema.identities).values({
    userId: account.userId,
    provider: "google",
    subject: `sub-${account.userId}`,
    emailAtLink: "x@example.fr",
  });
  await t.db.insert(schema.syncRecords).values({
    pocketId: account.pocketId,
    slot: new Uint8Array(16).fill(7),
    epoch: 1,
    hlc: "1765530000000-0000-device",
    deviceId: account.deviceId,
    seq: 1,
    blob,
    size: blob.byteLength,
  });
  await t.db.insert(schema.keyEnvelopes).values({
    pocketId: account.pocketId,
    kind: "recovery",
    epoch: 1,
    blob,
  });
  if (!account.deviceId) throw new Error("no device");
  await t.db.insert(schema.pairings).values({
    pocketId: account.pocketId,
    createdByDevice: account.deviceId,
    expiresAt: new Date(NOW.getTime() + 5 * 60 * 1000),
  });
  return account;
}

async function rowsOf(account: TestAccount) {
  const count = async (table: string, column: string, value: string) => {
    const [row] = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from ${sql.identifier(table)} where ${sql.identifier(column)} = ${value}`,
    );
    return row?.n ?? 0;
  };
  return {
    users: await count("users", "id", account.userId),
    identities: await count("identities", "user_id", account.userId),
    sessions: await count("sessions", "user_id", account.userId),
    pockets: await count("pockets", "id", account.pocketId),
    members: await count("pocket_members", "pocket_id", account.pocketId),
    devices: await count("devices", "pocket_id", account.pocketId),
    syncRecords: await count("sync_records", "pocket_id", account.pocketId),
    keyEnvelopes: await count("key_envelopes", "pocket_id", account.pocketId),
    pairings: await count("pairings", "pocket_id", account.pocketId),
  };
}

const ALL = {
  users: 1,
  identities: 1,
  sessions: 1,
  pockets: 1,
  members: 1,
  devices: 1,
  syncRecords: 1,
  keyEnvelopes: 1,
  pairings: 1,
};
const NONE = Object.fromEntries(Object.keys(ALL).map((k) => [k, 0]));

describe("purgeDeletedUsers", () => {
  it("deletes users asked more than 30 days ago with their Pocket and ciphertext, journals them, and keeps everyone else", async () => {
    const gone = await fullAccount();
    const recent = await fullAccount();
    const other = await fullAccount();
    await requestDeletion(gone, daysAgo(31));
    await requestDeletion(recent, daysAgo(29));

    expect(await purgeDeletedUsers(t.db, NOW)).toEqual({
      users: 1,
      pockets: 1,
    });
    expect(await rowsOf(gone)).toEqual(NONE);
    expect(await rowsOf(recent)).toEqual(ALL);
    expect(await rowsOf(other)).toEqual(ALL);

    const journal = await t.db.select().from(schema.deletionJournal);
    expect(journal).toEqual([{ userId: gone.userId, purgedAt: NOW }]);

    // Nothing more to do the next day.
    expect(
      await purgeDeletedUsers(t.db, new Date(NOW.getTime() + 60_000)),
    ).toEqual({ users: 0, pockets: 0 });
  });
});

describe("a purged person's invitation", () => {
  it("goes with the account, at the purge and after a restore; nobody else's does", async () => {
    const gone = await fullAccount();
    const other = await fullAccount();
    const email = async (a: TestAccount) => {
      const [u] = await t.db
        .select({ email: schema.users.email })
        .from(schema.users)
        .where(sql`${schema.users.id} = ${a.userId}`);
      return (u?.email ?? "").toLowerCase();
    };
    const goneEmail = await email(gone);
    const otherEmail = await email(other);
    const approve = () =>
      t.db.execute(
        sql`insert into admin.approvals(email) values(${goneEmail}),(${otherEmail}) on conflict do nothing`,
      );
    const approved = async () =>
      (
        await t.db.execute<{ email: string }>(
          sql`select email from admin.approvals order by email`,
        )
      ).map((r) => r.email);
    await approve();
    await requestDeletion(gone, daysAgo(31));
    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(sql`${schema.users.id} = ${gone.userId}`);
    if (!user) throw new Error("setup");
    await purgeDeletedUsers(t.db, NOW);
    expect(await approved()).toEqual([otherEmail]);

    await t.db.insert(schema.users).values(user);
    await approve();
    await applyDeletionJournal(t.db);
    expect(await approved()).toEqual([otherEmail]);
  });
});

describe("purgeDeletedUsers against a sign-in at the same moment", () => {
  it("journals only the users it deleted: a sign-in that cancels between its read and its delete keeps the account", async () => {
    const back = await fullAccount();
    await requestDeletion(back, daysAgo(31));
    const journalBefore = await readJournal(t.db);

    // signIn's update, not yet committed: it holds the row, so the purge
    // reads the old deletion date and its delete waits for this commit.
    let purge: Promise<unknown> | undefined;
    await t.db.transaction(async (tx) => {
      await tx
        .update(schema.users)
        .set({ deletionRequestedAt: null })
        .where(sql`${schema.users.id} = ${back.userId}`);
      purge = purgeDeletedUsers(t.db, NOW);
      await waitForLockWait();
    });
    expect(await purge).toEqual({ users: 0, pockets: 0 });

    expect(await rowsOf(back)).toEqual(ALL);
    expect(await readJournal(t.db)).toEqual(journalBefore);
    // The purge script's next run starts by re-applying the journal.
    await applyDeletionJournal(t.db);
    expect(await rowsOf(back)).toEqual(ALL);
  });
});

/** Until a statement in this database waits on a row lock. */
async function waitForLockWait() {
  for (let i = 0; i < 200; i++) {
    const [row] = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if ((row?.n ?? 0) > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("the purge never waited on the row lock");
}

describe("applyDeletionJournal", () => {
  it("deletes again a purged user a restored dump brought back", async () => {
    const gone = await fullAccount();
    await requestDeletion(gone, daysAgo(40));
    // What the dump holds before the purge.
    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(sql`${schema.users.id} = ${gone.userId}`);
    const [pocket] = await t.db
      .select()
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${gone.pocketId}`);
    if (!user || !pocket) throw new Error("setup");
    await purgeDeletedUsers(t.db, NOW);
    expect(await rowsOf(gone)).toEqual(NONE);

    // The restore: the old rows come back (the journal survives, as the
    // purge script re-applies it from its own copy after a restore).
    await t.db.insert(schema.users).values(user);
    await t.db.insert(schema.pockets).values(pocket);
    await t.db
      .insert(schema.pocketMembers)
      .values({ pocketId: pocket.id, userId: user.id });
    const kept = await fullAccount();

    expect(await applyDeletionJournal(t.db)).toEqual({ users: 1, pockets: 1 });
    expect(await rowsOf(gone)).toEqual(NONE);
    expect(await rowsOf(kept)).toEqual(ALL);
    expect(await applyDeletionJournal(t.db)).toEqual({ users: 0, pockets: 0 });
  });

  it("restores the journal from the script's own copy when the dump is older than the purge", async () => {
    const gone = await fullAccount();
    await requestDeletion(gone, daysAgo(40));
    const [user] = await t.db
      .select()
      .from(schema.users)
      .where(sql`${schema.users.id} = ${gone.userId}`);
    const [pocket] = await t.db
      .select()
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${gone.pocketId}`);
    if (!user || !pocket) throw new Error("setup");
    await purgeDeletedUsers(t.db, NOW);
    const copy = formatJournal(await readJournal(t.db));

    // A dump from before the purge: the user is back, the journal has no row.
    await t.db.delete(schema.deletionJournal);
    await t.db.insert(schema.users).values(user);
    await t.db.insert(schema.pockets).values(pocket);
    await t.db
      .insert(schema.pocketMembers)
      .values({ pocketId: pocket.id, userId: user.id });

    expect(await mergeJournal(t.db, parseJournal(copy))).toBe(
      (await t.db.select().from(schema.deletionJournal)).length,
    );
    expect(await applyDeletionJournal(t.db)).toEqual({ users: 1, pockets: 1 });
    expect(await rowsOf(gone)).toEqual(NONE);
  });
});

describe("the journal's file copy", () => {
  it("is one `userId purgedAt` line per purged user, and reads back", () => {
    const entries: JournalEntry[] = [
      {
        userId: "0193f9a0-0000-7000-8000-000000000001" as Id,
        purgedAt: new Date("2026-12-12T03:00:00.000Z"),
      },
    ];
    const text = formatJournal(entries);
    expect(text).toBe(
      "0193f9a0-0000-7000-8000-000000000001 2026-12-12T03:00:00.000Z\n",
    );
    expect(parseJournal(`${text}\n# a comment\n`)).toEqual(entries);
    expect(() => parseJournal("not-an-id 2026-12-12\n")).toThrow();
  });
});
