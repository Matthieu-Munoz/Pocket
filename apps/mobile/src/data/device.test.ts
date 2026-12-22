import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dataStore } from "./device";
import { clearOldCache, oldCacheHolds } from "./local-store/old-cache";
import { releaseOldStore } from "./local-store/old-store-release";
import { createSqliteStorage, type SqlDb } from "./sqlite-storage";
import { emptyQueue } from "./storage";
import { bootstrapFixture, tid } from "./test-fixtures";

const hooks = vi.hoisted(() => ({
  open: vi.fn(),
  lookup: vi.fn(),
  network: vi.fn(),
  foreground: vi.fn(),
  removeNetwork: vi.fn(),
  removeForeground: vi.fn(),
  close: vi.fn(),
}));

vi.mock("expo-file-system", () => ({}));
vi.mock("./api", () => ({ API_URL: "https://example.invalid" }));
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: hooks.open }));
vi.mock("expo-network", () => ({
  getNetworkStateAsync: hooks.lookup,
  addNetworkStateListener: hooks.network,
}));
vi.mock("react-native", () => ({
  AppState: { addEventListener: hooks.foreground },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const turn = () => new Promise<void>((done) => setImmediate(done));
const answer = (value: unknown) =>
  new Response(JSON.stringify(value), { status: 200 });
const fetchFake = vi.fn<() => Promise<Response>>();
const opId = tid(2);
let raw: DatabaseSync;
let db: SqlDb;
let lookup: ReturnType<typeof deferred<{ isConnected: boolean }>>;

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchFake);
  fetchFake
    .mockReset()
    .mockImplementation(async () => answer(bootstrapFixture()));
  lookup = deferred();
  hooks.lookup.mockReturnValue(lookup.promise);
  hooks.network.mockReturnValue({ remove: hooks.removeNetwork });
  hooks.foreground.mockReturnValue({ remove: hooks.removeForeground });

  raw = new DatabaseSync(":memory:");
  db = {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, ...params) {
      raw.prepare(sql).run(...params);
    },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]) {
      return raw.prepare(sql).all(...params) as T[];
    },
    async withTransactionAsync(task) {
      raw.exec("BEGIN");
      try {
        await task();
        raw.exec("COMMIT");
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };
  hooks.open.mockImplementation(async () => ({
    ...db,
    closeAsync: hooks.close,
  }));
  hooks.close.mockResolvedValue(undefined);
  await createSqliteStorage(db).loadQueue();
});

afterEach(async () => {
  await releaseOldStore();
  vi.unstubAllGlobals();
  raw.close();
});

async function seedQueue() {
  await createSqliteStorage(db).saveQueue({
    ...emptyQueue(),
    pending: [
      {
        op: { kind: "tx.delete", id: tid(1), opId },
        queuedAt: "2026-12-10T09:00:00.000Z",
        attempted: false,
        earlierAttempt: false,
        failure: null,
      },
    ],
  });
}

it("does not start a bootstrap when released during initial load", async () => {
  const store = dataStore();
  const refresh = store.refresh();
  await releaseOldStore();
  await clearOldCache(db);
  await refresh;
  expect(fetchFake).not.toHaveBeenCalled();
  expect(await oldCacheHolds(db)).toBe(false);
});

it("ignores an old bootstrap after the next store writes its cache", async () => {
  const response = deferred<Response>();
  fetchFake.mockReturnValueOnce(response.promise);
  const old = dataStore();
  const refresh = old.refresh();
  await turn();
  expect(fetchFake).toHaveBeenCalledTimes(1);
  await releaseOldStore();
  await releaseOldStore();
  await clearOldCache(db);
  expect(hooks.removeNetwork).toHaveBeenCalledTimes(1);
  expect(hooks.removeForeground).toHaveBeenCalledTimes(1);
  const fresh = dataStore();
  expect(fresh).not.toBe(old);
  await fresh.refresh();
  expect(fetchFake).toHaveBeenCalledTimes(2);
  const late = bootstrapFixture();
  late.serverTime = "2026-12-09T08:00:00.000Z";
  response.resolve(answer(late));
  await refresh;
  expect((await createSqliteStorage(db).loadCache())?.serverTime).toBe(
    bootstrapFixture().serverTime,
  );
  expect(old.getLocal().data).toBeNull();
  expect(fresh.isOnline()).toBe(true);
});

it.each(["lookup", "listener"])(
  "ignores a delayed network %s and foreground event",
  async (event) => {
    await seedQueue();
    const old = dataStore();
    old.setOnline(false);
    await old.refresh();
    expect(old.getStatus().queued).toBe(1);
    expect(fetchFake).toHaveBeenCalledTimes(1);
    await releaseOldStore();
    await clearOldCache(db);
    if (event === "lookup") lookup.resolve({ isConnected: true });
    else hooks.network.mock.calls[0]?.[0]({ isConnected: true });
    await turn();
    hooks.foreground.mock.calls[0]?.[1]("active");
    await turn();
    expect(fetchFake).toHaveBeenCalledTimes(1);
    expect(old.isOnline()).toBe(false);
    expect(await oldCacheHolds(db)).toBe(false);
  },
);

it("ignores an acknowledgement already in flight and skips the following bootstrap", async () => {
  await seedQueue();
  const response = deferred<Response>();
  fetchFake.mockReturnValueOnce(response.promise);
  const old = dataStore();
  const refresh = old.refresh();
  await turn();
  expect(fetchFake).toHaveBeenCalledTimes(1);
  expect(old.getStatus().state).toBe("sending");
  await releaseOldStore();
  await clearOldCache(db);
  response.resolve(answer({ results: [{ opId, status: "ok" }] }));
  await refresh;
  expect(fetchFake).toHaveBeenCalledTimes(1);
  expect(await oldCacheHolds(db)).toBe(false);
});

it.each(["attempt", "bootstrap", "quarantine"])(
  "drains a pending SQLite %s write before wiping, even on repeated release",
  async (write) => {
    if (write === "attempt") await seedQueue();
    if (write === "quarantine")
      raw.exec("INSERT INTO ops VALUES (1, 'pending', 'op-1', '{}')");
    const paused = deferred<void>();
    const resume = deferred<void>();
    const transact = db.withTransactionAsync;
    db.withTransactionAsync = async (task) => {
      paused.resolve();
      await resume.promise;
      await transact(task);
    };
    const old = dataStore();
    const refresh = old.refresh();
    await paused.promise;
    const before = fetchFake.mock.calls.length;
    expect(before).toBe(write === "bootstrap" ? 1 : 0);
    const first = releaseOldStore();
    const wipe = (async () => {
      await releaseOldStore();
      await clearOldCache(db);
    })();
    await turn();
    resume.resolve();
    await Promise.all([first, wipe, refresh]);
    expect(await oldCacheHolds(db)).toBe(false);
    expect(fetchFake).toHaveBeenCalledTimes(before);
  },
);

it("still sends an active migration's pending operation before bootstrapping", async () => {
  await seedQueue();
  fetchFake.mockResolvedValueOnce(
    answer({ results: [{ opId, status: "ok" }] }),
  );
  const active = dataStore();
  await active.refresh();
  expect(fetchFake).toHaveBeenCalledTimes(2);
  expect(fetchFake).toHaveBeenNthCalledWith(
    1,
    expect.stringMatching(/\/sync$/),
    expect.objectContaining({ body: expect.stringContaining(opId) }),
  );
  expect(fetchFake).toHaveBeenNthCalledWith(
    2,
    expect.stringMatching(/\/bootstrap$/),
    expect.anything(),
  );
  expect(await createSqliteStorage(db).loadQueue()).toEqual(emptyQueue());
  expect(active.getLocal().data).not.toBeNull();
});

it("releases the SQLite connection exactly once after a failed write", async () => {
  db.withTransactionAsync = async () => {
    throw new Error("storage failure");
  };
  const old = dataStore();
  await old.refresh();
  await Promise.all([releaseOldStore(), releaseOldStore()]);
  expect(hooks.close).toHaveBeenCalledTimes(1);
});

it("does not schedule another retry when a late sync fails", async () => {
  await seedQueue();
  const response = deferred<Response>();
  fetchFake.mockReturnValueOnce(response.promise);
  const old = dataStore();
  const refresh = old.refresh();
  await turn();
  expect(fetchFake).toHaveBeenCalledTimes(1);
  await releaseOldStore();
  const timer = vi.spyOn(globalThis, "setTimeout");
  try {
    response.resolve(new Response("", { status: 503 }));
    await refresh;
    expect(timer).not.toHaveBeenCalled();
  } finally {
    timer.mockRestore();
  }
});

it("still clears on sign-out if a concurrent launch deletion fails", async () => {
  await seedQueue();
  const deleted = deferred<void>();
  const retire = releaseOldStore(async () => {
    await deleted.promise;
    throw new Error("file still open");
  });
  const signOut = releaseOldStore(() => clearOldCache(db));
  expect(() => dataStore()).toThrow();
  deleted.resolve();
  await expect(retire).rejects.toThrow("file still open");
  await signOut;
  expect(await oldCacheHolds(db)).toBe(false);
  await dataStore().refresh();
  expect(fetchFake).toHaveBeenCalledTimes(1);
});

it("does not mistake a failed legacy open for an empty queue, and a fresh attempt reads the file", async () => {
  await seedQueue();
  hooks.open.mockRejectedValueOnce(new Error("database is locked"));
  const old = dataStore();
  await old.refresh();
  expect(old.getStatus().storageTrouble).toBe(true);
  await releaseOldStore();
  fetchFake.mockResolvedValueOnce(
    answer({ results: [{ opId, status: "ok" }] }),
  );
  const fresh = dataStore();
  await fresh.refresh();
  expect(fresh.getStatus().storageTrouble).toBeUndefined();
  expect(await createSqliteStorage(db).loadQueue()).toEqual(emptyQueue());
});
