import { expect, it } from "vitest";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { activityBundle } from "./activity";
import {
  type ActivityFilter,
  activityFilterMonths,
  activityMonthTotals,
  activityPocket,
} from "./activity-pocket";
import {
  activityAmountMatches,
  activityHighlights,
  searchAllTransactions,
} from "./search";
import { TestStore } from "./testing";

const today = "2026-12-10" as IsoDate;
const month = "2026-12" as MonthKey;
const store = new TestStore(exampleWorld, today);
const { state } = store;
const { transactions: rows } = activityBundle(state, {
  today,
  month,
  query: { month },
});
const pocket = (filter?: ActivityFilter) =>
  activityPocket(state, { today, month, rows, filter });

it("reconciles all four totals with the example ledger, keeping the bar stable on selection", () => {
  const overview = pocket();
  expect(overview.total).toBe(29470);
  expect(activityMonthTotals(state).get(month)).toBe(overview.total);
  expect(overview.segments.map((x) => x.amount)).toEqual([
    8000, 6430, 5000, 4500, 4250, 1290,
  ]);
  expect(overview.flows.map((x) => x.amount)).toEqual([258000, 99600, 42640]);
  expect(overview.bills.map((x) => x.amount)).toEqual([78000, 21600]);
  expect(pocket(X.lines.sorties)).toMatchObject({
    label: "Sorties",
    total: 8000,
    hint: expect.stringMatching(/20\s€ de trop/),
    segments: overview.segments,
  });
  expect(pocket("unplanned").rows).toHaveLength(3);
  expect(pocket("income").rows).toHaveLength(2);
  expect(pocket("bills").total).toBe(99600);
  expect(pocket("transfers").rows).toHaveLength(3);
});

it("uses the line’s own month end for its remaining allowance", () => {
  const d = "2027-01-03" as IsoDate;
  const { state } = new TestStore(ownMonthWorld(2), d);
  const remaining = (filter: Id) =>
    activityPocket(state, { today: d, month, rows, filter }).hint;
  expect(remaining(X.lines.courses)).toMatch(/^il restait /);
  expect(remaining(X.lines.sorties)).toMatch(/de trop$/);
});

it("combines amount, words, account, line, tag and counted month, preserving French typography", () => {
  const results = (q: string) => {
    const matches = searchAllTransactions(state, { q });
    if (!Array.isArray(matches)) throw Error(matches.message);
    return matches;
  };
  expect(results("sorties LÉA decembre")).toHaveLength(2);
  expect(results("sorties novembre")).toHaveLength(0);
  expect(results("Léa 42,00 € courant").map((t) => t.id)).toEqual([
    X.transactions.sortiesResto,
  ]);
  expect(results("salaire 2 400")).toHaveLength(1);
  expect(results("novembre billets")).toHaveLength(1);
  expect(
    activityPocket(state, { today, month, rows: results("lea"), search: true }),
  ).toMatchObject({ label: "2 opérations", total: 8000 });
  expect(
    activityHighlights("Œuf de Léa, LEA", "oeuf lea")
      .filter((p) => p.match)
      .map((p) => p.text),
  ).toEqual(["Œuf", "Léa", "LEA"]);
});

it("subtracts refunds without drawing negative segments and ignores deleted expenses and balance adjustments", () => {
  const tx = rows.find((t) => t.id === X.transactions.sortiesResto);
  if (!tx) throw Error("missing meal");
  const mixed = activityPocket(state, {
    today,
    month,
    rows: [
      tx,
      { ...tx, type: "refund", amount: 4300 },
      { ...tx, type: "adjustment" },
      { ...tx, deletedAt: tx.createdAt },
    ],
  });
  expect(mixed.rows).toHaveLength(3);
  expect(mixed.total).toBe(-100);
  expect(mixed.segments[0]).toMatchObject({ amount: -100, share: 0 });
});

it("only suggests two distinct creation devices, never alters either row", () => {
  const s = new TestStore(exampleWorld, today);
  const a = s.state.get("transaction", X.transactions.carburant);
  if (!a) throw Error("missing fuel");
  const id = "01939a00-0000-7000-8000-000000005555" as Id;
  s.put("transaction", { ...a, id });
  const list = () =>
    activityPocket(s.state, {
      today,
      month,
      rows: activityBundle(s.state, { today, month, query: { month } })
        .transactions,
    });
  for (const [key, device] of [
    [a.id, 1],
    [id, 1],
  ] as const) {
    const r = s.records.get(`transaction:${key}`);
    if (!r) throw Error("missing record");
    r.hlc = `1796900000000-0000-01939a00-0000-7000-8000-00000000000${device}`;
  }
  expect(list().duplicates).toEqual([]);
  const r = s.records.get(`transaction:${id}`);
  if (!r) throw Error("missing record");
  r.hlc = `${r.hlc.slice(0, -1)}2`;
  expect(list().duplicates).toHaveLength(1);
  expect(list().total).toBe(34470);
  s.put("transaction", { ...a, id, updatedAt: "2026-12-12T10:00:00.000Z" });
  expect(list().duplicates).toEqual([]);
});

it("removes exactly the part the pot covered, including after a partial repayment", () => {
  const s = new TestStore(exampleWorld, today);
  const nov = "2026-11" as MonthKey;
  const novRows = activityBundle(s.state, {
    today,
    month: nov,
    query: { month: nov },
  }).transactions;
  const pocket = () =>
    activityPocket(s.state, { today, month: nov, rows: novRows });
  const repayment = s.state
    .all("pendingTransfer")
    .find((p) => p.sourceTransactionId === X.transactions.billetsDeTrain);
  if (!repayment) throw Error("missing pot payment");
  const original = pocket();
  expect(original.closedAt).toBeTruthy();
  s.put("pendingTransfer", { ...repayment, amount: 4000 });
  expect(pocket().total).toBe(original.total + 14000);
  s.apply([{ kind: "pendingTransfer", id: repayment.id, data: null }]);
  expect(pocket().total).toBe(original.total + 18000);
});

it("keeps grouped amount terms intact in both search and row highlights", () => {
  for (const q of ["salaire 2 400", "2 400,00 € courant", "2 400€"]) {
    expect(activityAmountMatches(240000, q)).toBe(true);
    expect(activityAmountMatches(200, q)).toBe(false);
    expect(activityAmountMatches(40000, q)).toBe(false);
    expect(searchAllTransactions(state, { q })).toMatchObject([
      { amount: 240000 },
    ]);
  }
  expect(activityAmountMatches(-1290, "12,90 €")).toBe(true);
  expect(activityAmountMatches(1290, "12,9€")).toBe(true);
  expect(activityAmountMatches(1291, "12.9 €")).toBe(false);
});

it("never breaks a visible character or discards line breaks while marking matches", () => {
  const name = "👩🏽‍💻\nCafe\u0301 ☕️";
  const parts = activityHighlights(name, "👩 cafe ☕");
  expect(parts.map((p) => p.text).join("")).toBe(name);
  expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual([
    "👩🏽‍💻",
    "Cafe\u0301",
    "☕️",
  ]);
});

it("gives each part its line's icon, as everywhere else (FY-07)", () => {
  const { bills, segments } = pocket();
  const car = bills.find((b) => b.key === X.lines.pretAuto);
  expect(car?.icon).toBe("directions_car");
  expect(
    segments.find((s) => s.key === "unplanned")?.icon ?? "more_horiz",
  ).toBe("more_horiz");
});

it.each(["€1 234,56", "courses € 1 234,56", "€1 234.56"])(
  "keeps a prefixed amount together in %s",
  (query) => {
    expect(activityAmountMatches(123456, query)).toBe(true);
    expect(activityAmountMatches(23456, query)).toBe(false);
    expect(activityAmountMatches(100, query)).toBe(false);
  },
);

it("keeps an interior currency symbol from joining amounts", () => {
  expect(activityAmountMatches(123456, "1 € 234,56")).toBe(false);
  expect(activityAmountMatches(240000, "2 € 400")).toBe(false);
  expect(activityAmountMatches(123456, "1€234,56")).toBe(false);
});

it.each(["2 400 € 2026", "2 400,00€ 2026", "2026 €2 400", "2026 € 2 400"])(
  "retains a currency group next to another search word in %s",
  (query) => {
    expect(searchAllTransactions(state, { q: query })).toMatchObject([
      { amount: 240000 },
    ]);
    expect(activityAmountMatches(240000, query)).toBe(true);
    expect(activityAmountMatches(40000, query)).toBe(false);
  },
);

it.each(["2026 €", "€2026", "2026€", "€ 2026"])(
  "keeps explicit currency distinct from a calendar year in %s",
  (q) => {
    const year = searchAllTransactions(state, { q: "2026" });
    expect(Array.isArray(year) && year.length > 1).toBe(true);
    expect(searchAllTransactions(state, { q })).toEqual([]);
    const sample = new TestStore(exampleWorld, today);
    const income = sample.state
      .all("transaction")
      .find((row) => row.amount === 240000);
    if (!income) throw new Error("Missing income");
    sample.put("transaction", { ...income, amount: 202650 as Cents });
    expect(searchAllTransactions(sample.state, { q })).toMatchObject([
      { id: income.id, amount: 202650 },
    ]);
    expect(activityAmountMatches(202650, q)).toBe(true);
    expect(activityAmountMatches(202600, q)).toBe(true);
    expect(activityAmountMatches(202700, q)).toBe(false);
  },
);

it("says which months hold a filter's operations, so another month keeps it only there", () => {
  const months = (filter: ActivityFilter) => [
    ...activityFilterMonths(state, filter),
  ];
  const held = (filter: ActivityFilter) =>
    [...new Set(activityMonthTotals(state).keys())].filter((m) => {
      const { transactions } = activityBundle(state, {
        today,
        month: m,
        query: { month: m },
      });
      return activityPocket(state, {
        today,
        month: m,
        rows: transactions,
        filter,
      }).rows.length;
    });
  for (const filter of [
    X.lines.courses,
    X.lines.sorties,
    X.lines.loyer,
    "unplanned",
    "income",
    "bills",
    "transfers",
  ] as const) {
    expect(months(filter).sort()).toEqual(held(filter).sort());
    expect(months(filter)).toContain(month);
  }
  expect(months("01939a00-0000-7000-8000-00000000dead" as Id)).toEqual([]);
});

it("totals each year of a search once it spans two, by the month each row counts for", () => {
  const s = new TestStore(exampleWorld, today);
  const tx = s.state.get("transaction", X.transactions.sortiesResto);
  if (!tx) throw Error("missing meal");
  const add = (n: number, over: object) =>
    s.put("transaction", {
      ...tx,
      id: `01939a00-0000-7000-8000-0000000077${n}` as Id,
      ...over,
    });
  const search = (filter?: ActivityFilter) => {
    const rows = searchAllTransactions(s.state, { q: "sorties" });
    if (!Array.isArray(rows)) throw Error(rows.message);
    return activityPocket(s.state, {
      today,
      month,
      rows,
      search: true,
      filter,
    });
  };
  expect(search().years).toEqual([]);
  add(10, { date: "2027-01-08", countsFor: "2027-01", amount: 1500 });
  add(11, {
    date: "2027-01-09",
    countsFor: "2027-01",
    type: "refund",
    amount: 500,
  });
  const { years, total } = search();
  expect(years.map((y) => y.year)).toEqual([2027, 2026]);
  expect(years[0]).toEqual({ year: 2027, total: 1000 });
  expect(years.reduce((sum, y) => sum + y.total, 0)).toBe(total);
  expect(search(X.lines.sorties).years).toEqual(years);
  // A month's own list has one total already.
  expect(pocket().years).toEqual([]);
});
