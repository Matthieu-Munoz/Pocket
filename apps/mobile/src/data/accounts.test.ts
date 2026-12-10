// Comptes' data offline and online (Phase 4 plan, Task D2): the store with
// the engine's own balance functions, a fake server, in-memory storage and
// timers run by hand.
import {
  type AccountCorrectResponse,
  ApiError,
  budgetMonthOf,
  type Id,
  leftToSpend,
  type PendingTransfer,
  type SyncOp,
  type SyncResult,
  type Transaction,
} from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountsFrom } from "./accounts-data";
import { monthInputFor } from "./month-input";
import { createMemoryStorage, type Storage } from "./storage";
import { createDataStore, type DataStore, type DataStoreDeps } from "./store";
import { bootstrapFixture, date, ids, tid, upsertBody } from "./test-fixtures";

const CC = ids.accounts.compteCourant;
const LIVRET = ids.accounts.livretA;
const PRET_AUTO = ids.accounts.pretAuto;
const VOYAGE = ids.pots.voyage;
const BILLETS = ids.transactions.billetsDeTrain;
const BILLETS_REPAY = ids.pendingTransfers.voyageBilletsDeTrain;
const EXPENSE = tid(1);
const TODAY = date("2026-12-10");

/** A server with the sync contract: results replayed by op id; _C’est fait_ answers the stored pair. */
function fakeServer() {
  const ledger = new Map<Id, SyncResult>();
  const rows = new Map<Id, Transaction>();
  /** Pending row → the transfer its _C’est fait_ wrote. */
  const done = new Map<Id, Id>();
  const batches: SyncOp[][] = [];
  const pending = new Map(
    bootstrapFixture().pendingTransfers.map((p) => [p.id, p]),
  );
  let timeoutOnce = false;
  let failNext = 0;
  /** Syncs that land, then answer 502 (a proxy error after the origin wrote). */
  let landThenFail = 0;
  /** Syncs whose ops the server refuses (status `rejected`). */
  let rejectNext = 0;
  /** What the landed ops moved each account's balance by. */
  const moves = new Map<Id, number>();

  const applyOp = (op: SyncOp): SyncResult => {
    const replay = ledger.get(op.opId);
    if (replay) return replay;
    if (op.kind === "transfer.done" && !done.has(op.id)) {
      const id = op.body.transactionId ?? tid("srv");
      done.set(op.id, id);
      rows.set(id, { id } as Transaction);
    }
    if (op.kind === "tx.upsert") {
      rows.set(op.id, { id: op.id } as Transaction);
      if (op.body.type === "expense") {
        const { accountId, amount } = op.body;
        moves.set(accountId, (moves.get(accountId) ?? 0) - amount);
      }
    }
    const result: SyncResult = { opId: op.opId, status: "ok" };
    ledger.set(op.opId, result);
    return result;
  };

  const answerRow = (id: Id, change: Partial<PendingTransfer>) => {
    const row = pending.get(id);
    if (!row) throw new ApiError(404, "not_found", "Cet élément n’existe plus");
    const next = {
      ...row,
      ...change,
      updatedAt: "2026-12-10T10:00:00.000Z",
    };
    pending.set(id, next);
    return { pendingTransfer: next };
  };

  const api: DataStoreDeps["api"] = {
    async sync({ body }) {
      const ops = body.ops as SyncOp[];
      if (failNext > 0) {
        failNext--;
        throw new ApiError(503, "server", "x");
      }
      batches.push(ops);
      if (rejectNext > 0) {
        rejectNext--;
        return {
          results: ops.map((op) => ({
            opId: op.opId,
            status: "rejected" as const,
            reason: "Refusé",
          })),
        };
      }
      const results = ops.map(applyOp);
      if (landThenFail > 0) {
        landThenFail--;
        throw new ApiError(502, "server", "x");
      }
      if (timeoutOnce) {
        timeoutOnce = false;
        throw new ApiError(0, "network", "x");
      }
      return { results };
    },
    // The cache stays as patched: these tests read what the phone shows at once.
    bootstrap: vi.fn(async () => {
      throw new ApiError(503, "server", "x");
    }),
    planMove: vi.fn(),
    lineOverridesPut: vi.fn(),
    lineOverridesDelete: vi.fn(),
    monthSummary: vi.fn(),
    transfersUpdate: vi.fn(async ({ params, body }) =>
      answerRow(params.id as Id, { amount: body.amount }),
    ),
    transfersDelete: vi.fn(async ({ params }) =>
      answerRow(params.id as Id, { deletedAt: "2026-12-10T10:00:00.000Z" }),
    ),
    transfersRestore: vi.fn(async ({ params }) =>
      answerRow(params.id as Id, { deletedAt: null }),
    ),
    closeMonth: vi.fn(),
    reopenMonth: vi.fn(),
    accountsCorrect: vi.fn(
      async ({ params, body }): Promise<AccountCorrectResponse> => {
        const account = bootstrapFixture().accounts.find(
          (a) => a.id === params.id,
        );
        if (!account) throw new ApiError(404, "not_found", "x");
        // The server's balance: the seed's, moved by the ops that landed.
        const gap =
          body.balance - (account.balance + (moves.get(account.id) ?? 0));
        return {
          transaction:
            gap === 0
              ? null
              : {
                  id: tid("adj"),
                  createdAt: "2026-12-10T10:00:00.000Z",
                  updatedAt: "2026-12-10T10:00:00.000Z",
                  type: "adjustment",
                  amount: gap,
                  date: TODAY,
                  countsFor: "2026-12" as Transaction["countsFor"],
                  accountId: account.id,
                  potId: body.potId ?? null,
                  toAccountId: null,
                  toPotId: null,
                  lineId: null,
                  description: null,
                  name: null,
                  emoji: null,
                  paidFromPotId: null,
                  tags: [],
                  beforePocket: false,
                  source: "manual",
                  occurrenceMonth: null,
                  deletedAt: null,
                  clientOpId: null,
                },
          account: {
            ...account,
            balance: body.balance,
            checkedOn: TODAY,
          },
        };
      },
    ),
  };

  return {
    api,
    batches,
    rows,
    done,
    pending,
    timeoutOnce() {
      timeoutOnce = true;
    },
    /** The next `count` syncs answer 503 without landing. */
    failSyncs(count: number) {
      failNext = count;
    },
    /** The next `count` syncs land their ops, then answer 502. */
    landThenFail(count: number) {
      landThenFail = count;
    },
    /** The next `count` syncs reject every op. */
    rejectSyncs(count: number) {
      rejectNext = count;
    },
  };
}

/** Timers run by hand: `fire()` runs the next one. */
function fakeTimers() {
  const scheduled: { fn: () => void; handle: number }[] = [];
  let next = 1;
  return {
    timers: {
      setTimeout(fn: () => void) {
        const handle = next++;
        scheduled.push({ fn, handle });
        return handle;
      },
      clearTimeout(handle: unknown) {
        const i = scheduled.findIndex((s) => s.handle === handle);
        if (i >= 0) scheduled.splice(i, 1);
      },
    },
    async fire() {
      const first = scheduled.shift();
      if (!first) throw new Error("no timer scheduled");
      first.fn();
      await flush();
    },
  };
}

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
}

let server: ReturnType<typeof fakeServer>;
let clock: ReturnType<typeof fakeTimers>;
let storage: Storage;

/** A store on the seed's cached bootstrap, online or not, with the engine's own balances. */
async function seededStore(online: boolean): Promise<DataStore> {
  await storage.saveCache(bootstrapFixture());
  return launch(online);
}

/** A store on what the storage holds (a relaunch). */
async function launch(online: boolean): Promise<DataStore> {
  let n = 0;
  const store = createDataStore({
    storage,
    api: server.api,
    newId: () => tid(`a${++n}`),
    now: () => new Date("2026-12-10T09:00:00.000Z"),
    timers: clock.timers,
  });
  store.setOnline(online);
  await store.start();
  return store;
}

const accounts = (store: DataStore) =>
  accountsFrom(store.getLocal().data, store.isOnline());
const pot = (store: DataStore, id: Id) => {
  const found = accounts(store).pots.find((p) => p.id === id);
  if (!found) throw new Error(`no pot ${id}`);
  return found;
};
const account = (store: DataStore, id: Id) => {
  const data = accounts(store);
  const found = [...data.accounts, ...data.loans].find((a) => a.id === id);
  if (!found) throw new Error(`no account ${id}`);
  return found;
};

/** 250 € on Compte courant, paid with Voyage. */
const voyagePayment = () =>
  upsertBody({
    amount: 25000,
    lineId: ids.lines.sorties,
    paidFromPotId: VOYAGE,
  });

beforeEach(() => {
  server = fakeServer();
  clock = fakeTimers();
  storage = createMemoryStorage();
});

describe("accountsFrom: Comptes' data", () => {
  it("on the seed: the seed figures", async () => {
    const store = await seededStore(false);
    const data = accounts(store);
    expect(pot(store, VOYAGE)).toMatchObject({
      balance: 180000,
      owedBack: 18000,
      available: 162000,
    });
    expect(account(store, LIVRET).balance).toBe(620000);
    expect(data.loans.map((l) => [l.id, l.balance])).toEqual([
      [PRET_AUTO, 324000],
      [ids.accounts.pretEtudiant, 123500],
    ]);
    expect(data.accounts.map((a) => a.kind)).not.toContain("loan");
    expect(data.pending.map((p) => p.id)).toEqual([BILLETS_REPAY]);
    expect(data.checkedOn[LIVRET]).toBeNull();
    expect(data.state).toBe("offline");
  });

  it("online it says local: the figures are the phone's, sent as they go", async () => {
    const store = await seededStore(true);
    expect(accounts(store).state).toBe("local");
  });

  it("archived accounts and pots, and done or deleted transfers, are left out", async () => {
    const b = bootstrapFixture();
    const especes = b.accounts.find((a) => a.id === ids.accounts.especes);
    const provision = b.pots.find((p) => p.id === ids.pots.provision);
    if (!especes || !provision) throw new Error("fixture");
    especes.archivedAt = "2026-12-09T10:00:00.000Z";
    provision.archivedAt = "2026-12-09T10:00:00.000Z";
    especes.checkedOn = date("2026-12-09");
    const data = accountsFrom(
      {
        ...b,
        delivery: {},
        failures: {},
      },
      true,
    );
    expect(data.accounts.map((a) => a.id)).not.toContain(especes.id);
    expect(data.pots.map((p) => p.id)).not.toContain(provision.id);
    expect(data.pending).toHaveLength(1);
    expect(data.checkedOn[especes.id]).toBe("2026-12-09");
  });

  it("nothing cached yet: empty lists", () => {
    expect(accountsFrom(null, false)).toEqual({
      accounts: [],
      pots: [],
      loans: [],
      pending: [],
      checkedOn: {},
      state: "offline",
    });
  });
});

describe("a pot payment offline", () => {
  it("a queued 250 € Voyage expense: owed back 430 €, available 1 370 €, Compte courant −250 €, two transfers to make", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    expect(pot(store, VOYAGE)).toMatchObject({
      balance: 180000,
      owedBack: 43000,
      available: 137000,
    });
    expect(account(store, CC).balance).toBe(148235 - 25000);
    expect(accounts(store).pending).toHaveLength(2);
  });

  it("a queued 250 € Voyage expense adds 0 to Home's spent and left to spend", async () => {
    const store = await seededStore(false);
    const figures = () => {
      const data = store.getLocal().data;
      if (!data) throw new Error("no data");
      const input = monthInputFor(
        data,
        budgetMonthOf(TODAY, data.rules),
        TODAY,
      );
      if (!input) throw new Error("no month");
      return leftToSpend(input, TODAY);
    };
    const before = figures();
    await store.saveTransaction(EXPENSE, voyagePayment());
    expect(figures().spent).toBe(before.spent);
    expect(figures().leftToSpend).toBe(before.leftToSpend);
  });

  it("the expense carries a new pendingTransferId, kept across edits", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    const first = (await storage.loadQueue()).pending[0]?.op;
    if (first?.kind !== "tx.upsert") throw new Error("no upsert");
    const repayId = first.body.pendingTransferId;
    expect(repayId).toBeDefined();
    // Sent, then edited: a new op, the same repay.
    store.setOnline(true);
    await flush();
    store.setOnline(false);
    await store.saveTransaction(EXPENSE, {
      ...voyagePayment(),
      amount: 30000,
    });
    const edit = (await storage.loadQueue()).pending[0]?.op;
    if (edit?.kind !== "tx.upsert") throw new Error("no edit");
    expect(edit.body.pendingTransferId).toBe(repayId);
    expect(
      accounts(store).pending.find((p) => p.sourceTransactionId === EXPENSE),
    ).toMatchObject({ id: repayId, amount: 30000 });
  });

  it("an edit of a cached pot payment names the server's row", async () => {
    const store = await seededStore(false);
    const billets = store
      .getLocal()
      .data?.transactions.find((t) => t.id === BILLETS);
    if (!billets) throw new Error("no Billets de train");
    await store.saveTransaction(
      BILLETS,
      upsertBody({
        amount: 15000,
        date: billets.date,
        lineId: billets.lineId,
        description: billets.description,
        name: billets.name,
        emoji: billets.emoji,
        paidFromPotId: VOYAGE,
      }),
    );
    const op = (await storage.loadQueue()).pending[0]?.op;
    expect(op?.kind === "tx.upsert" && op.body.pendingTransferId).toBe(
      BILLETS_REPAY,
    );
  });

  it("an expense not paid from a pot carries no pendingTransferId", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, upsertBody());
    const op = (await storage.loadQueue()).pending[0]?.op;
    expect(op?.kind === "tx.upsert" && op.body).not.toHaveProperty(
      "pendingTransferId",
    );
  });
});

describe("C’est fait", () => {
  it("offline: one op queued, the transfer shown, Voyage's balance down 180 €", async () => {
    const store = await seededStore(false);
    const { transactionId, queuedOffline } = await store.markTransferDone(
      BILLETS_REPAY,
      TODAY,
    );
    expect(queuedOffline).toBe(true);
    expect((await storage.loadQueue()).pending.map((o) => o.op)).toEqual([
      {
        opId: expect.any(String),
        kind: "transfer.done",
        id: BILLETS_REPAY,
        body: { date: TODAY, transactionId },
      },
    ]);
    expect(pot(store, VOYAGE)).toMatchObject({
      balance: 162000,
      owedBack: 0,
      available: 162000,
    });
    expect(account(store, CC).balance).toBe(148235 + 18000);
    expect(accounts(store).pending).toEqual([]);
  });

  it("resent after a timeout: the same op, one row on the server and on the phone", async () => {
    const store = await seededStore(true);
    server.timeoutOnce();
    const { transactionId } = await store.markTransferDone(
      BILLETS_REPAY,
      TODAY,
    );
    await flush();
    await clock.fire();
    expect(server.batches).toHaveLength(2);
    expect(server.batches[1]).toEqual(server.batches[0]);
    expect(server.done.get(BILLETS_REPAY)).toBe(transactionId);
    expect(server.rows.size).toBe(1);
    expect(
      store.getLocal().data?.transactions.filter((t) => t.id === transactionId),
    ).toHaveLength(1);
    expect(store.getStatus()).toMatchObject({ queued: 0, failed: 0 });
  });

  it("undo before it was sent: nothing left, nothing sent", async () => {
    const store = await seededStore(false);
    const { transactionId } = await store.markTransferDone(
      BILLETS_REPAY,
      TODAY,
    );
    await store.deleteTransaction(transactionId);
    expect((await storage.loadQueue()).pending).toEqual([]);
    expect(accounts(store).pending.map((p) => p.id)).toEqual([BILLETS_REPAY]);
    expect(pot(store, VOYAGE).balance).toBe(180000);
  });

  it("undo after it was sent: a tx.delete of the transfer, the row back", async () => {
    const store = await seededStore(true);
    const { transactionId } = await store.markTransferDone(
      BILLETS_REPAY,
      TODAY,
    );
    await flush();
    await store.deleteTransaction(transactionId);
    await flush();
    expect(server.batches.map((b) => b.map((op) => op.kind))).toEqual([
      ["transfer.done"],
      ["tx.delete"],
    ]);
    expect(accounts(store).pending.map((p) => p.id)).toEqual([BILLETS_REPAY]);
  });
});

describe("pending transfers: edit and delete, online only", () => {
  it("offline, each throws the network error and queues nothing", async () => {
    const store = await seededStore(false);
    for (const call of [
      () => store.updatePending(BILLETS_REPAY, 15000),
      () => store.deletePending(BILLETS_REPAY),
      () => store.restorePending(BILLETS_REPAY),
    ])
      await expect(call()).rejects.toMatchObject({ code: "network" });
    expect((await storage.loadQueue()).pending).toEqual([]);
    expect(server.api.transfersUpdate).not.toHaveBeenCalled();
    expect(server.api.transfersDelete).not.toHaveBeenCalled();
  });

  it("an edit shows the new amount at once; Voyage owes back that", async () => {
    const store = await seededStore(true);
    const row = await store.updatePending(BILLETS_REPAY, 15000);
    expect(row.amount).toBe(15000);
    expect(accounts(store).pending[0]?.amount).toBe(15000);
    expect(pot(store, VOYAGE)).toMatchObject({
      owedBack: 15000,
      available: 165000,
    });
  });

  it("a delete takes the row and the expense's pot away; restore puts both back", async () => {
    const store = await seededStore(true);
    const expense = () =>
      store.getLocal().data?.transactions.find((t) => t.id === BILLETS);
    await store.deletePending(BILLETS_REPAY);
    expect(accounts(store).pending).toEqual([]);
    expect(expense()?.paidFromPotId).toBeNull();
    expect(pot(store, VOYAGE)).toMatchObject({
      owedBack: 0,
      available: 180000,
    });
    await store.restorePending(BILLETS_REPAY);
    expect(accounts(store).pending.map((p) => p.id)).toEqual([BILLETS_REPAY]);
    expect(expense()?.paidFromPotId).toBe(VOYAGE);
    expect(pot(store, VOYAGE).owedBack).toBe(18000);
  });
});

describe("pending transfers after a pot payment sent this session", () => {
  /** Online: the 250 € Voyage expense sent (acknowledged, no bootstrap since); its repay as the server has it. */
  async function sentPayment() {
    const store = await seededStore(true);
    await store.saveTransaction(EXPENSE, voyagePayment());
    await flush();
    expect((await storage.loadQueue()).sent).toHaveLength(1);
    const repay = accounts(store).pending.find(
      (p) => p.sourceTransactionId === EXPENSE,
    );
    if (!repay) throw new Error("no repay");
    expect(repay.amount).toBe(25000);
    server.pending.set(repay.id, repay);
    return { store, repayId: repay.id };
  }
  const repayOf = (store: DataStore) =>
    store
      .getLocal()
      .data?.pendingTransfers.find((p) => p.sourceTransactionId === EXPENSE);
  const expense = (store: DataStore) =>
    store.getLocal().data?.transactions.find((t) => t.id === EXPENSE);

  it("an edit shows the server's amount, and still does after a relaunch", async () => {
    const { store, repayId } = await sentPayment();
    await store.updatePending(repayId, 10000);
    await flush();
    expect(repayOf(store)?.amount).toBe(10000);
    expect(pot(store, VOYAGE).owedBack).toBe(18000 + 10000);
    expect(expense(store)?.amount).toBe(25000);
    expect(account(store, CC).balance).toBe(148235 - 25000);
    const again = await launch(false);
    expect(repayOf(again)?.amount).toBe(10000);
    expect(pot(again, VOYAGE).owedBack).toBe(28000);
    expect(account(again, CC).balance).toBe(148235 - 25000);
  });

  it("a delete takes the repay and the expense's pot away, and still does after a relaunch", async () => {
    const { store, repayId } = await sentPayment();
    await store.deletePending(repayId);
    await flush();
    expect(repayOf(store)?.deletedAt).not.toBeNull();
    expect(expense(store)?.paidFromPotId).toBeNull();
    expect(pot(store, VOYAGE).owedBack).toBe(18000);
    expect(account(store, CC).balance).toBe(148235 - 25000);
    const again = await launch(false);
    expect(repayOf(again)?.deletedAt).not.toBeNull();
    expect(expense(again)?.paidFromPotId).toBeNull();
    expect(pot(again, VOYAGE).owedBack).toBe(18000);
  });
  it("the cache fails to save the fold: the expense and its repay are still there after an offline relaunch", async () => {
    const { store, repayId } = await sentPayment();
    // The phone can't write its cache from here (disk full); the queue still saves.
    const saveCache = storage.saveCache;
    storage.saveCache = vi.fn(async () => {
      throw new Error("disk full");
    });
    await store.updatePending(repayId, 10000);
    await flush();
    storage.saveCache = saveCache;
    const again = await launch(false);
    expect(expense(again)?.amount).toBe(25000);
    expect(repayOf(again)?.deletedAt).toBeNull();
    expect(account(again, CC).balance).toBe(148235 - 25000);
  });
});

describe("correct balance", () => {
  it("offline, a gap is queued as an adjustment of typed − the phone's balance", async () => {
    const store = await seededStore(false);
    const { transactionId, queuedOffline } = await store.correctBalance({
      accountId: LIVRET,
      balance: 621000,
      today: TODAY,
    });
    expect(queuedOffline).toBe(true);
    expect(transactionId).not.toBeNull();
    const op = (await storage.loadQueue()).pending[0]?.op;
    expect(op).toMatchObject({
      kind: "tx.upsert",
      id: transactionId,
      body: {
        type: "adjustment",
        amount: 1000,
        date: TODAY,
        accountId: LIVRET,
        potId: null,
        lineId: null,
        paidFromPotId: null,
      },
    });
    expect(account(store, LIVRET).balance).toBe(621000);
  });

  it("offline, on a pot: the gap from the pot's balance, on the pot", async () => {
    const store = await seededStore(false);
    await store.correctBalance({
      accountId: LIVRET,
      potId: VOYAGE,
      balance: 179000,
      today: TODAY,
    });
    const op = (await storage.loadQueue()).pending[0]?.op;
    expect(op).toMatchObject({
      body: { amount: -1000, accountId: LIVRET, potId: VOYAGE },
    });
    expect(pot(store, VOYAGE).balance).toBe(179000);
  });

  it("offline, a loan: the gap from what is still owed", async () => {
    const store = await seededStore(false);
    await store.correctBalance({
      accountId: PRET_AUTO,
      balance: 320000,
      today: TODAY,
    });
    expect(account(store, PRET_AUTO).balance).toBe(320000);
  });

  it("offline, the same balance throws (C’est le même solde is online only) and queues nothing", async () => {
    const store = await seededStore(false);
    await expect(
      store.correctBalance({
        accountId: LIVRET,
        balance: 620000,
        today: TODAY,
      }),
    ).rejects.toMatchObject({ code: "network" });
    expect((await storage.loadQueue()).pending).toEqual([]);
    expect(server.api.accountsCorrect).not.toHaveBeenCalled();
  });

  it("online, through the route: the adjustment and Vérifié le show at once", async () => {
    const store = await seededStore(true);
    const result = await store.correctBalance({
      accountId: LIVRET,
      balance: 621000,
      today: TODAY,
    });
    expect(result).toEqual({ transactionId: tid("adj"), queuedOffline: false });
    expect(server.api.accountsCorrect).toHaveBeenCalledWith({
      params: { id: LIVRET },
      body: { balance: 621000 },
    });
    expect(account(store, LIVRET).balance).toBe(621000);
    expect(accounts(store).checkedOn[LIVRET]).toBe(TODAY);
    expect(
      store.getLocal().data?.transactions.some((t) => t.id === tid("adj")),
    ).toBe(true);
    expect((await storage.loadQueue()).pending).toEqual([]);
  });

  it("online, on a pot: the pot moves with its account", async () => {
    const store = await seededStore(true);
    await store.correctBalance({
      accountId: LIVRET,
      potId: VOYAGE,
      balance: 621000,
      today: TODAY,
    });
    expect(pot(store, VOYAGE).balance).toBe(181000);
  });

  it("online with an expense still queued: it lands first, so the same balance writes nothing", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    expect(account(store, CC).balance).toBe(123235);
    server.failSyncs(1);
    store.setOnline(true);
    await flush();
    // Backing off after a 5xx: still online, the expense still queued.
    expect(store.isOnline()).toBe(true);
    expect((await storage.loadQueue()).pending).toHaveLength(1);
    const result = await store.correctBalance({
      accountId: CC,
      balance: 123235,
      today: TODAY,
    });
    expect(result).toEqual({ transactionId: null, queuedOffline: false });
    expect(account(store, CC).balance).toBe(123235);
  });

  it("online with an expense the server answered 503 for: it may have it, so the correction is refused and nothing is written", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    server.failSyncs(100);
    store.setOnline(true);
    await flush();
    const before = await storage.loadQueue();
    await expect(
      store.correctBalance({ accountId: CC, balance: 123235, today: TODAY }),
    ).rejects.toMatchObject({
      code: "server",
      message: "Le serveur ne répond pas. Réessaie dans un moment.",
    });
    expect(server.api.accountsCorrect).not.toHaveBeenCalled();
    const after = await storage.loadQueue();
    expect(after.pending.map((o) => o.op.opId)).toEqual(
      before.pending.map((o) => o.op.opId),
    );
    expect(account(store, CC).balance).toBe(123235);
  });

  it("online, an expense the server committed but answered 502 for: refused, no phantom adjustment", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    server.landThenFail(100);
    store.setOnline(true);
    await flush();
    const queued = (await storage.loadQueue()).pending;
    expect(queued).toHaveLength(1);
    expect(queued[0]?.attempted).toBe(true);
    await expect(
      store.correctBalance({ accountId: CC, balance: 123235, today: TODAY }),
    ).rejects.toMatchObject({
      message: "Le serveur ne répond pas. Réessaie dans un moment.",
    });
    expect(server.api.accountsCorrect).not.toHaveBeenCalled();
    expect((await storage.loadQueue()).pending).toHaveLength(1);
    expect(
      store.getLocal().data?.transactions.some((t) => t.type === "adjustment"),
    ).toBe(false);
    expect(account(store, CC).balance).toBe(123235);
  });

  it("online, an op that may be on the server but moves another account doesn't block the correction", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    server.landThenFail(100);
    store.setOnline(true);
    await flush();
    await store.correctBalance({
      accountId: LIVRET,
      balance: 621000,
      today: TODAY,
    });
    expect(server.api.accountsCorrect).toHaveBeenCalledWith({
      params: { id: LIVRET },
      body: { balance: 621000 },
    });
    expect(account(store, LIVRET).balance).toBe(621000);
  });

  it("online with an expense the server rejected: the route gets the bank balance as the server sees it", async () => {
    const store = await seededStore(false);
    await store.saveTransaction(EXPENSE, voyagePayment());
    server.rejectSyncs(100);
    store.setOnline(true);
    await flush();
    expect((await storage.loadQueue()).pending[0]?.failure).toBe("Refusé");
    const result = await store.correctBalance({
      accountId: CC,
      balance: 123235,
      today: TODAY,
    });
    expect(server.api.accountsCorrect).toHaveBeenCalledWith({
      params: { id: CC },
      body: { balance: 148235 },
    });
    expect(result).toEqual({ transactionId: null, queuedOffline: false });
    expect(account(store, CC).balance).toBe(123235);
    // A real gap: the adjustment is the bank's balance − the phone's.
    await store.correctBalance({
      accountId: CC,
      balance: 122000,
      today: TODAY,
    });
    expect(
      store.getLocal().data?.transactions.find((t) => t.id === tid("adj"))
        ?.amount,
    ).toBe(-1235);
    expect(account(store, CC).balance).toBe(122000);
  });

  it("online, the same balance: no transaction, Vérifié le today", async () => {
    const store = await seededStore(true);
    const result = await store.correctBalance({
      accountId: LIVRET,
      balance: 620000,
      today: TODAY,
    });
    expect(result).toEqual({ transactionId: null, queuedOffline: false });
    expect(accounts(store).checkedOn[LIVRET]).toBe(TODAY);
    expect(account(store, LIVRET).balance).toBe(620000);
  });
});
