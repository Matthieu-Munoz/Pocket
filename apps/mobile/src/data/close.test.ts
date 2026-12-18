// Close data on the phone (Phase 5 plan, Tasks D1 and D2): the close and
// reopen mutations (online only, the queue sent first, the answer written
// into the cache), the optimistic late change of an op queued into a closed
// month, the projections' input and the month the banner asks to close. The
// store runs the engine's own functions on the example world, with a fake
// server (the close routes are lane api-close's: their contract only).
import {
  ApiError,
  budgetMonthOf,
  buildMonthInput,
  type CarriedEntry,
  type CloseResponse,
  comingMonths,
  type Id,
  idSchema,
  leftToSpend,
  type MonthClose,
  milestones,
  type PendingTransfer,
  type ReopenResponse,
  type SyncOp,
  type SyncResult,
  type Transaction,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  aheadFor,
  comingMonthsInput,
  lateChangeOf,
  monthToCloseFor,
  withClose,
} from "./close";
import { monthInputFor } from "./month-input";
import { createMemoryStorage, type Storage } from "./storage";
import { createDataStore, type DataStore, type DataStoreDeps } from "./store";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "./test-fixtures";
import type { LocalData } from "./view";

const NOV = month("2026-11");
const DEC = month("2026-12");
const JAN = month("2027-01");
const TODAY = date("2026-12-10");
const STAMP = "2026-12-10T10:00:00.000Z";
const EXPENSE = tid(1);

/** Novembre's close as the server stores it, reopened (so it can be closed again). */
function reopenedNovember(): MonthClose {
  const nov = bootstrapFixture().closes.find((c) => c.month === NOV);
  if (!nov) throw new Error("no novembre close");
  return { ...nov, reopenedAt: "2026-12-09T09:00:00.000Z" };
}

/** A bootstrap where novembre is reopened: its carries gone, its transfer done (kept). */
function reopenedBootstrap() {
  const b = bootstrapFixture();
  b.closes = b.closes.map((c) => (c.month === NOV ? reopenedNovember() : c));
  b.carried = b.carried.filter((c) => c.fromMonth !== NOV);
  return b;
}

const carry = (
  n: number,
  reason: CarriedEntry["reason"],
  amount: number,
  lineId: Id | null = null,
): CarriedEntry => ({
  id: tid(`c${n}`),
  createdAt: STAMP,
  updatedAt: STAMP,
  intoMonth: DEC,
  amount,
  reason,
  fromMonth: NOV,
  lineId,
});

const CLOSE_ANSWER = (): CloseResponse => {
  const close: MonthClose = {
    ...reopenedNovember(),
    closedAt: STAMP,
    updatedAt: STAMP,
    reopenedAt: null,
    leftoverChoice: { kind: "pot", potId: ids.pots.voyage },
    effects: {
      skippedLineIds: [ids.lines.electricite],
      replacedOverrides: [],
      archivedLineIds: [],
      archivedAccountIds: [],
    },
  };
  const pendingTransfer: PendingTransfer = {
    id: tid("p1"),
    createdAt: STAMP,
    updatedAt: STAMP,
    kind: "leftoverToPot",
    fromAccountId: ids.accounts.compteCourant,
    fromPotId: null,
    toAccountId: ids.accounts.livretA,
    toPotId: ids.pots.voyage,
    amount: 500,
    sourceTransactionId: null,
    sourceMonth: NOV,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
  };
  return {
    close,
    pendingTransfer,
    carried: [carry(1, "rollover", 3000, ids.lines.cadeaux)],
  };
};

/** A server with the sync contract and the close routes' contract. */
function fakeServer() {
  const ledger = new Map<Id, SyncResult>();
  const rows = new Map<Id, Transaction>();
  const calls: string[] = [];
  /** Late-change carries the server wrote (its `carryLateChanges`). */
  let carried: CarriedEntry[] | null = null;
  let closeAnswer: CloseResponse | ApiError = CLOSE_ANSWER();
  let reopenAnswer: ReopenResponse | ApiError = {
    close: reopenedNovember(),
  };
  let base = bootstrapFixture;
  /** The D1 tests read the cache as the answer patched it: no bootstrap lands. */
  let bootstrapFails = false;
  /** How `sync` answers: normally, a 5xx, or every op rejected. */
  let syncMode: "ok" | "server" | "reject" = "ok";

  const applyOp = (op: SyncOp): SyncResult => {
    const replay = ledger.get(op.opId);
    if (replay) return replay;
    if (op.kind === "tx.upsert") {
      const { clientOpId: _c, pendingTransferId: _p, ...body } = op.body;
      rows.set(op.id, {
        createdAt: STAMP,
        updatedAt: STAMP,
        beforePocket: false,
        source: "manual",
        occurrenceMonth: null,
        ...body,
        countsFor: body.countsFor ?? budgetMonthOf(body.date, W.rules),
        name: body.name ?? null,
        emoji: body.emoji ?? null,
        id: op.id,
        deletedAt: null,
        clientOpId: op.opId,
      });
    }
    const result: SyncResult = { opId: op.opId, status: "ok" };
    ledger.set(op.opId, result);
    return result;
  };

  const api: DataStoreDeps["api"] = {
    async sync({ body }) {
      calls.push(`sync:${body.ops.length}`);
      if (syncMode === "server") throw new ApiError(503, "server", "x");
      if (syncMode === "reject")
        return {
          results: (body.ops as SyncOp[]).map((op) => ({
            opId: op.opId,
            status: "rejected" as const,
            reason: "Refusé",
          })),
        };
      return { results: (body.ops as SyncOp[]).map(applyOp) };
    },
    async bootstrap() {
      calls.push("bootstrap");
      if (bootstrapFails) throw new ApiError(503, "server", "x");
      const b = base();
      b.transactions = [...b.transactions, ...rows.values()];
      if (carried) b.carried = carried;
      return b;
    },
    planMove: vi.fn(),
    lineOverridesPut: vi.fn(),
    lineOverridesDelete: vi.fn(),
    monthSummary: vi.fn(),
    transfersUpdate: vi.fn(),
    transfersDelete: vi.fn(),
    transfersRestore: vi.fn(),
    accountsCorrect: vi.fn(),
    closeMonth: vi.fn(async ({ params }) => {
      calls.push(`close:${params.month}:${rows.size}`);
      if (closeAnswer instanceof ApiError) throw closeAnswer;
      return closeAnswer;
    }),
    reopenMonth: vi.fn(async ({ params }) => {
      calls.push(`reopen:${params.month}:${rows.size}`);
      if (reopenAnswer instanceof ApiError) throw reopenAnswer;
      return reopenAnswer;
    }),
  };

  return {
    api,
    calls,
    rows,
    failBootstraps() {
      bootstrapFails = true;
    },
    syncAnswers(mode: typeof syncMode) {
      syncMode = mode;
    },
    setBase(next: typeof bootstrapFixture) {
      base = next;
    },
    setCarried(next: CarriedEntry[]) {
      carried = next;
    },
    answerClose(next: CloseResponse | ApiError) {
      closeAnswer = next;
    },
    answerReopen(next: ReopenResponse | ApiError) {
      reopenAnswer = next;
    },
  };
}

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
}

let server: ReturnType<typeof fakeServer>;
let storage: Storage;

/** Timers that never fire: retries don't matter here. */
const timers = { setTimeout: () => 0, clearTimeout: () => {} };

async function cachedStore(cache = bootstrapFixture()): Promise<DataStore> {
  await storage.saveCache(cache);
  let n = 0;
  const store = createDataStore({
    storage,
    api: server.api,
    newId: () => tid(`a${++n}`),
    now: () => new Date("2026-12-10T09:00:00.000Z"),
    timers,
  });
  await store.start();
  return store;
}

const data = (store: DataStore): LocalData => {
  const d = store.getLocal().data;
  if (!d) throw new Error("no data");
  return d;
};

/** Décembre's left to spend on the phone, today. */
const decemberLeft = (store: DataStore) => {
  const input = monthInputFor(data(store), DEC, TODAY);
  if (!input) throw new Error("décembre not cached");
  return leftToSpend(input, TODAY).leftToSpend;
};

beforeEach(() => {
  server = fakeServer();
  storage = createMemoryStorage();
});

describe("closeMonth (Task D1)", () => {
  beforeEach(() => server.failBootstraps());

  it("sends the queue first, then POST close, then writes the answer into the cache", async () => {
    const store = await cachedStore(reopenedBootstrap());
    store.setOnline(false);
    await store.saveTransaction(EXPENSE, upsertBody({ amount: 500 }));
    store.setOnline(true);

    const answer = await store.closeMonth(NOV, {
      leftoverChoice: { kind: "pot", potId: ids.pots.voyage },
    });

    expect(answer).toEqual(CLOSE_ANSWER());
    // The expense reached the server before the close request.
    const closeAt = server.calls.findIndex((c) => c.startsWith("close:"));
    expect(server.calls[closeAt]).toBe("close:2026-11:1");
    expect(server.calls.slice(0, closeAt)).toContain("sync:1");

    // The cache has the close, its carries and its pending transfer at once.
    const cache = await storage.loadCache();
    for (const d of [data(store), cache]) {
      const nov = d?.closes.filter((c) => c.month === NOV);
      expect(nov).toEqual([CLOSE_ANSWER().close]);
      expect(d?.carried).toContainEqual(CLOSE_ANSWER().carried[0]);
      expect(d?.pendingTransfers).toContainEqual(
        CLOSE_ANSWER().pendingTransfer,
      );
      // The skip the close wrote for an unresolved due item.
      expect(
        d?.overrides.find(
          (o) => o.lineId === ids.lines.electricite && o.month === NOV,
        )?.amount,
      ).toBe(0);
    }
    expect(monthToCloseFor(data(store), TODAY)).toBeNull();
  });

  it("offline: rejects with the online-only marker and sends nothing", async () => {
    const store = await cachedStore(reopenedBootstrap());
    store.setOnline(false);
    await expect(
      store.closeMonth(NOV, { leftoverChoice: { kind: "carry" } }),
    ).rejects.toMatchObject({ code: "network" });
    expect(server.api.closeMonth).not.toHaveBeenCalled();
    expect(
      data(store).closes.find((c) => c.month === NOV)?.reopenedAt,
    ).not.toBeNull();
  });

  it.each([
    ["a 5xx", "server", 2],
    ["a rejected op", "reject", 1],
  ] as const)(
    "ops still unsent after the sync (%s): refused with the queued sentence, no POST close",
    async (_label, mode, n) => {
      const store = await cachedStore(reopenedBootstrap());
      store.setOnline(false);
      await store.saveTransaction(EXPENSE, upsertBody({ amount: 500 }));
      if (n === 2)
        await store.saveTransaction(tid(2), upsertBody({ amount: 700 }));
      server.syncAnswers(mode);
      store.setOnline(true);

      const refused = store.closeMonth(NOV, {
        leftoverChoice: { kind: "carry" },
      });
      await expect(refused).rejects.toMatchObject({
        code: "queued",
        message:
          n === 1
            ? "1 modification pas encore envoyée sera comptée à l’envoi."
            : "2 modifications pas encore envoyées seront comptées à l’envoi.",
      });
      expect(server.api.closeMonth).not.toHaveBeenCalled();
      expect(
        data(store).closes.find((c) => c.month === NOV)?.reopenedAt,
      ).not.toBeNull();
      // Reopening waits the same way, with its own sentence.
      await expect(store.reopenMonth(NOV)).rejects.toMatchObject({
        code: "queued",
        message:
          n === 1
            ? "1 modification pas encore envoyée : envoie-la avant de rouvrir."
            : "2 modifications pas encore envoyées : envoie-les avant de rouvrir.",
      });
      expect(server.api.reopenMonth).not.toHaveBeenCalled();
    },
  );

  it("a refusal (409, close octobre first) changes nothing in the cache", async () => {
    const store = await cachedStore(reopenedBootstrap());
    const before = data(store);
    server.answerClose(
      new ApiError(409, "conflict", "Clôture d’abord octobre."),
    );
    await expect(
      store.closeMonth(NOV, { leftoverChoice: { kind: "carry" } }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(data(store).closes).toEqual(before.closes);
    expect(data(store).carried).toEqual(before.carried);
  });
});

describe("withClose's skips", () => {
  it("each skip override gets its own id, apart from the close's and other months'", () => {
    const answer = CLOSE_ANSWER();
    answer.close.effects.skippedLineIds = [
      ids.lines.electricite,
      ids.lines.cadeaux,
    ];
    const nov = withClose(reopenedBootstrap(), answer);
    const dec = withClose(nov, {
      ...answer,
      close: { ...answer.close, id: tid("dc"), month: DEC },
      carried: [],
    });
    const skips = dec.overrides.filter(
      (o) =>
        (o.month === NOV || o.month === DEC) &&
        answer.close.effects.skippedLineIds.includes(o.lineId) &&
        o.amount === 0,
    );
    expect(skips).toHaveLength(4);
    const skipIds = skips.map((o) => o.id);
    expect(new Set(skipIds).size).toBe(4);
    expect(skipIds).not.toContain(answer.close.id);
    expect(new Set(dec.overrides.map((o) => o.id)).size).toBe(
      dec.overrides.length,
    );
    // Still ids a stored cache parses.
    for (const id of skipIds) expect(idSchema.safeParse(id).success).toBe(true);
  });
});

describe("reopenMonth (Task D1)", () => {
  beforeEach(() => server.failBootstraps());

  it("sends the queue first, then POST reopen, then undoes the close in the cache", async () => {
    // Novembre closed with an undone leftover transfer and a skip it wrote.
    const closed = bootstrapFixture();
    const answer = CLOSE_ANSWER();
    closed.closes = closed.closes.map((c) =>
      c.month === NOV ? answer.close : c,
    );
    closed.pendingTransfers = [
      ...closed.pendingTransfers,
      answer.pendingTransfer as PendingTransfer,
    ];
    closed.overrides = [
      ...closed.overrides,
      {
        id: tid("o1"),
        createdAt: STAMP,
        updatedAt: STAMP,
        lineId: ids.lines.electricite,
        month: NOV,
        amount: 0,
      },
    ];
    const store = await cachedStore(closed);
    store.setOnline(false);
    await store.saveTransaction(EXPENSE, upsertBody({ amount: 500 }));
    store.setOnline(true);
    const reopened = { ...answer.close, reopenedAt: STAMP, updatedAt: STAMP };
    server.answerReopen({ close: reopened });

    await expect(store.reopenMonth(NOV)).resolves.toEqual({ close: reopened });

    const reopenAt = server.calls.findIndex((c) => c.startsWith("reopen:"));
    expect(server.calls[reopenAt]).toBe("reopen:2026-11:1");
    expect(server.calls.slice(0, reopenAt)).toContain("sync:1");

    for (const d of [data(store), await storage.loadCache()]) {
      expect(d?.closes.filter((c) => c.month === NOV)).toEqual([reopened]);
      // Its carries and late changes gone (they went into open months).
      expect(d?.carried.filter((c) => c.fromMonth === NOV)).toEqual([]);
      // Its undone transfer soft-deleted, the done one (fixture) kept.
      const fromNov = d?.pendingTransfers.filter((p) => p.sourceMonth === NOV);
      expect(
        fromNov?.find((p) => p.id === tid("p1"))?.deletedAt,
      ).not.toBeNull();
      expect(
        fromNov?.find((p) => p.id === ids.pendingTransfers.resteNovembre)
          ?.deletedAt,
      ).toBeNull();
      // The skip it wrote undone.
      expect(
        d?.overrides.find(
          (o) => o.lineId === ids.lines.electricite && o.month === NOV,
        ),
      ).toBeUndefined();
    }
    expect(monthToCloseFor(data(store), TODAY)).toBe(NOV);
  });

  it("offline: rejects with the online-only marker and sends nothing", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await expect(store.reopenMonth(NOV)).rejects.toMatchObject({
      code: "network",
    });
    expect(server.api.reopenMonth).not.toHaveBeenCalled();
  });
});

describe("an op queued into a closed month (Task D2)", () => {
  /** A 5 € hors plan expense dated 3 December: it counts for novembre, closed. */
  const intoNovember = () =>
    upsertBody({ amount: 500, date: date("2026-12-03"), lineId: null });

  it("moves décembre's left to spend by the late change, and novembre's note reads it", async () => {
    const store = await cachedStore();
    const before = decemberLeft(store);
    expect(lateChangeOf(data(store), NOV)).toBe(-1200);

    store.setOnline(false);
    await store.saveTransaction(EXPENSE, intoNovember());

    expect(decemberLeft(store)).toBe(before - 500);
    expect(lateChangeOf(data(store), NOV)).toBe(-1700);
    // One late-change entry from novembre into décembre, as the server keeps.
    expect(
      data(store).carried.filter(
        (c) => c.reason === "lateChange" && c.fromMonth === NOV,
      ),
    ).toHaveLength(1);
  });

  it("an edit back and a delete move it back", async () => {
    const store = await cachedStore();
    const before = decemberLeft(store);
    store.setOnline(false);
    await store.saveTransaction(EXPENSE, intoNovember());
    await store.saveTransaction(EXPENSE, { ...intoNovember(), amount: 800 });
    expect(decemberLeft(store)).toBe(before - 800);
    await store.deleteTransaction(EXPENSE);
    expect(decemberLeft(store)).toBe(before);
    expect(lateChangeOf(data(store), NOV)).toBe(-1200);
  });

  it("an expense in the open month carries nothing", async () => {
    const store = await cachedStore();
    store.setOnline(false);
    await store.saveTransaction(EXPENSE, upsertBody({ amount: 500 }));
    expect(lateChangeOf(data(store), NOV)).toBe(-1200);
    expect(data(store).carried).toEqual(bootstrapFixture().carried);
  });

  it("after a bootstrap with the server's carry, no double count", async () => {
    const store = await cachedStore();
    const before = decemberLeft(store);
    store.setOnline(false);
    await store.saveTransaction(EXPENSE, intoNovember());
    const optimistic = decemberLeft(store);

    // The server's carryLateChanges: novembre's one entry is now −17 €.
    server.setCarried(
      bootstrapFixture().carried.map((c) =>
        c.reason === "lateChange" && c.fromMonth === NOV
          ? { ...c, amount: -1700 }
          : c,
      ),
    );
    store.setOnline(true);
    await store.syncNow();
    await store.refresh();
    await flush();

    expect(server.rows.has(EXPENSE)).toBe(true);
    expect(store.getStatus().queued).toBe(0);
    expect(decemberLeft(store)).toBe(optimistic);
    expect(decemberLeft(store)).toBe(before - 500);
    expect(lateChangeOf(data(store), NOV)).toBe(-1700);
  });
});

describe("the projections' input (Task D2)", () => {
  const server = () => buildMonthInput(W, DEC);

  it("is today's month input from the cache", () => {
    const input = comingMonthsInput(bootstrapFixture() as LocalData, TODAY);
    expect(input?.month).toBe(DEC);
    expect(input?.transactions).toEqual(bootstrapFixture().transactions);
  });

  it("gives the server's coming months and milestones on the seed (GET ahead from janvier, 12)", () => {
    const input = comingMonthsInput(bootstrapFixture() as LocalData, TODAY);
    if (!input) throw new Error("no input");
    expect(comingMonths(input, JAN, 12, TODAY)).toEqual(
      comingMonths(server(), JAN, 12, TODAY),
    );
    expect(milestones(input, JAN, 12, TODAY)).toEqual(
      milestones(server(), JAN, 12, TODAY),
    );
    const ahead = aheadFor(bootstrapFixture() as LocalData, TODAY);
    expect(ahead?.months.map((m) => m.margin).slice(0, 7)).toEqual([
      58235, 59735, 55236, 58735, 58235, 58735, 78235,
    ]);
    expect(ahead?.milestones).toEqual(milestones(server(), JAN, 12, TODAY));
    // The whole answer, as apps/web's api/ahead/routes.test.ts pins the real
    // route's (GET ahead on the seed = this same expression). The route
    // itself can't run here: it needs Postgres and the web's server modules.
    expect(ahead).toEqual({
      months: comingMonths(server(), JAN, 12, TODAY),
      milestones: milestones(server(), JAN, 12, TODAY),
    });
  });

  it("starts each loan from the phone's remaining, even with payments older than the cache", () => {
    // The server counted a 216 € payment older than the cache: its
    // remaining (the bootstrap's) is lower than the cached rows give.
    const b = bootstrapFixture() as LocalData;
    const trimmed = {
      ...b,
      accounts: b.accounts.map((a) =>
        a.id === ids.accounts.pretAuto
          ? { ...a, startingBalance: a.startingBalance + 21600 }
          : a,
      ),
    };
    const loanOf = (d: LocalData) =>
      aheadFor(d, TODAY)?.months[0]?.loans.find(
        (l) => l.accountId === ids.accounts.pretAuto,
      )?.remaining;
    expect(loanOf(trimmed)).toBe(loanOf(b));
  });

  it("aheadFor: null before setup, a from before today's month refused", () => {
    expect(
      aheadFor({ ...(bootstrapFixture() as LocalData), rules: [] }, TODAY),
    ).toBeNull();
    expect(aheadFor(bootstrapFixture() as LocalData, TODAY, NOV)).toBeNull();
    expect(
      aheadFor(bootstrapFixture() as LocalData, TODAY, DEC, 2)?.months,
    ).toHaveLength(2);
  });
});

describe("monthToCloseFor (the banner)", () => {
  it("is null on the seed (juillet to novembre closed), novembre once reopened", () => {
    expect(monthToCloseFor(bootstrapFixture() as LocalData, TODAY)).toBeNull();
    expect(monthToCloseFor(reopenedBootstrap() as LocalData, TODAY)).toBe(NOV);
    expect(
      monthToCloseFor(bootstrapFixture() as LocalData, date("2027-01-06")),
    ).toBe(DEC);
  });
});
