import {
  ApiError,
  type BootstrapResponse,
  DEFAULT_REMINDERS,
  type Id,
  type IsoDate,
  type SyncOp,
  type SyncResult,
} from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  afterCloseFiltersFor,
  filterTransactions,
  searchContext,
} from "@/ui/activity/filters";
import { loggedToday } from "./logged";
import {
  applyResults,
  enqueueCheckInDone,
  enqueueReminders,
  markAttempted,
  type QueueContext,
  type QueuedOp,
  type QueueState,
} from "./queue";
import { createMemoryStorage, emptyQueue } from "./storage";
import { createDataStore, type DataChangeCause, type DataStore } from "./store";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "./test-fixtures";
import { applyQueue, type BalanceEngine } from "./view";

// Phase 6 plan, lane mobile-habits-data (Tasks D1, D2): the queued
// _Terminer_ and reminders, a line given to a hors plan expense from the
// check-in, the closed-month edit log in the cache, `loggedToday` and the
// change events the reminders follow.
const MONDAY = date("2026-12-07");
const SUNDAY = date("2026-12-13");
const NOW = "2026-12-13T18:05:00.000Z";

function ctx(b: BootstrapResponse = bootstrapFixture()): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(b.transactions.map((t) => t.id)),
    newId: () => tid(`q${++n}`),
    now: NOW,
  };
}

const kinds = (q: QueueState) => q.pending.map((o) => o.op.kind);

describe("the queue: checkIn.done", () => {
  it("queues the week's Monday once", () => {
    const c = ctx();
    const once = enqueueCheckInDone(emptyQueue(), MONDAY, c);
    expect(once.pending.map((o) => o.op)).toEqual([
      { opId: tid("q1"), kind: "checkIn.done", body: { week: MONDAY } },
    ]);
    expect(enqueueCheckInDone(once, MONDAY, c)).toBe(once);
    const sent: QueueState = { ...emptyQueue(), sent: once.pending };
    expect(enqueueCheckInDone(sent, MONDAY, c)).toBe(sent);
  });

  it("another week is another op", () => {
    const c = ctx();
    const q = enqueueCheckInDone(
      enqueueCheckInDone(emptyQueue(), MONDAY, c),
      date("2026-12-14"),
      c,
    );
    expect(kinds(q)).toEqual(["checkIn.done", "checkIn.done"]);
  });
});

describe("the queue: settings.reminders", () => {
  it("a second change replaces the queued one (fields merged, op id kept)", () => {
    const c = ctx();
    const first = enqueueReminders(emptyQueue(), { dailyTime: "21:00" }, c);
    const second = enqueueReminders(first, { weeklyDay: 6 }, c);
    expect(second.pending).toHaveLength(1);
    expect(second.pending[0]?.op).toEqual({
      opId: tid("q1"),
      kind: "settings.reminders",
      body: { dailyTime: "21:00", weeklyDay: 6 },
    });
  });

  it("over one already sent once, the replacement takes a new op id and may be on the server", () => {
    const c = ctx();
    const first = enqueueReminders(emptyQueue(), { dailyEnabled: false }, c);
    const attempted = markAttempted(first, [tid("q1")]);
    const second = enqueueReminders(attempted, { dailyEnabled: true }, c);
    expect(second.pending).toHaveLength(1);
    expect(second.pending[0]).toMatchObject({
      op: { opId: tid("q2"), body: { dailyEnabled: true } },
      attempted: false,
      earlierAttempt: true,
    });
  });

  it("one acknowledged stays; a new change is a new op", () => {
    const c = ctx();
    const first = enqueueReminders(emptyQueue(), { closeEnabled: false }, c);
    const sent: QueueState = { ...emptyQueue(), sent: first.pending };
    const next = enqueueReminders(sent, { closeEnabled: true }, c);
    expect(next.sent).toHaveLength(1);
    expect(next.pending.map((o) => o.op.opId)).toEqual([tid("q2")]);
  });
});

describe("the queue: answers", () => {
  it("a refused checkIn.done or settings.reminders leaves the queue (the server's state stands)", () => {
    const c = ctx();
    const q = enqueueReminders(
      enqueueCheckInDone(emptyQueue(), MONDAY, c),
      { dailyTime: "21:00" },
      c,
    );
    const rejected: SyncResult[] = q.pending.map((o) => ({
      opId: o.op.opId,
      status: "rejected",
      code: "invalid",
      reason: "Non.",
    }));
    expect(applyResults(q, rejected)).toEqual({ ...q, pending: [] });
  });
});

describe("the view", () => {
  function queued(op: SyncOp, queuedAt = NOW): QueuedOp {
    return {
      op,
      queuedAt,
      attempted: false,
      earlierAttempt: false,
      failure: null,
    };
  }

  it("a queued _Terminer_ is a check-in done at once, for the week's Monday", () => {
    const local = applyQueue(bootstrapFixture(), {
      ...emptyQueue(),
      pending: [
        queued({
          opId: tid("c1"),
          kind: "checkIn.done",
          body: { week: SUNDAY },
        }),
      ],
    });
    expect(local.checkIns).toEqual([
      {
        id: tid("c1"),
        createdAt: NOW,
        updatedAt: NOW,
        week: MONDAY,
        doneAt: NOW,
      },
    ]);
  });

  it("a week the server has done keeps its first doneAt", () => {
    const b = bootstrapFixture();
    const first = {
      id: tid("s1"),
      createdAt: "2026-12-13T09:00:00.000Z",
      updatedAt: "2026-12-13T09:00:00.000Z",
      week: MONDAY,
      doneAt: "2026-12-13T09:00:00.000Z",
    };
    b.checkIns = [first];
    const local = applyQueue(b, {
      ...emptyQueue(),
      sent: [
        queued({
          opId: tid("c1"),
          kind: "checkIn.done",
          body: { week: MONDAY },
        }),
      ],
    });
    expect(local.checkIns).toEqual([first]);
  });

  it("queued reminders apply over the server's, in order", () => {
    const local = applyQueue(bootstrapFixture(), {
      ...emptyQueue(),
      sent: [
        queued({
          opId: tid("r1"),
          kind: "settings.reminders",
          body: { dailyTime: "21:00", weeklyDay: 6 },
        }),
      ],
      pending: [
        queued({
          opId: tid("r2"),
          kind: "settings.reminders",
          body: { weeklyDay: 5 },
        }),
      ],
    });
    expect(local.settings.reminders).toEqual({
      ...DEFAULT_REMINDERS,
      dailyTime: "21:00",
      weeklyDay: 5,
    });
  });

  it("nothing queued: the server's check-ins and reminders", () => {
    const b = bootstrapFixture();
    const local = applyQueue(b, emptyQueue());
    expect(local.checkIns).toEqual([]);
    expect(local.settings).toEqual(b.settings);
  });
});

// ---- the store ----

/** Balances don't matter here. */
const flatEngine: BalanceEngine = {
  accountBalance: (a) => a.startingBalance,
  potBalance: (p) => ({ balance: p.startingBalance, owedBack: 0 }),
  loanRemaining: (a) => a.startingBalance,
};

function fakeApi() {
  const batches: SyncOp[][] = [];
  let next: BootstrapResponse = bootstrapFixture();
  let failSync = false;
  const api = {
    sync: vi.fn(async ({ body }: { body: { ops: SyncOp[] } }) => {
      if (failSync) throw new ApiError(0, "network", "x");
      batches.push(body.ops);
      return {
        results: body.ops.map(
          (op): SyncResult => ({ opId: op.opId, status: "ok" }),
        ),
      };
    }),
    bootstrap: vi.fn(async () => structuredClone(next)),
  };
  return {
    api,
    batches,
    serve(b: BootstrapResponse) {
      next = b;
    },
    failSyncs(on: boolean) {
      failSync = on;
    },
  };
}

let server: ReturnType<typeof fakeApi>;
let store: DataStore;
let n = 0;

async function startStore(cache: BootstrapResponse = bootstrapFixture()) {
  const storage = createMemoryStorage();
  await storage.saveCache(cache);
  store = createDataStore({
    storage,
    api: server.api as never,
    newId: () => tid(`n${++n}`),
    now: () => new Date(NOW),
    engine: flatEngine,
  });
  await store.start();
  return storage;
}

const pendingOps = () => store.getStatus().queued;

/** Pharmacie (hors plan, 7,40 € on 9 December) in this bootstrap. */
function pharmacieIn(b: BootstrapResponse) {
  const tx = b.transactions.find((t) => t.id === ids.transactions.pharmacie);
  if (!tx) throw new Error("no Pharmacie");
  return tx;
}

beforeEach(() => {
  n = 0;
  server = fakeApi();
});

describe("markCheckInDone", () => {
  it("offline: queues checkIn.done for the week's Monday; the week is done at once (the banner goes)", async () => {
    await startStore();
    store.setOnline(false);
    const answer = await store.markCheckInDone(SUNDAY);
    expect(answer).toEqual({ queuedOffline: true });
    expect(store.getLocal().data?.checkIns.map((c) => c.week)).toEqual([
      MONDAY,
    ]);
    expect(pendingOps()).toBe(1);
    // A second _Terminer_ queues nothing more.
    await store.markCheckInDone(MONDAY);
    expect(pendingOps()).toBe(1);
    expect(server.api.sync).not.toHaveBeenCalled();
  });

  it("online: sent with the next sync", async () => {
    await startStore();
    await store.markCheckInDone(SUNDAY);
    await store.syncNow();
    expect(server.batches.flat()).toEqual([
      { opId: tid("n1"), kind: "checkIn.done", body: { week: MONDAY } },
    ]);
  });

  it("a week the server has done queues nothing", async () => {
    const b = bootstrapFixture();
    b.checkIns = [
      {
        id: tid("s1"),
        createdAt: NOW,
        updatedAt: NOW,
        week: MONDAY,
        doneAt: NOW,
      },
    ];
    await startStore(b);
    store.setOnline(false);
    await store.markCheckInDone(SUNDAY);
    expect(pendingOps()).toBe(0);
  });
});

describe("setReminders", () => {
  it("offline: applied at once, queued once (a second change replaces it), and kept over a bootstrap", async () => {
    await startStore();
    store.setOnline(false);
    expect(await store.setReminders({ dailyTime: "21:15" })).toEqual({
      queuedOffline: true,
    });
    await store.setReminders({ weeklyEnabled: false });
    expect(store.getLocal().data?.settings.reminders).toEqual({
      ...DEFAULT_REMINDERS,
      dailyTime: "21:15",
      weeklyEnabled: false,
    });
    expect(pendingOps()).toBe(1);

    // Back online, the sync can't get through but a bootstrap lands.
    server.failSyncs(true);
    store.setOnline(true);
    await store.refresh();
    expect(server.api.bootstrap).toHaveBeenCalled();
    expect(store.getLocal().data?.settings.reminders).toMatchObject({
      dailyTime: "21:15",
      weeklyEnabled: false,
    });
    expect(pendingOps()).toBe(1);
  });

  it("refuses a body that breaks the contract", async () => {
    await startStore();
    await expect(
      store.setReminders({ dailyTime: "25:00" } as never),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(pendingOps()).toBe(0);
  });
});

describe("assignLine (the check-in's chips)", () => {
  /** Pharmacie, hors plan, with a name and an emoji (owner round). */
  function withNamedPharmacie() {
    const b = bootstrapFixture();
    b.transactions = b.transactions.map((t) =>
      t.id === ids.transactions.pharmacie
        ? { ...t, name: "Pharmacie", emoji: "💊" }
        : t,
    );
    return b;
  }
  const PHARMACIE = ids.transactions.pharmacie;
  const SANTE = ids.lines.animaux;

  it("queues a tx.upsert giving the line, keeping the name and emoji; undo removes it", async () => {
    await startStore(withNamedPharmacie());
    store.setOnline(false);
    const { previous, queuedOffline } = await store.assignLine(
      PHARMACIE,
      SANTE,
    );
    expect(queuedOffline).toBe(true);
    expect(previous).toMatchObject({ lineId: null, name: "Pharmacie" });
    const tx = () =>
      store.getLocal().data?.transactions.find((t) => t.id === PHARMACIE);
    expect(tx()).toMatchObject({
      lineId: SANTE,
      name: "Pharmacie",
      emoji: "💊",
      amount: 740,
      date: "2026-12-09",
    });
    expect(pendingOps()).toBe(1);

    await store.undoAssign(PHARMACIE, previous);
    expect(pendingOps()).toBe(0);
    expect(tx()).toMatchObject({ lineId: null, name: "Pharmacie" });
  });

  it("undo after the assignment was sent queues the line back to none", async () => {
    await startStore(withNamedPharmacie());
    const { previous } = await store.assignLine(PHARMACIE, SANTE);
    await store.syncNow();
    store.setOnline(false);
    await store.undoAssign(PHARMACIE, previous);
    const ops = store.getLocal().data;
    expect(ops?.transactions.find((t) => t.id === PHARMACIE)).toMatchObject({
      lineId: null,
      name: "Pharmacie",
      emoji: "💊",
    });
    expect(pendingOps()).toBe(1);
  });

  it("undo keeps an edit queued before the assignment", async () => {
    await startStore(withNamedPharmacie());
    store.setOnline(false);
    const before = store
      .getLocal()
      .data?.transactions.find((t) => t.id === PHARMACIE);
    if (!before) throw new Error("no Pharmacie");
    await store.saveTransaction(
      PHARMACIE,
      upsertBody({
        amount: 800,
        date: before.date,
        lineId: null,
        description: "Pharmacie",
        name: "Pharmacie",
        emoji: "💊",
      }),
    );
    const { previous } = await store.assignLine(PHARMACIE, SANTE);
    await store.undoAssign(PHARMACIE, previous);
    expect(
      store.getLocal().data?.transactions.find((t) => t.id === PHARMACIE),
    ).toMatchObject({ amount: 800, lineId: null });
  });

  it("an unknown transaction is not_found", async () => {
    await startStore();
    await expect(store.assignLine(tid("zz"), SANTE)).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("loggedToday", () => {
  const FRIDAY = date("2026-12-11");

  it("false on a day with nothing logged; true after a local save", async () => {
    await startStore();
    store.setOnline(false);
    const data = () => {
      const d = store.getLocal().data;
      if (!d) throw new Error("no data");
      return d;
    };
    expect(loggedToday(data(), FRIDAY)).toBe(false);
    await store.saveTransaction(tid(1), upsertBody({ date: FRIDAY }));
    expect(loggedToday(data(), FRIDAY)).toBe(true);
  });

  it("true after a bootstrap bringing a web expense dated today", async () => {
    await startStore();
    const b = bootstrapFixture();
    b.transactions.push({
      ...pharmacieIn(b),
      id: tid("w1"),
      date: FRIDAY,
      createdAt: "2026-12-11T12:00:00.000Z",
      updatedAt: "2026-12-11T12:00:00.000Z",
    });
    server.serve(b);
    await store.refresh();
    const data = store.getLocal().data;
    expect(data && loggedToday(data, FRIDAY)).toBe(true);
  });

  it("what logs itself (automatic) or was deleted doesn't count; created today does, whatever its date", () => {
    const b = bootstrapFixture();
    const base = pharmacieIn(b);
    const at = (iso: string) => ({ createdAt: iso, updatedAt: iso });
    const local = (extra: typeof base) =>
      applyQueue(
        { ...b, transactions: [...b.transactions, extra] },
        emptyQueue(),
      );
    expect(
      loggedToday(
        local({
          ...base,
          id: tid("a1"),
          date: FRIDAY,
          source: "automatic",
          ...at("2026-12-11T04:00:00.000Z"),
        }),
        FRIDAY,
      ),
    ).toBe(false);
    expect(
      loggedToday(
        local({
          ...base,
          id: tid("a2"),
          date: FRIDAY,
          deletedAt: "2026-12-11T13:00:00.000Z",
          ...at("2026-12-11T12:00:00.000Z"),
        }),
        FRIDAY,
      ),
    ).toBe(false);
    // Logged at 00:30 in Paris on Friday (23:30 UTC on Thursday), dated Thursday.
    expect(
      loggedToday(
        local({
          ...base,
          id: tid("a3"),
          date: date("2026-12-10"),
          ...at("2026-12-10T23:30:00.000Z"),
        }),
        FRIDAY,
      ),
    ).toBe(true);
  });
});

describe("change events (what the reminders reschedule on)", () => {
  it("a save after each local save, a sync after each sync answer and each bootstrap", async () => {
    await startStore();
    const events: DataChangeCause[] = [];
    store.onChange((cause) => events.push(cause));
    store.setOnline(false);
    await store.saveTransaction(tid(1), upsertBody());
    expect(events).toEqual(["save"]);
    await store.setReminders({ dailyTime: "21:00" });
    await store.markCheckInDone(SUNDAY);
    expect(events).toEqual(["save", "save", "save"]);

    store.setOnline(true);
    await store.syncNow();
    expect(events.slice(3)).toContain("sync");
    events.length = 0;
    await store.refresh();
    expect(events).toContain("sync");
  });

  it("a listener that throws breaks neither a save, nor the sync, nor a refresh", async () => {
    const storage = await startStore();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const after = vi.fn();
    store.onChange(() => {
      throw new Error("x");
    });
    store.onChange(after);

    store.setOnline(false);
    await store.saveTransaction(tid(1), upsertBody());
    expect((await storage.loadQueue()).pending).toHaveLength(1);
    expect(after).toHaveBeenCalledWith("save");

    store.setOnline(true);
    await store.syncNow();
    expect(store.getStatus()).toMatchObject({ state: "idle", queued: 0 });
    expect(after).toHaveBeenCalledWith("sync");

    const b = bootstrapFixture();
    b.transactions = b.transactions.filter(
      (t) => t.id !== ids.transactions.pharmacie,
    );
    server.serve(b);
    await store.refresh();
    expect(store.getLocal().error).toBeNull();
    expect(
      (await storage.loadCache())?.transactions.some(
        (t) => t.id === ids.transactions.pharmacie,
      ),
    ).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("unsubscribes", async () => {
    await startStore();
    const listener = vi.fn();
    const off = store.onChange(listener);
    off();
    store.setOnline(false);
    await store.saveTransaction(tid(1), upsertBody());
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the closed-month edit log (_Ajoutée après clôture_)", () => {
  it("after a bootstrap, an operation moved out of novembre is still listed by novembre's filter", async () => {
    await startStore();
    const b = bootstrapFixture();
    const nov = b.closes.find(
      (c) => c.month === month("2026-11") && c.reopenedAt === null,
    );
    if (!nov) throw new Error("novembre is closed in the example world");
    const moved: Id = tid("m1");
    const at = "2026-12-11T10:00:00.000Z";
    b.transactions.push({
      ...pharmacieIn(b),
      id: moved,
      date: date("2026-12-11"),
      countsFor: month("2026-12"),
      createdAt: "2026-11-20T10:00:00.000Z",
      updatedAt: at,
    });
    b.closedMonthEdits = [
      {
        id: tid("x1"),
        createdAt: at,
        updatedAt: at,
        month: month("2026-11"),
        transactionId: moved,
        kind: "movedOut",
      },
    ];
    server.serve(b);
    await store.refresh();
    const data = store.getLocal().data;
    if (!data) throw new Error("no data");
    expect(data.movedOut).toEqual({ [moved]: [month("2026-11")] });
    const f = afterCloseFiltersFor(data.closes, month("2026-11"));
    if (!f) throw new Error("no filter");
    const found = filterTransactions(
      data.transactions,
      f,
      searchContext(data, date("2026-12-11") as IsoDate),
    ).results.map((t) => t.id);
    expect(found).toContain(moved);
    // Not by décembre's (still open): nothing to list there.
    expect(afterCloseFiltersFor(data.closes, month("2026-12"))).toBeNull();
  });
});
