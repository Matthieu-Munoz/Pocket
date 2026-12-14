// Activity's data from the browser's store (plan, Task WT1): the list, the
// search with its summary row, _Ajoutée après clôture_ (ported from
// load-activity.test.ts), and the line header. Today is pinned to
// 10 December 2026; novembre (5 nov. → 4 déc.) closed on 7 December.
import {
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  type MonthKey,
  runCommand,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import {
  exampleIds,
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  fixtureRecord,
  recordsFromWorld,
  stateFromRecords,
} from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { activityOnStore, lineHeaderOnStore } from "./activity-local";
import { type ActivityQuery, EMPTY_QUERY } from "./query";

const today = "2026-12-10" as IsoDate;
const NOV = "2026-11" as MonthKey;
const A = exampleIds.accounts;
const douze = exampleIds.transactions.horsPlanApresCloture;
/** Téléphone, 15,99 € on 12 novembre, logged before the close (when the world has it). */
const telephone = exampleNovembreTransactions.find(
  (tx) => tx.lineId === exampleIds.lines.telephone,
)?.id;

const base = recordsFromWorld(exampleWorld);

/** The world after `edits` (each an upsert of an existing row), as the store applies them. */
function worldAfter(...edits: [Id, Partial<TransactionUpsert>][]): LocalState {
  let records: LocalRecord[] = base;
  let n = 0;
  for (const [id, patch] of edits) {
    const state = stateFromRecords(records);
    const tx = state.get("transaction", id) as Transaction;
    const outcome = runCommand(
      state,
      {
        type: "transaction.upsert",
        id,
        body: {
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
          tags: tx.tags.map(
            (tagId) => state.get("tag", tagId as Id)?.name ?? tagId,
          ),
          ...patch,
        },
      },
      {
        today,
        now: `2026-12-10T1${n++}:00:00.000Z`,
        deviceId: "01939a00-0000-7000-8000-00000000d002" as Id,
        newId: () => "0193a5b2-7c00-7000-8000-0000000000aa" as Id,
      },
    );
    if ("error" in outcome) throw new Error(outcome.message);
    records = [
      ...records,
      ...outcome.writes.flatMap((w) =>
        w.data ? [fixtureRecord(w.kind, w.data as never)] : [],
      ),
    ];
  }
  return stateFromRecords(records);
}

const listed = (rows: Transaction[], id: Id) =>
  rows.filter((tx) => tx.id === id).length;
const afterClose = (state: LocalState, patch: Partial<ActivityQuery> = {}) =>
  activityOnStore(
    state,
    { ...EMPTY_QUERY, month: NOV, afterClose: true, ...patch },
    today,
  );

describe("activityOnStore", () => {
  it("lists the month's live operations, newest first, with no summary", () => {
    const data = activityOnStore(worldAfter(), EMPTY_QUERY, today);
    expect(data.month).toBe("2026-12");
    expect(data.searching).toBe(false);
    expect(data.summary).toBeNull();
    expect(data.request).toEqual({ month: "2026-12" });
    expect(data.transactions.length).toBeGreaterThan(0);
    expect(data.transactions.every((tx) => tx.deletedAt === null)).toBe(true);
    expect(data.closedMonths).toContain(NOV);
  });

  it("a search: its first page and the summary over every result", () => {
    const data = activityOnStore(
      worldAfter(),
      { ...EMPTY_QUERY, accounts: [A.compteCourant] },
      today,
    );
    expect(data.searching).toBe(true);
    expect(
      data.transactions.every(
        (tx) =>
          tx.accountId === A.compteCourant ||
          tx.toAccountId === A.compteCourant,
      ),
    ).toBe(true);
    expect(data.summary?.count).toBeGreaterThanOrEqual(
      data.transactions.length,
    );
  });

  it("the transaction asked for, not a deleted one", () => {
    const data = activityOnStore(
      worldAfter(),
      { ...EMPTY_QUERY, tx: douze },
      today,
    );
    expect(data.selected?.id).toBe(douze);
  });
});

describe("activityOnStore: Ajoutée après clôture", () => {
  it("before any move: the 12 € added after the close, not Téléphone", () => {
    const data = afterClose(worldAfter());
    expect(listed(data.transactions, douze)).toBe(1);
    if (telephone) expect(listed(data.transactions, telephone)).toBe(0);
    expect(data.summary?.count).toBe(data.transactions.length);
  });

  it("moved out of novembre (re-dated into décembre): still listed once, counted", () => {
    const before = afterClose(worldAfter());
    const data = afterClose(
      worldAfter([douze, { date: "2026-12-05" as IsoDate, countsFor: null }]),
    );
    expect(listed(data.transactions, douze)).toBe(1);
    expect(data.transactions.find((tx) => tx.id === douze)?.date).toBe(
      "2026-12-05",
    );
    expect(data.transactions[0]?.id).toBe(douze);
    expect(data.summary).toEqual(before.summary);
  });

  it("ANDed with the other filters", () => {
    const state = worldAfter([
      douze,
      {
        date: "2026-12-05" as IsoDate,
        countsFor: null,
        description: "Oubli boulangerie",
      },
    ]);
    const matching = afterClose(state, { q: "boulangerie" });
    expect(matching.transactions.map((tx) => tx.id)).toEqual([douze]);
    expect(matching.summary).toMatchObject({ count: 1, amount: 1200 });
    const other = afterClose(state, { accounts: [A.carteTitresRestaurant] });
    expect(listed(other.transactions, douze)).toBe(0);
    expect(afterClose(state, { q: "introuvable" }).summary?.count).toBe(0);
  });
});

describe("lineHeaderOnStore", () => {
  it("a spending line's progress, schedule, plan and the lines to move from", () => {
    const header = lineHeaderOnStore(
      worldAfter(),
      exampleIds.lines.courses,
      null,
      today,
    );
    expect(header?.month).toBe("2026-12");
    expect(header?.line.id).toBe(exampleIds.lines.courses);
    expect(header?.planned).toBe(true);
    expect(header?.schedule).not.toBe("");
    expect(header?.lines.length).toBeGreaterThan(0);
  });

  it("null for a line with no progress (not spending)", () => {
    expect(
      lineHeaderOnStore(worldAfter(), exampleIds.lines.loyer, null, today),
    ).toBeNull();
  });
});
