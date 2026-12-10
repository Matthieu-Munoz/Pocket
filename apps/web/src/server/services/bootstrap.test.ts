// GET bootstrap (phase 2 plan, Task S3): the phone's cache bundle. The 13
// budget months up to today's, their transactions (soft-deleted ones too, for
// undo), accounts and pots with balances, and the rest of the plan; rows
// soft-deleted more than 30 days ago are purged first.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  bootstrapResponseSchema,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  type TransactionUpsert,
  transactionUpsertSchema,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { insertBaselineWorld } from "./baseline.fixture";
import { getBootstrap } from "./bootstrap";
import { getTransaction, upsertTransaction } from "./transactions";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const today = "2026-12-10" as IsoDate;
const now = new Date("2026-12-10T18:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

const body = (
  fields: Partial<z.input<typeof transactionUpsertSchema>> = {},
): TransactionUpsert =>
  transactionUpsertSchema.parse({
    type: "expense",
    amount: 1290,
    date: today,
    accountId: A.compteCourant,
    lineId: L.animaux,
    ...fields,
  });

const bootstrap = (opts: { today?: IsoDate; now?: Date } = {}) =>
  getBootstrap(t.db, { today: opts.today ?? today, now: opts.now ?? now });

async function softDelete(id: Id, at: Date): Promise<void> {
  await t.db
    .update(schema.transactions)
    .set({ deletedAt: at.toISOString() })
    .where(sql`${schema.transactions.id} = ${id}`);
}

describe("getBootstrap", () => {
  it("answers the contract's shape, with today and the server time", async () => {
    const b = await bootstrap();
    expect(bootstrapResponseSchema.parse(b)).toEqual(b);
    expect(b.today).toBe(today);
    expect(b.serverTime).toBe(now.toISOString());
  });

  it("months: the current budget month and the 12 before it, oldest first", async () => {
    const b = await bootstrap();
    expect(b.months).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    // Before the start day (5), today is still in November's budget month.
    const early = await bootstrap({
      today: "2026-12-03" as IsoDate,
      now: new Date("2026-12-03T18:00:00.000Z"),
    });
    expect(early.months[0]).toBe("2025-11");
    expect(early.months.at(-1)).toBe("2026-11");
  });

  it("transactions: those of the months, soft-deleted ones included", async () => {
    const deleted = newId();
    await upsertTransaction(t.db, deleted, body(), { today });
    await softDelete(deleted, new Date(now.getTime() - 2 * DAY));
    const older = newId();
    await upsertTransaction(
      t.db,
      older,
      body({ date: "2025-11-20", countsFor: "2025-11" }),
      { today },
    );

    const b = await bootstrap();
    const ids = b.transactions.map((tx) => tx.id);
    expect(ids).toContain(deleted);
    expect(ids).toContain(T.croquettes);
    expect(ids).not.toContain(older);
    expect(b.transactions.find((tx) => tx.id === deleted)?.deletedAt).toBe(
      new Date(now.getTime() - 2 * DAY).toISOString(),
    );
    // Tags come with them.
    const tagged = exampleWorld.transactions.find((tx) => tx.tags.length > 0);
    expect(b.transactions.find((tx) => tx.id === tagged?.id)?.tags).toEqual(
      tagged?.tags,
    );
  });

  it("transactions counting for a month after the current one come too", async () => {
    const next = newId();
    await upsertTransaction(
      t.db,
      next,
      body({ type: "income", lineId: L.salaire, countsFor: "2027-01" }),
      { today },
    );
    const b = await bootstrap();
    expect(b.months.at(-1)).toBe("2026-12");
    expect(b.transactions.find((tx) => tx.id === next)).toMatchObject({
      countsFor: "2027-01",
      date: today,
    });
  });

  it("an instalment line's live rows come from any month, so the phone can count its payments", async () => {
    // Animaux as a 24-payment purchase: a row from June 2025, before the 13
    // cached months, still counts for instalmentProgress (Outcome of wave 4a).
    await t.db
      .update(schema.lines)
      .set({ instalmentTotal: 288000, instalmentCount: 24 })
      .where(sql`${schema.lines.id} = ${L.animaux}`);
    const old = newId();
    const gone = newId();
    const plain = newId();
    await upsertTransaction(
      t.db,
      old,
      body({ date: "2025-06-10" as IsoDate }),
      {
        today,
      },
    );
    await upsertTransaction(
      t.db,
      gone,
      body({ date: "2025-06-11" as IsoDate }),
      {
        today,
      },
    );
    await softDelete(gone, new Date(now.getTime() - DAY));
    await upsertTransaction(
      t.db,
      plain,
      body({ date: "2025-06-12" as IsoDate, lineId: L.sorties }),
      { today },
    );
    const ids = (await bootstrap()).transactions.map((tx) => tx.id);
    expect(ids).toContain(old);
    expect(ids).not.toContain(gone);
    expect(ids).not.toContain(plain);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("prunes the sync ledger: rows older than 90 days go, newer ones stay", async () => {
    const old = newId();
    const recent = newId();
    await t.db.insert(schema.syncOps).values([
      {
        opId: old,
        receivedAt: new Date(now.getTime() - 91 * DAY),
        result: { opId: old, status: "ok" },
      },
      {
        opId: recent,
        receivedAt: new Date(now.getTime() - 89 * DAY),
        result: { opId: recent, status: "ok" },
      },
    ]);
    await bootstrap();
    const left = await t.db
      .select({ opId: schema.syncOps.opId })
      .from(schema.syncOps);
    expect(left.map((r) => r.opId)).toEqual([recent]);
  });

  it("purging a deleted expense drops its tag links and unlinks its pending transfer", async () => {
    const pending = exampleWorld.pendingTransfers.find(
      (p) => p.sourceTransactionId !== null,
    );
    const source = pending?.sourceTransactionId as Id;
    expect(source).toBeDefined();
    await t.db
      .insert(schema.transactionTags)
      .values({ transactionId: source, tagId: exampleIds.tags.anniversaireLea })
      .onConflictDoNothing();
    await softDelete(source, new Date(now.getTime() - 31 * DAY));

    await bootstrap();
    expect(await getTransaction(t.db, source)).toBeNull();
    const links = await t.db
      .select()
      .from(schema.transactionTags)
      .where(sql`${schema.transactionTags.transactionId} = ${source}`);
    expect(links).toEqual([]);
    const [transfer] = await t.db
      .select()
      .from(schema.pendingTransfers)
      .where(sql`${schema.pendingTransfers.id} = ${pending?.id}`);
    expect(transfer?.sourceTransactionId).toBeNull();
  });

  it("bootstraps at once all answer, purging and creating settings in their snapshot", async () => {
    for (let run = 0; run < 5; run++) {
      await insertBaselineWorld(t.db);
      await t.db.delete(schema.settings);
      const ids = [newId(), newId(), newId()];
      for (const id of ids) {
        await upsertTransaction(t.db, id, body(), { today });
        await softDelete(id, new Date(now.getTime() - 40 * DAY));
      }
      const all = await Promise.allSettled(
        Array.from({ length: 4 }, () => bootstrap()),
      );
      expect(all.map((r) => r.status)).toEqual(Array(4).fill("fulfilled"));
      for (const id of ids) expect(await getTransaction(t.db, id)).toBeNull();
    }
  });

  it("a bootstrap that hits a deadlock (40P01) runs again", async () => {
    // The ledger prune fails once with 40P01: a sequence isn't rolled back.
    await t.db.execute(sql`create sequence bootstrap_deadlock_once`);
    await t.db.execute(sql`
      create function bootstrap_deadlock_once() returns trigger language plpgsql as $$
      begin
        if nextval('bootstrap_deadlock_once') = 1 then
          raise exception 'deadlock detected' using errcode = '40P01';
        end if;
        return null;
      end $$`);
    await t.db.execute(sql`
      create trigger bootstrap_deadlock_once before delete on sync_ops
      for each statement execute function bootstrap_deadlock_once()`);
    try {
      const b = await bootstrap();
      expect(b.months).toHaveLength(13);
    } finally {
      await t.db.execute(sql`drop trigger bootstrap_deadlock_once on sync_ops`);
      await t.db.execute(sql`drop function bootstrap_deadlock_once()`);
      await t.db.execute(sql`drop sequence bootstrap_deadlock_once`);
    }
  });

  it("purges first the rows soft-deleted more than 30 days ago", async () => {
    const old = newId();
    const recent = newId();
    await upsertTransaction(t.db, old, body(), { today });
    await upsertTransaction(t.db, recent, body(), { today });
    await softDelete(old, new Date(now.getTime() - 31 * DAY));
    await softDelete(recent, new Date(now.getTime() - 29 * DAY));

    const b = await bootstrap();
    expect(await getTransaction(t.db, old)).toBeNull();
    expect(await getTransaction(t.db, recent)).not.toBeNull();
    const ids = b.transactions.map((tx) => tx.id);
    expect(ids).not.toContain(old);
    expect(ids).toContain(recent);
  });

  it("accounts and pots with their balances, archived ones included", async () => {
    await t.db
      .update(schema.accounts)
      .set({ archivedAt: "2026-12-09T10:00:00.000Z" })
      .where(sql`${schema.accounts.id} = ${A.especes}`);
    const b = await bootstrap();
    expect(
      Object.fromEntries(b.accounts.map((a) => [a.id, a.balance])),
    ).toEqual({
      [A.compteCourant]: 148235,
      [A.livretA]: 620000,
      [A.carteTitresRestaurant]: 14350,
      [A.especes]: 4000,
      [A.pretAuto]: 324000,
      [A.pretEtudiant]: 123500,
    });
    expect(
      Object.fromEntries(
        b.pots.map((p) => [p.id, [p.balance, p.owedBack] as const]),
      ),
    ).toEqual({
      [P.voyage]: [180000, 18000],
      [P.epargneGenerale]: [408000, 0],
      [P.provision]: [11668, 0],
    });
  });

  it("the rest of the cache: settings, rules, plan, tags, transfers, carried, closes", async () => {
    await t.db
      .update(schema.lines)
      .set({ archivedAt: "2026-12-09T10:00:00.000Z" })
      .where(sql`${schema.lines.id} = ${L.coiffeur}`);
    const b = await bootstrap();
    expect(b.settings.defaultAccountId).toBe(A.compteCourant);
    expect(b.rules).toEqual(exampleWorld.rules);
    expect(b.groups.map((g) => g.id).sort()).toEqual(
      exampleWorld.groups.map((g) => g.id).sort(),
    );
    const lineIds = b.lines.map((l) => l.id);
    expect(lineIds).toContain(L.coiffeur);
    expect(lineIds).not.toContain(L.ordinateur);
    expect(lineIds).toHaveLength(exampleWorld.lines.length - 1);
    expect(b.overrides).toEqual([]);
    expect(b.tags.map((tag) => tag.name)).toEqual(
      exampleWorld.tags.map((tag) => tag.name),
    );
    expect(b.pendingTransfers.map((p) => p.id).sort()).toEqual(
      [
        exampleIds.pendingTransfers.voyageBilletsDeTrain,
        exampleIds.pendingTransfers.resteNovembre,
      ].sort(),
    );
    expect(b.carried.map((c) => c.id).sort()).toEqual(
      exampleWorld.carried.map((c) => c.id).sort(),
    );
    expect(b.closes.map((c) => c.month)).toEqual(
      exampleWorld.closes.map((c) => c.month).sort(),
    );
  });

  it("overrides of every line come along", async () => {
    await t.db.insert(schema.lineOverrides).values({
      id: newId(),
      lineId: L.sorties,
      month: "2026-12" as MonthKey,
      amount: 9000,
    });
    const b = await bootstrap();
    expect(b.overrides.map((o) => [o.lineId, o.month, o.amount])).toEqual([
      [L.sorties, "2026-12", 9000],
    ]);
  });

  it("carries an expense's name and emoji and a weekly line's day (owner round)", async () => {
    const id = newId();
    await upsertTransaction(
      t.db,
      id,
      body({ lineId: null, name: "Pharmacie", emoji: "💊" }),
      { today },
    );
    await t.db
      .update(schema.lines)
      .set({ weekDay: 3 })
      .where(sql`${schema.lines.id} = ${L.courses}`);

    const b = await bootstrap();
    expect(bootstrapResponseSchema.parse(b)).toEqual(b);
    expect(b.transactions.find((r) => r.id === id)).toMatchObject({
      lineId: null,
      name: "Pharmacie",
      emoji: "💊",
    });
    expect(b.transactions.find((r) => r.id === T.loyer)).toMatchObject({
      name: null,
      emoji: null,
    });
    expect(b.lines.find((l) => l.id === L.courses)?.weekDay).toBe(3);
    expect(b.lines.find((l) => l.id === L.loyer)?.weekDay).toBeNull();
  });
});
