// Activity's data from the browser's store (plan, Task WT1): the list, the
// search with its summary row, _Ajoutée après clôture_ (ported from
// load-activity.test.ts), and the line header. Today is pinned to
// 10 December 2026; novembre (5 nov. → 4 déc.) closed on 7 December.
import {
  budgetMonthRange,
  closePreviewOf,
  groupsReportOf,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  type MonthKey,
  monthSummaryOf,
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
  ownMonthExpense,
  ownMonthWorld,
} from "@pocket/shared/fixtures/own-month";
import {
  fixtureRecord,
  recordsFromWorld,
  stateFromRecords,
} from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { activityOnStore, lineHeaderOnStore, listPage } from "./activity-local";
import { unplannedActivityHref } from "./links";
import { type ActivityQuery, EMPTY_QUERY, parseActivityQuery } from "./query";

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

// Home's _Hors plan_ row and the list its link opens (owner round 3, the
// findings of lane months-ui): the same rows, the same total, to the cent.
describe("activityOnStore: the Hors plan link of a month", () => {
  const JAN = "2027-01" as MonthKey;
  const DEC = "2026-12" as MonthKey;
  const on = "2027-01-10" as IsoDate;
  const at = (n: number) =>
    `0193a5b2-7c00-7000-8000-f00000000${100 + n}` as Transaction["id"];
  const expense = (
    n: number,
    fields: Parameters<typeof ownMonthExpense>[0],
  ): Transaction =>
    ownMonthExpense({ id: at(n), lineId: null, ...fields }) as Transaction;

  /** The list Home's link opens, and Home's figure. */
  const both = (state: LocalState, month: MonthKey, today = on) => {
    const params = new URLSearchParams(
      unplannedActivityHref(month).split("?")[1],
    );
    const list = activityOnStore(
      state,
      parseActivityQuery(Object.fromEntries(params)),
      today,
    );
    return { list, home: monthSummaryOf(state, month, today)?.unplanned };
  };
  const stateOf = (rows: Transaction[], startDay: number | null = 2) => {
    const world = ownMonthWorld(startDay);
    return stateFromRecords(
      recordsFromWorld({
        ...world,
        transactions: [...world.transactions, ...rows],
      }),
    );
  };

  it("a 12 € expense the voucher card counts in janvier, dated the 3rd", () => {
    const { list, home } = both(
      stateOf([
        expense(1, { date: "2027-01-03" as IsoDate, amount: 1200 }),
        // The current account's 3 January is still décembre.
        expense(2, {
          date: "2027-01-03" as IsoDate,
          amount: 700,
          accountId: A.compteCourant,
        }),
      ]),
      JAN,
    );
    expect(home).toEqual({ amount: 1200, count: 1 });
    expect(list.transactions.map((t) => t.id)).toEqual([at(1)]);
    expect(list.summary).toEqual({ count: 1, amount: 1200, form: "total" });
  });

  it("a month chosen by hand (Compte pour) and a refund", () => {
    const state = stateOf([
      expense(1, { date: "2027-01-03" as IsoDate, amount: 1234 }),
      expense(2, {
        date: "2026-12-20" as IsoDate,
        amount: 5001,
        accountId: A.compteCourant,
        countsFor: JAN,
      }),
      expense(3, {
        date: "2027-01-08" as IsoDate,
        amount: 999,
        accountId: A.compteCourant,
        countsFor: DEC,
      }),
      {
        ...expense(4, {
          date: "2027-01-07" as IsoDate,
          amount: 310,
          accountId: A.compteCourant,
        }),
        type: "refund",
      },
    ]);
    const jan = both(state, JAN);
    expect(jan.home?.amount).toBe(1234 + 5001 - 310);
    expect(jan.list.summary?.amount).toBe(jan.home?.amount);
    expect(new Set(jan.list.transactions.map((t) => t.id))).toEqual(
      new Set([at(1), at(2), at(4)]),
    );
    const dec = both(state, DEC);
    expect(dec.list.summary?.amount).toBe(dec.home?.amount);
    expect(listed(dec.list.transactions, at(3))).toBe(1);

    // The close's table and Rapports, on the same link, say the same.
    const close = closePreviewOf(state, DEC, on);
    const report = groupsReportOf(state, { month: DEC }, on);
    if ("error" in close || !report || "error" in report) {
      throw new Error("refused");
    }
    expect(close.unplanned).toBe(dec.home?.amount);
    expect(report.unplanned).toBe(dec.home?.amount);
  });

  it("its next pages hold the same month", () => {
    const rows = Array.from({ length: 150 }, (_, i) =>
      expense(i, {
        date: (i % 2 ? "2027-01-03" : "2026-12-28") as IsoDate,
        amount: 100 + i,
      }),
    );
    const state = stateOf(rows);
    const { list, home } = both(state, JAN);
    expect(list.summary?.amount).toBe(home?.amount);
    const all = [...list.transactions];
    for (let cursor = list.nextCursor; cursor; ) {
      const page = listPage(state, { ...list.request, cursor }, list.counted);
      all.push(...page.transactions);
      cursor = page.nextCursor;
    }
    expect(all.length).toBe(75);
    expect(all.reduce((s, t) => s + t.amount, 0)).toBe(home?.amount);
  });

  it("no account setting, no month chosen by hand: the rows its dates held", () => {
    const state = stateFromRecords(base);
    for (const month of [NOV, DEC]) {
      const { list } = both(state, month, today);
      const range = budgetMonthRange(month, list.rules);
      const dated = activityOnStore(
        state,
        {
          ...EMPTY_QUERY,
          month,
          unplanned: true,
          period: "custom",
          from: range.start,
          to: range.end,
        },
        today,
      );
      expect(dated.transactions.length).toBeGreaterThan(0);
      expect(list.transactions).toEqual(dated.transactions);
      expect(list.summary).toEqual(dated.summary);
    }
    const { list, home } = both(state, DEC, today);
    expect(list.summary?.amount).toBe(home?.amount);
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

describe("Activity pocket integration", () => {
  it("uses the chosen budget month for the bar even while one receipt is open", () => {
    const state = worldAfter();
    const id = exampleIds.transactions.sortiesResto;
    const focus = exampleIds.lines.sorties;
    const data = activityOnStore(
      state,
      { ...EMPTY_QUERY, focus, tx: id },
      today,
    );
    expect(data.selected?.id).toBe(id);
    expect(data.pocket.rows.map((row) => row.lineId)).toEqual([focus, focus]);
    expect(data.pocket).toMatchObject({
      label: "Sorties",
      total: 8000,
      hint: "20 € de trop",
    });
    expect(data.pocket.segments.length).toBeGreaterThan(1);
    expect(data.spending().get(data.month)).toBe(
      activityOnStore(state, EMPTY_QUERY, today).pocket.total,
    );
  });

  it("keeps all-month words when a result is narrowed by line and closed", () => {
    const state = worldAfter();
    const query = parseActivityQuery({
      month: NOV,
      q: "léa décembre",
      focus: exampleIds.lines.sorties,
    });
    const data = activityOnStore(state, query, today);
    expect(data.month).toBe(NOV);
    expect(data.pocket.total).toBe(8000);
    expect(data.pocket.rows).toHaveLength(2);
    expect(data.pocket.rows).toEqual(
      activityOnStore(state, { ...query, focus: undefined }, today).pocket.rows,
    );
  });
});
