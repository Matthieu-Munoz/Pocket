import {
  type Account,
  type BootstrapResponse,
  bootstrapResponseSchema,
  type Id,
  type PendingTransfer,
  type Pot,
  type Transaction,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  applyResults,
  enqueueDelete,
  enqueueSkip,
  enqueueTransferDone,
  enqueueUpsert,
  enqueueValidate,
  markAttempted,
  type QueueContext,
  type QueueState,
  sendable,
  undoDelete,
} from "./queue";
import { emptyQueue } from "./storage";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "./test-fixtures";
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
  potBalance: (p: Pot, txs: Transaction[], pending: PendingTransfer[]) => ({
    balance: live(txs).reduce(
      (sum, t) =>
        sum +
        (t.toPotId === p.id ? t.amount : 0) -
        (t.potId === p.id ? t.amount : 0),
      p.startingBalance,
    ),
    owedBack: pending
      .filter(
        (t) =>
          t.fromPotId === p.id && t.doneAt === null && t.deletedAt === null,
      )
      .reduce((sum, t) => sum + t.amount, 0),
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

  it("a queued create with no month chosen follows its account's own month", () => {
    const b = bootstrapFixture();
    const own = {
      ...b,
      accounts: b.accounts.map((a) =>
        a.id === CC
          ? {
              ...a,
              monthStart: [{ fromMonth: month("2026-12"), startDay: 12 }],
            }
          : a,
      ),
    };
    const body = upsertBody({ countsFor: null, lineId: null });
    const counts = (on: BootstrapResponse) =>
      byId(
        view(on, enqueueUpsert(emptyQueue(), NEW, body, context(on)))
          .transactions,
        NEW,
      ).countsFor;
    expect(body.date).toBe("2026-12-10");
    expect(counts(b)).toBe("2026-12");
    expect(counts(own)).toBe("2026-11");
  });

  it("a queued create carries its name and emoji (owner round, item 4)", () => {
    const b = bootstrapFixture();
    const body = upsertBody({
      lineId: null,
      description: null,
      name: "Pharmacie",
      emoji: "💊",
    });
    const q = enqueueUpsert(emptyQueue(), NEW, body, context(b));
    expect(byId(view(b, q).transactions, NEW)).toMatchObject({
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("a cached transaction or a queued body from before has neither: both read null", () => {
    const b = bootstrapFixture();
    const old = (t: object) => {
      const { name: _n, emoji: _e, ...rest } = t as Transaction;
      return rest;
    };
    const cached = bootstrapResponseSchema.parse({
      ...b,
      transactions: b.transactions.map(old),
    });
    const first = cached.transactions[0];
    expect(first?.name).toBeNull();
    expect(first?.emoji).toBeNull();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      old(upsertBody()) as unknown as ReturnType<typeof upsertBody>,
      context(cached),
    );
    const tx = byId(view(cached, q).transactions, NEW);
    expect(tx.name).toBeNull();
    expect(tx.emoji).toBeNull();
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

  it("a queued edit that moves a row out of its month keeps the month it counted for (countedBefore)", () => {
    const b = bootstrapFixture();
    // An unplanned expense counted for novembre (added after its close).
    const cached = byId(b.transactions, ids.transactions.horsPlanApresCloture);
    const body = (over: Partial<Parameters<typeof upsertBody>[0]>) =>
      upsertBody({
        type: cached.type,
        amount: cached.amount,
        accountId: cached.accountId,
        lineId: cached.lineId,
        description: cached.description,
        date: cached.date,
        countsFor: cached.countsFor,
        ...over,
      });
    const moved = enqueueUpsert(
      emptyQueue(),
      cached.id,
      body({ date: date("2026-12-10"), countsFor: month("2026-12") }),
      context(b),
    );
    expect(view(b, moved).countedBefore).toEqual({
      [cached.id]: month("2026-11"),
    });
    // Edited within its month, or a new row: nothing moved.
    const stayed = enqueueUpsert(
      emptyQueue(),
      cached.id,
      body({ amount: cached.amount + 100 }),
      context(b),
    );
    expect(view(b, stayed).countedBefore).toEqual({});
    const created = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context(b));
    expect(view(b, created).countedBefore).toEqual({});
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

  it("a create deleted before it was sent has no delivery: nothing is queued for it", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueDelete(q, NEW, ctx);
    expect(sendable(q)).toEqual([]);
    const data = view(b, q);
    expect(data.delivery[NEW]).toBeUndefined();
    expect(data.failures[NEW]).toBeUndefined();
    q = undoDelete(q, NEW, ctx);
    expect(view(b, q).delivery[NEW]).toBe("queued");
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
    expect(byId(view(b, q).pots, VOYAGE).owedBack).toBe(18000 + 1290);
  });
});

describe("applyQueue: balances with the real engine", () => {
  const real = (b: BootstrapResponse, q: QueueState) => applyQueue(b, q);
  /** A cached transaction on Compte courant (the server's figures already reflect it). */
  const cachedTx = (overrides: Partial<Transaction>): Transaction => ({
    id: tid(50),
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    type: "expense",
    amount: 4500,
    date: date("2026-11-20"),
    countsFor: month("2026-11"),
    accountId: CC,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: ids.lines.animaux,
    description: "Avant Pocket",
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...overrides,
  });

  it("a queued 12,90 € expense on Compte courant shows 1 469,45 € (146945)", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context(b));
    expect(byId(real(b, q).accounts, CC).balance).toBe(146945);
  });

  it("a queued transfer into a pot dated before its account's start moves neither, as on the server", () => {
    const b = bootstrapFixture();
    const livret = byId(b.accounts, LIVRET);
    const dayBefore = new Date(`${livret.startingDate}T00:00:00Z`);
    dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({
        type: "transfer",
        amount: 5000,
        date: date(dayBefore.toISOString().slice(0, 10)),
        accountId: CC,
        toAccountId: LIVRET,
        toPotId: VOYAGE,
        lineId: null,
      }),
      context(b),
    );
    const data = real(b, q);
    expect(byId(data.pots, VOYAGE).balance).toBe(byId(b.pots, VOYAGE).balance);
    expect(byId(data.accounts, LIVRET).balance).toBe(livret.balance);
  });

  it("a queued 100 € transfer from Compte courant to Voyage moves both accounts and the pot", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({
        type: "transfer",
        amount: 10000,
        accountId: CC,
        toAccountId: LIVRET,
        toPotId: VOYAGE,
        lineId: null,
      }),
      context(b),
    );
    const data = real(b, q);
    expect(byId(data.accounts, CC).balance).toBe(138235);
    expect(byId(data.accounts, LIVRET).balance).toBe(630000);
    expect(byId(data.pots, VOYAGE)).toMatchObject({
      balance: 190000,
      owedBack: 18000,
    });
  });

  it("a queued edit of a before-Pocket entry changes no balance", () => {
    const b = bootstrapFixture();
    const entry = cachedTx({ beforePocket: true });
    b.transactions.push(entry);
    const q = enqueueUpsert(
      emptyQueue(),
      entry.id,
      upsertBody({ amount: 9900, date: entry.date }),
      context(b),
    );
    const data = real(b, q);
    expect(byId(data.transactions, entry.id)).toMatchObject({
      amount: 9900,
      beforePocket: true,
    });
    expect(byId(data.accounts, CC).balance).toBe(148235);
  });

  it("a queued expense dated before the account's starting date changes no balance", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({ date: date("2026-11-30") }),
      context(b),
    );
    expect(byId(real(b, q).accounts, CC).balance).toBe(148235);
  });

  it("a queued delete of a deleted transaction changes no balance", () => {
    const b = bootstrapFixture();
    const gone = cachedTx({
      date: date("2026-12-08"),
      countsFor: month("2026-12"),
      deletedAt: "2026-12-09T08:00:00.000Z",
    });
    b.transactions.push(gone);
    const q = enqueueDelete(emptyQueue(), gone.id, context(b));
    expect(sendable(q).map((op) => op.kind)).toEqual(["tx.delete"]);
    expect(byId(real(b, q).accounts, CC).balance).toBe(148235);
  });

  it("a queued 320 € payment on the Prêt auto line shows 2 920,00 € (292000) remaining", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({ amount: 32000, lineId: ids.lines.pretAuto }),
      context(b),
    );
    const data = real(b, q);
    expect(byId(data.accounts, PRET_AUTO).balance).toBe(292000);
    expect(byId(data.accounts, CC).balance).toBe(148235 - 32000);
  });

  it("a delete holding a failed edit shows the row deleted, out of the balance, with no failure", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    const txOnCc = live(b.transactions).find(
      (t) => t.accountId === CC && t.type === "expense" && !t.beforePocket,
    );
    if (!txOnCc) throw new Error("no expense on Compte courant");
    let q = enqueueUpsert(
      emptyQueue(),
      txOnCc.id,
      upsertBody({ amount: txOnCc.amount + 1000 }),
      ctx,
    );
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
    ]);
    q = enqueueDelete(q, txOnCc.id, ctx);
    const data = real(b, q);
    expect(byId(data.transactions, txOnCc.id).deletedAt).not.toBeNull();
    expect(data.failures[txOnCc.id]).toBeUndefined();
    expect(data.delivery[txOnCc.id]).toBe("queued");
    expect(byId(data.accounts, CC).balance).toBe(148235 + txOnCc.amount);
  });
});

describe("applyQueue before setup (no start day yet)", () => {
  it("an empty bootstrap with no months and no rules shows nothing and doesn't throw, even with a queued create", () => {
    const b: BootstrapResponse = {
      ...bootstrapFixture(),
      months: [],
      rules: [],
      transactions: [],
      closes: [],
      carried: [],
    };
    const q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context(b));
    expect(applyQueue(b, emptyQueue()).transactions).toEqual([]);
    const data = applyQueue(b, q);
    expect(data.months).toEqual([]);
    expect(data.transactions.map((t) => t.countsFor)).toEqual([
      month("2026-12"),
    ]);
  });
});

// Phase 3: queued due items (plan 2026-12-09, Decisions: what a validated due
// item writes; skip is an override of 0).
describe("applyQueue: due items", () => {
  const validate = (
    lineId: Id,
    amount: number,
    overrides: { month?: string; date?: string; accountId?: Id } = {},
  ) => ({
    lineId,
    month: month(overrides.month ?? "2026-12"),
    amount,
    accountId: overrides.accountId ?? CC,
    date: date(overrides.date ?? "2026-12-10"),
    transactionId: NEW,
  });

  it("a queued validate of a bill adds its expense, marked queued, as the server writes it", () => {
    const b = bootstrapFixture();
    const q = enqueueValidate(
      emptyQueue(),
      validate(ids.lines.electricite, 7120),
      context(b),
    );
    const data = view(b, q);
    expect(byId(data.transactions, NEW)).toEqual({
      id: NEW,
      createdAt: NOW,
      updatedAt: NOW,
      type: "expense",
      amount: 7120,
      date: "2026-12-10",
      countsFor: "2026-12",
      accountId: CC,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: ids.lines.electricite,
      description: null,
      name: null,
      emoji: null,
      paidFromPotId: null,
      tags: [],
      beforePocket: false,
      source: "due",
      occurrenceMonth: "2026-12",
      deletedAt: null,
      clientOpId: tid("a1"),
    });
    expect(data.delivery[NEW]).toBe("queued");
    // The balance moves as it will on the server.
    expect(byId(data.accounts, CC).balance).toBe(148235 - 7120);
  });

  it("income validated late counts for the item's month, not the date's", () => {
    const b = bootstrapFixture();
    const q = enqueueValidate(
      emptyQueue(),
      validate(ids.lines.salaire, 240000, {
        month: "2026-11",
        date: "2026-12-07",
      }),
      context(b),
    );
    const tx = byId(view(b, q).transactions, NEW);
    expect(tx).toMatchObject({
      type: "income",
      date: "2026-12-07",
      countsFor: "2026-11",
      occurrenceMonth: "2026-11",
    });
  });

  it("a savings line validates as a transfer into its pot's account and pot", () => {
    const b = bootstrapFixture();
    const q = enqueueValidate(
      emptyQueue(),
      validate(ids.lines.provision, 2917),
      context(b),
    );
    const data = view(b, q);
    expect(byId(data.transactions, NEW)).toMatchObject({
      type: "transfer",
      accountId: CC,
      toAccountId: LIVRET,
      toPotId: ids.pots.provision,
      source: "due",
    });
    expect(byId(data.pots, ids.pots.provision).balance).toBe(
      byId(b.pots, ids.pots.provision).balance + 2917,
    );
  });

  it("a validate whose transaction the cache already has leaves the server's row", () => {
    const b = bootstrapFixture();
    const cached = byId(b.transactions, ids.transactions.loyer);
    const q = enqueueValidate(
      emptyQueue(),
      { ...validate(ids.lines.loyer, 1), transactionId: cached.id },
      context(b),
    );
    expect(byId(view(b, q).transactions, cached.id)).toEqual(cached);
  });

  it("a validated then deleted transaction shows deleted until undo", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueValidate(
      emptyQueue(),
      validate(ids.lines.electricite, 7120),
      ctx,
    );
    q = enqueueDelete(q, NEW, ctx);
    expect(byId(view(b, q).transactions, NEW).deletedAt).toBe(NOW);
  });

  it("a queued skip adds an override of 0 for the line and month", () => {
    const b = bootstrapFixture();
    const q = enqueueSkip(
      emptyQueue(),
      { lineId: ids.lines.telephone, month: month("2026-12") },
      context(b),
    );
    const data = view(b, q);
    expect(data.overrides).toEqual([
      ...b.overrides,
      {
        id: tid("a1"),
        createdAt: NOW,
        updatedAt: NOW,
        lineId: ids.lines.telephone,
        month: "2026-12",
        amount: 0,
      },
    ]);
    // A skip is on no transaction: nothing to mark.
    expect(Object.values(data.delivery).every((d) => d === "sent")).toBe(true);
  });

  it("a queued skip replaces the month's existing override, keeping its id", () => {
    const b = bootstrapFixture();
    const existing = {
      id: tid(77),
      createdAt: "2026-12-01T08:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
      lineId: ids.lines.netflix,
      month: month("2026-12"),
      amount: 1599,
    };
    b.overrides = [existing];
    const q = enqueueSkip(
      emptyQueue(),
      { lineId: ids.lines.netflix, month: month("2026-12") },
      context(b),
    );
    expect(view(b, q).overrides).toEqual([
      { ...existing, amount: 0, updatedAt: NOW },
    ]);
  });

  it("a skip acknowledged but not yet in a bootstrap still applies", () => {
    const b = bootstrapFixture();
    let q = enqueueSkip(
      emptyQueue(),
      { lineId: ids.lines.telephone, month: month("2026-12") },
      context(b),
    );
    q = applyResults(markAttempted(q, [tid("a1")]), [
      { opId: tid("a1"), status: "ok" },
    ]);
    expect(view(b, q).overrides.map((o) => o.amount)).toEqual([0]);
  });
});

describe("applyQueue: pot payments and pending transfers", () => {
  const real = (b: BootstrapResponse, q: QueueState) => applyQueue(b, q);
  const PROVISION = ids.pots.provision;
  const BILLETS = ids.transactions.billetsDeTrain;
  const BILLETS_REPAY = ids.pendingTransfers.voyageBilletsDeTrain;
  const LEFTOVER = ids.pendingTransfers.resteNovembre;
  const REPAY = tid(70);
  const DONE_TX = tid(71);

  /** A 250 € expense on Compte courant paid from `pot`, its repay named REPAY. */
  const potPaid = (pot: Id, overrides: Parameters<typeof upsertBody>[0] = {}) =>
    upsertBody({
      amount: 25000,
      lineId: ids.lines.sorties,
      paidFromPotId: pot,
      pendingTransferId: REPAY,
      ...overrides,
    });
  const repayOf = (data: { pendingTransfers: PendingTransfer[] }, id: Id) =>
    data.pendingTransfers.find(
      (p) => p.kind === "potRepay" && p.sourceTransactionId === id,
    );
  /** The server acknowledged every op sendable so far. */
  const sendAll = (q: QueueState) => {
    const ops = sendable(q).map((op) => op.opId);
    return applyResults(
      markAttempted(q, ops),
      ops.map((opId) => ({ opId, status: "ok" as const })),
    );
  };
  const done = (pendingId: Id, transactionId: Id = DONE_TX) => ({
    pendingId,
    body: { date: date("2026-12-10"), transactionId },
  });
  const queueDone = (
    q: QueueState,
    d: ReturnType<typeof done>,
    ctx: QueueContext,
  ) => enqueueTransferDone(q, d.pendingId, d.body, ctx);

  it("a queued pot-paid expense adds its potRepay, named by pendingTransferId", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(emptyQueue(), NEW, potPaid(VOYAGE), context(b));
    const data = real(b, q);
    expect(repayOf(data, NEW)).toEqual({
      id: REPAY,
      createdAt: NOW,
      updatedAt: NOW,
      kind: "potRepay",
      fromAccountId: LIVRET,
      fromPotId: VOYAGE,
      toAccountId: CC,
      toPotId: null,
      amount: 25000,
      sourceTransactionId: NEW,
      sourceMonth: "2026-12",
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
    });
    expect(data.pendingTransfers).toHaveLength(b.pendingTransfers.length + 1);
    // The pot's balance doesn't move; what it owes back does.
    expect(byId(data.pots, VOYAGE)).toMatchObject({
      balance: 180000,
      owedBack: 43000,
    });
    expect(byId(data.accounts, CC).balance).toBe(148235 - 25000);
    // The stored transaction has no pendingTransferId (not a column).
    expect(byId(data.transactions, NEW)).not.toHaveProperty(
      "pendingTransferId",
    );
    expect(byId(data.transactions, NEW).paidFromPotId).toBe(VOYAGE);
  });

  it("a pot that holds less covers what it has available (the rest counts in the month)", () => {
    const b = bootstrapFixture();
    const provision = byId(b.pots, PROVISION);
    expect(provision.balance - provision.owedBack).toBe(11668);
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      potPaid(PROVISION, { amount: 15000 }),
      context(b),
    );
    const data = real(b, q);
    expect(repayOf(data, NEW)).toMatchObject({ id: REPAY, amount: 11668 });
    expect(byId(data.pots, PROVISION).owedBack).toBe(11668);
  });

  it("an empty pot covers nothing: no repay, and the row isn't paid from it", () => {
    const b = bootstrapFixture();
    byId(b.pots, PROVISION).balance = 0;
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      potPaid(PROVISION, { amount: 15000 }),
      context(b),
    );
    const data = real(b, q);
    expect(repayOf(data, NEW)).toBeUndefined();
    expect(byId(data.transactions, NEW).paidFromPotId).toBeNull();
  });

  it("two queued pot payments on one pot never cover more than it has", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueUpsert(
      emptyQueue(),
      NEW,
      potPaid(PROVISION, { amount: 10000 }),
      ctx,
    );
    q = enqueueUpsert(
      q,
      tid(2),
      potPaid(PROVISION, { amount: 10000, pendingTransferId: tid(72) }),
      ctx,
    );
    const data = real(b, q);
    expect(repayOf(data, NEW)?.amount).toBe(10000);
    expect(repayOf(data, tid(2))?.amount).toBe(1668);
    expect(byId(data.pots, PROVISION).owedBack).toBe(11668);
  });

  it("without pendingTransferId the repay takes the op's id", () => {
    const b = bootstrapFixture();
    const q = enqueueUpsert(
      emptyQueue(),
      NEW,
      upsertBody({ paidFromPotId: VOYAGE }),
      context(b),
    );
    expect(repayOf(real(b, q), NEW)?.id).toBe(tid("a1"));
  });

  it("editing it in the queue follows: amount, pot, account, then cleared", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = sendAll(enqueueUpsert(emptyQueue(), NEW, potPaid(VOYAGE), ctx));
    q = enqueueUpsert(q, NEW, potPaid(VOYAGE, { amount: 30000 }), ctx);
    expect(repayOf(real(b, q), NEW)).toMatchObject({
      id: REPAY,
      amount: 30000,
    });
    // Another pot: the same row moves, capped at what that pot has.
    q = enqueueUpsert(q, NEW, potPaid(PROVISION, { amount: 30000 }), ctx);
    let data = real(b, q);
    expect(repayOf(data, NEW)).toMatchObject({
      id: REPAY,
      fromPotId: PROVISION,
      fromAccountId: LIVRET,
      amount: 11668,
    });
    expect(byId(data.pots, VOYAGE).owedBack).toBe(18000);
    // Another paying account: the repay goes there.
    const cash = ids.accounts.especes;
    q = enqueueUpsert(
      q,
      NEW,
      potPaid(PROVISION, { amount: 30000, accountId: cash }),
      ctx,
    );
    expect(repayOf(real(b, q), NEW)?.toAccountId).toBe(cash);
    // Cleared: the repay is soft-deleted.
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 30000 }), ctx);
    data = real(b, q);
    expect(repayOf(data, NEW)?.deletedAt).toBe(NOW);
    expect(byId(data.pots, PROVISION).owedBack).toBe(0);
  });

  it("an edit of a cached pot payment updates its row, capped at the available amount plus its own", () => {
    const b = bootstrapFixture();
    const billets = byId(b.transactions, BILLETS);
    const q = enqueueUpsert(
      emptyQueue(),
      BILLETS,
      {
        type: billets.type,
        amount: 200000,
        date: billets.date,
        countsFor: billets.countsFor,
        accountId: billets.accountId,
        potId: billets.potId,
        toAccountId: billets.toAccountId,
        toPotId: billets.toPotId,
        lineId: billets.lineId,
        description: billets.description,
        name: billets.name,
        emoji: billets.emoji,
        paidFromPotId: VOYAGE,
        tags: billets.tags,
        // A new client id: the row the server has keeps its own.
        pendingTransferId: tid(99),
      },
      context(b),
    );
    const data = real(b, q);
    expect(repayOf(data, BILLETS)).toMatchObject({
      id: BILLETS_REPAY,
      amount: 180000,
    });
    expect(byId(data.pots, VOYAGE).owedBack).toBe(180000);
  });

  it("a queued delete soft-deletes its undone repay; restoring brings the same row back", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueDelete(emptyQueue(), BILLETS, ctx);
    let data = real(b, q);
    expect(byId(data.pendingTransfers, BILLETS_REPAY).deletedAt).toBe(NOW);
    expect(byId(data.pots, VOYAGE).owedBack).toBe(0);
    q = undoDelete(sendAll(q), BILLETS, ctx);
    data = real(b, q);
    expect(byId(data.pendingTransfers, BILLETS_REPAY)).toMatchObject({
      deletedAt: null,
      amount: 18000,
    });
    expect(byId(data.pots, VOYAGE).owedBack).toBe(18000);
  });

  it("a queued pot payment deleted before it was sent takes its repay along", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    let q = enqueueUpsert(emptyQueue(), NEW, potPaid(VOYAGE), ctx);
    q = enqueueDelete(q, NEW, ctx);
    const data = real(b, q);
    expect(repayOf(data, NEW)?.deletedAt).toBe(NOW);
    expect(byId(data.pots, VOYAGE).owedBack).toBe(18000);
  });

  it("a done repay survives its expense's delete", () => {
    const b = bootstrapFixture();
    const repay = byId(b.pendingTransfers, BILLETS_REPAY);
    repay.doneAt = "2026-12-09T10:00:00.000Z";
    repay.transferTransactionId = tid(98);
    const q = enqueueDelete(emptyQueue(), BILLETS, context(b));
    expect(byId(real(b, q).pendingTransfers, BILLETS_REPAY)).toEqual(repay);
  });

  it("a queued C’est fait adds the transfer and marks the row done", () => {
    const b = bootstrapFixture();
    const q = queueDone(emptyQueue(), done(BILLETS_REPAY), context(b));
    const data = real(b, q);
    expect(byId(data.transactions, DONE_TX)).toEqual({
      id: DONE_TX,
      createdAt: NOW,
      updatedAt: NOW,
      type: "transfer",
      amount: 18000,
      date: "2026-12-10",
      countsFor: "2026-12",
      accountId: LIVRET,
      potId: VOYAGE,
      toAccountId: CC,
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
      clientOpId: tid("a1"),
    });
    expect(byId(data.pendingTransfers, BILLETS_REPAY)).toMatchObject({
      doneAt: NOW,
      transferTransactionId: DONE_TX,
    });
    expect(data.delivery[DONE_TX]).toBe("queued");
    expect(byId(data.pots, VOYAGE)).toMatchObject({
      balance: 162000,
      owedBack: 0,
    });
    expect(byId(data.accounts, CC).balance).toBe(148235 + 18000);
    expect(byId(data.accounts, LIVRET).balance).toBe(620000 - 18000);
  });

  it("a queued delete of that transfer reopens the row, sent or not; restoring it closes the row again", () => {
    const b = bootstrapFixture();
    const ctx = context(b);
    const queued = queueDone(emptyQueue(), done(BILLETS_REPAY), ctx);
    for (const q of [
      enqueueDelete(queued, DONE_TX, ctx),
      enqueueDelete(sendAll(queued), DONE_TX, ctx),
    ]) {
      const data = real(b, q);
      expect(byId(data.pendingTransfers, BILLETS_REPAY).doneAt).toBeNull();
      expect(byId(data.transactions, DONE_TX).deletedAt).toBe(NOW);
      expect(byId(data.pots, VOYAGE)).toMatchObject({
        balance: 180000,
        owedBack: 18000,
      });
    }
    const restored = undoDelete(
      sendAll(enqueueDelete(sendAll(queued), DONE_TX, ctx)),
      DONE_TX,
      ctx,
    );
    expect(
      byId(real(b, restored).pendingTransfers, BILLETS_REPAY),
    ).toMatchObject({ doneAt: NOW, transferTransactionId: DONE_TX });
  });

  it("a cached done transfer deleted in the queue reopens its row", () => {
    const b = bootstrapFixture();
    const transfer = byId(b.pendingTransfers, LEFTOVER).transferTransactionId;
    if (!transfer) throw new Error("no transfer");
    const q = enqueueDelete(emptyQueue(), transfer, context(b));
    expect(byId(real(b, q).pendingTransfers, LEFTOVER).doneAt).toBeNull();
  });

  it("C’est fait on a deleted, unknown or done row adds nothing (the server refuses or answers the stored pair)", () => {
    const b = bootstrapFixture();
    byId(b.pendingTransfers, BILLETS_REPAY).deletedAt =
      "2026-12-09T10:00:00.000Z";
    const ctx = context(b);
    let q = queueDone(emptyQueue(), done(BILLETS_REPAY), ctx);
    q = queueDone(q, done(tid(404), tid(72)), ctx);
    q = queueDone(q, done(LEFTOVER, tid(73)), ctx);
    const data = real(b, q);
    const known = new Set(data.transactions.map((t) => t.id));
    expect([DONE_TX, tid(72), tid(73)].filter((id) => known.has(id))).toEqual(
      [],
    );
    expect(data.pendingTransfers).toEqual(b.pendingTransfers);
  });

  it("never changes the bootstrap it is given", () => {
    const b = bootstrapFixture();
    const before = structuredClone(b);
    const ctx = context(b);
    let q = enqueueUpsert(emptyQueue(), NEW, potPaid(VOYAGE), ctx);
    q = enqueueDelete(q, BILLETS, ctx);
    q = queueDone(q, done(BILLETS_REPAY), ctx);
    real(b, q);
    expect(b).toEqual(before);
  });
});
