// Activity's data path (load-activity.ts, what /activity renders) for
// _Ajoutée après clôture_ once the closed-month log exists (Phase 6 plan,
// Task A2): a transaction moved out of closed novembre after its close stays
// listed by novembre's filter, exactly once, in date order, counted by the
// summary row, and still ANDed with the other filters. Today is pinned to
// 10 December 2026, novembre (5 nov. → 4 déc.) closed on 7 December.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import {
  exampleIds,
  exampleNovembreTransactions,
} from "@pocket/shared/fixtures/example-world";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  alignSnapshot,
  insertWorldWithNovembre,
  NOV,
  OCT,
  today,
} from "@/server/services/close.fixture";
import { runSync } from "@/server/services/sync";
import {
  getTransaction,
  transactionsForMonths,
  transactionsMovedOutOf,
  upsertTransaction,
} from "@/server/services/transactions";
import { type ActivityQuery, EMPTY_QUERY } from "@/ui/activity/query";
import { loadActivity } from "./load-activity";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));
// Request-time marker only; there is no request here.
vi.mock("next/cache", () => ({ io: async () => {} }));

const A = exampleIds.accounts;
const DEC = "2026-12" as MonthKey;
/** The 12 € hors plan expense dated 3 December, added after novembre's close. */
const douze = exampleIds.transactions.horsPlanApresCloture;
/** Téléphone, 15,99 € on 12 novembre, logged before the close. */
const telephone = (() => {
  const row = exampleNovembreTransactions.find(
    (tx) => tx.lineId === exampleIds.lines.telephone,
  );
  if (!row) throw new Error("no Téléphone in novembre");
  return row.id;
})();

let t: TestDb;

beforeAll(async () => {
  vi.stubEnv("POCKET_TODAY", today);
  t = await createTestDb();
  state.db = t.db;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.drop();
});
beforeEach(async () => {
  await insertWorldWithNovembre(t.db, "closed");
  await alignSnapshot(t.db, OCT);
});

const afterClose = (patch: Partial<ActivityQuery> = {}) =>
  loadActivity({ ...EMPTY_QUERY, month: NOV, afterClose: true, ...patch });

async function edited(
  id: Id,
  patch: Partial<TransactionUpsert>,
): Promise<TransactionUpsert> {
  const tx = await getTransaction(t.db, id);
  if (!tx) throw new Error(`no ${id}`);
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor: tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId: tx.lineId,
    description: tx.description,
    name: tx.name,
    emoji: tx.emoji,
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
    ...patch,
  };
}

/** How many times `id` is listed. */
const timesListed = (rows: Transaction[], id: Id) =>
  rows.filter((tx) => tx.id === id).length;

/** Newest date first, then newest created: the list's order. */
const inListOrder = (rows: Transaction[]) =>
  [...rows].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );

describe("loadActivity: Ajoutée après clôture", () => {
  it("before any move: the 12 € added after the close, not Téléphone", async () => {
    const data = await afterClose();
    expect(timesListed(data.transactions, douze)).toBe(1);
    expect(timesListed(data.transactions, telephone)).toBe(0);
    expect(data.summary?.count).toBe(data.transactions.length);
  });

  it("moved out of novembre (re-dated, then counted for décembre through the sync): each listed once, in date order, counted", async () => {
    const before = await afterClose();
    // The 12 € re-dated to 5 December (route code): décembre now.
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { date: "2026-12-05" as IsoDate, countsFor: null }),
      { today },
    );
    // Téléphone counted for décembre, through the sync (replayed twice).
    const move = {
      opId: newId(),
      kind: "tx.upsert" as const,
      id: telephone,
      body: await edited(telephone, { countsFor: DEC }),
    };
    const { results } = await runSync(t.db, [move, move], { today });
    expect(results.map((r) => r.status)).toEqual(["ok", "ok"]);
    // And a 5 € expense added into novembre after its close, on the 25th:
    // still in the month, between the two moved-out rows by date.
    const cinq = newId();
    await upsertTransaction(
      t.db,
      cinq,
      {
        ...(await edited(douze, {})),
        amount: 500 as Cents,
        date: "2026-11-25" as IsoDate,
        countsFor: NOV,
        description: null,
      },
      { today },
    );

    const data = await afterClose();
    const ids = data.transactions.map((tx) => tx.id);
    expect(timesListed(data.transactions, douze)).toBe(1);
    expect(timesListed(data.transactions, telephone)).toBe(1);
    expect(timesListed(data.transactions, cinq)).toBe(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(inListOrder(data.transactions).map((tx) => tx.id));
    // 5 December is the newest date listed, then 25 novembre, then 12 novembre.
    expect(ids[0]).toBe(douze);
    expect(ids.indexOf(cinq)).toBeLessThan(ids.indexOf(telephone));
    expect(data.transactions.find((tx) => tx.id === douze)?.date).toBe(
      "2026-12-05",
    );
    // The summary row counts them all: two more operations (Téléphone and
    // the 5 €), 15,99 € + 5 € more spent.
    expect(data.summary?.count).toBe((before.summary?.count ?? 0) + 2);
    expect(data.summary?.amount).toBe(
      (before.summary?.amount ?? 0) + 1599 + 500,
    );
  });

  it("moved out and back into novembre: listed once (in the month and in the log)", async () => {
    const before = await afterClose();
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, { date: "2026-12-05" as IsoDate, countsFor: null }),
      { today },
    );
    await upsertTransaction(
      t.db,
      douze,
      // Counted for novembre again, said outright (a date in a closed month
      // alone counts for the current one).
      await edited(douze, { date: "2026-11-20" as IsoDate, countsFor: NOV }),
      { today },
    );
    // In novembre's live rows and in its log's movedOut both.
    expect(
      (await transactionsMovedOutOf(t.db, NOV)).map((tx) => tx.id),
    ).toEqual([douze]);
    expect(
      (await transactionsForMonths(t.db, [NOV], before.rules)).some(
        (tx) => tx.id === douze,
      ),
    ).toBe(true);
    const data = await afterClose();
    expect(timesListed(data.transactions, douze)).toBe(1);
    expect(data.transactions.find((tx) => tx.id === douze)?.date).toBe(
      "2026-11-20",
    );
    const ids = data.transactions.map((tx) => tx.id);
    expect(ids).toEqual(inListOrder(data.transactions).map((tx) => tx.id));
    expect(data.summary?.count).toBe(before.summary?.count);
    expect(data.summary?.amount).toBe(before.summary?.amount);
  });

  it("ANDed with the other filters: a moved-out row stays when it matches, goes when it doesn't", async () => {
    await upsertTransaction(
      t.db,
      douze,
      await edited(douze, {
        date: "2026-12-05" as IsoDate,
        countsFor: null,
        description: "Oubli boulangerie",
      }),
      { today },
    );
    const matching = await afterClose({ q: "boulangerie" });
    expect(matching.transactions.map((tx) => tx.id)).toEqual([douze]);
    expect(matching.summary).toMatchObject({ count: 1, amount: 1200 });

    const sameAccount = await afterClose({ accounts: [A.compteCourant] });
    expect(timesListed(sameAccount.transactions, douze)).toBe(1);

    const otherAccount = await afterClose({
      accounts: [A.carteTitresRestaurant],
    });
    expect(timesListed(otherAccount.transactions, douze)).toBe(0);
    expect(otherAccount.summary?.count).toBe(otherAccount.transactions.length);

    const nothing = await afterClose({ q: "introuvable" });
    expect(nothing.transactions).toEqual([]);
    expect(nothing.summary?.count).toBe(0);
  });
});
