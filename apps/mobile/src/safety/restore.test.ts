// _Restaurer une sauvegarde_ (backup.md § Restoring): the file and the 12
// words give the Pocket's key; the store opens with it (a store moved aside
// under that key comes back) and takes the file's records as a pulled page,
// with the progress the screen shows. A store already open merges them.
import { DatabaseSync } from "node:sqlite";
import {
  ApiError,
  deriveKeys,
  envelopeForWords,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalStore,
  newPhrase,
  RECORD_KINDS,
  sealBackup,
  sealFile,
} from "@pocket/shared";
import { afterEach, describe, expect, it } from "vitest";
import {
  createLocalController,
  type LocalController,
} from "@/data/local-store/controller";
import { createKeyStore } from "@/data/local-store/key-store";
import { createSqliteAdapter } from "@/data/local-store/sqlite-adapter";
import {
  FakeRelay,
  OTHER_DEVICE_ID,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "@/data/local-store/test-support";
import { watchAutomatic } from "@/ui/home/automatic";
import { BackupError } from "./backup-file";
import { type RestoreDeps, restoreBackup } from "./restore";
import { memorySecure } from "./test-secure";

const WORDS = newPhrase(provider);
/** The key of a later epoch (the words changed since the backup). */
const NEW_KEY = provider.randomBytes(32);
const OTHER_POCKET = "01939a00-0000-7000-8000-0000000000ff" as Id;
const entry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  dataKey: TEST_DATA_KEY,
};

const live: LocalController[] = [];
afterEach(() => {
  for (const c of live.splice(0)) c.sync()?.stop();
});

/** A phone; `ids` keeps two phones' new ids apart. */
function phone(
  ids = 0,
  calls: string[] = [],
  db = testDb(),
  secure = memorySecure(),
  day = "2026-12-13" as IsoDate,
) {
  const keys = createKeyStore(secure);
  let n = 0;
  const c = createLocalController({
    adapter: async () => createSqliteAdapter(db),
    keys,
    provider,
    relay: {
      pull: async (after) => {
        calls.push("pull");
        return new FakeRelay().pull(after);
      },
      push: async (rows) => {
        calls.push("push");
        return new FakeRelay().push(rows);
      },
    },
    wallMs: () => Date.parse(`${day}T10:00:00.000Z`) + n,
    today: () => day,
    newId: () =>
      `01939a00-0000-7000-8000-${(ids + ++n).toString(16).padStart(12, "0")}` as Id,
  });
  live.push(c);
  return { c, keys, secure };
}

const account = (name: string) =>
  ({
    type: "account.create",
    body: {
      name,
      kind: "current",
      startingBalance: 10_000,
      startingDate: "2026-12-01",
      sortOrder: 0,
    },
  }) as const;

const recordsOf = (store: LocalStore): LocalRecord[] =>
  RECORD_KINDS.flatMap((k) => store.state.records(k)) as LocalRecord[];

const names = (store: LocalStore) =>
  store.state
    .all("account")
    .map((a) => a.name)
    .sort();

/** A phone with two accounts (one archived since), and its backup. */
async function backupOfAPhone() {
  const { c } = phone();
  await c.open();
  const store = await c.startWithKey(entry);
  await store.run(account("Compte courant"));
  await store.run(account("Livret A"));
  const gone = store.state.all("account").find((a) => a.name === "Livret A");
  await store.run({
    type: "account.archive",
    id: gone?.id as Id,
  } as never);
  const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 1);
  const file = await sealBackup(
    provider,
    { pocketId: TEST_POCKET_ID, epoch: 1, dataKey: TEST_DATA_KEY },
    envelope,
    recordsOf(store),
  );
  return { file, store };
}

function depsFor(
  p: ReturnType<typeof phone>,
  over: Partial<RestoreDeps> = {},
): RestoreDeps {
  return {
    provider,
    open: () => p.c.open(),
    key: () => p.keys.read(),
    device: async () => ({
      pocketId: TEST_POCKET_ID,
      deviceId: OTHER_DEVICE_ID,
      syncMode: "local",
    }),
    startWithKey: (e, mode) => p.c.startWithKey(e, mode),
    makeHome: async () => ({ keyEpoch: 1 }),
    work: (fn) => fn(),
    ...over,
  };
}

/** The file the first web builds saved: the records themselves inside the seal (crypto/backup.ts). */
async function oldWebFile(records: readonly unknown[]) {
  const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 1);
  return sealFile(
    provider,
    await deriveKeys(provider, TEST_DATA_KEY, 1),
    { pocketId: TEST_POCKET_ID, envelope },
    new TextEncoder().encode(
      JSON.stringify({
        format: "pocket-backup",
        v: 1,
        pocketId: TEST_POCKET_ID,
        madeAt: "2026-12-13T10:00:00.000Z",
        records,
      }),
    ),
  );
}

/** A line at row 200, with two subsequent amounts that override it. */
async function instalmentBackup() {
  const source = await phone().c.startWithKey(entry, "local");
  await source.run({ type: "settings.startDay", body: { startDay: 5 } });
  await source.run(account("Courant"));
  await source.run({ type: "setup.patch", body: { done: true } });
  const group = (n: number) =>
    source.run({
      type: "group.create",
      body: { name: `Group ${n}`, color: "menthe", icon: "subscriptions" },
    });
  await group(0);
  const result = await source.run({
    type: "instalment.create",
    body: {
      name: "Bureau",
      accountId: source.state.all("account")[0]?.id,
      groupId: source.state.all("group")[0]?.id,
      total: 72001,
      payments: [31001, 22000, 19000],
      firstMonth: "2027-01",
      dueDay: 9,
    },
  });
  expect(result).not.toHaveProperty("error");
  // Match the file's real export order at the old page boundary.
  for (let i = recordsOf(source).length; i < 202; i++) await group(i);
  const rows = recordsOf(source);
  expect(rows.slice(199).map((r) => r.kind)).toEqual([
    "line",
    "lineOverride",
    "lineOverride",
  ]);
  const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 1);
  return sealBackup(provider, entry, envelope, rows);
}

async function runLaunchWatcher(
  c: LocalController,
  store: LocalStore,
  today: IsoDate,
) {
  const commands: Promise<unknown>[] = [];
  const stop = watchAutomatic(
    {
      ready: () => c.getPhase().phase === "ready",
      syncing: () => c.getSyncStatus().state === "sending",
      lastSyncedAt: () => c.getSyncStatus().lastSyncedAt,
      subscribe: c.subscribe,
    },
    () => today,
    () => {
      const command = store.run({ type: "automatic.materialize" });
      commands.push(command);
      return command;
    },
  );
  await store.settled();
  stop();
  expect(commands).toHaveLength(1);
  expect(await commands[0]).not.toHaveProperty("error");
}

describe("restoring a backup", () => {
  it("saved by the first web builds: the same budget, archived rows too", async () => {
    const { store: before } = await backupOfAPhone();
    const p = phone();
    await restoreBackup(
      depsFor(p),
      await oldWebFile(recordsOf(before)),
      WORDS,
      () => {},
    );
    const after = (p.c.getPhase() as { store: LocalStore }).store;
    expect(recordsOf(after)).toEqual(recordsOf(before));
  });

  it("saved by the first web builds under words changed since: sealed again under this phone's key", async () => {
    const { store: before } = await backupOfAPhone();
    const p = phone();
    await p.c.open();
    await p.c.startWithKey({ ...entry, epoch: 2, dataKey: NEW_KEY });
    await restoreBackup(
      depsFor(p),
      await oldWebFile(recordsOf(before)),
      WORDS,
      () => {},
    );
    const after = (p.c.getPhase() as { store: LocalStore }).store;
    expect(recordsOf(after)).toEqual(recordsOf(before));
  });

  it("refuses an old web file whose records can't be ones, and saves nothing", async () => {
    for (const bad of [null, {}, { kind: "account", id: "x" }]) {
      const p = phone();
      await expect(
        restoreBackup(depsFor(p), await oldWebFile([bad]), WORDS, () => {}),
      ).rejects.toMatchObject({ kind: "notBackup" });
      expect(await p.keys.read()).toBeNull();
    }
  });

  it("does not acknowledge pending edits or roll back a concurrent pull", async () => {
    const p = phone();
    const store = await p.c.startWithKey(entry, "local");
    await store.run(account("Hors ligne"));
    const pending = store.pending(10);
    expect(pending).toHaveLength(2);
    const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 1);
    const file = await sealBackup(provider, entry, envelope, recordsOf(store));
    await restoreBackup(
      depsFor(p, {
        open: async () => {
          // Queue a relay page just before the file enters the store.
          void store.applyPulled([], 51, { complete: false, receipt: "r51" });
          return { phase: "ready", store };
        },
      }),
      file,
      WORDS,
      () => {},
    );
    expect(store.cursor).toBe(51);
    expect(store.meta).toMatchObject({
      pullReceipt: "r51",
      pullIncomplete: true,
    });
    expect(store.pending(10)).toEqual(pending);
  });

  it.each(["journal", "state"])(
    "rolls back a late SQLite %s fault and posts only the complete schedule after retry",
    async (table) => {
      const file = await instalmentBackup();
      const db = testDb();
      const secure = memorySecure();
      const calls: string[] = [];
      const today = "2027-03-20" as IsoDate;
      const boot = () => phone(1000, calls, db, secure, today);
      let p = boot();
      let store = await p.c.startWithKey(
        { ...entry, deviceId: OTHER_DEVICE_ID },
        "local",
      );
      await store.run(account("Joint"));
      await store.run({ type: "setup.patch", body: { done: true } });
      await store.applyPulled([], 37);
      const prior = recordsOf(store);
      const pending = store.pending(10);
      expect(prior).toHaveLength(2);
      expect(pending).toHaveLength(2);
      const progress: number[] = [];
      const restore = () =>
        restoreBackup(
          depsFor(p, {
            device: async () => {
              throw new Error("offline");
            },
          }),
          file,
          WORDS,
          (f) => progress.push(f),
        );
      const reboot = async () => {
        p.c.sync()?.stop();
        store.close();
        p = boot();
        const phase = await p.c.open();
        if (phase.phase !== "ready") throw new Error(phase.phase);
        store = phase.store;
        await p.c.sync()?.settled();
        expect(await p.c.syncMode()).toBe("local");
        await runLaunchWatcher(p.c, store, today);
      };
      const posted = () =>
        store.state
          .all("transaction")
          .map((t) => [t.date, t.amount])
          .sort();
      // The local settings win. The first 200 file rows add 199 new slots
      // to the two already here. Fail after at least one override was written.
      db.raw.exec(`CREATE TRIGGER interrupted BEFORE INSERT ON ${table}
      WHEN (SELECT count(*) FROM journal) > 201
      BEGIN SELECT RAISE(FAIL, 'interrupted'); END`);
      await expect(restore()).rejects.toThrow("interrupted");
      db.raw.exec("DROP TRIGGER interrupted");
      expect(progress).toEqual([0, 0.99]);
      expect(recordsOf(store)).toEqual(prior);
      await reboot();
      expect(posted()).toEqual([]);
      expect(recordsOf(store)).toEqual(prior);
      expect(store.pending(10)).toEqual(pending);
      progress.length = 0;
      const version = p.c.getStateVersion();
      await restore();
      expect(p.c.getStateVersion()).toBe(version + 1);
      expect(progress).toEqual([0, 0.99, 1]);
      expect(names(store)).toEqual(["Courant", "Joint"]);
      expect(store.state.all("lineOverride")).toHaveLength(2);
      await reboot();
      expect(posted()).toEqual([
        ["2027-01-09", 31001],
        ["2027-02-09", 22000],
        ["2027-03-09", 19000],
      ]);
      expect(store.cursor).toBe(37);
      expect(store.outboxCount).toBe(5);
      expect(store.pending(10).slice(0, 2)).toEqual(pending);
      expect(store.quarantineCount).toBe(0);
      expect(calls).toEqual([]);
    },
  );

  it("on a phone with nothing: the store opens with the file's key and holds its budget", async () => {
    const { file, store: before } = await backupOfAPhone();
    const p = phone();
    const progress: number[] = [];
    await restoreBackup(depsFor(p), file, WORDS, (f) => progress.push(f));
    const phase = p.c.getPhase();
    expect(phase.phase).toBe("ready");
    const after = (phase as { store: LocalStore }).store;
    expect(names(after)).toEqual(names(before));
    expect(recordsOf(after)).toEqual(recordsOf(before));
    // This phone's own device id, the file's Pocket, epoch and key.
    expect(await p.keys.read()).toEqual({
      ...entry,
      deviceId: OTHER_DEVICE_ID,
    });
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(1);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
  });

  it("never contacts the relay while opening a local-only backup on a new phone", async () => {
    const { file } = await backupOfAPhone();
    const calls: string[] = [];
    const p = phone(0, calls);
    await restoreBackup(depsFor(p), file, WORDS, () => {});
    await p.c.sync()?.settled();
    expect(p.c.getPhase().phase).toBe("ready");
    expect(await p.c.syncMode()).toBe("local");
    expect(calls).toEqual([]);
  });

  it("an account with sync off: this phone becomes the Pocket's home, then keeps it, before any key or row", async () => {
    const { file } = await backupOfAPhone();
    const p = phone();
    const order: string[] = [];
    await restoreBackup(
      depsFor(p, {
        makeHome: async () => {
          order.push("home");
          return { keyEpoch: 2 };
        },
        startWithKey: async (e, mode) => {
          order.push("key");
          const store = await p.c.startWithKey(e, mode);
          order.push(await p.c.syncMode());
          return store;
        },
      }),
      file,
      WORDS,
      (f) => order.push(`rows ${f}`),
    );
    expect(await p.c.syncMode()).toBe("local");
    expect([...new Set(order.filter((o) => o !== "rows 0"))]).toEqual([
      "home",
      "key",
      "local",
      "rows 1",
    ]);
  });

  it("an account with sync on: the phone stays synced, and the unsent change of the aside it brings back goes up once", async () => {
    const { file } = await backupOfAPhone();
    // A phone transfer: the store, with a change the relay never got,
    // moved aside; its key gone (key missing).
    const db = testDb(new DatabaseSync(":memory:"));
    const secure = memorySecure();
    let n = 0;
    const make = (relay: FakeRelay) => {
      const keys = createKeyStore(secure);
      const c = createLocalController({
        adapter: async () => createSqliteAdapter(db),
        keys,
        provider,
        relay: {
          pull: async (after) => relay.pull(after),
          push: async (rows) => relay.push(rows),
        },
        wallMs: () => Date.parse("2026-12-13T10:00:00.000Z") + n,
        today: () => "2026-12-13" as IsoDate,
        newId: () =>
          `01939a00-0000-7000-8000-${(5000 + ++n).toString(16).padStart(12, "0")}` as Id,
      });
      live.push(c);
      return { c, keys, secure };
    };
    const down = new FakeRelay();
    down.push = () => {
      throw new ApiError(0, "network", "network");
    };
    down.pull = () => {
      throw new ApiError(0, "network", "network");
    };
    const before = make(down);
    const old = await before.c.startWithKey({
      ...entry,
      deviceId: OTHER_DEVICE_ID,
    });
    await old.run(account("Compte joint"));
    await before.c.sync()?.settled();
    const unsent = before.c.getSyncStatus().outbox;
    expect(unsent).toBeGreaterThan(0);
    before.c.sync()?.stop();
    old.close();
    secure.items.clear();

    const relay = new FakeRelay();
    const p = make(relay);
    expect(await p.c.open()).toEqual({ phase: "keyMissing" });
    await restoreBackup(
      depsFor(p, {
        device: async () => ({
          pocketId: TEST_POCKET_ID,
          deviceId: OTHER_DEVICE_ID,
          syncMode: "cloud",
        }),
        makeHome: async () => {
          throw new Error("a synced Pocket has no home to take");
        },
      }),
      file,
      WORDS,
      () => {},
    );
    expect(await p.c.syncMode()).toBe("cloud");
    const store = (p.c.getPhase() as { store: LocalStore }).store;
    expect(names(store)).toEqual([
      "Compte courant",
      "Compte joint",
      "Livret A",
    ]);
    await p.c.sync()?.settled();
    expect(relay.pushes.flat()).toHaveLength(unsent);
    expect(p.c.getSyncStatus().outbox).toBe(0);
  });

  it("rows the backup kept in quarantine come back in quarantine, counted", async () => {
    const { store: before } = await backupOfAPhone();
    const envelope = await envelopeForWords(provider, WORDS, TEST_DATA_KEY, 1);
    // One row an older key sealed, one a newer Pocket wrote: unreadable here.
    const held = [
      {
        slot: new Uint8Array(16).fill(7),
        epoch: 1,
        hlc: `1765000000002-0000-${TEST_DEVICE_ID}`,
        blob: new Uint8Array(40).fill(1),
      },
      {
        slot: new Uint8Array(16).fill(8),
        epoch: 1,
        hlc: `1765000000003-0000-${TEST_DEVICE_ID}`,
        blob: new Uint8Array(40).fill(2),
      },
    ];
    const file = await sealBackup(
      provider,
      { pocketId: TEST_POCKET_ID, epoch: 1, dataKey: TEST_DATA_KEY },
      envelope,
      recordsOf(before),
      held,
    );
    const p = phone();
    await restoreBackup(depsFor(p), file, WORDS, () => {});
    const after = (p.c.getPhase() as { store: LocalStore }).store;
    expect(names(after)).toEqual(names(before));
    expect(after.quarantineCount).toBe(2);
  });

  it("a store already open keeps its own sync mode", async () => {
    const { file } = await backupOfAPhone();
    const p = phone(1000);
    await p.c.open();
    await p.c.startWithKey({ ...entry, deviceId: OTHER_DEVICE_ID });
    let kept = false;
    await restoreBackup(
      depsFor(p, {
        startWithKey: async (e, mode) => {
          kept = true;
          return p.c.startWithKey(e, mode);
        },
      }),
      file,
      WORDS,
      () => {},
    );
    expect(kept).toBe(false);
    expect(await p.c.syncMode()).toBe("cloud");
  });

  it("a store already open on this Pocket's key takes the file's records in, keeping its own", async () => {
    const { file } = await backupOfAPhone();
    const p = phone(1000);
    await p.c.open();
    const store = await p.c.startWithKey({
      ...entry,
      deviceId: OTHER_DEVICE_ID,
    });
    await store.run(account("Compte joint"));
    let asked = false;
    await restoreBackup(
      depsFor(p, {
        device: async () => {
          asked = true;
          throw new Error("offline");
        },
      }),
      file,
      WORDS,
      () => {},
    );
    expect(asked).toBe(false);
    expect(names(store)).toEqual([
      "Compte courant",
      "Compte joint",
      "Livret A",
    ]);
  });

  it("old words, a store open under newer ones: the older backup's records come in, sealed again under the store's key", async () => {
    // backup.md § States: old words still open backups made before they
    // changed. The phone has since moved to epoch 2 and a new key.
    const { file } = await backupOfAPhone();
    const p = phone(1000);
    await p.c.open();
    const newer = {
      ...entry,
      deviceId: OTHER_DEVICE_ID,
      epoch: 2,
      dataKey: NEW_KEY,
    };
    const store = await p.c.startWithKey(newer);
    await store.run(account("Compte joint"));
    await restoreBackup(depsFor(p), file, WORDS, () => {});
    expect(names(store)).toEqual([
      "Compte courant",
      "Compte joint",
      "Livret A",
    ]);
    expect(store.quarantineCount).toBe(0);
    expect(store.meta.epoch).toBe(2);
    expect(await p.keys.read()).toMatchObject({ epoch: 2 });
    // What goes up is under the store's epoch, never the backup's.
    expect(store.pending(1000).every((r) => r.epoch === 2)).toBe(true);
  });

  it("old words, this Pocket's newer key kept but no store open: the store opens with the kept key, never the backup's older one", async () => {
    const { file } = await backupOfAPhone();
    const p = phone(1000);
    const kept = {
      ...entry,
      deviceId: OTHER_DEVICE_ID,
      epoch: 2,
      dataKey: NEW_KEY,
    };
    let started: typeof kept | null = null;
    await restoreBackup(
      depsFor(p, {
        open: async () => ({ phase: "failed" }),
        key: async () => kept,
        startWithKey: async (e) => {
          started = e as typeof kept;
          await p.c.open();
          return p.c.startWithKey(e);
        },
      }),
      file,
      WORDS,
      () => {},
    );
    expect(started).toMatchObject({ epoch: 2, deviceId: OTHER_DEVICE_ID });
    const phase = p.c.getPhase();
    if (phase.phase !== "ready") throw new Error(phase.phase);
    expect(names(phase.store)).toEqual(["Compte courant", "Livret A"]);
    expect(phase.store.quarantineCount).toBe(0);
  });

  it("rejects a truncated file before opening the store or reporting progress", async () => {
    const { file } = await backupOfAPhone();
    const p = phone();
    const progress: number[] = [];
    await expect(
      restoreBackup(depsFor(p), file.slice(0, 32), WORDS, (f) =>
        progress.push(f),
      ),
    ).rejects.toMatchObject({ kind: "notBackup" });
    expect(progress).toEqual([]);
    expect(p.c.getPhase().phase).toBe("opening");
    expect(await p.keys.read()).toBeNull();
  });

  it("wrong words: nothing opens, no key is saved", async () => {
    const { file } = await backupOfAPhone();
    const p = phone();
    await p.c.open();
    await expect(
      restoreBackup(depsFor(p), file, newPhrase(provider), () => {}),
    ).rejects.toMatchObject({ kind: "wrongWords" });
    expect(await p.keys.read()).toBeNull();
    expect(p.c.getPhase().phase).toBe("noKey");
  });

  it("another account's backup: refused before any key is saved", async () => {
    const { file } = await backupOfAPhone();
    const p = phone();
    const error = await restoreBackup(
      depsFor(p, {
        device: async () => ({
          pocketId: OTHER_POCKET,
          deviceId: OTHER_DEVICE_ID,
          syncMode: "local",
        }),
      }),
      file,
      WORDS,
      () => {},
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackupError);
    expect(error).toMatchObject({ kind: "otherPocket" });
    expect(await p.keys.read()).toBeNull();
  });

  it("runs as key work (the launch hook waits meanwhile)", async () => {
    const { file } = await backupOfAPhone();
    const p = phone();
    let inWork = 0;
    await restoreBackup(
      depsFor(p, {
        work: async (fn) => {
          inWork++;
          return fn();
        },
      }),
      file,
      WORDS,
      () => {},
    );
    expect(inWork).toBe(1);
  });
});
