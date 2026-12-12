// Ported from the service's transactions-list.test.ts: the month's list and
// the search over the local state, accents and case folded as
// `listTransactions` folds them (searchKey's map), the same order and paging.
import { beforeAll, describe, expect, it } from "vitest";
import type { TransactionsListQuery } from "../api/transactions";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import type { Cents } from "../format/money";
import type { DataOf } from "../local/records";
import { searchTransactions } from "./search";
import { TestStore, txRow } from "./testing";

const A = X.accounts;
const L = X.lines;
const P = X.pots;
const T = X.transactions;
const today = "2026-12-10" as IsoDate;
const s = new TestStore(W, today);

let n = 0;
const put = (
  fields: Omit<Partial<DataOf<"transaction">>, "amount" | "date"> & {
    amount: number;
    date: string;
  },
): Id => {
  const id =
    `0193a5b2-7c00-7000-8000-0000000f${(n++).toString(16).padStart(4, "0")}` as Id;
  const at = `2026-12-10T12:00:${String(n).padStart(2, "0")}.000Z`;
  s.put(
    "transaction",
    txRow({
      accountId: A.compteCourant,
      createdAt: at,
      updatedAt: at,
      ...fields,
      id,
      amount: fields.amount as Cents,
      date: fields.date as IsoDate,
    }),
  );
  return id;
};

const extra = {
  veto: put({
    amount: 6500,
    date: "2026-10-14",
    lineId: L.animaux,
    description: "Vétérinaire",
  }),
  salaireJanvier: put({
    type: "income",
    amount: 240_000,
    date: "2026-12-04",
    lineId: L.salaire,
    countsFor: "2026-12" as never,
  }),
  adjustment: put({ type: "adjustment", amount: -1250, date: "2026-12-09" }),
  refund: put({
    type: "refund",
    amount: 990,
    date: "2026-12-09",
    description: "Retour colis",
  }),
};
// A soft-deleted one.
const doublon = put({
  amount: 1250,
  date: "2026-12-09",
  description: "Doublon",
});
s.apply([{ kind: "transaction", id: doublon, data: null }]);

const list = (query: TransactionsListQuery) => {
  const page = searchTransactions(s.state, query);
  if ("error" in page) throw new Error(page.message);
  return page;
};
const ids = (query: TransactionsListQuery) =>
  list(query).transactions.map((t) => t.id);

describe("search", () => {
  it("ignores case and accents in the description", () => {
    expect(ids({ q: "veterinaire" })).toEqual([extra.veto]);
    expect(ids({ q: "VÉTÉ" })).toEqual([extra.veto]);
    expect(ids({ q: "croquettes" })).toEqual([T.croquettes]);
  });

  it("matches line, group, tag, account and pot names", () => {
    expect(new Set(ids({ q: "sorties" }))).toEqual(
      new Set([T.sortiesResto, T.sortiesCine]),
    );
    expect(ids({ q: "anniversaire lea" })).toEqual([T.sortiesResto]);
    expect(ids({ q: "transport" })).toEqual([T.carburant]);
    expect(new Set(ids({ q: "carte titres" }))).toEqual(
      new Set([T.coursesDimanche, T.coursesMardi, T.titresRestaurant]),
    );
    expect(new Set(ids({ q: "voyage" }))).toEqual(
      new Set([T.virementVoyage, T.virementResteNovembre, T.billetsDeTrain]),
    );
  });

  it("matches amounts the way people type them", () => {
    expect(ids({ q: "12,90" })).toEqual([T.croquettes]);
    expect(ids({ q: "12.90" })).toEqual([T.croquettes]);
    expect(ids({ q: "12" })).toEqual([
      T.croquettes,
      extra.adjustment,
      T.horsPlanApresCloture,
    ]);
    expect(ids({ q: "12,5" })).toEqual([extra.adjustment]);
  });

  it("from and to bound the dates", () => {
    expect(ids({ q: "12", from: "2026-12-05" })).toEqual([
      T.croquettes,
      extra.adjustment,
    ]);
    expect(ids({ q: "12", to: "2026-12-09" })).toEqual([
      extra.adjustment,
      T.horsPlanApresCloture,
    ]);
  });

  it("a filter alone searches every month, even with a month given", () => {
    expect(ids({ month: "2026-12", lineId: L.animaux })).toEqual([
      T.croquettes,
      extra.veto,
    ]);
  });

  it("unplanned: expenses and refunds without a line", () => {
    expect(new Set(ids({ unplanned: "true" }))).toEqual(
      new Set([
        T.billetsDeTrain,
        T.horsPlanApresCloture,
        T.cordonnerie,
        T.quincaillerie,
        T.pharmacie,
        extra.refund,
      ]),
    );
  });

  it("tag, account (either side of a transfer), min and max", () => {
    expect(ids({ tagId: X.tags.anniversaireLea })).toEqual([T.sortiesResto]);
    expect(new Set(ids({ accountId: A.livretA }))).toEqual(
      new Set([
        T.virementVoyage,
        T.virementEpargneGenerale,
        T.virementResteNovembre,
      ]),
    );
    expect(ids({ min: "200000" })).toEqual([T.salaire, extra.salaireJanvier]);
    expect(ids({ min: "1200", max: "1290" })).toEqual([
      T.croquettes,
      extra.adjustment,
      T.horsPlanApresCloture,
    ]);
  });

  it("soft-deleted rows only with deleted=true", () => {
    expect(ids({ q: "doublon" })).toEqual([]);
    expect(ids({ q: "doublon", deleted: "true" })).toEqual([doublon]);
  });
});

describe("paging", () => {
  it("cursor and limit page without gaps or repeats", () => {
    const whole = ids({ month: "2026-12" });
    expect(whole.length).toBeGreaterThan(5);
    for (const limit of [1, 2, 5]) {
      const seen: string[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < 60; i++) {
        const page = list({ month: "2026-12", limit: String(limit), cursor });
        expect(page.transactions.length).toBeLessThanOrEqual(limit);
        seen.push(...page.transactions.map((t) => t.id));
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      expect(seen).toEqual(whole);
    }
  });

  it("a malformed cursor is a 400; a month before setup's start day a 409", () => {
    expect(searchTransactions(s.state, { cursor: "nope" })).toMatchObject({
      error: "invalid",
    });
    const empty = new TestStore(null, today);
    expect(searchTransactions(empty.state, { month: "2026-12" })).toMatchObject(
      {
        error: "conflict",
      },
    );
  });
});

describe("search folds what the client folds (searchKey)", () => {
  // Added once the earlier cases ran, as the server test's beforeAll.
  let more: Record<
    | "nfd"
    | "percent"
    | "underscore"
    | "oeufs"
    | "coiffeur"
    | "especes"
    | "epargne",
    Id
  >;
  beforeAll(() => {
    more = moreRows();
  });
  const moreRows = () => ({
    nfd: put({
      amount: 4200,
      date: "2026-12-08",
      description: "Ostéopathe".normalize("NFD"),
    }),
    percent: put({
      amount: 1000,
      date: "2026-12-08",
      description: "Remise 10%",
    }),
    underscore: put({
      amount: 1000,
      date: "2026-12-08",
      description: "fichier_photo",
    }),
    oeufs: put({ amount: 450, date: "2026-12-08", description: "Œufs frais" }),
    coiffeur: put({ amount: 2500, date: "2026-12-08", lineId: L.coiffeur }),
    especes: put({ amount: 300, date: "2026-12-08", accountId: A.especes }),
    epargne: put({
      amount: 2000,
      date: "2026-12-08",
      accountId: A.livretA,
      paidFromPotId: P.epargneGenerale,
    }),
  });

  it("a query with decomposed accents finds the composed text, and the reverse", () => {
    expect(ids({ q: "vétérinaire".normalize("NFD") })).toEqual([extra.veto]);
    expect(ids({ q: "ostéo" })).toEqual([more.nfd]);
    expect(ids({ q: "osteo" })).toEqual([more.nfd]);
  });

  it("% and _ match literally", () => {
    expect(ids({ q: "%" })).toEqual([more.percent]);
    expect(ids({ q: "10%" })).toEqual([more.percent]);
    expect(ids({ q: "_" })).toEqual([more.underscore]);
  });

  it("œ folds to oe, both ways", () => {
    expect(ids({ q: "oeufs" })).toEqual([more.oeufs]);
    expect(ids({ q: "Œufs" })).toEqual([more.oeufs]);
    expect(ids({ q: "œufs" })).toEqual([more.oeufs]);
  });

  it("accents fold on line, group, account and pot names", () => {
    expect(ids({ q: "coiffeur" })).toContain(more.coiffeur);
    expect(ids({ q: "sante" })).toContain(more.coiffeur);
    expect(ids({ q: "SANTÉ" })).toContain(more.coiffeur);
    expect(ids({ q: "especes" })).toEqual([more.especes]);
    expect(ids({ q: "epargne generale" })).toContain(more.epargne);
  });
});
