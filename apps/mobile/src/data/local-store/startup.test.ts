// The local store and the session meet at launch (local-first, wave LB):
// the root layout imports startup.ts, which binds the store to the auth
// (unsent count, push, mode, wipe) and the session's token to the relay.
// Without it the auth would fall back to the unbound port: nothing unsent,
// no typed word, nothing removed.
import { DatabaseSync } from "node:sqlite";
import type { Id, IsoDate, User } from "@pocket/shared";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createLocalController, type LocalController } from "./controller";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import { onOldStoreRelease } from "./old-store-release";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  FakeRelay,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "./test-support";

const OWNER: User = {
  id: "00000000-0000-4000-8000-000000000001" as Id,
  name: "Matthieu",
  email: "owner@example.test",
  pictureUrl: null,
};

// SecureStore: the session's items (auth) and the data key (the store).
const secureItems = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => secureItems.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    secureItems.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    secureItems.delete(k);
  },
}));
vi.mock("expo-crypto", () => ({}));
// The keys' services reach the native modules: what a sign-out asks of them.
vi.mock("@/keys/services", () => ({
  unnotedWords: async () => false,
  wordsWait: async () => null,
  finishWords: async () => {},
  otherDevices: async () => false,
  provider: {},
  keysApi: {},
  currentKey: async () => null,
  heldKey: async () => null,
  ensureClaimed: async () => "none",
}));
vi.mock("../../../modules/google-sign-in", () => ({
  signInWithGoogle: vi.fn(),
  clearGoogleCredential: vi.fn(async () => {}),
}));

const raw = new DatabaseSync(":memory:");
const secure: SecureStoreLike = {
  getItemAsync: async (k) => secureItems.get(k) ?? null,
  setItemAsync: async (k, v) => {
    secureItems.set(k, v);
  },
  deleteItemAsync: async (k) => {
    secureItems.delete(k);
  },
};
let n = 0;
const controller: LocalController = createLocalController({
  adapter: async () => createSqliteAdapter(testDb(raw)),
  keys: createKeyStore(secure),
  provider,
  relay: {
    pull: async (after) => new FakeRelay().pull(after),
    push: async (rows) => new FakeRelay().push(rows),
  },
  wallMs: () => Date.parse("2026-12-13T10:00:00.000Z") + n,
  today: () => "2026-12-13" as IsoDate,
  newId: () =>
    `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id,
});
const made = vi.hoisted(() => ({ calls: 0 }));
const setLocalSession = vi.hoisted(() => vi.fn());
vi.mock("./device", () => ({
  setBeforeSync: vi.fn(),
  localController: () => {
    made.calls++;
    return controller;
  },
  setLocalSession,
}));

// The old cache (`pocket.db`) with one operation its queue never sent.
const oldRaw = vi.hoisted(() => ({ db: null as unknown }));
const oldFile = vi.hoisted(() => ({
  exists: true,
  uris: [] as string[],
  remove: vi.fn(async (_name: string) => {}),
}));
vi.mock("expo-file-system", () => ({
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join("/");
      oldFile.uris.push(this.uri);
    }
    get exists() {
      return oldFile.exists;
    }
  },
}));
vi.mock("expo-sqlite", async () => {
  const { DatabaseSync: Db } = await import("node:sqlite");
  const db = new Db(":memory:");
  db.exec(
    "CREATE TABLE cache (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE ops (position INTEGER PRIMARY KEY, list TEXT, op_id TEXT, value TEXT); CREATE TABLE ops_unreadable (id INTEGER PRIMARY KEY, list TEXT, op_id TEXT, value TEXT);",
  );
  db.exec(
    "INSERT INTO ops VALUES (1, 'pending', 'op-1', '{}'); INSERT INTO cache VALUES ('bootstrap', '{}');",
  );
  oldRaw.db = db;
  return {
    defaultDatabaseDirectory: "/data/user/0/fr.pocket/files/SQLite",
    deleteDatabaseAsync: oldFile.remove,
    openDatabaseAsync: async () => ({
      execAsync: async (sql: string) => {
        db.exec(sql);
      },
      getAllAsync: async (sql: string) => db.prepare(sql).all(),
      withTransactionAsync: async (task: () => Promise<void>) => {
        db.exec("BEGIN");
        try {
          await task();
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
      closeAsync: async () => {},
    }),
  };
});

// The Phase 6 store, opened in memory this session by a migration: a
// sign-out releases it before it empties pocket.db, so nothing in memory
// writes the rows back or sends the old queue after SUPPRIMER. Records how
// many old operations pocket.db still held when it was released.
const released: number[] = [];
onOldStoreRelease(async () => {
  await new Promise<void>((done) => setImmediate(done));
  const db = oldRaw.db as {
    prepare(sql: string): { get(): unknown };
  };
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM ops").get() as {
    n: number;
  };
  released.push(n);
});

// The plain export's folder picker and file (the device's): what was saved.
const exported = vi.hoisted(() => ({
  folder: "content://exports" as string | null,
  saved: [] as { text: string; folder: string }[],
}));
vi.mock("../export-device", () => ({
  pickExportFolder: async () => exported.folder,
  saveExport: async (prepared: { bytes: Uint8Array }, folder: string) => {
    exported.saved.push({
      text: new TextDecoder().decode(prepared.bytes),
      folder,
    });
  },
}));

// The backup itself is backup-save.test.ts's: here, that the port has it.
const backup = vi.hoisted(() => ({
  outcome: "saved" as "saved" | "cancelled" | Error,
}));
vi.mock("@/safety/services", () => ({
  saveBackup: async () => {
    if (backup.outcome instanceof Error) throw backup.outcome;
    return backup.outcome;
  },
}));

const authModule = await import("../auth");
const { auth, localDataPort, SignOutNeedsConfirmation, UNBOUND_LOCAL_DATA } =
  authModule;
const before = localDataPort();
const { oldCacheRetired } = await import("./startup");
// Read now: mock calls are cleared before each test.
const bound = setLocalSession.mock.calls[0]?.[0] as
  | { getToken: () => Promise<string | null> }
  | undefined;

afterAll(() => controller.sync()?.stop());

describe("startup binds the local store and the session", () => {
  it("binds lazily: the store isn't opened by the import", () => {
    expect(before).toBe(UNBOUND_LOCAL_DATA);
    expect(localDataPort()).not.toBe(UNBOUND_LOCAL_DATA);
    expect(made.calls).toBe(0);
    expect(controller.getPhase()).toEqual({ phase: "opening" });
  });

  it("keeps pocket.db at launch while it holds Phase 6 data and no migration is done", async () => {
    expect(await oldCacheRetired).toBe("kept");
    expect(oldFile.remove).not.toHaveBeenCalled();
    expect(oldFile.uris).toContain(
      "file:///data/user/0/fr.pocket/files/SQLite/pocket.db",
    );
  });

  it("gives the relay the session's token", async () => {
    secureItems.set("pocket.session-token", "token-1");
    secureItems.set("pocket.session-user", JSON.stringify(OWNER));
    expect(await bound?.getToken()).toBe("token-1");
  });

  it("the auth's plain export is the store's, with its unsent changes (exportPlainWithUnsent, reviewer nit)", async () => {
    const store = await controller.startWithKey({
      pocketId: TEST_POCKET_ID,
      deviceId: TEST_DEVICE_ID,
      epoch: 1,
      dataKey: TEST_DATA_KEY,
    });
    controller.setOnline(false);
    await store.run({
      type: "account.create",
      body: {
        name: "Livret à exporter",
        kind: "savings",
        startingBalance: 50_000,
        startingDate: "2026-12-01",
        sortOrder: 1,
      },
    });
    const port = localDataPort();
    expect(port.exportPlain).toBeTypeOf("function");
    expect(await port.exportPlain?.()).toBe(true);
    expect(exported.saved).toHaveLength(1);
    expect(exported.saved[0]?.folder).toBe("content://exports");
    expect(exported.saved[0]?.text).toContain("Livret à exporter");
    // The picker cancelled: nothing saved, false.
    exported.folder = null;
    expect(await port.exportPlain?.()).toBe(false);
    expect(exported.saved).toHaveLength(1);
  });

  it("the auth's port saves a backup: saved, cancelled, or why it couldn't", async () => {
    const port = localDataPort();
    expect(port.saveBackup).toBeTypeOf("function");
    expect(await port.saveBackup?.()).toBe(true);
    backup.outcome = "cancelled";
    expect(await port.saveBackup?.()).toBe(false);
    backup.outcome = new Error("disk full");
    await expect(port.saveBackup?.()).rejects.toThrow("disk full");
  });

  it("the auth's port is the store's: unsent changes need SUPPRIMER, then everything goes", async () => {
    const store = await controller.startWithKey({
      pocketId: TEST_POCKET_ID,
      deviceId: TEST_DEVICE_ID,
      epoch: 1,
      dataKey: TEST_DATA_KEY,
    });
    controller.setOnline(false);
    await store.run({
      type: "account.create",
      body: {
        name: "Compte courant",
        kind: "current",
        startingBalance: 10_000,
        startingDate: "2026-12-01",
        sortOrder: 0,
      },
    });
    const unsent = await controller.unsentCount();
    expect(unsent).toBeGreaterThan(0);
    // The old queue's unsent operation counts too.
    expect(await localDataPort().unsent()).toBe(unsent + 1);
    expect(await localDataPort().mode()).toEqual({
      syncMode: "cloud",
      dataHome: false,
    });

    // The session expired (a 401): no server call, the outbox can't be sent.
    // What was typed in Add is the owner's budget too (AN-40).
    secureItems.set("pocket.addDraft.v1", "{}");
    auth.unauthorized();
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    await expect(auth.signOut()).rejects.toBeInstanceOf(
      SignOutNeedsConfirmation,
    );
    expect(controller.getPhase().phase).toBe("ready");

    const old = oldRaw.db as DatabaseSync;
    old.exec("PRAGMA query_only=ON");
    await expect(auth.signOut({ confirm: "SUPPRIMER" })).rejects.toThrow(
      /readonly/,
    );
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(secureItems.has("pocket.session-user")).toBe(true);
    expect(await localDataPort().unsent()).toBe(1);
    old.exec("PRAGMA query_only=OFF");
    await expect(auth.signOut()).rejects.toBeInstanceOf(
      SignOutNeedsConfirmation,
    );
    await auth.signOut({ confirm: "SUPPRIMER" });
    expect(auth.getState()).toEqual({ status: "signedOut" });
    expect(controller.getPhase()).toEqual({ phase: "noKey" });
    expect(secureItems.size).toBe(0);
    for (const table of ["journal", "outbox", "snapshot", "state", "prefs"]) {
      const { n: rows } = raw
        .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
        .get() as { n: number };
      expect([table, rows]).toEqual([table, 0]);
    }
    // The old cache goes with the store: its store in memory first.
    expect(released).toEqual([1]);
    for (const table of ["cache", "ops"]) {
      const { n: rows } = old
        .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
        .get() as { n: number };
      expect([table, rows]).toEqual([table, 0]);
    }
  });
});
