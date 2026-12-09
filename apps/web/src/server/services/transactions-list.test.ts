// Transactions: list and search (phase 2 plan, Task T3; Review Focus 4).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  newId,
  type Transaction,
  transactionUpsertSchema,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import {
  deleteTransaction,
  listTransactions,
  purgeDeletedBefore,
  transactionsForMonths,
  upsertTransaction,
} from "./transactions";
import { insertExampleWorld } from "./transactions.fixture";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const rules: MonthStartRule[] = exampleWorld.rules;
const today = "2026-12-10" as IsoDate;

let t: TestDb;
/** Added on top of the world. */
const extra = {
  veto: newId(),
  salaireJanvier: newId(),
  adjustment: newId(),
  refund: newId(),
  deleted: newId(),
};

const put = (id: Id, fields: Record<string, unknown>) =>
  upsertTransaction(
    t.db,
    id,
    transactionUpsertSchema.parse({
      type: "expense",
      accountId: A.compteCourant,
      ...fields,
    }),
    { today },
  );

beforeAll(async () => {
  t = await createTestDb();
  await insertExampleWorld(t.db);
  await put(extra.veto, {
    amount: 6500,
    date: "2026-10-14",
    lineId: L.animaux,
    description: "Vétérinaire",
  });
  // Salary paid early: dated in novembre's range, counts for décembre.
  await put(extra.salaireJanvier, {
    type: "income",
    amount: 240_000,
    date: "2026-12-04",
    lineId: L.salaire,
    countsFor: "2026-12",
  });
  await put(extra.adjustment, {
    type: "adjustment",
    amount: -1250,
    date: "2026-12-09",
  });
  await put(extra.refund, {
    type: "refund",
    amount: 990,
    date: "2026-12-09",
    description: "Retour colis",
  });
  await put(extra.deleted, {
    amount: 1250,
    date: "2026-12-09",
    description: "Doublon",
  });
  await deleteTransaction(t.db, extra.deleted);
});
afterAll(async () => {
  await t?.drop();
});

type Query = Parameters<typeof listTransactions>[1];
const list = (query: Query) => listTransactions(t.db, query, rules);
const ids = async (query: Query) =>
  (await list(query)).transactions.map((tx) => tx.id);

const newestFirst = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) ||
  b.createdAt.localeCompare(a.createdAt) ||
  b.id.localeCompare(a.id);

describe("a month", () => {
  it("answers the rows counting for it, newest first by date, creation, id", async () => {
    const december = exampleWorld.transactions
      .filter((tx) => tx.date >= "2026-12-05" && tx.date <= "2027-01-04")
      .sort(newestFirst)
      .map((tx) => tx.id);
    const got = await list({ month: "2026-12" as MonthKey });
    const worldOnly = got.transactions
      .map((tx) => tx.id)
      .filter((id) => !Object.values(extra).includes(id));
    expect(worldOnly).toEqual(december);
    expect(got.nextCursor).toBeNull();
    const all = got.transactions.map((tx) => tx.id);
    expect(all).toContain(extra.salaireJanvier);
    expect(all).toContain(extra.adjustment);
    expect(all).not.toContain(extra.deleted);
    const sorted = [...got.transactions].sort(newestFirst).map((tx) => tx.id);
    expect(all).toEqual(sorted);
  });

  it("a stored counts-for moves the row out of its date's month", async () => {
    const november = await ids({ month: "2026-11" as MonthKey });
    expect(november).toContain(T.billetsDeTrain);
    expect(november).toContain(T.horsPlanApresCloture);
    expect(november).not.toContain(extra.salaireJanvier);
  });

  it("answers tags with the rows", async () => {
    const { transactions } = await list({ month: "2026-12" as MonthKey });
    expect(transactions.find((tx) => tx.id === T.sortiesResto)?.tags).toEqual([
      "Anniversaire Léa",
    ]);
  });

  it("soft-deleted rows only with deleted=true", async () => {
    expect(
      await ids({ month: "2026-12" as MonthKey, deleted: true }),
    ).toContain(extra.deleted);
    expect(await ids({ q: "doublon" })).toEqual([]);
    expect(await ids({ q: "doublon", deleted: true })).toEqual([extra.deleted]);
  });
});

describe("search", () => {
  it("ignores case and accents in the description", async () => {
    expect(await ids({ q: "veterinaire" })).toEqual([extra.veto]);
    expect(await ids({ q: "VÉTÉ" })).toEqual([extra.veto]);
    expect(await ids({ q: "croquettes" })).toEqual([T.croquettes]);
  });

  it("matches line, group, tag, account and pot names", async () => {
    expect(new Set(await ids({ q: "sorties" }))).toEqual(
      new Set([T.sortiesResto, T.sortiesCine]),
    );
    expect(await ids({ q: "anniversaire lea" })).toEqual([T.sortiesResto]);
    // Group Transport holds Carburant.
    expect(await ids({ q: "transport" })).toEqual([T.carburant]);
    expect(new Set(await ids({ q: "carte titres" }))).toEqual(
      new Set([T.coursesDimanche, T.coursesMardi, T.titresRestaurant]),
    );
    // Livret A is the destination of the transfers into pots; Voyage is a pot and a line.
    expect(new Set(await ids({ q: "voyage" }))).toEqual(
      new Set([T.virementVoyage, T.virementResteNovembre, T.billetsDeTrain]),
    );
  });

  it("matches amounts the way people type them", async () => {
    expect(await ids({ q: "12,90" })).toEqual([T.croquettes]);
    expect(await ids({ q: "12.90" })).toEqual([T.croquettes]);
    // 12 → 12,00 € to 12,99 €, across every month; an adjustment by its absolute value.
    expect(await ids({ q: "12" })).toEqual([
      T.croquettes,
      extra.adjustment,
      T.horsPlanApresCloture,
    ]);
    expect(await ids({ q: "12,5" })).toEqual([extra.adjustment]);
  });

  it("from and to bound the dates", async () => {
    expect(await ids({ q: "12", from: "2026-12-05" as IsoDate })).toEqual([
      T.croquettes,
      extra.adjustment,
    ]);
    expect(await ids({ q: "12", to: "2026-12-09" as IsoDate })).toEqual([
      extra.adjustment,
      T.horsPlanApresCloture,
    ]);
  });

  it("a filter alone searches every month, even with a month given", async () => {
    expect(
      await ids({ month: "2026-12" as MonthKey, lineId: L.animaux }),
    ).toEqual([T.croquettes, extra.veto]);
  });

  it("unplanned: expenses and refunds without a line", async () => {
    expect(new Set(await ids({ unplanned: true }))).toEqual(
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

  it("tag, account (either side of a transfer), min and max", async () => {
    expect(await ids({ tagId: exampleIds.tags.anniversaireLea })).toEqual([
      T.sortiesResto,
    ]);
    expect(new Set(await ids({ accountId: A.livretA }))).toEqual(
      new Set([
        T.virementVoyage,
        T.virementEpargneGenerale,
        T.virementResteNovembre,
      ]),
    );
    expect(await ids({ min: 200_000 })).toEqual([
      T.salaire,
      extra.salaireJanvier,
    ]);
    expect(await ids({ min: 1200, max: 1290 })).toEqual([
      T.croquettes,
      extra.adjustment,
      T.horsPlanApresCloture,
    ]);
  });
});

describe("filters (patterns § Filters: AND across chips, OR within one)", () => {
  const set = async (query: Query) => new Set(await ids(query));

  it("Ligne: several lines, and Hors plan as one of the choices", async () => {
    expect(await set({ lineId: [L.animaux, L.salaire] })).toEqual(
      new Set([T.croquettes, extra.veto, T.salaire, extra.salaireJanvier]),
    );
    const unplanned = await ids({ unplanned: true });
    expect(await set({ lineId: [L.animaux], unplanned: true })).toEqual(
      new Set([T.croquettes, extra.veto, ...unplanned]),
    );
  });

  it("Étiquette: several tags by id", async () => {
    expect(
      await ids({ tagId: [exampleIds.tags.anniversaireLea, newId()] }),
    ).toEqual([T.sortiesResto]);
    expect(await ids({ tagId: [newId()] })).toEqual([]);
  });

  it("Compte: accounts and pots (from, to or paying)", async () => {
    expect(await set({ potId: P.voyage })).toEqual(
      new Set([T.virementVoyage, T.virementResteNovembre, T.billetsDeTrain]),
    );
    const titres = await ids({ accountId: A.carteTitresRestaurant });
    expect(titres.length).toBeGreaterThan(0);
    expect(
      await set({
        accountId: [A.carteTitresRestaurant],
        potId: [P.epargneGenerale],
      }),
    ).toEqual(new Set([...titres, T.virementEpargneGenerale]));
  });

  it("Type: several types, Avant Pocket by its flag", async () => {
    expect(await ids({ type: "adjustment" })).toEqual([extra.adjustment]);
    expect(await set({ type: ["refund", "adjustment"] })).toEqual(
      new Set([extra.refund, extra.adjustment]),
    );
    const before = newId();
    await t.db.insert(schema.transactions).values({
      id: before,
      type: "expense",
      amount: 4000,
      date: "2026-07-02" as IsoDate,
      accountId: A.compteCourant,
      lineId: L.courses,
      beforePocket: true,
    });
    expect(await ids({ type: "beforePocket" })).toEqual([before]);
    expect(await set({ type: ["beforePocket", "adjustment"] })).toEqual(
      new Set([before, extra.adjustment]),
    );
    await t.db.execute(
      sql`delete from ${schema.transactions} where ${schema.transactions.id} = ${before}`,
    );
  });

  it("chips combine with AND", async () => {
    expect(
      await set({ lineId: [L.animaux, L.salaire], type: "income" }),
    ).toEqual(new Set([extra.salaireJanvier, T.salaire]));
  });
});

describe("paging", () => {
  it("cursor and limit page without gaps or repeats, ties broken by id", async () => {
    const whole = await ids({ month: "2026-12" as MonthKey });
    for (const limit of [1, 2, 5]) {
      const seen: Id[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < 50; i++) {
        const page = await list({
          month: "2026-12" as MonthKey,
          limit,
          cursor,
        });
        expect(page.transactions.length).toBeLessThanOrEqual(limit);
        seen.push(...page.transactions.map((tx) => tx.id));
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      expect(seen).toEqual(whole);
    }
  });

  it("limit defaults to 50 (patterns § Results) and is capped at 500", async () => {
    for (let i = 0; i < 3; i++) {
      await t.db.insert(schema.transactions).values(
        Array.from({ length: 200 }, (_, j) => ({
          type: "expense" as const,
          amount: 100 + j,
          date: "2026-09-10" as IsoDate,
          accountId: A.especes,
          description: `Masse ${i}-${j}`,
        })),
      );
    }
    const first = await list({ q: "masse" });
    expect(first.transactions).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();
    expect((await list({ q: "masse", limit: 1000 })).transactions).toHaveLength(
      500,
    );
    await t.db.execute(
      sql`delete from ${schema.transactions} where ${schema.transactions.description} like 'Masse%'`,
    );
  });

  it("a malformed cursor is a 400", async () => {
    const error = await list({ cursor: "nope" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect((error as ServiceError).status).toBe(400);
  });
});

describe("transactionsForMonths", () => {
  it("answers the months' rows, soft-deleted ones included", async () => {
    const rows = await transactionsForMonths(
      t.db,
      ["2026-11", "2026-12"] as MonthKey[],
      rules,
    );
    const got = rows.map((r) => r.id);
    expect(got).toContain(T.billetsDeTrain);
    expect(got).toContain(T.croquettes);
    expect(got).toContain(extra.deleted);
    expect(got).toContain(extra.salaireJanvier);
    expect(got).not.toContain(extra.veto);
    expect(
      await transactionsForMonths(t.db, ["2027-01" as MonthKey], rules),
    ).toEqual([]);
  });
});

describe("purgeDeletedBefore", () => {
  it("deletes for good only rows soft-deleted before the cutoff", async () => {
    const old = newId();
    await put(old, { amount: 500, date: "2026-12-01", description: "Vieux" });
    await t.db
      .update(schema.transactions)
      .set({ deletedAt: "2026-10-01T10:00:00.000Z" })
      .where(sql`${schema.transactions.id} = ${old}`);
    const purged = await purgeDeletedBefore(
      t.db,
      new Date("2026-11-10T00:00:00.000Z"),
    );
    expect(purged).toBe(1);
    expect(await ids({ q: "vieux", deleted: true })).toEqual([]);
    expect(await ids({ q: "doublon", deleted: true })).toEqual([extra.deleted]);
  });
});

describe("search folds what the client folds (searchKey)", () => {
  const more = {
    nfd: newId(),
    percent: newId(),
    underscore: newId(),
    oeufs: newId(),
    coiffeur: newId(),
    especes: newId(),
    epargne: newId(),
  };
  beforeAll(async () => {
    // Stored decomposed: e + U+0301.
    await put(more.nfd, {
      amount: 4200,
      date: "2026-12-08",
      description: "Ostéopathe".normalize("NFD"),
    });
    await put(more.percent, {
      amount: 1000,
      date: "2026-12-08",
      description: "Remise 10%",
    });
    await put(more.underscore, {
      amount: 1000,
      date: "2026-12-08",
      description: "fichier_photo",
    });
    await put(more.oeufs, {
      amount: 450,
      date: "2026-12-08",
      description: "Œufs frais",
    });
    await put(more.coiffeur, {
      amount: 2500,
      date: "2026-12-08",
      lineId: L.coiffeur,
    });
    await put(more.especes, {
      amount: 300,
      date: "2026-12-08",
      accountId: A.especes,
    });
    await put(more.epargne, {
      amount: 2000,
      date: "2026-12-08",
      accountId: A.livretA,
      paidFromPotId: P.epargneGenerale,
    });
  });

  it("a query with decomposed accents finds the composed text, and the reverse", async () => {
    expect(await ids({ q: "vétérinaire".normalize("NFD") })).toEqual([
      extra.veto,
    ]);
    expect(await ids({ q: "ostéo" })).toEqual([more.nfd]);
    expect(await ids({ q: "osteo" })).toEqual([more.nfd]);
  });

  it("% and _ match literally", async () => {
    expect(await ids({ q: "%" })).toEqual([more.percent]);
    expect(await ids({ q: "10%" })).toEqual([more.percent]);
    expect(await ids({ q: "_" })).toEqual([more.underscore]);
  });

  it("œ folds to oe, both ways", async () => {
    expect(await ids({ q: "oeufs" })).toEqual([more.oeufs]);
    expect(await ids({ q: "Œufs" })).toEqual([more.oeufs]);
    expect(await ids({ q: "œufs" })).toEqual([more.oeufs]);
  });

  it("accents fold on line, group, account and pot names", async () => {
    expect(await ids({ q: "coiffeur" })).toContain(more.coiffeur);
    expect(await ids({ q: "sante" })).toContain(more.coiffeur);
    expect(await ids({ q: "SANTÉ" })).toContain(more.coiffeur);
    expect(await ids({ q: "especes" })).toEqual([more.especes]);
    expect(await ids({ q: "epargne generale" })).toContain(more.epargne);
  });
});
