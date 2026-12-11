import {
  activitySummary,
  formatMoney,
  type Id,
  type IsoDate,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { bootstrapFixture, ids, tid } from "@/data/test-fixtures";
import { summaryText } from "./copy";
import {
  type ActivityFilters,
  AFTER_CLOSE_CHIP,
  afterCloseFilters,
  chipLabels,
  filterTransactions,
  highlightRanges,
  isSearching,
  NO_FILTERS,
  reachesBeyondCache,
  searchContext,
  setFilterCount,
  UNPLANNED,
} from "./filters";

const b = bootstrapFixture();
const T = ids.transactions;
const L = ids.lines;
const A = ids.accounts;
const P = ids.pots;
const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;

function like(id: string, changes: Partial<Transaction>): Transaction {
  const base = b.transactions.find((t) => t.id === T.croquettes);
  return { ...base, id: tid(id), ...changes } as Transaction;
}

const vet = like("1", {
  description: "Vétérinaire",
  amount: 6500,
  date: d("2026-10-12"),
  countsFor: m("2026-10"),
});
const deleted = like("2", {
  description: "Vétérinaire",
  deletedAt: "2026-12-10T09:00:00.000Z",
});
const before = like("3", {
  beforePocket: true,
  lineId: L.courses,
  description: null,
  amount: 3000,
});
const txs = [...b.transactions, vet, deleted, before];
const ctx = searchContext(b);

const search = (f: Partial<ActivityFilters>) =>
  filterTransactions(txs, { ...NO_FILTERS, ...f }, ctx);
const idsOf = (f: Partial<ActivityFilters>) =>
  new Set(search(f).results.map((t) => t.id));

describe("the query", () => {
  it("ignores case and accents: veterinaire finds Vétérinaire, live rows only", () => {
    expect(idsOf({ query: "veterinaire" })).toEqual(new Set([vet.id]));
    expect(idsOf({ query: "VÉTÉ" })).toEqual(new Set([vet.id]));
  });

  it("reads 12 as every amount from 12,00 € to 12,99 €", () => {
    const found = search({ query: "12" });
    expect(new Set(found.results.map((t) => t.id))).toEqual(
      new Set([T.croquettes, T.horsPlanApresCloture]),
    );
    expect(found.amountMatches.has(T.croquettes)).toBe(true);
  });

  it("reads 12,90, 12.90 and 12,9 as exactly 12,90 €", () => {
    for (const query of ["12,90", "12.90", "12,9"]) {
      expect(idsOf({ query })).toEqual(new Set([T.croquettes]));
    }
  });

  it("matches line and group names", () => {
    expect(idsOf({ query: "sorties" })).toEqual(
      new Set([T.sortiesResto, T.sortiesCine]),
    );
    expect(idsOf({ query: "logement" })).toEqual(new Set([T.loyer]));
  });

  it("matches tag, account and pot names", () => {
    expect(idsOf({ query: "anniversaire" })).toEqual(new Set([T.sortiesResto]));
    expect(idsOf({ query: "titres" })).toEqual(
      new Set([T.coursesDimanche, T.coursesMardi, T.titresRestaurant]),
    );
    expect(idsOf({ query: "voyage" })).toEqual(
      new Set([T.virementVoyage, T.virementResteNovembre, T.billetsDeTrain]),
    );
  });

  it("finds a named expense by its name, as the description (owner round, item 4)", () => {
    const named = like("4", {
      lineId: null,
      description: null,
      tags: [],
      name: "Crêperie du port",
      emoji: "🥖",
    });
    const find = (query: string) =>
      filterTransactions([named], { ...NO_FILTERS, query }, ctx).results.map(
        (t) => t.id,
      );
    expect(find("crep")).toEqual([named.id]);
    expect(find("CRÊPERIE")).toEqual([named.id]);
    // A decomposed accent folds as for descriptions.
    expect(find("crêperie port")).toEqual([named.id]);
    // The emoji is the owner's mark, not words to search.
    expect(find("pain")).toEqual([]);
    // A cached row from before the round has no name: nothing breaks.
    const old = { ...named } as Partial<Transaction>;
    delete old.name;
    delete old.emoji;
    expect(
      filterTransactions(
        [old as Transaction],
        { ...NO_FILTERS, query: "crep" },
        ctx,
      ).results,
    ).toEqual([]);
  });

  it("needs every word somewhere", () => {
    expect(idsOf({ query: "ciné lea" })).toEqual(new Set([T.sortiesCine]));
    expect(idsOf({ query: "ciné carburant" })).toEqual(new Set());
  });
});

describe("the filters", () => {
  it("Ligne: these lines, or Hors plan (expenses and refunds without a line)", () => {
    expect(idsOf({ lines: [L.courses] })).toEqual(
      new Set([T.coursesDimanche, T.coursesMardi, before.id]),
    );
    expect(idsOf({ lines: [UNPLANNED] })).toEqual(
      new Set([
        T.billetsDeTrain,
        T.horsPlanApresCloture,
        T.cordonnerie,
        T.quincaillerie,
        T.pharmacie,
      ]),
    );
  });

  it("Étiquette by id, Compte by account or pot, either side of a transfer", () => {
    expect(idsOf({ tags: [ids.tags.anniversaireLea] })).toEqual(
      new Set([T.sortiesResto]),
    );
    expect(idsOf({ accounts: [A.carteTitresRestaurant] })).toEqual(
      new Set([T.coursesDimanche, T.coursesMardi, T.titresRestaurant]),
    );
    expect(idsOf({ pots: [P.voyage] })).toEqual(
      new Set([T.virementVoyage, T.virementResteNovembre, T.billetsDeTrain]),
    );
  });

  it("Type, with Avant Pocket its own type", () => {
    expect(idsOf({ types: ["transfer"] })).toEqual(
      new Set([
        T.virementVoyage,
        T.virementEpargneGenerale,
        T.virementResteNovembre,
      ]),
    );
    expect(idsOf({ types: ["beforePocket"] })).toEqual(new Set([before.id]));
  });

  it("AND across chips, OR within one", () => {
    expect(
      idsOf({ lines: [L.courses, L.sorties], accounts: [A.compteCourant] }),
    ).toEqual(new Set([T.sortiesResto, T.sortiesCine, before.id]));
  });

  it("Période: this month, last month, this year, all", () => {
    expect(idsOf({ query: "veterinaire", period: "thisMonth" })).toEqual(
      new Set(),
    );
    expect(idsOf({ query: "veterinaire", period: "thisYear" })).toEqual(
      new Set([vet.id]),
    );
    expect(idsOf({ query: "veterinaire", period: "all" })).toEqual(
      new Set([vet.id]),
    );
    expect(idsOf({ query: "12", period: "lastMonth" })).toEqual(
      new Set([T.horsPlanApresCloture]),
    );
  });

  it("knows when Activity is searching, and how many chips are set", () => {
    expect(isSearching(NO_FILTERS)).toBe(false);
    expect(isSearching({ ...NO_FILTERS, query: "  " })).toBe(false);
    expect(isSearching({ ...NO_FILTERS, query: "12" })).toBe(true);
    expect(isSearching({ ...NO_FILTERS, types: ["income"] })).toBe(true);
    expect(
      setFilterCount({ ...NO_FILTERS, lines: [L.courses], tags: [] as Id[] }),
    ).toBe(1);
    expect(
      setFilterCount({ ...NO_FILTERS, period: "all", types: ["income"] }),
    ).toBe(2);
  });
});

describe("_Ajoutée après clôture_ (wave 5d, decision 1)", () => {
  const nov = b.closes.find((c) => c.month === "2026-11");
  if (!nov) throw new Error("no novembre close");
  // Edited after the close: an older row whose updatedAt is later.
  const edited = like("4", {
    description: "Corrigée",
    date: d("2026-11-20"),
    countsFor: null,
    createdAt: "2026-11-20T10:00:00.000Z",
    updatedAt: "2026-12-09T10:00:00.000Z",
  });
  // After the close too, but counted for décembre: not novembre's.
  const later = like("5", {
    description: "Décembre",
    date: d("2026-12-09"),
    countsFor: null,
    createdAt: "2026-12-09T10:00:00.000Z",
    updatedAt: "2026-12-09T10:00:00.000Z",
  });
  const all = [...txs, edited, later];

  it("filters to the closed month's operations created or edited after its close", () => {
    const f = afterCloseFilters(nov);
    expect(f).toEqual({
      ...NO_FILTERS,
      afterClose: { month: m("2026-11"), since: nov.closedAt },
    });
    const found = filterTransactions(all, f, ctx).results.map((t) => t.id);
    expect(new Set(found)).toEqual(
      new Set([T.horsPlanApresCloture, edited.id]),
    );
  });

  it("an operation moved out of the closed month after its close still changed it: listed while the phone knows where it was", () => {
    // Edited to décembre after the close, the edit still queued: the cache
    // says it counted for novembre (LocalData.countedBefore).
    const moved = like("6", {
      description: "Déplacée",
      date: d("2026-12-09"),
      countsFor: m("2026-12"),
      createdAt: "2026-11-20T10:00:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
    });
    const withMove = searchContext({
      ...b,
      countedBefore: { [moved.id]: m("2026-11") },
    });
    const f = afterCloseFilters(nov);
    const found = filterTransactions([...all, moved], f, withMove).results.map(
      (t) => t.id,
    );
    expect(found).toContain(moved.id);
    // Without that knowledge (sent, or moved before the close) it isn't.
    expect(
      filterTransactions([...all, moved], f, ctx).results.map((t) => t.id),
    ).not.toContain(moved.id);
    expect(
      filterTransactions(
        [{ ...moved, updatedAt: "2026-12-01T10:00:00.000Z" }],
        f,
        withMove,
      ).results,
    ).toEqual([]);
  });

  it("is a set chip like the others: it searches, counts, and clears", () => {
    const f = afterCloseFilters(nov);
    expect(isSearching(f)).toBe(true);
    expect(setFilterCount(f)).toBe(1);
    expect(setFilterCount({ ...f, types: ["expense"] })).toBe(2);
    expect(AFTER_CLOSE_CHIP).toBe("Ajoutée après clôture");
  });
});

describe("chip labels", () => {
  it("names an unset chip, and a set one with its value", () => {
    const labels = chipLabels(
      { ...NO_FILTERS, lines: [L.courses, UNPLANNED], types: ["income"] },
      ctx,
    );
    expect(labels).toEqual({
      period: "Période",
      lines: "Ligne : Courses, Hors plan",
      tags: "Étiquette",
      accounts: "Compte",
      types: "Type : Revenu",
    });
    expect(
      chipLabels({ ...NO_FILTERS, period: "lastMonth", pots: [P.voyage] }, ctx),
    ).toMatchObject({
      period: "Période : Mois dernier",
      accounts: "Compte : Voyage",
    });
  });
});

describe("the summary row", () => {
  /** Real amounts always show their cents (03-typography § Money). */
  const ALWAYS = { centsMode: "always" } as const;

  it("says the count and the spending total, or de dépenses when others are mixed in", () => {
    const tag = search({ tags: [ids.tags.anniversaireLea] }).results;
    expect(summaryText(activitySummary(tag)).replace(/[  ]/g, " ")).toBe(
      "1 opération, 42,00 € au total",
    );
    expect(summaryText(activitySummary(tag))).toBe(
      `1 opération, ${formatMoney(4200, ALWAYS)} au total`,
    );
    const mixed = search({ accounts: [A.carteTitresRestaurant] }).results;
    expect(summaryText(activitySummary(mixed))).toBe(
      `3 opérations, ${formatMoney(6430, ALWAYS)} de dépenses`,
    );
    const income = search({ types: ["income"] }).results;
    expect(summaryText(activitySummary(income))).toBe(
      `2 opérations, ${formatMoney(258000, { sign: "ledger", ...ALWAYS })} au total`,
    );
  });
});

describe("highlightRanges", () => {
  it("marks each word's match on the original text, accents and case ignored", () => {
    expect(highlightRanges("Vétérinaire du chat", "veterinaire")).toEqual([
      [0, 11],
    ]);
    expect(highlightRanges("Ciné avec Léa", "léa ciné")).toEqual([
      [0, 4],
      [10, 13],
    ]);
    expect(highlightRanges("Bœuf bourguignon", "boeuf")).toEqual([[0, 4]]);
    expect(highlightRanges("Courses", "")).toEqual([]);
    expect(highlightRanges("Courses", "12")).toEqual([]);
  });

  // An emoji is two UTF-16 units: a highlight never cuts one in two.
  it("never starts or ends inside an emoji", () => {
    const insidePair = (text: string, [start, end]: [number, number]) =>
      [start, end].some((i) => {
        const code = text.charCodeAt(i);
        return i > 0 && i < text.length && code >= 0xdc00 && code <= 0xdfff;
      });
    const cases: [string, string, [number, number][]][] = [
      ["Café ☕ du coin", "coin", [[10, 14]]],
      ["💊 Pharmacie", "pharm", [[3, 8]]],
      ["Pain 🥖 et 🥐 croissant", "croissant", [[14, 23]]],
      [
        "Resto 🍕🍺 entre amis",
        "🍺 entre",
        [
          [8, 10],
          [11, 16],
        ],
      ],
      ["Vélo 🚲", "🚲", [[5, 7]]],
    ];
    for (const [text, query, ranges] of cases) {
      const found = highlightRanges(text, query);
      expect(found).toEqual(ranges);
      for (const r of found) expect(insidePair(text, r)).toBe(false);
    }
  });
});

describe("reachesBeyondCache", () => {
  const months = b.months; // 2025-12 … 2026-12
  it("is true only when the period starts before the oldest cached month and after the first", () => {
    const all = { ...NO_FILTERS, query: "x" };
    expect(reachesBeyondCache(all, months, m("2026-07"), ctx)).toBe(false);
    expect(reachesBeyondCache(all, months, m("2024-03"), ctx)).toBe(true);
    expect(
      reachesBeyondCache(
        { ...all, period: "thisYear" },
        months,
        m("2024-03"),
        ctx,
      ),
    ).toBe(false);
    expect(
      reachesBeyondCache(
        { ...all, period: "lastMonth" },
        months,
        m("2024-03"),
        ctx,
      ),
    ).toBe(false);
  });
});
