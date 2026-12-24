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
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterEach, describe, expect, it } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  type AccountState,
  applyAccountState,
  formatAccountState,
  losses,
  parseAccountState,
  readAccountState,
  withEarlier,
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
  const state = await exported(live.db);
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
    const counts = await applyAccountState(db, state);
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
    const counts = await applyAccountState(db, state);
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
    expect(await applyAccountState(live.db, state)).toMatchObject({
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
    expect(await applyAccountState(db, state)).toMatchObject({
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
      await applyAccountState(db, state);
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
    await applyAccountState(db, state);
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
    await applyAccountState(db, state);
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
    expect(await applyAccountState(db, state)).toMatchObject({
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
    expect(await applyAccountState(db, state)).toMatchObject({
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
    const old = await exported(live.db);
    await live.db
      .update(pockets)
      .set({ keyEpoch: 3, keyVerifier: verifier(3) });
    await live.db.update(devices).set({ revokedAt: new Date() });
    await suspend(live.db, account);
    await applyAccountState(live.db, old);
    const once = await exported(live.db);
    expect(once.pockets[0]).toMatchObject({ keyEpoch: 3 });
    expect(once.devices[0]?.revokedAt).not.toBeNull();
    expect(once.users[0]?.suspendedAt).not.toBeNull();
    const again = await applyAccountState(live.db, once);
    expect(Object.values(again).every((n) => n === 0)).toBe(true);
    expect({ ...(await exported(live.db)), exportedAt: "" }).toEqual({
      ...once,
      exportedAt: "",
    });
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
    expect(state.pockets[0]).toMatchObject({ keyEpoch: 1, keyVerifier: null });
    expect(state.devices[0]).not.toHaveProperty("homeKeyVerifier");
    const later: AccountState = {
      ...state,
      pockets: state.pockets.map((p) => ({ ...p, keyEpoch: 2 })),
      devices: state.devices.map((d) => ({
        ...d,
        revokedAt: state.exportedAt,
      })),
    };
    expect(await applyAccountState(live.db, later)).toMatchObject({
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
    expect(await applyAccountState(live.db, state)).toMatchObject({
      sessions: 0,
    });
    expect(await readAccountState(live.db)).toBeNull();
  });
});

describe("the file", () => {
  it("holds no address and no label, and refuses what it wouldn't write", async () => {
    const live = await open();
    const account = await createTestAccount(live.db, { device: phone });
    const state = await exported(live.db);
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
  });

  it("takes from earlier files what the newest no longer lists, and nothing else", () => {
    const user = (n: number, suspendedAt: string | null) => ({
      id: `0193f9a0-0000-7000-8000-00000000000${n}`,
      suspendedAt,
      deletionRequestedAt: null,
    });
    const at = "2026-12-24T10:00:00+00:00";
    const state = (list: AccountState["users"]): AccountState => ({
      version: 1,
      exportedAt: at,
      users: list,
      pockets: [],
      devices: [],
    });
    const merged = withEarlier(state([user(1, null)]), [
      state([user(1, at), user(2, at)]),
      state([user(2, null), user(3, at)]),
    ]);
    expect(merged.users).toEqual([user(1, null), user(2, at), user(3, at)]);
  });

  it("counts what an older database has lost", () => {
    const id = (n: number) => `0193f9a0-0000-7000-8000-00000000000${n}`;
    const at = "2026-12-24T10:00:00+00:00";
    const state = (epoch: number, revokedAt: string | null, n: number[]) =>
      ({
        version: 1,
        exportedAt: at,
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
    expect(losses(now, now, none)).toEqual({ users: 0, epochs: 0, devices: 0 });
    expect(losses(now, state(1, null, [1]), none)).toEqual({
      users: 1,
      epochs: 1,
      devices: 1,
    });
    expect(losses(now, state(3, at, [1]), new Set([id(2)]))).toEqual({
      users: 0,
      epochs: 0,
      devices: 0,
    });
  });
});

describe("scripts/account-state.ts", () => {
  const SCRIPT = fileURLToPath(
    new URL("../../../scripts/account-state.ts", import.meta.url),
  );
  const run = (url: string, ...args: string[]) =>
    new Promise<{ code: number; out: string }>((resolve) => {
      execFile(
        process.execPath,
        [SCRIPT, ...args],
        { env: { ...process.env, DATABASE_URL: url } },
        (error, stdout, stderr) =>
          resolve({
            code: error ? Number(error.code ?? 1) : 0,
            out: stdout + stderr,
          }),
      );
    });

  it("exports whole and private, refuses an older database, applies, then exports again", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pocket-state-"));
    const file = join(dir, "account-state.json");
    try {
      const { db, state, world, url } = await restored(
        (db) => createTestAccount(db, { device: phone }),
        async (db) => {
          await db.update(devices).set({ revokedAt: new Date() });
        },
      );
      expect((await run(url, "apply", file)).code).toBe(1);
      writeFileSync(file, formatAccountState(state));

      const refused = await run(url, "export", file);
      expect(refused.code).toBe(1);
      expect(refused.out).toContain("run apply first");
      expect(parseAccountState(readFileSync(file, "utf8"))).toEqual(state);

      const applied = await run(url, "apply", file);
      expect(applied.out).toContain('"devicesRemoved":1');
      expect(applied.code).toBe(0);
      expect(applied.out).not.toContain(world.email);
      expect((await deviceOf(db, world.deviceId)).revokedAt).not.toBeNull();

      expect((await run(url, "export", file)).code).toBe(0);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      const names = readdirSync(dir).sort();
      expect(names).toHaveLength(2);
      expect(names[1]).toMatch(/^account-state\.json\.applied-/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

async function suspend(db: Db, account: TestAccount): Promise<TestAccount> {
  await db.execute(
    sql`insert into admin.suspensions(user_id) values (${account.userId})`,
  );
  return account;
}
