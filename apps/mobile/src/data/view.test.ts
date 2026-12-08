import type {
  Account,
  BootstrapResponse,
  Id,
  Pot,
  Transaction,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  applyResults,
  enqueueDelete,
  enqueueUpsert,
  markAttempted,
  type QueueContext,
  type QueueState,
  sendable,
  undoDelete,
} from "./queue";
import { emptyQueue } from "./storage";
import { bootstrapFixture, ids, month, tid, upsertBody } from "./test-fixtures";
import { applyQueue, type BalanceEngine } from "./view";

const NOW = "2026-12-10T09:00:00.000Z";
const NEW = tid(1);
const CC = ids.accounts.compteCourant;
const LIVRET = ids.accounts.livretA;
const VOYAGE = ids.pots.voyage;
const PRET_AUTO = ids.accounts.pretAuto;

function context(b: BootstrapResponse): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(b.transactions.map((t) => t.id)),
    newId: () => tid(`a${++n}`),
    now: NOW,
  };
}

const live = (txs: Transaction[]) => txs.filter((t) => t.deletedAt === null);
const signed = (t: Transaction) =>
  t.type === "income" || t.type === "refund" ? t.amount : -t.amount;

/** A stand-in with the real engine's shape: linear in the transactions, so deltas show. */
const fakeEngine: BalanceEngine = {
  accountBalance: (a: Account, txs: Transaction[]) =>
    live(txs).reduce(
      (sum, t) =>
        sum +
        (t.accountId === a.id ? signed(t) : 0) +
        (t.toAccountId === a.id ? t.amount : 0),
      a.startingBalance,
    ),
  potBalance: (p: Pot, txs: Transaction[]) => ({
    balance: live(txs).reduce(
      (sum, t) =>
        sum +
        (t.toPotId === p.id ? t.amount : 0) -
        (t.potId === p.id ? t.amount : 0),
      p.startingBalance,
    ),
    owedBack: live(txs).filter((t) => t.paidFromPotId === p.id).length * 100,
  }),
  loanRemaining: (loan: Account, txs: Transaction[]) =>
    live(txs).reduce(
      (sum, t) => sum - (t.lineId === ids.lines.pretAuto ? t.amount : 0),
      loan.startingBalance,
    ),
};

const byId = <T extends { id: string }>(xs: T[], id: Id): T => {
  const found = xs.find((x) => x.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

function view(b: BootstrapResponse, q: QueueState) {
  return applyQueue(b, q, fakeEngine);
}

describe("applyQueue: transactions", () => {
  it("with nothing queued, shows the cache as it is and computes no balance", () => {
    const b = bootstrapFixture();
    const engine = {
      accountBalance: vi.fn(),
      potBalance: vi.fn(),
      loanRemaining: vi.fn(),
    };
    const data = applyQueue(b, emptyQueue(), engine);
    expect(data.transactions).toEqual(b.transactions);
    expect(data.accounts).toEqual(b.accounts);
    expect(data.pots).toEqual(b.pots);
    expect(new Set(Object.values(data.delivery))).toEqual(new Set(["sent"]));
    expect(Object.keys(data.delivery)).toHaveLength(b.transactions.length);
    expect(data.failures).toEqual({});
    expect(engine.accountBalance).not.toHaveBeenCalled();
  });

  it("a queued create appears, marked queued, the way the server would store it", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context(b));
    const data = view(b, q);
    expect(byId(data.transactions, NEW)).toEqual({
      ...upsertBody(),
      id: NEW,
      createdAt: NOW,
      updatedAt: NOW,
      countsFor: month("2026-12"),
      beforePocket: false,
      source: "manual",
      occurrenceMonth: null,
      deletedAt: null,
      clientOpId: tid("a1"),
    });
    expect(data.delivery[NEW]).toBe("queued");
    expect(data.transactions).toHaveLength(b.transactions.length + 1);
  });

  it("a manual counts-for choice is kept", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({ countsFor: month("2027-01") }),
      context(b),
    );
    expect(byId(view(b, q).transactions, NEW).countsFor).toBe("2027-01");
  });

  it("a queued edit replaces the fields and keeps what only the server sets", () => {
    const b = bootstrapFixture();
    const cached = byId(b.transactions, ids.transactions.salaire);
    const q = enqueueUpsert(
      emptyQueue(),
      cached.id,
      upsertBody({
        type: "income",
        amount: 260000,
        accountId: CC,
        lineId: ids.lines.salaire,
        description: null,
        date: cached.date,
      }),
      context(b),
    );
    const edited = byId(view(b, q).transactions, cached.id);
    expect(edited).toMatchObject({
      amount: 260000,
      description: null,
      createdAt: cached.createdAt,
      updatedAt: NOW,
      source: cached.source,
      beforePocket: cached.beforePocket,
      occurrenceMonth: cached.occurrenceMonth,
    });
    expect(view(b, q).delivery[cached.id]).toBe("queued");
  });

  it("a queued delete sets deletedAt; undo of a sent delete (restore) clears it", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    const target = ids.transactions.salaire;
    let q = enqueueDelete(emptyQueue(), target, ctx);
    expect(byId(view(b, q).transactions, target).deletedAt).toBe(NOW);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [{ opId: tid("a1"), status: "ok" }]);
    expect(byId(view(b, q).transactions, target).deletedAt).toBe(NOW);
    expect(view(b, q).delivery[target]).toBe("sent");
    q = undoDelete(q, target, ctx);
    expect(byId(view(b, q).transactions, target).deletedAt).toBeNull();
    expect(view(b, q).delivery[target]).toBe("queued");
  });

  it("an upsert on a transaction deleted on the server brings it back (last write wins)", () => {
    const b = bootstrapFixture();
    const target = byId(b.transactions, ids.transactions.salaire);
    target.deletedAt = "2026-12-09T10:00:00.000Z";
    const q = enqueueUpsert(
      emptyQueue(),
      target.id,
      upsertBody({ amount: 99 }),
      context(b),
    );
    expect(byId(view(b, q).transactions, target.id).deletedAt).toBeNull();
  });

  it("acknowledged ops stay applied until a bootstrap has them, marked sent", () => {
    const b = bootstrapFixture();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context(b));
    q = applyResults(markAttempted(q, [tid("a1")]), [
      { opId: tid("a1"), status: "ok" },
    ]);
    const data = view(b, q);
    expect(byId(data.transactions, NEW).amount).toBe(1290);
    expect(data.delivery[NEW]).toBe("sent");
  });

  it("a rejected op shows the phone's version, marked failed with the reason", () => {
    const b = bootstrapFixture();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context(b));
    q = applyResults(markAttempted(q, [tid("a1")]), [
      { opId: tid("a1"), status: "rejected", reason: "Compte introuvable" },
    ]);
    const data = view(b, q);
    expect(byId(data.transactions, NEW).amount).toBe(1290);
    expect(data.delivery[NEW]).toBe("failed");
    expect(data.failures).toEqual({
      [NEW]: { opId: tid("a1"), reason: "Compte introuvable" },
    });
    expect(sendable(q)).toEqual([]);
  });

  it("a create deleted before it was sent shows as deleted until undo or the next delete", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueDelete(q, NEW, ctx);
    expect(byId(view(b, q).transactions, NEW).deletedAt).toBe(NOW);
    q = undoDelete(q, NEW, ctx);
    expect(byId(view(b, q).transactions, NEW).deletedAt).toBeNull();
  });

  it("never changes the bootstrap it is given", () => {
    const b = bootstrapFixture();
    const before = structuredClone(b);
    const ctx = context(b);
    let q = enqueueUpsert(
      emptyQueue(),
      ids.transactions.salaire,
      upsertBody(),
      ctx,
    );
    q = enqueueDelete(q, ids.transactions.salaire, ctx);
    view(b, q);
    expect(b).toEqual(before);
  });
});

describe("applyQueue: balances", () => {
  it("moves the server's balances by what the queue changes", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueUpsert(
      q,
      tid(2),
      upsertBody({
        type: "transfer",
        amount: 10000,
        accountId: CC,
        toAccountId: LIVRET,
        toPotId: VOYAGE,
        lineId: null,
      }),
      ctx,
    );
    q = enqueueUpsert(
      q,
      tid(3),
      upsertBody({ amount: 32000, lineId: ids.lines.pretAuto }),
      ctx,
    );
    const data = view(b, q);
    // 148235 − 12,90 € − 100 € transfer − 320 € loan payment, from the server's figure.
    expect(byId(data.accounts, CC).balance).toBe(148235 - 1290 - 10000 - 32000);
    expect(byId(data.accounts, LIVRET).balance).toBe(620000 + 10000);
    expect(byId(data.pots, VOYAGE)).toMatchObject({
      balance: 190000,
      owedBack: 18000,
    });
    expect(byId(data.accounts, PRET_AUTO).balance).toBe(324000 - 32000);
  });

  it("a queued delete takes the transaction out of the balance", () => {
    const b = bootstrapFixture();
    const tx = live(b.transactions).find(
      (t) => t.accountId === CC && t.type === "expense" && !t.beforePocket,
    );
    if (!tx) throw new Error("no expense on Compte courant");
    const q = enqueueDelete(emptyQueue(), tx.id, context(b));
    expect(byId(view(b, q).accounts, CC).balance).toBe(148235 + tx.amount);
  });

  it("what a pot owes back moves too", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({ paidFromPotId: VOYAGE }),
      context(b),
    );
    expect(byId(view(b, q).pots, VOYAGE).owedBack).toBe(18000 + 100);
  });

  // The real engine (engine-logging, wave 2a) still throws on this branch;
  // the orchestrator turns these on after the merge.
  it.todo(
    "with the real engine: a queued 12,90 € expense on Compte courant shows 1 469,45 € (146945)",
  );
  it.todo(
    "with the real engine: a queued 100 € transfer from Compte courant to Voyage shows Compte courant 1 382,35 € (138235), Livret A 6 300,00 € (630000), Voyage 1 900,00 € (190000)",
  );
  it.todo(
    "with the real engine: a queued before-Pocket entry or a queued delete of a deleted transaction changes no balance",
  );
  it.todo(
    "with the real engine: a queued 320 € payment on the Prêt auto line shows 2 920,00 € (292000) remaining",
  );
});
