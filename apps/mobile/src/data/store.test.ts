import {
  ApiError,
  CONFLICT_MESSAGES,
  DEVICE_MESSAGES,
  ERROR_MESSAGES,
  type ErrorCode,
  type Id,
  type LineOverride,
  type MonthSummary,
  type PlanMoveResponse,
  type SyncOp,
  type SyncResult,
  type Transaction,
} from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isOnline } from "./network";
import { type QueuedOp, type QueueState, txIdOf } from "./queue";
import { createMemoryStorage, emptyQueue, type Storage } from "./storage";
import {
  createDataStore,
  type DataStore,
  type DataStoreDeps,
  nextRetryDelay,
  SENDING_SHOWN_AFTER_MS,
  shownSyncStatus,
} from "./store";
import { bootstrapFixture, ids, month, tid, upsertBody } from "./test-fixtures";
import type { BalanceEngine } from "./view";

const T1 = tid(1);
const T2 = tid(2);
const T3 = tid(3);
const SALAIRE = ids.transactions.salaire;

/** Balances don't matter here: the server's figures, unchanged. */
const flatEngine: BalanceEngine = {
  accountBalance: (a) => a.startingBalance,
  potBalance: (p) => ({ balance: p.startingBalance, owedBack: 0 }),
  loanRemaining: (a) => a.startingBalance,
};

type Mode =
  | "ok"
  /** The server applies the batch, but the answer never arrives. */
  | "applyThenTimeout"
  | ApiError;

/**
 * A server with the sync contract: ops applied in order, each op id's result
 * recorded and replayed when the op comes again (roadmap §2.4, Task S2).
 */
function fakeServer() {
  const ledger = new Map<Id, SyncResult>();
  const rows = new Map<Id, Transaction>();
  /** Overrides by `lineId:month`. */
  const overrides = new Map<string, LineOverride>();
  const calls: { route: string; args: unknown }[] = [];
  let moveAnswer: PlanMoveResponse = { overrides: [], previous: [] };
  const batches: SyncOp[][] = [];
  let writes = 0;
  let mode: Mode = "ok";
  /** A French reason, or the code and reason the server answers. */
  type Rejection = string | { code?: ErrorCode; reason?: string } | null;
  let reject: (op: SyncOp) => Rejection = () => null;
  let bootstrapError: ApiError | null = null;
  let bootstraps = 0;
  let pause: Promise<void> | null = null;

  const base = bootstrapFixture();
  const applyOp = (op: SyncOp): SyncResult => {
    const replay = ledger.get(op.opId);
    if (replay) return replay;
    const rejection = reject(op);
    if (rejection)
      return {
        opId: op.opId,
        status: "rejected",
        ...(typeof rejection === "string" ? { reason: rejection } : rejection),
      };
    writes++;
    if (op.kind === "tx.upsert") {
      const { clientOpId: _, ...body } = op.body;
      const before =
        rows.get(op.id) ?? base.transactions.find((t) => t.id === op.id);
      rows.set(op.id, {
        ...(before ?? {
          createdAt: "2026-12-10T10:00:00.000Z",
          beforePocket: false,
          source: "manual",
          occurrenceMonth: null,
        }),
        ...body,
        id: op.id,
        updatedAt: "2026-12-10T10:00:00.000Z",
        deletedAt: null,
        clientOpId: op.opId,
      } as Transaction);
    }
    if (op.kind === "due.validate") {
      // Idempotent by the client's transaction id: a second validate answers the stored row.
      const id = op.body.transactionId as Id;
      if (!rows.has(id))
        rows.set(id, {
          id,
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
          type: "expense",
          amount: op.body.amount,
          date: op.body.date,
          countsFor: op.body.month,
          accountId: op.body.accountId,
          potId: null,
          toAccountId: null,
          toPotId: null,
          lineId: op.body.lineId,
          description: null,
          name: null,
          emoji: null,
          paidFromPotId: null,
          tags: [],
          beforePocket: false,
          source: "due",
          occurrenceMonth: op.body.month,
          deletedAt: null,
          clientOpId: op.opId,
        });
    }
    if (op.kind === "due.skip") {
      const key = `${op.body.lineId}:${op.body.month}`;
      overrides.set(key, {
        id: overrides.get(key)?.id ?? op.opId,
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
        lineId: op.body.lineId,
        month: op.body.month,
        amount: 0,
      });
    }
    const result: SyncResult = { opId: op.opId, status: "ok" };
    ledger.set(op.opId, result);
    return result;
  };

  const api: DataStoreDeps["api"] = {
    async sync({ body }) {
      const ops = body.ops as SyncOp[];
      batches.push(ops);
      if (pause) await pause;
      if (mode instanceof ApiError) throw mode;
      const results = ops.map(applyOp);
      if (mode === "applyThenTimeout") {
        mode = "ok";
        throw new ApiError(0, "network", "x");
      }
      return { results };
    },
    async bootstrap() {
      bootstraps++;
      if (bootstrapError) throw bootstrapError;
      const b = bootstrapFixture();
      const known = new Set(b.transactions.map((t) => t.id));
      b.transactions = [
        ...b.transactions.map((t) => rows.get(t.id) ?? t),
        ...[...rows.values()].filter((t) => !known.has(t.id)),
      ];
      b.overrides = [...overrides.values()];
      return b;
    },
    async planMove(args) {
      calls.push({ route: "planMove", args });
      for (const o of moveAnswer.overrides)
        overrides.set(`${o.lineId}:${o.month}`, o);
      return moveAnswer;
    },
    async lineOverridesPut(args) {
      calls.push({ route: "lineOverridesPut", args });
      const { id: lineId, month } = args.params;
      const key = `${lineId}:${month}`;
      const row: LineOverride = {
        id: overrides.get(key)?.id ?? tid("o1"),
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:05:00.000Z",
        lineId: lineId as Id,
        month: month as LineOverride["month"],
        amount: args.body.amount,
      };
      overrides.set(key, row);
      return row;
    },
    async lineOverridesDelete(args) {
      calls.push({ route: "lineOverridesDelete", args });
      const key = `${args.params.id}:${args.params.month}`;
      if (!overrides.delete(key))
        throw new ApiError(404, "not_found", ERROR_MESSAGES.not_found);
      return { ok: true };
    },
    async monthSummary(args) {
      calls.push({ route: "monthSummary", args });
      return { month: args.params.month } as MonthSummary;
    },
    // Pots (Phase 4): covered in accounts.test.ts.
    transfersUpdate: vi.fn(),
    transfersDelete: vi.fn(),
    transfersRestore: vi.fn(),
    closeMonth: vi.fn(),
    reopenMonth: vi.fn(),
    accountsCorrect: vi.fn(),
  };

  return {
    api,
    batches,
    calls,
    overrides,
    answerMove(answer: PlanMoveResponse) {
      moveAnswer = answer;
    },
    get writes() {
      return writes;
    },
    get bootstraps() {
      return bootstraps;
    },
    rows,
    setMode(next: Mode) {
      mode = next;
    },
    rejectWhen(fn: (op: SyncOp) => Rejection) {
      reject = fn;
    },
    failBootstrap(error: ApiError | null) {
      bootstrapError = error;
    },
    /** Holds the next sync answers until the returned function is called. */
    hold() {
      let release = () => {};
      pause = new Promise((resolve) => {
        release = () => {
          pause = null;
          resolve();
        };
      });
      return release;
    },
  };
}

/** Timers run by hand: `fire()` runs the next one. */
function fakeTimers() {
  const scheduled: { fn: () => void; ms: number; handle: number }[] = [];
  let next = 1;
  return {
    timers: {
      setTimeout(fn: () => void, ms: number) {
        const handle = next++;
        scheduled.push({ fn, ms, handle });
        return handle;
      },
      clearTimeout(handle: unknown) {
        const i = scheduled.findIndex((s) => s.handle === handle);
        if (i >= 0) scheduled.splice(i, 1);
      },
    },
    delays: () => scheduled.map((s) => s.ms),
    async fire() {
      const first = scheduled.shift();
      if (!first) throw new Error("no timer scheduled");
      first.fn();
      await flush();
    },
  };
}

/** Lets pending promise chains settle. */
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
}

let server: ReturnType<typeof fakeServer>;
let clock: ReturnType<typeof fakeTimers>;
let storage: Storage;

function makeStore(overrides: Partial<DataStoreDeps> = {}): DataStore {
  let n = 0;
  return createDataStore({
    storage,
    api: server.api,
    newId: () => tid(`a${++n}`),
    now: () => new Date("2026-12-10T09:00:00.000Z"),
    timers: clock.timers,
    engine: flatEngine,
    ...overrides,
  });
}

/** A store started with the fixture already cached, like any launch after the first. */
async function cachedStore(): Promise<DataStore> {
  await storage.saveCache(bootstrapFixture());
  const store = makeStore();
  await store.start();
  return store;
}

const tx = (store: DataStore, id: Id) =>
  store.getLocal().data?.transactions.find((t) => t.id === id);

beforeEach(() => {
  server = fakeServer();
  clock = fakeTimers();
  storage = createMemoryStorage();
});

describe("nextRetryDelay", () => {
  it("is 5 s, 30 s, 2 min, then none (wait for the next trigger)", () => {
    expect([0, 1, 2, 3, 4].map(nextRetryDelay)).toEqual([
      5_000,
      30_000,
      120_000,
      null,
      null,
    ]);
  });
});

describe("sending the queue", () => {
  it("sends the whole queue in order as one POST sync, and ok removes each op", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    await store.saveTransaction(T2, upsertBody({ amount: 500 }));
    await store.deleteTransaction(SALAIRE);
    expect(server.batches).toEqual([]);

    store.setOnline(true);
    await flush();
    expect(server.batches).toHaveLength(1);
    expect(server.batches[0]?.map((op) => op.kind)).toEqual([
      "tx.upsert",
      "tx.upsert",
      "tx.delete",
    ]);
    const queue = await storage.loadQueue();
    expect(queue.pending).toEqual([]);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    // Still shown (acknowledged, not yet in a bootstrap), now as sent.
    expect(tx(store, T1)?.amount).toBe(1290);
    expect(store.getLocal().data?.delivery[T1]).toBe("sent");
  });

  it("each mutation returns once queued and stored, then syncs if online", async () => {
    const store = await cachedStore();
    const release = server.hold();
    const result = await store.saveTransaction(T1, upsertBody());
    expect(result).toEqual({ queuedOffline: false });
    expect((await storage.loadQueue()).pending).toHaveLength(1);
    expect(store.getStatus().state).toBe("sending");
    release();
    await flush();
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("refuses a body that fails the contract, queuing nothing", async () => {
    const store = await cachedStore();
    await expect(
      store.saveTransaction(T1, upsertBody({ amount: 0 })),
    ).rejects.toMatchObject({ code: "invalid" });
    expect((await storage.loadQueue()).pending).toEqual([]);
  });

  it("a rejected op is marked failed with its reason (French) and the others go on", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    server.rejectWhen((op) =>
      op.kind === "tx.upsert" && op.id === T1
        ? { code: "not_found", reason: "Cet élément n’existe plus" }
        : null,
    );
    await store.saveTransaction(T1, upsertBody());
    await store.saveTransaction(T2, upsertBody());
    store.setOnline(true);
    await flush();
    const queue = await storage.loadQueue();
    expect(queue.pending.map((o) => [o.op.opId, o.failure])).toEqual([
      [tid("a1"), "Cet élément n’existe plus"],
    ]);
    expect(store.getLocal().data?.failures[T1]).toEqual({
      opId: tid("a1"),
      reason: "Cet élément n’existe plus",
    });
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 1,
    });

    // The failed op isn't sent again by later syncs.
    await store.saveTransaction(T3, upsertBody());
    await flush();
    expect(server.batches.at(-1)?.map((op) => op.opId)).toEqual([tid("a3")]);
  });

  it("retryFailed sends it again under a new op id; discardFailed drops it", async () => {
    const store = await cachedStore();
    server.rejectWhen(() => "Compte introuvable");
    await store.saveTransaction(T1, upsertBody());
    await store.saveTransaction(T2, upsertBody());
    await flush();
    expect(store.getStatus().failed).toBe(2);

    server.rejectWhen(() => null);
    await store.retryFailed(T1);
    await flush();
    expect(server.batches.at(-1)?.map((op) => op.opId)).toEqual([tid("a3")]);
    expect(store.getLocal().data?.delivery[T1]).toBe("sent");

    await store.discardFailed(T2);
    expect(tx(store, T2)).toBeUndefined();
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("a delete the server answers not_found is done: the transaction never got there", async () => {
    const store = await cachedStore();
    // The create goes out but the server never gets it; the edit is rejected.
    server.setMode(new ApiError(0, "network", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    server.setMode("ok");
    server.rejectWhen((op) =>
      op.kind === "tx.upsert" ? "Compte supprimé" : null,
    );
    await store.saveTransaction(T1, upsertBody({ amount: 1390 }));
    await store.syncNow();
    await flush();
    expect(store.getStatus().failed).toBe(1);

    // Deleting it must reach the server (the create may be there) and then settle.
    server.rejectWhen((op) =>
      op.kind === "tx.delete"
        ? { code: "not_found", reason: "Cet élément n’existe plus" }
        : null,
    );
    await store.deleteTransaction(T1);
    await flush();
    expect(server.batches.at(-1)?.map((op) => op.kind)).toEqual(["tx.delete"]);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    expect(tx(store, T1)?.deletedAt).not.toBeNull();

    // Undo brings the failed edit back and sends nothing: the server never had it.
    const sentBefore = server.batches.length;
    await store.undoDelete(T1);
    await flush();
    expect(server.batches).toHaveLength(sentBefore);
    expect(tx(store, T1)).toMatchObject({ amount: 1390, deletedAt: null });
    expect(store.getLocal().data?.delivery[T1]).toBe("failed");
    expect(store.getLocal().data?.failures[T1]?.reason).toBe("Compte supprimé");
  });

  it("a delete behind a create that times out then is rejected takes the failed create with it", async () => {
    const store = makeStore({ engine: undefined });
    await storage.saveCache(bootstrapFixture());
    await store.start();
    const balance = () =>
      store
        .getLocal()
        .data?.accounts.find((a) => a.id === ids.accounts.compteCourant)
        ?.balance;
    const before = balance();

    // C goes out and never gets an answer; D is queued behind it.
    server.setMode(new ApiError(0, "network", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    server.setMode("ok");
    server.rejectWhen((op) =>
      op.kind === "tx.upsert"
        ? { code: "invalid", reason: "Compte supprimé" }
        : { code: "not_found" },
    );
    await store.deleteTransaction(T1);
    await flush();
    expect(server.batches.at(-1)?.map((op) => op.kind)).toEqual([
      "tx.upsert",
      "tx.delete",
    ]);

    const shown = tx(store, T1);
    expect(shown === undefined || shown.deletedAt !== null).toBe(true);
    expect(await storage.loadQueue()).toEqual(emptyQueue());
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    expect(balance()).toBe(before);
  });

  it.each(["not_found", "ok"] as const)(
    "a delete queued while its create is in flight still goes when the create is rejected (delete answered %s)",
    async (answer) => {
      const store = await cachedStore();
      server.rejectWhen((op) =>
        op.kind === "tx.upsert"
          ? { code: "conflict", reason: CONFLICT_MESSAGES.setupNotStarted }
          : op.kind === "tx.delete" && answer === "not_found"
            ? { code: "not_found" }
            : null,
      );
      const release = server.hold();
      await store.saveTransaction(T1, upsertBody());
      await store.deleteTransaction(T1);
      release();
      await flush();
      expect(server.batches.map((b) => b.map((op) => op.kind))).toEqual([
        ["tx.upsert"],
        ["tx.delete"],
      ]);
      expect((await storage.loadQueue()).pending).toEqual([]);
      expect(store.getStatus()).toEqual({
        state: "idle",
        queued: 0,
        failed: 0,
      });
      const shown = tx(store, T1);
      expect(shown === undefined || shown.deletedAt !== null).toBe(true);
    },
  );

  it("only the code says not_found: a delete rejected with that text alone stays failed", async () => {
    const store = await cachedStore();
    server.rejectWhen((op) =>
      op.kind === "tx.delete" ? "Cet élément n’existe plus" : null,
    );
    await store.deleteTransaction(SALAIRE);
    await flush();
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 1,
    });
  });

  it("a rejection without a reason reads from its code, else says the request is invalid (R35)", async () => {
    const store = await cachedStore();
    server.rejectWhen((op) =>
      op.kind === "tx.upsert"
        ? op.id === T1
          ? { code: "not_found" }
          : {}
        : null,
    );
    await store.saveTransaction(T1, upsertBody());
    await store.saveTransaction(T2, upsertBody());
    await flush();
    const failures = store.getLocal().data?.failures;
    expect(failures?.[T1]?.reason).toBe(ERROR_MESSAGES.not_found);
    expect(failures?.[T2]?.reason).toBe(ERROR_MESSAGES.invalid);
  });

  it("150 queued ops go in two requests, 100 then 50", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    for (let i = 1; i <= 150; i++)
      await store.saveTransaction(tid(`c${i}`), upsertBody());
    store.setOnline(true);
    await flush();
    expect(server.batches.map((b) => b.length)).toEqual([100, 50]);
    expect(server.batches.flat().map((op) => "id" in op && op.id)).toEqual(
      Array.from({ length: 150 }, (_, i) => tid(`c${i + 1}`)),
    );
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("a kind the server doesn't handle yet shows the invalid request message, never its English reason", async () => {
    const store = await cachedStore();
    server.rejectWhen(() => ({ code: "invalid", reason: "unsupported" }));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    expect(store.getLocal().data?.failures[T1]?.reason).toBe(
      ERROR_MESSAGES.invalid,
    );
  });

  it("an invalid batch (400) fails only the ops that break the contract", async () => {
    // An op stored by an older version of the app, no longer valid, then a good one.
    const op = (opId: Id, id: Id, amount: number): QueuedOp => ({
      op: { opId, kind: "tx.upsert", id, body: upsertBody({ amount }) },
      queuedAt: "2026-12-09T20:00:00.000Z",
      attempted: false,
      earlierAttempt: false,
      failure: null,
    });
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue({
      ...emptyQueue(),
      pending: [op(tid("b1"), T2, -5), op(tid("b2"), T1, 1290)],
    });
    let first = true;
    const store = makeStore({
      api: {
        ...server.api,
        async sync(args) {
          if (first) {
            first = false;
            throw new ApiError(
              400,
              "invalid",
              "Le montant doit être supérieur à 0",
            );
          }
          return server.api.sync(args);
        },
      },
    });
    await store.start();
    await store.syncNow();
    await flush();
    const after = await storage.loadQueue();
    expect(after.pending.map((o) => [o.op.opId, o.failure])).toEqual([
      [tid("b1"), "Le montant doit être supérieur à 0"],
    ]);
    expect(after.sent.map((o) => o.op.opId)).toEqual([tid("b2")]);
  });
});

describe("network failures and retries", () => {
  it("keep everything, retry after 5 s, 30 s, 2 min, then wait for a trigger", async () => {
    const store = await cachedStore();
    server.setMode(new ApiError(0, "network", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    expect((await storage.loadQueue()).pending).toHaveLength(1);
    expect(store.getStatus()).toEqual({
      state: "offline",
      queued: 1,
      failed: 0,
    });
    expect(clock.delays()).toEqual([5_000]);

    await clock.fire();
    expect(clock.delays()).toEqual([30_000]);
    await clock.fire();
    expect(clock.delays()).toEqual([120_000]);
    await clock.fire();
    expect(clock.delays()).toEqual([]);
    expect(server.batches).toHaveLength(4);

    // A trigger (here: foreground) starts again, and succeeds.
    server.setMode("ok");
    await store.syncNow();
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    expect(server.writes).toBe(1);
  });

  it("a 5xx is not offline: it shows as sending while it backs off 5 s, then 30 s", async () => {
    const store = await cachedStore();
    server.setMode(new ApiError(500, "server", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    expect(store.getStatus()).toEqual({
      state: "sending",
      queued: 1,
      failed: 0,
    });
    expect(clock.delays()).toEqual([5_000]);
    // An unreadable answer is the server's too.
    server.setMode(new ApiError(200, "bad_response", "x"));
    await clock.fire();
    expect(store.getStatus().state).toBe("sending");
    expect(clock.delays()).toEqual([30_000]);

    server.setMode("ok");
    await clock.fire();
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("the third 5xx in a row fails that batch's ops, which Réessayer sends again", async () => {
    const store = await cachedStore();
    server.setMode(new ApiError(503, "server", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    await clock.fire();
    await clock.fire();
    expect(server.batches).toHaveLength(3);
    expect(clock.delays()).toEqual([]);
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 1,
    });
    expect(store.getLocal().data?.failures[T1]?.reason).toBe(
      ERROR_MESSAGES.server,
    );

    server.setMode("ok");
    await store.retryFailed(T1);
    await flush();
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    expect(server.rows.get(T1)?.amount).toBe(1290);
  });

  it.each([401, 403, 404, 429])(
    "a %i is handled like the network: offline backoff, nothing failed",
    async (code) => {
      const store = await cachedStore();
      server.setMode(new ApiError(code, "server", "x"));
      await store.saveTransaction(T1, upsertBody());
      await flush();
      expect(store.getStatus()).toEqual({
        state: "offline",
        queued: 1,
        failed: 0,
      });
      await clock.fire();
      await clock.fire();
      await clock.fire();
      expect(clock.delays()).toEqual([]);
      expect(store.getStatus()).toEqual({
        state: "offline",
        queued: 1,
        failed: 0,
      });
    },
  );

  it("a network failure between two 5xx starts the count again", async () => {
    const store = await cachedStore();
    server.setMode(new ApiError(500, "server", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    server.setMode(new ApiError(0, "network", "x"));
    await clock.fire();
    expect(store.getStatus().state).toBe("offline");
    server.setMode(new ApiError(500, "server", "x"));
    await store.syncNow();
    await flush();
    await clock.fire();
    expect(store.getStatus()).toEqual({
      state: "sending",
      queued: 1,
      failed: 0,
    });
  });

  it("a 5xx failure may have reached the server: deleting the row still sends a delete", async () => {
    const store = await cachedStore();
    server.setMode(new ApiError(502, "server", "x"));
    await store.saveTransaction(T1, upsertBody());
    await flush();
    await clock.fire();
    await clock.fire();
    expect(store.getStatus().failed).toBe(1);
    server.setMode("ok");
    await store.deleteTransaction(T1);
    await flush();
    expect(server.batches.at(-1)?.map((op) => op.kind)).toEqual(["tx.delete"]);
  });

  it("the same batch resent after a timeout gives one row per op, removed once", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    await store.saveTransaction(T2, upsertBody({ amount: 500 }));
    server.setMode("applyThenTimeout");
    store.setOnline(true);
    await flush();
    // The server wrote both; the phone didn't hear back and keeps both.
    expect(server.writes).toBe(2);
    expect((await storage.loadQueue()).pending).toHaveLength(2);
    expect(clock.delays()).toEqual([5_000]);

    await clock.fire();
    // Resent with the same op ids; the server replayed its stored results.
    const [first, second] = server.batches;
    expect(second?.map((op) => op.opId)).toEqual(first?.map((op) => op.opId));
    expect(server.writes).toBe(2);
    expect(server.rows.size).toBe(2);
    const queue = await storage.loadQueue();
    expect(queue.pending).toEqual([]);
    expect(queue.sent.map((o) => o.op.opId)).toEqual([tid("a1"), tid("a2")]);
  });

  it("an edit while its upsert is in flight is sent next, under a new op id", async () => {
    const store = await cachedStore();
    const release = server.hold();
    await store.saveTransaction(T1, upsertBody());
    await store.saveTransaction(T1, upsertBody({ amount: 1500 }));
    release();
    await flush();
    expect(server.batches.map((b) => b.map((op) => op.opId))).toEqual([
      [tid("a1")],
      [tid("a2")],
    ]);
    expect(server.rows.get(T1)?.amount).toBe(1500);
    expect((await storage.loadQueue()).pending).toEqual([]);
  });
});

describe("offline", () => {
  it("queues without trying to send, says so, and sends when the network is back", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    expect(store.getStatus()).toEqual({
      state: "offline",
      queued: 0,
      failed: 0,
    });
    expect(await store.saveTransaction(T1, upsertBody())).toEqual({
      queuedOffline: true,
    });
    await flush();
    expect(server.batches).toEqual([]);
    expect(store.getStatus()).toEqual({
      state: "offline",
      queued: 1,
      failed: 0,
    });
    expect(store.getLocal().data?.delivery[T1]).toBe("queued");

    store.setOnline(true);
    await flush();
    expect(server.batches).toHaveLength(1);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("online means connected: a network Android hasn't validated still sends", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    store.setOnline(
      isOnline({ isConnected: true, isInternetReachable: false }),
    );
    await flush();
    expect(server.batches).toHaveLength(1);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    expect(isOnline({ isConnected: false, isInternetReachable: true })).toBe(
      false,
    );
  });

  it("three expenses logged offline are sent once", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    for (const id of [T1, T2, T3])
      await store.saveTransaction(id, upsertBody());
    store.setOnline(true);
    store.setOnline(true);
    await store.syncNow();
    await flush();
    expect(server.writes).toBe(3);
    expect(server.batches.flat()).toHaveLength(3);
  });

  it("undo of an offline create's delete sends nothing at all", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    await store.deleteTransaction(T1);
    expect(tx(store, T1)?.deletedAt).not.toBeNull();
    await store.undoDelete(T1);
    expect(tx(store, T1)?.deletedAt).toBeNull();
    await store.deleteTransaction(T1);
    store.setOnline(true);
    await flush();
    expect(server.batches).toEqual([]);
  });

  it("undo after the delete was sent queues and sends a restore", async () => {
    const store = await cachedStore();
    await store.deleteTransaction(SALAIRE);
    await flush();
    await store.undoDelete(SALAIRE);
    await flush();
    expect(server.batches.map((b) => b.map((op) => op.kind))).toEqual([
      ["tx.delete"],
      ["tx.restore"],
    ]);
    expect(tx(store, SALAIRE)?.deletedAt).toBeNull();
  });
});

describe("cache and refresh", () => {
  it("first launch: loading, then the bootstrap, stored", async () => {
    const store = makeStore();
    expect(store.getLocal()).toEqual({
      data: null,
      loading: true,
      error: null,
    });
    await store.start();
    expect(store.getLocal().loading).toBe(true);
    await store.refresh();
    expect(store.getLocal().loading).toBe(false);
    expect(store.getLocal().data?.today).toBe("2026-12-10");
    expect(await storage.loadCache()).toEqual(bootstrapFixture());
  });

  it("a later launch shows the cache at once, without loading", async () => {
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue({
      ...emptyQueue(),
      pending: [
        {
          op: {
            opId: tid("q1"),
            kind: "tx.upsert",
            id: T1,
            body: upsertBody(),
          },
          queuedAt: "2026-12-09T20:00:00.000Z",
          attempted: false,
          earlierAttempt: false,
          failure: null,
        },
      ],
    });
    const store = makeStore();
    await store.start();
    expect(store.getLocal().loading).toBe(false);
    expect(tx(store, T1)?.amount).toBe(1290);
    expect(store.getStatus().queued).toBe(1);
  });

  it("refresh sends the queue first, then replaces the cache and forgets what it now has", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    store.setOnline(true);
    await store.refresh();
    expect(server.batches).toHaveLength(1);
    expect(server.bootstraps).toBe(1);
    const queue = await storage.loadQueue();
    expect(queue).toEqual(emptyQueue());
    expect(
      (await storage.loadCache())?.transactions.some((t) => t.id === T1),
    ).toBe(true);
    expect(tx(store, T1)?.amount).toBe(1290);
    expect(store.getLocal().data?.delivery[T1]).toBe("sent");
  });

  it("a failed refresh keeps the cache, reports the error and adds no sync state", async () => {
    const store = await cachedStore();
    const error = new ApiError(
      0,
      "network",
      "Le serveur ne répond pas. Réessaie dans un moment.",
    );
    server.failBootstrap(error);
    await expect(store.refresh()).rejects.toBe(error);
    expect(store.getLocal().data?.today).toBe("2026-12-10");
    expect(store.getLocal().error).toBe(error);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });

    server.failBootstrap(null);
    await store.refresh();
    expect(store.getLocal().error).toBeNull();
  });

  it("an op acknowledged while a bootstrap is on its way, counting outside the cached months, is in the balance once", async () => {
    // The server's bootstrap: balances over every row, transactions only for
    // the cached months, computed when it answers.
    const amount = 1290;
    let answer: () => void = () => {};
    const api: DataStoreDeps["api"] = {
      ...server.api,
      async bootstrap() {
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        const b = bootstrapFixture();
        const counted = [...server.rows.values()].filter(
          (t) => t.accountId === ids.accounts.compteCourant,
        );
        b.accounts = b.accounts.map((a) =>
          a.id === ids.accounts.compteCourant
            ? { ...a, balance: a.balance - counted.length * amount }
            : a,
        );
        return b;
      },
    };
    await storage.saveCache(bootstrapFixture());
    const store = makeStore({ api, engine: undefined });
    await store.start();
    const balance = () =>
      store
        .getLocal()
        .data?.accounts.find((a) => a.id === ids.accounts.compteCourant)
        ?.balance;
    const before = balance() ?? 0;

    const refreshing = store.refresh();
    await flush();
    await store.saveTransaction(
      T1,
      upsertBody({ amount, countsFor: month("2027-01") }),
    );
    await flush();
    answer();
    await refreshing;
    await flush();
    expect(server.rows.has(T1)).toBe(true);
    expect(balance()).toBe(before - amount);

    // And after the next bootstrap, still once.
    const again = store.refresh();
    await flush();
    answer();
    await again;
    expect(balance()).toBe(before - amount);
  });

  it("listeners hear every change; snapshots are stable between changes", async () => {
    const store = await cachedStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const a = store.getLocal();
    expect(store.getLocal()).toBe(a);
    expect(store.getStatus()).toBe(store.getStatus());
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    expect(listener).toHaveBeenCalled();
    expect(store.getLocal()).not.toBe(a);
    unsubscribe();
  });
});

describe("shownSyncStatus (Sync status: Sending over 300 ms)", () => {
  const idle = { state: "idle", queued: 0, failed: 0 } as const;
  const sending = { state: "sending", queued: 1, failed: 0 } as const;
  const offline = { state: "offline", queued: 1, failed: 0 } as const;

  it("waits 300 ms before showing sending", () => {
    expect(SENDING_SHOWN_AFTER_MS).toBe(300);
    expect(shownSyncStatus(sending, idle, 0)).toEqual({
      ...sending,
      state: "idle",
    });
    expect(shownSyncStatus(sending, idle, 299)).toEqual({
      ...sending,
      state: "idle",
    });
    expect(shownSyncStatus(sending, idle, 300)).toEqual(sending);
  });

  it("keeps the state shown before the send meanwhile", () => {
    expect(shownSyncStatus(sending, offline, 100).state).toBe("offline");
  });

  it("shows every other state at once", () => {
    expect(shownSyncStatus(offline, idle, 0)).toEqual(offline);
    expect(shownSyncStatus(idle, sending, 0)).toEqual(idle);
  });
});

describe("a stored queue that can't be read", () => {
  /** Memory storage whose loadQueue fails `n` times, counting saves. */
  function flakyStorage(failLoads: number) {
    const inner = createMemoryStorage();
    let left = failLoads;
    const saves: QueuedOp[][] = [];
    const wrapped: Storage = {
      ...inner,
      loadCache: () => inner.loadCache(),
      saveCache: (b) => inner.saveCache(b),
      async loadQueue() {
        if (left > 0) {
          left--;
          throw new Error("disk I/O error");
        }
        return inner.loadQueue();
      },
      async saveQueue(q) {
        saves.push(q.pending);
        return inner.saveQueue(q);
      },
    };
    return { inner, storage: wrapped, saves };
  }

  const stored = (opId: Id, id: Id): QueuedOp => ({
    op: { opId, kind: "tx.upsert", id, body: upsertBody() },
    queuedAt: "2026-12-09T20:00:00.000Z",
    attempted: false,
    earlierAttempt: false,
    failure: null,
  });

  it("is never overwritten: nothing is saved or sent until a load works, then both are kept", async () => {
    const flaky = flakyStorage(3);
    await flaky.inner.saveCache(bootstrapFixture());
    await flaky.inner.saveQueue({
      ...emptyQueue(),
      pending: [stored(tid("q1"), T2), stored(tid("q2"), T3)],
    });
    storage = flaky.storage;
    const store = makeStore();
    await store.start(); // first load fails
    await store.saveTransaction(T1, upsertBody()); // its save and send: two more
    await flush();
    expect(flaky.saves).toEqual([]);
    expect(server.batches).toEqual([]);
    expect(tx(store, T1)?.amount).toBe(1290);

    // The next trigger reads the stored queue, keeps it first, then sends all.
    await store.syncNow();
    await flush();
    const order = [tid("q1"), tid("q2"), tid("a1")];
    expect(flaky.saves[0]?.map((o) => o.op.opId)).toEqual(order);
    expect(server.batches.flat().map((op) => op.opId)).toEqual(order);
    expect((await flaky.inner.loadQueue()).sent.map((o) => o.op.opId)).toEqual(
      order,
    );
  });

  it("while storage fails, what is queued shows as failed, not silently lost", async () => {
    const flaky = flakyStorage(Number.POSITIVE_INFINITY);
    await flaky.inner.saveCache(bootstrapFixture());
    storage = flaky.storage;
    const store = makeStore();
    await store.start();
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 0,
      storageTrouble: true,
    });
    await store.saveTransaction(T1, upsertBody());
    await flush();
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 1,
      storageTrouble: true,
    });
    expect(store.getLocal().data?.delivery[T1]).toBe("failed");
    expect(store.getLocal().data?.failures[T1]?.reason).toBe(
      DEVICE_MESSAGES.storage,
    );
  });

  it("a queue save that fails shows as failed until one works", async () => {
    let broken = true;
    const inner = createMemoryStorage();
    await inner.saveCache(bootstrapFixture());
    storage = {
      ...inner,
      loadCache: () => inner.loadCache(),
      saveCache: (b) => inner.saveCache(b),
      loadQueue: () => inner.loadQueue(),
      async saveQueue(q) {
        if (broken) throw new Error("disk full");
        return inner.saveQueue(q);
      },
    };
    const store = makeStore();
    await store.start();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 1,
      storageTrouble: true,
    });
    expect(store.getLocal().data?.delivery[T1]).toBe("failed");
    broken = false;
    await store.saveTransaction(T2, upsertBody());
    expect(store.getStatus()).toEqual({
      state: "offline",
      queued: 2,
      failed: 0,
    });
    expect((await inner.loadQueue()).pending).toHaveLength(2);
  });

  /** Memory storage whose reads and writes can be broken at will. */
  function switchable() {
    const inner = createMemoryStorage();
    const broken = { load: false, save: false };
    let saves = 0;
    const stored: QueueState[] = [];
    const wrapped: Storage = {
      loadCache: () => inner.loadCache(),
      saveCache: (b) => inner.saveCache(b),
      async loadQueue() {
        if (broken.load) throw new Error("disk I/O error");
        return inner.loadQueue();
      },
      async saveQueue(q) {
        saves++;
        if (broken.save) throw new Error("disk full");
        stored.push(structuredClone(q));
        return inner.saveQueue(q);
      },
    };
    return {
      inner,
      storage: wrapped,
      broken,
      /** Every queue a save stored, in order. */
      stored,
      get saves() {
        return saves;
      },
    };
  }

  it("ops failed by storage are stored as they were: never saved failed once a save works", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    storage = sw.storage;
    const store = makeStore();
    await store.start();
    store.setOnline(false);
    sw.broken.save = true;
    await store.saveTransaction(T1, upsertBody());
    expect(store.getLocal().data?.delivery[T1]).toBe("failed");
    sw.broken.save = false;
    await store.saveTransaction(T2, upsertBody());
    expect(sw.stored.length).toBeGreaterThan(0);
    for (const q of sw.stored)
      expect(q.pending.map((o) => o.failure)).toEqual([null, null]);
  });

  it("a failed save is tried again by the backoff timer, then the queue goes", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    storage = sw.storage;
    const store = makeStore();
    await store.start();
    sw.broken.save = true;
    await store.saveTransaction(T1, upsertBody());
    await flush();
    expect(server.batches).toEqual([]);
    expect(clock.delays()).toEqual([5_000]);
    sw.broken.save = false;
    await clock.fire();
    expect(server.batches.flat().map((op) => op.kind)).toEqual(["tx.upsert"]);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("a launch that can't read the queue says so until a trigger can, then shows the stored ops", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    await sw.inner.saveQueue({
      ...emptyQueue(),
      pending: [stored(tid("q1"), T2)],
    });
    sw.broken.load = true;
    storage = sw.storage;
    const store = makeStore();
    await store.start();
    await store.syncNow();
    expect(store.getStatus()).toMatchObject({
      state: "failed",
      storageTrouble: true,
    });
    sw.broken.load = false;
    await store.syncNow();
    await flush();
    expect(tx(store, T2)?.amount).toBe(1290);
    expect(server.batches.flat().map((op) => op.opId)).toEqual([tid("q1")]);
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
  });

  it("Réessayer reads and saves the queue again", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    await sw.inner.saveQueue({
      ...emptyQueue(),
      pending: [stored(tid("q1"), T2)],
    });
    sw.broken.load = true;
    storage = sw.storage;
    const store = makeStore();
    await store.start();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    expect(store.getLocal().data?.delivery[T1]).toBe("failed");
    sw.broken.load = false;
    await store.retryFailed(T1);
    expect(
      (await sw.inner.loadQueue()).pending.map((o) => [
        txIdOf(o.op),
        o.failure,
      ]),
    ).toEqual([
      [T2, null],
      [T1, null],
    ]);
    expect(store.getStatus()).toEqual({
      state: "offline",
      queued: 2,
      failed: 0,
    });
  });

  it("retryStorage reads and stores the queue again, offline too", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    await sw.inner.saveQueue({
      ...emptyQueue(),
      pending: [stored(tid("q1"), T2)],
    });
    sw.broken.load = true;
    storage = sw.storage;
    const store = makeStore();
    store.setOnline(false);
    await store.start();
    expect(store.getStatus()).toMatchObject({
      state: "failed",
      storageTrouble: true,
    });
    sw.broken.load = false;
    await store.retryStorage();
    expect(tx(store, T2)?.amount).toBe(1290);
    expect(store.getStatus()).toEqual({
      state: "offline",
      queued: 1,
      failed: 0,
    });
    expect(server.batches).toEqual([]);
  });

  it("Réessayer on a row failed by storage works offline", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    storage = sw.storage;
    const store = makeStore();
    await store.start();
    store.setOnline(false);
    sw.broken.save = true;
    await store.saveTransaction(T1, upsertBody());
    expect(store.getLocal().data?.delivery[T1]).toBe("failed");
    sw.broken.save = false;
    await store.retryFailed(T1);
    expect(store.getLocal().data?.delivery[T1]).toBe("queued");
    expect((await sw.inner.loadQueue()).pending).toHaveLength(1);
  });

  it("a send whose attempted mark can't be stored doesn't go", async () => {
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    storage = sw.storage;
    const store = makeStore();
    await store.start();
    store.setOnline(false);
    await store.saveTransaction(T1, upsertBody());
    sw.broken.save = true;
    store.setOnline(true);
    await flush();
    expect(server.batches).toEqual([]);
    expect(store.getStatus().state).toBe("failed");
  });

  it("ops acknowledged before launch, read after a fresh bootstrap, aren't counted twice", async () => {
    const amount = 1290;
    const sw = switchable();
    await sw.inner.saveCache(bootstrapFixture());
    await sw.inner.saveQueue({
      ...emptyQueue(),
      sent: [
        {
          ...stored(tid("s1"), T1),
          op: {
            opId: tid("s1"),
            kind: "tx.upsert",
            id: T1,
            body: upsertBody({ amount, countsFor: month("2027-01") }),
          },
          attempted: true,
        },
      ],
    });
    sw.broken.load = true;
    storage = sw.storage;
    // The server has T1 (outside the cached months): only its balance shows it.
    const store = makeStore({
      engine: undefined,
      api: {
        ...server.api,
        async bootstrap() {
          const b = bootstrapFixture();
          b.accounts = b.accounts.map((a) =>
            a.id === ids.accounts.compteCourant
              ? { ...a, balance: a.balance - amount }
              : a,
          );
          return b;
        },
      },
    });
    await store.start();
    const balance = () =>
      store
        .getLocal()
        .data?.accounts.find((a) => a.id === ids.accounts.compteCourant)
        ?.balance;
    const before = balance() ?? 0;
    await store.refresh();
    sw.broken.load = false;
    await store.syncNow();
    await flush();
    expect(balance()).toBe(before - amount);
  });

  it("rows set aside as unreadable are counted in the status", async () => {
    const inner = createMemoryStorage();
    await inner.saveCache(bootstrapFixture());
    storage = { ...inner, unreadableCount: async () => 2 };
    const store = makeStore();
    await store.start();
    await flush();
    expect(store.getStatus()).toEqual({
      state: "idle",
      queued: 0,
      failed: 0,
      unreadable: 2,
    });
  });
});

// Phase 3: due items and moving money (plan 2026-12-09, Task D2).
describe("due items and moving money", () => {
  const ELEC = ids.lines.electricite;
  const TEL = ids.lines.telephone;
  const DEC = month("2026-12");
  const validateBody = {
    lineId: ELEC,
    month: DEC,
    amount: 7120,
    accountId: ids.accounts.compteCourant,
    date: "2026-12-10" as Transaction["date"],
  };
  const override = (store: DataStore, lineId: Id) =>
    store
      .getLocal()
      .data?.overrides.find((o) => o.lineId === lineId && o.month === DEC);

  it("validateDue offline queues one op and the local data shows the transaction", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    const result = await store.validateDue(validateBody);
    expect(result).toEqual({ transactionId: tid("a1"), queuedOffline: true });
    const { pending } = await storage.loadQueue();
    expect(pending.map((o) => o.op)).toEqual([
      {
        opId: tid("a2"),
        kind: "due.validate",
        body: {
          ...validateBody,
          transactionId: tid("a1"),
          pendingTransferId: tid("a2"),
        },
      },
    ]);
    expect(tx(store, tid("a1"))).toMatchObject({
      type: "expense",
      amount: 7120,
      source: "due",
      countsFor: DEC,
    });
    expect(store.getLocal().data?.delivery[tid("a1")]).toBe("queued");
    expect(server.batches).toEqual([]);
  });

  it("validateDue refuses a body that breaks the contract, queuing nothing", async () => {
    const store = await cachedStore();
    await expect(
      store.validateDue({ ...validateBody, amount: 0 }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect((await storage.loadQueue()).pending).toEqual([]);
  });

  it("a validate resent after a timeout gives one row on the server", async () => {
    const store = await cachedStore();
    server.setMode("applyThenTimeout");
    const { transactionId } = await store.validateDue(validateBody);
    await flush();
    expect(store.getStatus().state).toBe("offline");
    await clock.fire();
    expect(server.batches).toHaveLength(2);
    expect(server.batches[1]).toEqual(server.batches[0]);
    expect(
      [...server.rows.values()].filter((t) => t.lineId === ELEC),
    ).toHaveLength(1);
    await store.refresh();
    expect((await storage.loadQueue()).sent).toEqual([]);
    expect(
      store.getLocal().data?.transactions.filter((t) => t.id === transactionId),
    ).toHaveLength(1);
  });

  it("undoValidate is the delete rules: an unsent validate leaves the queue, nothing is sent", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    const { transactionId } = await store.validateDue(validateBody);
    await store.deleteTransaction(transactionId);
    expect((await storage.loadQueue()).pending).toEqual([]);
    store.setOnline(true);
    await flush();
    expect(server.batches).toEqual([]);
  });

  it("skipDue answers the month's override before it, queues the skip and shows 0", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    expect(await store.skipDue({ lineId: TEL, month: DEC })).toEqual({
      previous: null,
      queuedOffline: true,
    });
    expect(override(store, TEL)?.amount).toBe(0);
    const { pending } = await storage.loadQueue();
    expect(pending.map((o) => o.op.kind)).toEqual(["due.skip"]);
  });

  it("skipDue's previous is the cached override's amount", async () => {
    const cached = bootstrapFixture();
    cached.overrides = [
      {
        id: tid("o9"),
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
        lineId: ids.lines.netflix,
        month: DEC,
        amount: 1599,
      },
    ];
    await storage.saveCache(cached);
    const store = makeStore();
    await store.start();
    store.setOnline(false);
    const { previous } = await store.skipDue({
      lineId: ids.lines.netflix,
      month: DEC,
    });
    expect(previous).toBe(1599);
  });

  it("a skip failed by three 5xx, alone in its batch, goes again with the sheet's Réessayer (no failed row)", async () => {
    const store = await cachedStore();
    server.setMode(new ApiError(503, "server", "x"));
    await store.skipDue({ lineId: TEL, month: DEC });
    await flush();
    await clock.fire();
    await clock.fire();
    expect(server.batches).toHaveLength(3);
    expect(store.getStatus()).toEqual({
      state: "failed",
      queued: 0,
      failed: 1,
    });
    // No transaction row is failed: the sheet has no id to retry.
    expect(store.getLocal().data?.failures).toEqual({});
    // Kept as the person chose it while it waits (the status says failed).
    expect(override(store, TEL)?.amount).toBe(0);

    server.setMode("ok");
    await store.retryUnattached();
    await flush();
    expect(store.getStatus()).toEqual({ state: "idle", queued: 0, failed: 0 });
    expect(server.overrides.get(`${TEL}:${DEC}`)?.amount).toBe(0);
    expect((await storage.loadQueue()).pending).toEqual([]);
  });

  it("undoSkip before sending drops the queued skip and calls nothing", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.skipDue({ lineId: TEL, month: DEC });
    await store.undoSkip({ lineId: TEL, month: DEC }, null);
    expect((await storage.loadQueue()).pending).toEqual([]);
    expect(override(store, TEL)).toBeUndefined();
    expect(server.calls).toEqual([]);
  });

  it("undoSkip after sending calls DELETE …/overrides/[month] when there was none", async () => {
    const store = await cachedStore();
    await store.skipDue({ lineId: TEL, month: DEC });
    await flush();
    expect(server.overrides.get(`${TEL}:${DEC}`)?.amount).toBe(0);
    await store.undoSkip({ lineId: TEL, month: DEC }, null);
    await flush();
    expect(server.calls).toEqual([
      {
        route: "lineOverridesDelete",
        args: { params: { id: TEL, month: DEC } },
      },
    ]);
    expect(server.overrides.has(`${TEL}:${DEC}`)).toBe(false);
    expect(override(store, TEL)).toBeUndefined();
    const queue = await storage.loadQueue();
    expect([...queue.pending, ...queue.sent]).toEqual([]);
  });

  it("undoSkip after sending calls PUT …/overrides/[month] with the previous amount", async () => {
    const store = await cachedStore();
    await store.skipDue({ lineId: TEL, month: DEC });
    await flush();
    await store.undoSkip({ lineId: TEL, month: DEC }, 1500);
    await flush();
    expect(server.calls).toEqual([
      {
        route: "lineOverridesPut",
        args: { params: { id: TEL, month: DEC }, body: { amount: 1500 } },
      },
    ]);
    expect(override(store, TEL)?.amount).toBe(1500);
  });

  it("undoSkip of a sent skip while offline throws and changes nothing", async () => {
    const store = await cachedStore();
    await store.skipDue({ lineId: TEL, month: DEC });
    await flush();
    store.setOnline(false);
    await expect(
      store.undoSkip({ lineId: TEL, month: DEC }, null),
    ).rejects.toMatchObject({ code: "network" });
    expect(server.calls).toEqual([]);
    expect(override(store, TEL)?.amount).toBe(0);
  });

  it("moveMoneyOnline offline throws without queueing or calling", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await expect(
      store.moveMoney({
        month: DEC,
        fromLineId: ids.lines.coiffeur,
        toLineId: ids.lines.sorties,
        amount: 2000,
      }),
    ).rejects.toMatchObject({ code: "network" });
    expect(server.calls).toEqual([]);
    expect((await storage.loadQueue()).pending).toEqual([]);
  });

  it("a move online writes through the API and the phone shows the new overrides at once", async () => {
    const store = await cachedStore();
    const answer: PlanMoveResponse = {
      overrides: [
        {
          id: tid("m1"),
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
          lineId: ids.lines.coiffeur,
          month: DEC,
          amount: 500,
        },
        {
          id: tid("m2"),
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
          lineId: ids.lines.sorties,
          month: DEC,
          amount: 8000,
        },
      ],
      previous: [
        { lineId: ids.lines.coiffeur, month: DEC, amount: null },
        { lineId: ids.lines.sorties, month: DEC, amount: null },
      ],
    };
    server.answerMove(answer);
    const body = {
      month: DEC,
      fromLineId: ids.lines.coiffeur,
      toLineId: ids.lines.sorties,
      amount: 2000,
    };
    expect(await store.moveMoney(body)).toEqual(answer);
    expect(server.calls[0]).toEqual({ route: "planMove", args: { body } });
    expect(override(store, ids.lines.coiffeur)?.amount).toBe(500);
    expect(override(store, ids.lines.sorties)?.amount).toBe(8000);
    // The cache keeps them across a restart.
    expect(
      (await storage.loadCache())?.overrides.map((o) => o.amount).sort(),
    ).toEqual([500, 8000]);
  });

  it("undoMove puts each previous value back: DELETE for none, PUT for an amount", async () => {
    const store = await cachedStore();
    server.answerMove({
      overrides: [
        {
          id: tid("m1"),
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
          lineId: ids.lines.coiffeur,
          month: DEC,
          amount: 500,
        },
        {
          id: tid("m2"),
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
          lineId: ids.lines.sorties,
          month: DEC,
          amount: 8000,
        },
      ],
      previous: [],
    });
    await store.moveMoney({
      month: DEC,
      fromLineId: ids.lines.coiffeur,
      toLineId: ids.lines.sorties,
      amount: 2000,
    });
    await flush();
    server.calls.length = 0;
    await store.undoMove([
      { lineId: ids.lines.coiffeur, month: DEC, amount: null },
      { lineId: ids.lines.sorties, month: DEC, amount: 6500 },
    ]);
    expect(server.calls).toEqual([
      {
        route: "lineOverridesDelete",
        args: { params: { id: ids.lines.coiffeur, month: DEC } },
      },
      {
        route: "lineOverridesPut",
        args: {
          params: { id: ids.lines.sorties, month: DEC },
          body: { amount: 6500 },
        },
      },
    ]);
    expect(override(store, ids.lines.coiffeur)).toBeUndefined();
    expect(override(store, ids.lines.sorties)?.amount).toBe(6500);
  });

  it("undoMove offline throws and calls nothing", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await expect(
      store.undoMove([
        { lineId: ids.lines.coiffeur, month: DEC, amount: null },
      ]),
    ).rejects.toMatchObject({ code: "network" });
    expect(server.calls).toEqual([]);
  });

  it("isOnline is false offline or when the server couldn't be reached", async () => {
    const store = await cachedStore();
    expect(store.isOnline()).toBe(true);
    store.setOnline(false);
    expect(store.isOnline()).toBe(false);
    store.setOnline(true);
    expect(store.isOnline()).toBe(true);
  });
});
