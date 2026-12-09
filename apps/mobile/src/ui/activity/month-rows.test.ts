// Which rows Activity lists for the month shown (activity.md § States;
// plan Decisions: bootstrap carries next month too). A future month lists
// the cached transactions that count for it, a cached month its own, an
// older month what was fetched for it.
import type { Id, MonthKey, Transaction } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { bootstrapFixture, date, ids, tid } from "@/data/test-fixtures";
import { groupByDay } from "./days";
import { activityNote, monthRows, revivedHidden } from "./month-rows";

const b = bootstrapFixture();
const m = (s: string) => s as MonthKey;
const T = ids.transactions;
const croquettes = b.transactions.find((t) => t.id === T.croquettes);
if (!croquettes) throw new Error("fixture");

/** A salary paid on 8 December that counts for January (next month). */
const salaryForJanuary: Transaction = {
  ...croquettes,
  id: tid("jan-salary"),
  type: "income",
  amount: 258000,
  date: date("2026-12-08"),
  countsFor: m("2027-01"),
  lineId: ids.lines.salaire,
  description: null,
};

const base = {
  rules: b.rules,
  current: m("2026-12"),
  cachedMonths: b.months,
  older: { status: "idle" } as const,
  hidden: new Set<Id>(),
};

describe("monthRows", () => {
  it("next month lists the cached transaction counting for it, grouped by day", () => {
    const rows = monthRows({
      ...base,
      month: m("2027-01"),
      transactions: [...b.transactions, salaryForJanuary],
    });
    expect(rows?.map((t) => t.id)).toEqual([salaryForJanuary.id]);
    const days = groupByDay(rows ?? [], date("2026-12-10"));
    expect(days.map((d) => d.label)).toEqual(["Mardi 8 décembre"]);
  });

  it("next month with nothing counting for it is empty (the future empty state)", () => {
    expect(
      monthRows({
        ...base,
        month: m("2027-01"),
        transactions: b.transactions,
      }),
    ).toEqual([]);
  });

  it("a cached month lists its own live rows", () => {
    const rows = monthRows({
      ...base,
      month: m("2026-12"),
      transactions: b.transactions,
    });
    expect(rows?.map((t) => t.id)).toContain(T.croquettes);
  });

  it("an older month waits for its fetch, then lists it without the hidden rows", () => {
    const older = { ...croquettes, id: tid("old"), date: date("2025-06-10") };
    const gone = { ...older, id: tid("gone") };
    const month = m("2025-06");
    expect(
      monthRows({
        ...base,
        month,
        transactions: b.transactions,
        older: { status: "loading" },
      }),
    ).toBeNull();
    const rows = monthRows({
      ...base,
      month,
      transactions: b.transactions,
      older: { status: "ready", transactions: [older, gone] },
      hidden: new Set([gone.id]),
    });
    expect(rows?.map((t) => t.id)).toEqual([older.id]);
  });
});

describe("revivedHidden: a fetched row deleted here, fetched again alive", () => {
  const a = { ...croquettes, id: tid("a") } as Transaction;
  const c = { ...croquettes, id: tid("c") } as Transaction;
  it("comes back once no delete of it is pending (discarded, or never sent)", () => {
    expect(
      revivedHidden(new Set([a.id, c.id, tid("gone")]), [a, c], {
        [c.id]: "queued",
      }),
    ).toEqual([a.id]);
  });
  it("stays hidden while its delete is queued or failed", () => {
    expect(revivedHidden(new Set([a.id]), [a], { [a.id]: "failed" })).toEqual(
      [],
    );
  });
});

describe("activityNote: _Mois à venir : seulement le plan._ only for an empty future month", () => {
  const note = "Mois à venir : seulement le plan.";
  it("a future month with rows has no note", () => {
    expect(activityNote(note, true, 1)).toBe(null);
  });
  it("a future month without rows keeps it", () => {
    expect(activityNote(note, true, 0)).toBe(note);
  });
  it("any other month keeps its note", () => {
    expect(activityNote("Clôturé", false, 3)).toBe("Clôturé");
    expect(activityNote(null, true, 0)).toBe(null);
  });
});
