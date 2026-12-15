import type { IsoDate, MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  activityHref,
  addedAfterClose,
  chipLabel,
  countedIn,
  EMPTY_QUERY,
  filterCount,
  isSearching,
  listQuery,
  noResults,
  parseActivityQuery,
  summaryText,
  withoutFilters,
} from "./query";

const L = exampleIds.lines;
const G = exampleIds.tags;
const A = exampleIds.accounts;
const P = exampleIds.pots;
const TX = exampleIds.transactions;
const ctx = {
  today: "2026-12-10" as IsoDate,
  rules: exampleWorld.rules,
};

describe("parseActivityQuery", () => {
  it("reads the month, the search, the filters and the selection", () => {
    const q = parseActivityQuery({
      month: "2026-11",
      q: "  vétérinaire ",
      line: [L.courses, L.sorties],
      unplanned: "1",
      tag: G.anniversaireLea,
      account: A.compteCourant,
      pot: P.voyage,
      type: ["expense", "beforePocket"],
      period: "lastMonth",
      tx: TX.croquettes,
    });
    expect(q).toEqual({
      month: "2026-11",
      q: "vétérinaire",
      period: "lastMonth",
      from: null,
      to: null,
      lines: [L.courses, L.sorties],
      unplanned: true,
      tags: [G.anniversaireLea],
      accounts: [A.compteCourant],
      pots: [P.voyage],
      types: ["expense", "beforePocket"],
      afterClose: false,
      tx: TX.croquettes,
    });
  });

  it("drops what it can't read", () => {
    expect(
      parseActivityQuery({
        month: "décembre",
        line: ["nope", L.courses],
        type: ["expense", "other"],
        period: "week",
        from: "2026-13-01",
        tx: "12",
        q: "   ",
      }),
    ).toEqual({ ...EMPTY_QUERY, lines: [L.courses], types: ["expense"] });
  });

  it("reads a custom period", () => {
    const q = parseActivityQuery({ from: "2026-12-01", to: "2026-12-07" });
    expect([q.period, q.from, q.to]).toEqual([
      "custom",
      "2026-12-01",
      "2026-12-07",
    ]);
  });
});

describe("activityHref", () => {
  it("writes the query back in a stable order, tags by id", () => {
    const q = parseActivityQuery({
      tag: G.anniversaireLea,
      q: "resto",
      month: "2026-11",
      line: L.sorties,
    });
    expect(activityHref(q)).toBe(
      `/activity?month=2026-11&q=resto&line=${L.sorties}&tag=${G.anniversaireLea}`,
    );
    expect(activityHref(EMPTY_QUERY)).toBe("/activity");
    expect(activityHref({ ...q, tx: TX.croquettes }, { tx: null })).toBe(
      `/activity?month=2026-11&q=resto&line=${L.sorties}&tag=${G.anniversaireLea}`,
    );
    expect(activityHref(EMPTY_QUERY, { tx: TX.croquettes })).toBe(
      `/activity?tx=${TX.croquettes}`,
    );
  });

  it("round-trips through the parser", () => {
    const q = parseActivityQuery({
      q: "12,9",
      line: [L.courses],
      unplanned: "1",
      account: [A.livretA],
      pot: [P.voyage],
      type: ["refund", "transfer"],
      from: "2026-12-01",
      to: "2026-12-07",
    });
    const search = new URLSearchParams(activityHref(q).split("?")[1]);
    const params: Record<string, string[]> = {};
    for (const [k, v] of search) params[k] = [...(params[k] ?? []), v];
    expect(parseActivityQuery(params)).toEqual(q);
  });
});

describe("search mode", () => {
  it("is the month view with no query and no filter", () => {
    expect(isSearching(EMPTY_QUERY)).toBe(false);
    expect(isSearching({ ...EMPTY_QUERY, month: "2026-11" as MonthKey })).toBe(
      false,
    );
    expect(isSearching({ ...EMPTY_QUERY, q: "x" })).toBe(true);
    expect(isSearching({ ...EMPTY_QUERY, unplanned: true })).toBe(true);
    expect(isSearching({ ...EMPTY_QUERY, period: "all" })).toBe(true);
  });

  it("counts the chips that are set; Ligne with Hors plan is one", () => {
    expect(filterCount({ ...EMPTY_QUERY, q: "x" })).toBe(0);
    expect(
      filterCount({
        ...EMPTY_QUERY,
        lines: [L.courses as never],
        unplanned: true,
        accounts: [A.livretA as never],
        pots: [P.voyage as never],
      }),
    ).toBe(2);
  });

  it("clears every filter and keeps the search and the month", () => {
    const q = parseActivityQuery({
      month: "2026-11",
      q: "resto",
      tag: G.anniversaireLea,
      period: "all",
    });
    expect(withoutFilters(q)).toEqual({
      ...EMPTY_QUERY,
      month: "2026-11",
      q: "resto",
    });
  });
});

describe("listQuery", () => {
  it("the month alone in the month view", () => {
    expect(
      listQuery({ ...EMPTY_QUERY }, { ...ctx, current: "2026-12" as MonthKey }),
    ).toEqual({
      month: "2026-12",
    });
    expect(
      listQuery(
        { ...EMPTY_QUERY, month: "2026-11" as MonthKey },
        { ...ctx, current: "2026-12" as MonthKey },
      ),
    ).toEqual({ month: "2026-11" });
  });

  it("every month while searching, the period as dates", () => {
    const current = "2026-12" as MonthKey;
    const q = parseActivityQuery({
      q: "resto",
      line: L.sorties,
      unplanned: "1",
      tag: G.anniversaireLea,
      account: A.compteCourant,
      pot: P.voyage,
      type: "expense",
    });
    expect(listQuery(q, { ...ctx, current })).toEqual({
      q: "resto",
      lineId: [L.sorties],
      unplanned: "true",
      tagId: [G.anniversaireLea],
      accountId: [A.compteCourant],
      potId: [P.voyage],
      type: ["expense"],
    });
    const period = (p: string) =>
      listQuery(parseActivityQuery({ period: p }), { ...ctx, current });
    expect(period("month")).toEqual({ from: "2026-12-05", to: "2027-01-04" });
    expect(period("lastMonth")).toEqual({
      from: "2026-11-05",
      to: "2026-12-04",
    });
    expect(period("year")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(period("all")).toEqual({});
  });
});

// Home's, the close's and the reports' _Hors plan_: the rows counted for one
// month, not the rows dated in it (an account's own month, _Compte pour_).
describe("the period a figure's link asks for: the month the rows count for", () => {
  it("reads period=counted with its month, and only with it", () => {
    const q = parseActivityQuery({
      month: "2027-01",
      period: "counted",
      unplanned: "1",
    });
    expect(q.period).toBe("counted");
    expect(activityHref(q)).toBe(
      "/activity?month=2027-01&period=counted&unplanned=1",
    );
    expect(isSearching(q)).toBe(true);
    expect(filterCount(q)).toBe(2);
    expect(
      parseActivityQuery({ period: "counted", unplanned: "1" }).period,
    ).toBe(null);
  });

  it("asks for no dates: the month is countedIn's", () => {
    const current = "2027-02" as MonthKey;
    const q = parseActivityQuery({
      month: "2027-01",
      period: "counted",
      unplanned: "1",
    });
    expect(listQuery(q, { ...ctx, current })).toEqual({ unplanned: "true" });
    expect(countedIn(q)).toBe("2027-01");
    expect(countedIn({ ...q, period: null })).toBeNull();
  });
});

describe("chipLabel", () => {
  it("names the filter and its value", () => {
    expect(chipLabel("Ligne", [])).toBe("Ligne");
    expect(chipLabel("Ligne", ["Courses"])).toBe("Ligne : Courses");
    expect(chipLabel("Ligne", ["Courses", "Hors plan"])).toBe(
      "Ligne : Courses, Hors plan",
    );
  });
});

describe("summaryText (activity.md § Data)", () => {
  it("spending only: au total", () => {
    expect(summaryText({ count: 12, amount: 48630, form: "total" })).toBe(
      "12 opérations, 486,30 € au total",
    );
    expect(summaryText({ count: 1, amount: 1290, form: "total" })).toBe(
      "1 opération, 12,90 € au total",
    );
  });

  it("income or transfers mixed in: de dépenses", () => {
    expect(summaryText({ count: 12, amount: 48630, form: "spending" })).toBe(
      "12 opérations, 486,30 € de dépenses",
    );
  });

  it("only income: plus sign; only transfers: unsigned", () => {
    expect(summaryText({ count: 2, amount: 258000, form: "income" })).toBe(
      "2 opérations, +2 580,00 € au total",
    );
    expect(summaryText({ count: 3, amount: 42640, form: "transfers" })).toBe(
      "3 opérations, 426,40 € au total",
    );
  });

  it("refunds that outweigh: plus sign", () => {
    expect(summaryText({ count: 1, amount: -1200, form: "total" })).toBe(
      "1 opération, +12,00 € au total",
    );
  });
});

describe("noResults (patterns § No results)", () => {
  it("a query: its words, then clear the search", () => {
    expect(noResults({ ...EMPTY_QUERY, q: "vétérinaire" })).toEqual({
      title: "Aucune opération pour « vétérinaire »",
      action: "Effacer la recherche",
    });
  });

  it("filters only", () => {
    expect(noResults({ ...EMPTY_QUERY, unplanned: true })).toEqual({
      title: "Aucune opération avec ces filtres",
      action: "Effacer les filtres",
    });
  });

  it("both: the query's words, and clear the filters first", () => {
    expect(
      noResults({ ...EMPTY_QUERY, q: "vétérinaire", unplanned: true }),
    ).toEqual({
      title: "Aucune opération pour « vétérinaire »",
      action: "Effacer les filtres",
    });
  });
});

// Wave 5d, decision 1: _Modifié après clôture_ opens Activity on the closed
// month's operations added or edited after its close.
describe("Ajoutée après clôture", () => {
  const nov = "2026-11" as MonthKey;
  it("reads and writes afterClose=1 with the month", () => {
    const q = parseActivityQuery({ month: "2026-11", afterClose: "1" });
    expect(q.afterClose).toBe(true);
    expect(q.month).toBe(nov);
    expect(activityHref(q)).toBe("/activity?month=2026-11&afterClose=1");
    expect(parseActivityQuery({ afterClose: "yes" }).afterClose).toBe(false);
  });

  it("is a filter: a chip, the summary row, cleared with the others", () => {
    const q = { ...EMPTY_QUERY, month: nov, afterClose: true };
    expect(isSearching(q)).toBe(true);
    expect(filterCount(q)).toBe(1);
    expect(withoutFilters(q).afterClose).toBe(false);
    expect(noResults(q).title).toBe("Aucune opération avec ces filtres");
  });

  it("keeps the rows created or edited after the close, live ones only", () => {
    const closedAt = "2026-12-05T09:00:00.000Z";
    const row = (
      id: string,
      createdAt: string,
      updatedAt: string,
      deletedAt: string | null = null,
    ) => ({ id, createdAt, updatedAt, deletedAt });
    const rows = [
      row("before", "2026-11-20T10:00:00.000Z", "2026-11-20T10:00:00.000Z"),
      row("added", "2026-12-08T20:14:00.000Z", "2026-12-08T20:14:00.000Z"),
      row("edited", "2026-11-20T10:00:00.000Z", "2026-12-06T08:00:00.000Z"),
      row(
        "deleted",
        "2026-11-20T10:00:00.000Z",
        "2026-12-07T08:00:00.000Z",
        "2026-12-07T08:00:00.000Z",
      ),
    ];
    expect(addedAfterClose(rows, closedAt).map((r) => r.id)).toEqual([
      "added",
      "edited",
    ]);
  });
});
