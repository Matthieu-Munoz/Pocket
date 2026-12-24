// The account state outlives a restore (security round, SD9). Each case takes
// a "dump" (a copy of the database), lets the live one move on, exports it,
// then applies the export to the copy, as deploy/README.md § 5 does with a
// real one (deploy/admin/restore.test.sh runs that with pg_dump).
import { execFile } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  type AccountState,
  applyAccountState,
  carryOver,
  fillCarried,
  formatAccountState,
  losses,
  newestOfEach,
  nextMark,
  parseAccountState,
  readAccountState,
  readState,
} from "./account-state";

const DAY = 24 * 60 * 60 * 1000;
const { devices, keyEnvelopes, pockets, sessions, syncRecords, users } = schema;

const opened: TestDb[] = [];
afterEach(async () => {
  for (const t of opened.splice(0)) await t.drop();
});
async function open(template?: string): Promise<TestDb> {
  const t = await createTestDb(template ? { template } : {});
  opened.push(t);
  return t;
}

/** `setup` runs before the dump, `after` on the live database only; answers the restored copy and the export. */
async function restored<T>(
  setup: (db: Db) => Promise<T>,
  after: (db: Db, world: T) => Promise<void>,
): Promise<{ db: Db; state: AccountState; world: T; url: string }> {
  const before = await createTestDb();
  let world: T;
  try {
    world = await setup(before.db);
  } finally {
    await before.close();
  }
  const live = await open(before.name);
  const dump = await open(before.name);
  await dropDb(live, before.name);
  await after(live.db, world);
  const state = await marked(live.db);
  // As the file: nothing passes that the text doesn't carry.
  return {
    db: dump.db,
    state: parseAccountState(formatAccountState(state)),
    world,
    url: dump.url,
  };
}
async function dropDb(from: TestDb, name: string) {
  await from.db.execute(sql.raw(`drop database "${name}" with (force)`));
}
async function exported(db: Db): Promise<AccountState> {
  const state = await readAccountState(db);
  if (!state) throw new Error("no accounts");
  return state;
}
/** As a file written now: later than any database not marked since. */
async function marked(db: Db): Promise<AccountState> {
  const state = await exported(db);
  return { ...state, mark: nextMark(state) };
}

const verifier = (n: number) => new Uint8Array(32).fill(n);
const phone = { platform: "android" as const, label: "Pixel 8" };

async function pocketWith(
  db: Db,
  account: TestAccount,
  epoch: number,
  slot = 7,
): Promise<void> {
  const blob = new Uint8Array([1, 2, 3, 4]);
  await db.insert(syncRecords).values({
    pocketId: account.pocketId,
    slot: new Uint8Array(16).fill(slot),
    epoch,
    hlc: "1765530000000-0000-device",
    deviceId: account.deviceId,
    seq: 1,
    blob,
    size: blob.byteLength,
  });
  await db.insert(keyEnvelopes).values({
    pocketId: account.pocketId,
    kind: "recovery",
    epoch,
    blob,
  });
}
const pocketOf = async (db: Db, id: TestAccount["pocketId"]) => {
  const [row] = await db
    .select()
    .from(pockets)
    .where(sql`${pockets.id} = ${id}`);
  if (!row) throw new Error("no pocket");
  return row;
};
const deviceOf = async (db: Db, id: TestAccount["deviceId"]) => {
  const [row] = await db
    .select()
    .from(devices)
    .where(sql`${devices.id} = ${id}`);
  if (!row) throw new Error("no device");
  return row;
};
const epochsOf = async (db: Db, id: TestAccount["pocketId"]) => ({
  records: (
    await db
      .select({ epoch: syncRecords.epoch })
      .from(syncRecords)
      .where(sql`${syncRecords.pocketId} = ${id}`)
  ).map((r) => r.epoch),
  envelopes: (
    await db
      .select({ epoch: keyEnvelopes.epoch })
      .from(keyEnvelopes)
      .where(sql`${keyEnvelopes.pocketId} = ${id}`)
  ).map((r) => r.epoch),
});

describe("after a restore, the account state is the live one again", () => {
  it("ends every session, and removes again the devices removed since the dump", async () => {
    const { db, state, world } = await restored(
      async (db) => ({
        removed: await createTestAccount(db, { device: phone }),
        kept: await createTestAccount(db, { device: phone }),
      }),
      async (db, { removed }) => {
        await db
          .update(devices)
          .set({ revokedAt: new Date() })
          .where(sql`${devices.id} = ${removed.deviceId}`);
      },
    );
    expect(await db.select().from(sessions)).toHaveLength(2);
    const counts = await applyAccountState(db, [state]);
    expect(counts).toMatchObject({ sessions: 2, devicesRemoved: 1 });
    expect(await db.select().from(sessions)).toEqual([]);
    expect(
      (await deviceOf(db, world.removed.deviceId)).revokedAt,
    ).not.toBeNull();
    expect((await deviceOf(db, world.kept.deviceId)).revokedAt).toBeNull();
  });

  it("restores deletion requests, cancellations and suspensions made since the dump", async () => {
    const asked = new Date(Date.now() - 31 * DAY);
    const { db, state, world } = await restored(
      async (db) => {
        const cancelled = await createTestAccount(db);
        await db
          .update(users)
          .set({ deletionRequestedAt: asked })
          .where(sql`${users.id} = ${cancelled.userId}`);
        return {
          cancelled,
          requested: await createTestAccount(db),
          suspended: await createTestAccount(db),
          lifted: await suspend(db, await createTestAccount(db)),
        };
      },
      async (db, w) => {
        await db
          .update(users)
          .set({ deletionRequestedAt: null })
          .where(sql`${users.id} = ${w.cancelled.userId}`);
        await db
          .update(users)
          .set({ deletionRequestedAt: new Date() })
          .where(sql`${users.id} = ${w.requested.userId}`);
        await suspend(db, w.suspended);
        await db.execute(
          sql`delete from admin.suspensions where user_id = ${w.lifted.userId}`,
        );
      },
    );
    const counts = await applyAccountState(db, [state]);
    expect(counts).toMatchObject({
      requestsRestored: 1,
      requestsCancelled: 1,
      suspended: 1,
      // Not lifted by itself: the operator is told.
      suspensionsToCheck: 1,
    });
    const after = await exported(db);
    const user = (a: TestAccount) => after.users.find((u) => u.id === a.userId);
    expect(user(world.cancelled)?.deletionRequestedAt).toBeNull();
    expect(user(world.requested)?.deletionRequestedAt).toBe(
      state.users.find((u) => u.id === world.requested.userId)
        ?.deletionRequestedAt,
    );
    expect(user(world.suspended)?.suspendedAt).not.toBeNull();
  });

  it("leaves a deletion request the dump holds from after the export", async () => {
    const live = await open();
    const account = await createTestAccount(live.db);
    const state = await exported(live.db);
    await live.db
      .update(users)
      .set({ deletionRequestedAt: new Date() })
      .where(sql`${users.id} = ${account.userId}`);
    expect(await applyAccountState(live.db, [state])).toMatchObject({
      requestsCancelled: 0,
    });
    expect(
      (await exported(live.db)).users[0]?.deletionRequestedAt,
    ).not.toBeNull();
  });

  it("raises the key epoch: the retired key's rows and envelopes go, and every device pulls from the start", async () => {
    const { db, state, world } = await restored(
      async (db) => {
        const account = await createTestAccount(db, { device: phone });
        await pocketWith(db, account, 1);
        await db
          .update(pockets)
          .set({ keyVerifier: verifier(1), lastSeq: 1 })
          .where(sql`${pockets.id} = ${account.pocketId}`);
        await db.update(devices).set({
          pullReceipt: "0193f9a0-0000-4000-8000-000000000001",
          pulledSeq: 1,
        });
        const other = await createTestAccount(db, { device: phone });
        await pocketWith(db, other, 1);
        return { account, other };
      },
      async (db, { account }) => {
        await db
          .update(pockets)
          .set({ keyEpoch: 2, keyVerifier: verifier(2) })
          .where(sql`${pockets.id} = ${account.pocketId}`);
      },
    );
    expect(await applyAccountState(db, [state])).toMatchObject({
      epochsRaised: 1,
    });
    const pocket = await pocketOf(db, world.account.pocketId);
    expect(pocket).toMatchObject({
      keyEpoch: 2,
      pendingKeyEpoch: null,
      keyVerifier: verifier(2),
    });
    expect(await epochsOf(db, world.account.pocketId)).toEqual({
      records: [],
      envelopes: [],
    });
    expect(await deviceOf(db, world.account.deviceId)).toMatchObject({
      pullReceipt: null,
      pulledSeq: 0,
    });
    // Nobody else's Pocket moves.
    expect(await epochsOf(db, world.other.pocketId)).toEqual({
      records: [1],
      envelopes: [1],
    });
  });

  it("keeps the next key's rows of a dump taken during the rotation, and only when it is that key", async () => {
    for (const same of [true, false]) {
      const { db, state, world } = await restored(
        async (db) => {
          const account = await createTestAccount(db, { device: phone });
          await pocketWith(db, account, 1, 1);
          await pocketWith(db, account, 2, 2);
          await db.update(pockets).set({
            keyVerifier: verifier(1),
            pendingKeyEpoch: 2,
            pendingKeyVerifier: verifier(2),
            pendingKeyDeviceId: account.deviceId,
          });
          return account;
        },
        async (db) => {
          await db.update(pockets).set({
            keyEpoch: 2,
            keyVerifier: verifier(same ? 2 : 3),
            pendingKeyEpoch: null,
            pendingKeyVerifier: null,
            pendingKeyDeviceId: null,
          });
        },
      );
      await applyAccountState(db, [state]);
      const kept = same ? [2] : [];
      expect(await epochsOf(db, world.pocketId)).toEqual({
        records: kept,
        envelopes: kept,
      });
      expect(await pocketOf(db, world.pocketId)).toMatchObject({
        keyEpoch: 2,
        keyVerifier: verifier(same ? 2 : 3),
        pendingKeyEpoch: null,
        pendingKeyVerifier: null,
        pendingKeyDeviceId: null,
      });
    }
  });

  it("ends a rotation whose device was removed since", async () => {
    const { db, state, world } = await restored(
      async (db) => {
        const account = await createTestAccount(db, { device: phone });
        await pocketWith(db, account, 1, 1);
        await pocketWith(db, account, 2, 2);
        await db.update(pockets).set({
          pendingKeyEpoch: 2,
          pendingKeyVerifier: verifier(2),
          pendingKeyDeviceId: account.deviceId,
        });
        return account;
      },
      async (db) => {
        await db.update(devices).set({ revokedAt: new Date() });
      },
    );
    await applyAccountState(db, [state]);
    expect(await pocketOf(db, world.pocketId)).toMatchObject({
      keyEpoch: 1,
      pendingKeyEpoch: null,
      pendingKeyVerifier: null,
    });
    expect(await epochsOf(db, world.pocketId)).toEqual({
      records: [1],
      envelopes: [1],
    });
  });

  it("sets the verifier confirmed since the dump", async () => {
    const { db, state, world } = await restored(
      (db) => createTestAccount(db),
      async (db) => {
        await db.update(pockets).set({ keyVerifier: verifier(9) });
      },
    );
    await applyAccountState(db, [state]);
    expect((await pocketOf(db, world.pocketId)).keyVerifier).toEqual(
      verifier(9),
    );
  });

  it("turns sync off again: the server copy goes, the home and the stopped copies are the live ones", async () => {
    const { db, state, world } = await restored(
      async (db) => {
        const account = await createTestAccount(db, { device: phone });
        await pocketWith(db, account, 1);
        const [browser] = await db
          .insert(devices)
          .values({
            pocketId: account.pocketId,
            userId: account.userId,
            platform: "web",
            label: "Firefox",
            publicKey: new Uint8Array(32),
          })
          .returning({ id: devices.id });
        return { ...account, browser: browser?.id ?? null };
      },
      async (db, w) => {
        await db
          .update(pockets)
          .set({ syncMode: "local", homeDeviceId: w.deviceId, lastSeq: 1 });
        await db
          .update(devices)
          .set({ stoppedAt: new Date() })
          .where(sql`${devices.id} = ${w.browser}`);
        await db
          .update(devices)
          .set({ homeKeyVerifier: verifier(4) })
          .where(sql`${devices.id} = ${w.deviceId}`);
      },
    );
    expect(await applyAccountState(db, [state])).toMatchObject({
      syncTurnedOff: 1,
      homesMissing: 0,
      copiesStopped: 1,
    });
    expect(await pocketOf(db, world.pocketId)).toMatchObject({
      syncMode: "local",
      homeDeviceId: world.deviceId,
      lastSeq: 1,
    });
    expect(await epochsOf(db, world.pocketId)).toEqual({
      records: [],
      envelopes: [],
    });
    expect((await deviceOf(db, world.browser)).stoppedAt).not.toBeNull();
    expect(await deviceOf(db, world.deviceId)).toMatchObject({
      stoppedAt: null,
      homeKeyVerifier: verifier(4),
    });
  });

  it("turns sync off with no home when the dump doesn't have that phone", async () => {
    const { db, state, world } = await restored(
      async (db) => {
        const account = await createTestAccount(db, { device: phone });
        await pocketWith(db, account, 1);
        return account;
      },
      async (db, w) => {
        const [next] = await db
          .insert(devices)
          .values({
            pocketId: w.pocketId,
            userId: w.userId,
            platform: "android",
            label: "Pixel 9",
            publicKey: new Uint8Array(32),
          })
          .returning({ id: devices.id });
        await db
          .update(pockets)
          .set({ syncMode: "local", homeDeviceId: next?.id ?? null });
      },
    );
    expect(await applyAccountState(db, [state])).toMatchObject({
      syncTurnedOff: 1,
      homesMissing: 1,
    });
    expect(await pocketOf(db, world.pocketId)).toMatchObject({
      syncMode: "local",
      homeDeviceId: null,
    });
    expect((await epochsOf(db, world.pocketId)).records).toEqual([]);
  });

  it("moves forward only, and a second run changes nothing", async () => {
    const live = await open();
    const account = await createTestAccount(live.db, { device: phone });
    await pocketWith(live.db, account, 1);
    const old = await marked(live.db);
    await live.db
      .update(pockets)
      .set({ keyEpoch: 3, keyVerifier: verifier(3) });
    await live.db.update(devices).set({ revokedAt: new Date() });
    await suspend(live.db, account);
    await applyAccountState(live.db, [old]);
    const once = await exported(live.db);
    expect(once.pockets[0]).toMatchObject({ keyEpoch: 3 });
    expect(once.devices[0]?.revokedAt).not.toBeNull();
    expect(once.users[0]?.suspendedAt).not.toBeNull();
    const again = await applyAccountState(live.db, [once]);
    expect(Object.values(again).every((n) => n === 0)).toBe(true);
    expect({ ...(await exported(live.db)), exportedAt: "" }).toEqual({
      ...once,
      exportedAt: "",
    });
  });
});

describe("sync turned on since the dump, and homes that are gone", () => {
  /** Sync off in the dump, `deviceId` its home and `browser` stopped. */
  async function offAtHome(db: Db) {
    const account = await createTestAccount(db, { device: phone });
    const [browser] = await db
      .insert(devices)
      .values({
        pocketId: account.pocketId,
        userId: account.userId,
        platform: "web",
        label: "Firefox",
        publicKey: new Uint8Array(32),
        stoppedAt: new Date(),
        pullReceipt: "0193f9a0-0000-4000-8000-000000000001",
        pulledSeq: 4,
      })
      .returning({ id: devices.id });
    await db.update(pockets).set({
      syncMode: "local",
      homeDeviceId: account.deviceId,
      keyVerifier: verifier(1),
      lastSeq: 4,
    });
    return { ...account, browser: browser?.id ?? null };
  }

  it("turns sync on again, with the live key and marks, and every device sends all again", async () => {
    const { db, state, world } = await restored(offAtHome, async (db) => {
      await db.update(pockets).set({
        syncMode: "cloud",
        homeDeviceId: null,
        keyEpoch: 2,
        keyVerifier: verifier(2),
      });
      await db.update(devices).set({ stoppedAt: null });
    });
    expect(await applyAccountState(db, [state])).toMatchObject({
      syncTurnedOn: 1,
      syncTurnedOff: 0,
      homesMissing: 0,
    });
    expect(await pocketOf(db, world.pocketId)).toMatchObject({
      syncMode: "cloud",
      homeDeviceId: null,
      keyEpoch: 2,
      keyVerifier: verifier(2),
    });
    expect(await deviceOf(db, world.browser)).toMatchObject({
      stoppedAt: null,
      pullReceipt: null,
      pulledSeq: 0,
    });
    expect(await applyAccountState(db, [state])).toMatchObject({
      syncTurnedOn: 0,
    });
  });

  it("clears and counts a home that was removed", async () => {
    const { db, state, world } = await restored(offAtHome, async (db, w) => {
      await db
        .update(devices)
        .set({ revokedAt: new Date() })
        .where(sql`${devices.id} = ${w.deviceId}`);
    });
    expect(await applyAccountState(db, [state])).toMatchObject({
      devicesRemoved: 1,
      homesMissing: 1,
      syncTurnedOff: 0,
    });
    expect(await pocketOf(db, world.pocketId)).toMatchObject({
      syncMode: "local",
      homeDeviceId: null,
    });
  });
});

describe("what the database has beyond the file stays", () => {
  it("a dump later than the file keeps its mode, marks, requests and lifted suspensions", async () => {
    const live = await open();
    const account = await createTestAccount(live.db, { device: phone });
    await live.db.update(pockets).set({
      syncMode: "local",
      homeDeviceId: account.deviceId,
    });
    await live.db.update(devices).set({ stoppedAt: new Date() });
    await live.db.update(users).set({ deletionRequestedAt: new Date() });
    await suspend(live.db, account);
    const file = await marked(live.db);
    // An export after the file, then all of it undone.
    await live.db.execute(
      sql.raw(
        `comment on table users is 'account state ${(file.mark?.count ?? 0) + 1} ${account.userId}'`,
      ),
    );
    await live.db
      .update(pockets)
      .set({ syncMode: "cloud", homeDeviceId: null });
    await live.db.update(devices).set({ stoppedAt: null });
    await live.db.update(users).set({ deletionRequestedAt: null });
    await live.db.execute(sql`delete from admin.suspensions`);
    await pocketWith(live.db, account, 1);
    const before = await exported(live.db);
    await applyAccountState(live.db, [file]);
    expect({ ...(await exported(live.db)), exportedAt: "" }).toEqual({
      ...before,
      exportedAt: "",
    });
    expect((await epochsOf(live.db, account.pocketId)).records).toEqual([1]);
  });

  it("sync stays on at a higher epoch", async () => {
    const live = await open();
    const account = await createTestAccount(live.db, { device: phone });
    await live.db.update(pockets).set({
      syncMode: "local",
      homeDeviceId: account.deviceId,
    });
    const file = await marked(live.db);
    await live.db
      .update(pockets)
      .set({ syncMode: "cloud", homeDeviceId: null, keyEpoch: 2 });
    expect(await applyAccountState(live.db, [file])).toMatchObject({
      syncTurnedOff: 0,
    });
    expect(await pocketOf(live.db, account.pocketId)).toMatchObject({
      syncMode: "cloud",
      keyEpoch: 2,
    });
  });

  it("a row taken from an earlier file is compared with that file's date and mark", async () => {
    const live = await open();
    const account = await createTestAccount(live.db);
    await live.db.update(users).set({ deletionRequestedAt: new Date() });
    const earlier = await marked(live.db);
    await live.db.execute(
      sql.raw(
        `comment on table users is 'account state ${(earlier.mark?.count ?? 0) + 1} ${account.userId}'`,
      ),
    );
    await live.db.update(users).set({ deletionRequestedAt: null });
    const newest: AccountState = {
      ...(await marked(live.db)),
      users: [],
      mark: { count: (earlier.mark?.count ?? 0) + 2, id: account.userId },
    };
    await applyAccountState(live.db, newestOfEach([newest, earlier]));
    expect((await exported(live.db)).users[0]?.deletionRequestedAt).toBeNull();
  });
});

describe("the columns a database may not have", () => {
  const drop = (db: Db, table: string, column: string) =>
    db.execute(sql.raw(`alter table ${table} drop column if exists ${column}`));
  const add = (db: Db, table: string, column: string, type: string) =>
    db.execute(
      sql.raw(
        `alter table ${table} add column if not exists ${column} ${type}`,
      ),
    );

  it("a former home's key comes back with its epoch, where the column exists", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    await drop(live.db, "devices", "home_key_epoch");
    expect((await exported(live.db)).devices[0]).not.toHaveProperty(
      "homeKeyEpoch",
    );
    const file = await marked(live.db);
    for (const d of file.devices) {
      d.homeKeyVerifier = "04".repeat(32);
      d.homeKeyEpoch = 3;
    }
    await applyAccountState(live.db, [file]);
    expect((await exported(live.db)).devices[0]?.homeKeyVerifier).toBe(
      "04".repeat(32),
    );
    await add(live.db, "devices", "home_key_epoch", "integer");
    await applyAccountState(live.db, [file]);
    expect((await exported(live.db)).devices[0]).toMatchObject({
      homeKeyVerifier: "04".repeat(32),
      homeKeyEpoch: 3,
    });
  });

  it("a former home's key cleared since the dump is cleared again, only when the file says so", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    await add(live.db, "devices", "home_key_epoch", "integer");
    const set = () =>
      live.db.execute(
        sql`update devices set home_key_verifier = decode(${"04".repeat(32)}, 'hex'), home_key_epoch = 3`,
      );
    const held = async () => {
      const [device] = (await exported(live.db)).devices;
      return [device?.homeKeyVerifier, device?.homeKeyEpoch];
    };
    const cleared = await marked(live.db);
    expect(cleared.devices[0]).toMatchObject({
      homeKeyVerifier: null,
      homeKeyEpoch: null,
    });
    const absent = parseAccountState(formatAccountState(cleared));
    for (const d of absent.devices) {
      delete d.homeKeyVerifier;
      delete d.homeKeyEpoch;
    }
    await set();
    const kept = await held();
    expect(kept).toEqual(["04".repeat(32), 3]);

    await applyAccountState(live.db, [absent]);
    expect(await held()).toEqual(kept);
    // A dump taken since that export: the key is the later one.
    const same = {
      ...cleared,
      mark: { count: 7, id: "0193f9a0-0000-7000-8000-000000000001" },
    };
    await live.db.execute(
      sql.raw(`comment on table users is 'account state 7 ${same.mark.id}'`),
    );
    await applyAccountState(live.db, [same]);
    expect(await held()).toEqual(kept);

    await applyAccountState(live.db, [cleared]);
    expect(await held()).toEqual([null, null]);
  });

  it("a home that hasn't shown its key keeps its epoch, zero and below included", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    await add(live.db, "devices", "home_key_epoch", "integer");
    const pair = async () => {
      const [d] = (await exported(live.db)).devices;
      return [d?.homeKeyVerifier, d?.homeKeyEpoch];
    };
    const put = (verifier: string | null, epoch: number | null) =>
      live.db.execute(
        sql`update devices set home_key_verifier = decode(${verifier}::text, 'hex'), home_key_epoch = ${epoch}::int`,
      );
    const key = "04".repeat(32);
    for (const epoch of [3, 0, -2]) {
      for (const verifier of [null, key]) {
        await put(verifier, epoch);
        const file = parseAccountState(
          formatAccountState(await marked(live.db)),
        );
        await put("05".repeat(32), 9);
        await applyAccountState(live.db, [file]);
        expect(await pair()).toEqual([verifier, epoch]);
      }
    }
  });

  it("without the epoch in the file, a cleared key clears it and the same key keeps it", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    await add(live.db, "devices", "home_key_epoch", "integer");
    const key = "04".repeat(32);
    const apply = async (homeKeyVerifier: string | null) => {
      await live.db.execute(
        sql`update devices set home_key_verifier = decode(${key}, 'hex'), home_key_epoch = 3`,
      );
      const file = await marked(live.db);
      for (const d of file.devices) {
        d.homeKeyVerifier = homeKeyVerifier;
        delete d.homeKeyEpoch;
      }
      await applyAccountState(live.db, [file]);
      const [d] = (await exported(live.db)).devices;
      return [d?.homeKeyVerifier, d?.homeKeyEpoch];
    };
    expect(await apply(null)).toEqual([null, null]);
    expect(await apply(key)).toEqual([key, 3]);
    expect(await apply("05".repeat(32))).toEqual(["05".repeat(32), null]);
  });

  it("a rollback carries an epoch without its key, and gives it back", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    await add(live.db, "devices", "home_key_epoch", "integer");
    await live.db.execute(sql`update devices set home_key_epoch = 0`);
    const before = await exported(live.db);
    await drop(live.db, "devices", "home_key_verifier");
    await drop(live.db, "devices", "home_key_epoch");
    const older = await exported(live.db);
    carryOver(before, older);
    expect(older.devices).toEqual(before.devices);
    await add(live.db, "devices", "home_key_verifier", "bytea");
    await add(live.db, "devices", "home_key_epoch", "integer");
    await live.db.transaction(async (tx) => {
      const state = await readState(tx);
      if (!state) throw new Error("no accounts");
      await fillCarried(tx, older, state);
      expect(state.devices).toEqual(before.devices);
    });
    expect((await exported(live.db)).devices).toEqual(before.devices);
  });

  it("the file keeps the verifiers through a rollback, and gives them back once the columns are there", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    const moved = await createTestAccount(live.db, { device: phone });
    await add(live.db, "devices", "home_key_epoch", "integer");
    await live.db.update(pockets).set({ keyVerifier: verifier(1) });
    await live.db.update(devices).set({ homeKeyVerifier: verifier(2) });
    await live.db.execute(sql`update devices set home_key_epoch = 5`);
    const before = await exported(live.db);

    const columns = [
      ["pockets", "key_verifier", "bytea"],
      ["devices", "home_key_verifier", "bytea"],
      ["devices", "home_key_epoch", "integer"],
    ] as const;
    for (const [table, column] of columns) await drop(live.db, table, column);
    // Twice: the second export reads the first's file.
    const first = await exported(live.db);
    carryOver(before, first);
    const second = await exported(live.db);
    carryOver(first, second);
    expect(second.carried?.sort()).toEqual([
      "homeKeyEpoch",
      "homeKeyVerifier",
      "keyVerifier",
    ]);
    expect(second.pockets).toEqual(before.pockets);
    expect(second.devices).toEqual(before.devices);

    for (const [table, column, type] of columns) {
      await add(live.db, table, column, type);
    }
    // The older code replaced this one's key.
    await live.db
      .update(pockets)
      .set({ keyEpoch: 2 })
      .where(sql`${pockets.id} = ${moved.pocketId}`);
    await live.db.transaction(async (tx) => {
      const state = await readState(tx);
      if (!state) throw new Error("no accounts");
      await fillCarried(tx, second, state);
    });
    const after = await exported(live.db);
    expect(after.devices).toEqual(before.devices);
    expect(after.pockets).toEqual(
      before.pockets.map((p) =>
        p.id === moved.pocketId ? { ...p, keyEpoch: 2, keyVerifier: null } : p,
      ),
    );
  });
});

describe("a database older than the code", () => {
  it("exports and applies without the columns of migration 0016", async () => {
    const live = await open();
    const account = await createTestAccount(live.db, { device: phone });
    await pocketWith(live.db, account, 1);
    for (const [table, columns] of [
      ["pockets", "key_verifier pending_key_verifier pending_key_device_id"],
      ["devices", "key_verifier home_key_verifier"],
      ["sync_parts", "created_at"],
    ] as const) {
      for (const column of columns.split(" ")) {
        await live.db.execute(
          sql.raw(`alter table ${table} drop column ${column}`),
        );
      }
    }
    const state = await exported(live.db);
    expect(state.pockets[0]).toMatchObject({ keyEpoch: 1 });
    expect(state.pockets[0]).not.toHaveProperty("keyVerifier");
    expect(state.devices[0]).not.toHaveProperty("homeKeyVerifier");
    const later: AccountState = {
      ...state,
      pockets: state.pockets.map((p) => ({ ...p, keyEpoch: 2 })),
      devices: state.devices.map((d) => ({
        ...d,
        revokedAt: state.exportedAt,
      })),
    };
    expect(await applyAccountState(live.db, [later])).toMatchObject({
      sessions: 1,
      devicesRemoved: 1,
      epochsRaised: 1,
    });
    expect((await exported(live.db)).pockets[0]?.keyEpoch).toBe(2);
  });

  it("applies to a dump from before accounts: no sessions table, nothing to do", async () => {
    const live = await open();
    await createTestAccount(live.db);
    const state = await exported(live.db);
    await live.db.execute(sql.raw("drop schema admin cascade"));
    await live.db.execute(
      sql.raw(
        "drop table sessions, revoked_sessions, identities, pocket_members, sync_records, sync_parts, key_envelopes, pairings, devices, pockets, users cascade",
      ),
    );
    expect(await applyAccountState(live.db, [state])).toMatchObject({
      sessions: 0,
    });
    expect(await readAccountState(live.db)).toBeNull();
  });
});

describe("the file", () => {
  it("holds no address and no label, and refuses what it wouldn't write", async () => {
    const live = await open();
    const account = await createTestAccount(live.db, { device: phone });
    const state = await marked(live.db);
    const text = formatAccountState(state);
    expect(text).not.toContain(account.email);
    expect(text).not.toContain("Pixel");
    expect(parseAccountState(text)).toEqual(state);
    expect(() => parseAccountState("{}")).toThrow();
    expect(() =>
      parseAccountState(
        JSON.stringify({ ...state, pockets: [{ id: "x", keyEpoch: 1 }] }),
      ),
    ).toThrow(/pockets\[0\]/);
    expect(() =>
      parseAccountState(JSON.stringify({ ...state, mark: null })),
    ).toThrow(/mark/);
  });

  it("takes from earlier files what the newest no longer lists, each with its own date and mark", () => {
    const user = (n: number, suspendedAt: string | null) => ({
      id: `0193f9a0-0000-7000-8000-00000000000${n}`,
      suspendedAt,
      deletionRequestedAt: null,
    });
    const at = "2026-12-24T10:00:00+00:00";
    const state = (
      count: number,
      list: AccountState["users"],
    ): AccountState => ({
      version: 1,
      exportedAt: `2026-12-2${count}T10:00:00+00:00`,
      mark: { count, id: user(9, null).id },
      source: "1",
      users: list,
      pockets: [],
      devices: [],
    });
    const parts = newestOfEach([
      state(3, [user(1, null)]),
      state(2, [user(1, at), user(2, at)]),
      state(1, [user(2, null), user(3, at)]),
    ]);
    expect(parts).toEqual([
      state(3, [user(1, null)]),
      state(2, [user(2, at)]),
      state(1, [user(3, at)]),
    ]);
  });

  it("counts what an older database has lost", () => {
    const id = (n: number) => `0193f9a0-0000-7000-8000-00000000000${n}`;
    const at = "2026-12-24T10:00:00+00:00";
    const state = (epoch: number, revokedAt: string | null, n: number[]) =>
      ({
        version: 1,
        exportedAt: at,
        mark: null,
        source: "1",
        users: n.map((i) => ({
          id: id(i),
          suspendedAt: null,
          deletionRequestedAt: null,
        })),
        pockets: [
          {
            id: id(1),
            keyEpoch: epoch,
            keyVerifier: null,
            syncMode: "cloud",
            homeDeviceId: null,
          },
        ],
        devices: [{ id: id(1), revokedAt, stoppedAt: null }],
      }) satisfies AccountState;
    const none = new Set<string>();
    const now = state(2, at, [1, 2]);
    expect(losses(now, now, none)).toEqual({
      users: 0,
      epochs: 0,
      devices: 0,
      requests: 0,
    });
    expect(losses(now, state(1, null, [1]), none)).toEqual({
      users: 1,
      epochs: 1,
      devices: 1,
      requests: 0,
    });
    expect(losses(now, state(3, at, [1]), new Set([id(2)]))).toEqual({
      users: 0,
      epochs: 0,
      devices: 0,
      requests: 0,
    });
    const asking = (deletionRequestedAt: string) => ({
      ...now,
      users: now.users.map((u) => ({ ...u, deletionRequestedAt })),
    });
    // Made while the export ran, then one the file should have had.
    expect(
      losses(now, asking("2026-12-24T09:59:50+00:00"), none).requests,
    ).toBe(0);
    const early = asking("2026-11-20T10:00:00+00:00");
    expect(losses(now, early, none).requests).toBe(2);
    expect(losses(early, early, none).requests).toBe(0);
  });
});

// Each case starts several Node processes, slow on a busy machine.
describe("scripts/account-state.ts", { timeout: 180_000 }, () => {
  const SCRIPT = fileURLToPath(
    new URL("../../../scripts/account-state.ts", import.meta.url),
  );
  const PURGE = fileURLToPath(
    new URL("../../../scripts/purge-accounts.ts", import.meta.url),
  );
  const node = (script: string, args: string[], env: Record<string, string>) =>
    new Promise<{ code: number; out: string }>((resolve) => {
      execFile(
        process.execPath,
        [script, ...args],
        { env: { ...process.env, ...env } },
        (error, stdout, stderr) =>
          resolve({
            code: error ? Number(error.code ?? 1) : 0,
            out: stdout + stderr,
          }),
      );
    });
  const run = (url: string, ...args: string[]) =>
    node(SCRIPT, args, { DATABASE_URL: url });
  const purge = (url: string) =>
    node(PURGE, [], {
      DATABASE_URL: url,
      // As every jobs.sh passes it: the state is found beside it.
      POCKET_DELETION_JOURNAL: join(dir, "deletions"),
    });
  const ok = async (result: Promise<{ code: number; out: string }>) => {
    const { code, out } = await result;
    expect(code, out).toBe(0);
    return out;
  };
  const refused = async (result: Promise<{ code: number; out: string }>) => {
    const { code, out } = await result;
    expect(code, out).toBe(1);
    return out;
  };

  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "pocket-state-"));
    file = join(dir, "account-state.json");
  });
  afterEach(() => rmSync(dir, { recursive: true }));

  /** A database set up by `setup` and exported to `file`, and a copy of it: the dump, restored. */
  async function liveAndDump<T>(setup: (db: Db) => Promise<T>) {
    const live = await open();
    const world = await setup(live.db);
    await ok(run(live.url, "export", file));
    await live.close();
    const dump = await open(live.name);
    const db = createDb(live.url);
    const change = async (query: (db: Db) => Promise<unknown>) => {
      await query(db);
      await ok(run(live.url, "export", file));
    };
    return { world, dump, liveUrl: live.url, live: db, change };
  }
  const asked = new Date(Date.now() - 31 * DAY);

  it.each([
    [
      "a cancelled deletion request",
      (db: Db) => db.update(users).set({ deletionRequestedAt: null }),
    ],
    [
      "a new suspension",
      (db: Db) =>
        db.execute(
          sql`insert into admin.suspensions(user_id) select id from users`,
        ),
    ],
    [
      "sync turned off",
      (db: Db) =>
        db.execute(
          sql`update pockets p set sync_mode = 'local', home_device_id = (select id from devices d where d.pocket_id = p.id)`,
        ),
    ],
  ])(
    "after %s, the earlier database is neither exported nor purged before apply",
    async (name, change) => {
      const w = await liveAndDump(async (db) => {
        const account = await createTestAccount(db, { device: phone });
        if (name.includes("deletion")) {
          await db.update(users).set({ deletionRequestedAt: asked });
        }
        return account;
      });
      await w.change(change);
      const text = readFileSync(file, "utf8");
      const live = await exported(w.live);
      await w.live.$client.end();

      expect(await refused(run(w.dump.url, "export", file))).toContain(
        "begin-restore",
      );
      expect(await refused(purge(w.dump.url))).toContain("Nothing purged");
      expect(readFileSync(file, "utf8")).toBe(text);
      expect(await w.dump.db.select().from(users)).toHaveLength(1);

      await ok(run(w.dump.url, "apply", file));
      await ok(run(w.dump.url, "export", file));
      await ok(purge(w.dump.url));
      const after = await exported(w.dump.db);
      expect(after.users).toEqual(live.users);
      expect(after.pockets).toEqual(live.pockets);
    },
  );

  it("a dump taken since the last export is a restore too", async () => {
    const w = await liveAndDump(async (db) => {
      await createTestAccount(db);
      await db.update(users).set({ deletionRequestedAt: asked });
    });
    await w.live.$client.end();
    await refused(run(w.dump.url, "export", file));
    await refused(purge(w.dump.url));
    expect(await w.dump.db.select().from(users)).toHaveLength(1);
  });

  it("the purge refuses with a restore open, with nothing to check, and with a request the file lacks", async () => {
    const live = await open();
    await createTestAccount(live.db);
    await ok(run(live.url, "export", file));
    writeFileSync(join(dir, "restoring"), "");
    expect(await refused(purge(live.url))).toContain("restore is open");
    rmSync(join(dir, "restoring"));
    await refused(
      node(PURGE, [], {
        DATABASE_URL: live.url,
        POCKET_DELETION_JOURNAL: "",
        POCKET_ACCOUNT_STATE: "",
      }),
    );
    await live.db.update(users).set({ deletionRequestedAt: asked });
    const [user] = await live.db.select().from(users);
    for (const said of [
      await refused(purge(live.url)),
      await refused(run(live.url, "export", file)),
    ]) {
      expect(said).toContain("export --replace");
      expect(said).toContain(`${user?.id} ${asked.toISOString().slice(0, 19)}`);
      expect(said).not.toContain(user?.email);
      expect(said).not.toContain("begin-restore");
    }
    expect(await live.db.select().from(users)).toHaveLength(1);
    // Checked: the file takes them, and the exports go on.
    await ok(run(live.url, "export", file, "--replace"));
    expect(await ok(run(live.url, "export", file))).toContain(
      `Database: ${live.name}`,
    );
    // Made during the last export: neither stops.
    await live.db
      .update(users)
      .set({ deletionRequestedAt: new Date(Date.now() - 60_000) });
    await ok(run(live.url, "export", file));
    await ok(purge(live.url));
  });

  it("between apply and the swap, says which database is waiting", async () => {
    const w = await liveAndDump((db) => createTestAccount(db));
    await w.change((db) => db.update(users).set({ name: "Autre" }));
    await w.live.$client.end();
    expect(await ok(run(w.dump.url, "apply", file))).toContain(
      `Database: ${w.dump.name}`,
    );
    for (const said of [
      await refused(run(w.liveUrl, "export", file)),
      await refused(purge(w.liveUrl)),
    ]) {
      expect(said).toContain(`${w.dump.name} is the restored database`);
      expect(said).toContain("don't drop it");
    }
  });

  it("a second run at the same time does nothing, and says why", async () => {
    const live = await open();
    await createTestAccount(live.db);
    await live.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended('pocket/account-state', 0))`,
      );
      expect(await refused(run(live.url, "export", file))).toContain(
        "is running",
      );
    });
    expect(readdirSync(dir)).toEqual([]);
    await ok(run(live.url, "export", file));
  });

  it("--replace keeps what a rollback carried, and leaves out what it can't know", async () => {
    const live = await open();
    await createTestAccount(live.db, { device: phone });
    await live.db.update(devices).set({ homeKeyVerifier: verifier(4) });
    await ok(run(live.url, "export", file));
    // The older tables, then the columns again, empty.
    await live.db.execute(
      sql.raw("alter table devices drop column home_key_verifier"),
    );
    await ok(run(live.url, "export", file, "--replace"));
    await live.db.execute(
      sql.raw("alter table devices add column home_key_verifier bytea"),
    );
    await ok(run(live.url, "export", file, "--replace"));
    const homeKey = () => read().devices[0]?.homeKeyVerifier;
    const read = () => parseAccountState(readFileSync(file, "utf8"));
    expect(homeKey()).toBe("04".repeat(32));
    expect((await exported(live.db)).devices[0]?.homeKeyVerifier).toBe(
      "04".repeat(32),
    );

    await live.db.execute(sql`update devices set home_key_verifier = null`);
    writeFileSync(file, "{");
    await ok(run(live.url, "export", file, "--replace"));
    expect(read().devices[0]).not.toHaveProperty("homeKeyVerifier");
  });

  it("applies once, never to a database that wasn't restored, and ends the same when it is stopped midway", async () => {
    const w = await liveAndDump((db) =>
      createTestAccount(db, { device: phone }),
    );
    expect(await refused(run(w.liveUrl, "apply", file))).toContain(
      "nothing applied",
    );
    expect(await w.live.select().from(sessions)).toHaveLength(1);
    await w.change((db) => db.update(devices).set({ revokedAt: new Date() }));
    await w.live.$client.end();

    const older = readFileSync(file, "utf8");
    expect(await ok(run(w.dump.url, "apply", file))).toContain(
      '"devicesRemoved":1',
    );
    const once = await exported(w.dump.db);
    const written = readFileSync(file, "utf8");
    expect(await w.dump.db.select().from(sessions)).toEqual([]);

    // Stopped after the database moved, before the file took its name.
    writeFileSync(`${file}.next`, written);
    writeFileSync(file, older);
    expect(await ok(run(w.dump.url, "apply", file))).toContain(
      "Already applied",
    );
    expect(readFileSync(file, "utf8")).toBe(written);
    expect({ ...(await exported(w.dump.db)), exportedAt: "" }).toEqual({
      ...once,
      exportedAt: "",
    });
    // Stopped while it wrote the next file.
    writeFileSync(`${file}.next`, written.slice(0, 40));
    await ok(run(w.dump.url, "export", file));
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(
      readdirSync(dir).filter((n) => n.includes(".applied-")),
    ).toHaveLength(1);
  });

  it("a damaged or lost file stops the export and the purge until it is replaced", async () => {
    const live = await open();
    await createTestAccount(live.db);
    await ok(run(live.url, "export", file));
    writeFileSync(file, readFileSync(file, "utf8").slice(0, 50));
    const said = await refused(run(live.url, "export", file));
    expect(said).toContain("is damaged");
    expect(said).toContain("deploy/README.md");
    expect(await refused(run(live.url, "apply", file))).toContain("damaged");
    await refused(purge(live.url));
    rmSync(file);
    expect(await refused(run(live.url, "export", file))).toContain("is gone");
    await refused(purge(live.url));
    await ok(run(live.url, "export", file, "--replace"));
    await ok(purge(live.url));
  });

  it("an empty database is a first deploy, unless there is a file", async () => {
    const empty = await open();
    await empty.db.execute(
      sql.raw(
        "drop schema admin cascade; drop schema public cascade; create schema public",
      ),
    );
    expect(await ok(run(empty.url, "export", file))).toContain(
      "nothing to export",
    );
    expect(readdirSync(dir)).toEqual([]);
    writeFileSync(file, "{}");
    await refused(run(empty.url, "export", file));
  });

  it("each export deletes the sign-in attempts older than 24 hours", async () => {
    const live = await open();
    await live.db.insert(schema.authAttempts).values([
      { at: new Date(Date.now() - DAY - 60_000), ipHash: "old", ok: false },
      { at: new Date(Date.now() - DAY + 600_000), ipHash: "kept", ok: false },
    ]);
    await ok(run(live.url, "export", file));
    const left = await live.db.select().from(schema.authAttempts);
    expect(left.map((a) => a.ipHash)).toEqual(["kept"]);
  });
});

async function suspend(db: Db, account: TestAccount): Promise<TestAccount> {
  await db.execute(
    sql`insert into admin.suspensions(user_id) values (${account.userId})`,
  );
  return account;
}
