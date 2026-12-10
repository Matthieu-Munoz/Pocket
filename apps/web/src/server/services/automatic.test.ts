// Automatic entries (phase 3 plan, Task A2 and Decisions: automatic entries):
// the server logs each automatic line's due occurrence once, for every open
// month from the month after the last close through the current one. A
// deleted entry is never logged again; concurrent calls write one row.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type Id, type IsoDate, type MonthKey, newId } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ensureAutomaticLogged } from "./automatic";
import { insertBaselineWorld } from "./baseline.fixture";
import { getBootstrap } from "./bootstrap";
import { getMonthSummary } from "./months";
import { runSync } from "./sync";
import { deleteTransaction } from "./transactions";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const DEC = "2026-12" as MonthKey;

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

const { transactions, lines, settings, monthCloses } = schema;

/** The automatic rows of a line, soft-deleted ones included, oldest first. */
async function automaticRows(lineId: string, month?: MonthKey) {
  return t.db
    .select()
    .from(transactions)
    .where(
      sql`${transactions.lineId} = ${lineId} and ${transactions.source} = 'automatic'${
        month ? sql` and ${transactions.occurrenceMonth} = ${month}` : sql``
      }`,
    )
    .orderBy(transactions.date, transactions.createdAt);
}

const countAll = async () =>
  (await t.db.select({ id: transactions.id }).from(transactions)).length;

describe("ensureAutomaticLogged", () => {
  it("on 10 December everything due is already logged: nothing to write", async () => {
    const before = await countAll();
    expect(await ensureAutomaticLogged(t.db, "2026-12-10" as IsoDate)).toBe(0);
    expect(await countAll()).toBe(before);
  });

  it("on 12 December logs Téléphone once, on its due date at its plan, on its account", async () => {
    expect(await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate)).toBe(1);
    const rows = await automaticRows(L.telephone);
    expect(rows).toEqual([
      expect.objectContaining({
        type: "expense",
        amount: 1599,
        date: "2026-12-12",
        countsFor: DEC,
        occurrenceMonth: DEC,
        source: "automatic",
        accountId: A.compteCourant,
        lineId: L.telephone,
        beforePocket: false,
        deletedAt: null,
        toAccountId: null,
        toPotId: null,
      }),
    ]);
    // Again: nothing more.
    expect(await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate)).toBe(0);
    expect(await automaticRows(L.telephone)).toHaveLength(1);
  });

  it("two calls at once write one row", async () => {
    const counts = await Promise.all([
      ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate),
      ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate),
      ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate),
    ]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await automaticRows(L.telephone)).toHaveLength(1);
  });

  it("a deleted entry is never logged again", async () => {
    await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate);
    const [entry] = await automaticRows(L.telephone);
    if (!entry) throw new Error("no entry");
    await deleteTransaction(t.db, entry.id);
    await deleteTransaction(t.db, T.loyer);

    expect(await ensureAutomaticLogged(t.db, "2026-12-13" as IsoDate)).toBe(0);
    const telephone = await automaticRows(L.telephone);
    expect(telephone).toHaveLength(1);
    expect(telephone[0]?.deletedAt).not.toBeNull();
    const loyer = await automaticRows(L.loyer, DEC);
    expect(loyer).toHaveLength(1);
    expect(loyer[0]?.deletedAt).not.toBeNull();
  });

  it("a deleted entry stays deleted after the 30-day purge, while its month is open", async () => {
    await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate);
    const [entry] = await automaticRows(L.telephone);
    if (!entry) throw new Error("no entry");
    await deleteTransaction(t.db, entry.id);
    await t.db
      .update(transactions)
      .set({ deletedAt: "2026-12-12T10:00:00.000Z" })
      .where(sql`${transactions.id} = ${entry.id}`);

    // A month later, two bootstraps: the purge runs, then the next call logs.
    const later = {
      today: "2027-01-13" as IsoDate,
      now: new Date("2027-01-13T10:00:00.000Z"),
    };
    await getBootstrap(t.db, later);
    await getBootstrap(t.db, later);
    expect(await ensureAutomaticLogged(t.db, later.today)).toBe(0);
    const telephone = await automaticRows(L.telephone, DEC);
    expect(telephone).toHaveLength(1);
    expect(telephone[0]?.deletedAt).not.toBeNull();
  });

  it("the purge keeps only the old rows on a dated line the loop can still reach", async () => {
    // Budget months start on the 5th; novembre is closed, so décembre
    // (from 2026-12-05) is the first month the loop reaches.
    const row = (
      date: string,
      lineId: Id | null,
      countsFor: MonthKey | null = null,
    ) => ({
      id: newId(),
      type: "expense" as const,
      amount: 1000,
      date: date as IsoDate,
      countsFor,
      accountId: A.compteCourant,
      lineId,
      source: "manual" as const,
      deletedAt: "2026-12-01T10:00:00.000Z",
    });
    const gone = [
      row("2026-12-03", L.telephone), // novembre's, closed
      row("2026-12-10", null), // no line
      row("2026-12-10", L.animaux), // a spending line never logs itself
    ];
    const kept = [
      row("2026-12-05", L.telephone), // décembre's first day
      row("2026-12-03", L.netflix, DEC), // counts for décembre
    ];
    await t.db.insert(transactions).values([...gone, ...kept]);

    await getBootstrap(t.db, {
      today: "2027-01-13" as IsoDate,
      now: new Date("2027-01-13T10:00:00.000Z"),
    });
    const ids = [...gone, ...kept].map((r) => r.id);
    const left = await t.db
      .select({ id: transactions.id })
      .from(transactions)
      .where(sql`${transactions.id} in ${ids}`);
    expect(left.map((r) => r.id).sort()).toEqual(kept.map((r) => r.id).sort());
  });

  it("unopened since 20 October with octobre and novembre not closed: both months get their entries", async () => {
    // Never closed (a reopened month is never filled in: see below).
    await t.db
      .delete(monthCloses)
      .where(sql`${monthCloses.month} in ('2026-10', '2026-11')`);
    // The last time the app was opened: octobre's entries due by then.
    await ensureAutomaticLogged(t.db, "2026-10-20" as IsoDate);
    const octobreBefore = await automaticRows(L.loyer, "2026-10" as MonthKey);
    expect(octobreBefore).toHaveLength(1);

    await ensureAutomaticLogged(t.db, "2026-12-10" as IsoDate);
    const monthly = [
      [L.loyer, 78000, "-05"],
      [L.pretAuto, 21600, "-10"],
      [L.telephone, 1599, "-12"],
      [L.netflix, 1349, "-15"],
      [L.pretEtudiant, 9500, "-15"],
    ] as const;
    for (const [month, calendar] of [
      ["2026-10", "2026-10"],
      ["2026-11", "2026-11"],
    ] as const) {
      for (const [lineId, amount, day] of monthly) {
        const rows = await automaticRows(lineId, month as MonthKey);
        expect(rows, `${lineId} ${month}`).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          amount,
          date: `${calendar}${day}`,
          countsFor: month,
          deletedAt: null,
        });
      }
    }
    // Octobre's first entry wasn't written twice, and décembre is as it was.
    expect(await automaticRows(L.loyer, "2026-10" as MonthKey)).toEqual(
      octobreBefore,
    );
    expect(await automaticRows(L.loyer, DEC)).toHaveLength(1);
    expect(await automaticRows(L.telephone, DEC)).toHaveLength(0);
  });

  it("a reopened month is never filled in: its missing entry stays to validate", async () => {
    await t.db
      .update(monthCloses)
      .set({ reopenedAt: "2026-12-06T08:00:00.000Z" })
      .where(sql`${monthCloses.month} = '2026-11'`);
    await ensureAutomaticLogged(t.db, "2026-12-10" as IsoDate);
    expect(
      await automaticRows(L.telephone, "2026-11" as MonthKey),
    ).toHaveLength(0);
  });

  it("a closed month is never filled in", async () => {
    // Novembre is closed in the example world: none of its entries are logged.
    await ensureAutomaticLogged(t.db, "2026-12-10" as IsoDate);
    expect(
      await automaticRows(L.telephone, "2026-11" as MonthKey),
    ).toHaveLength(0);
  });

  it("no account on the line: the settings' default account; none anywhere: nothing logged", async () => {
    await t.db
      .update(lines)
      .set({ defaultAccountId: null })
      .where(sql`${lines.id} = ${L.telephone}`);
    await t.db
      .update(settings)
      .set({ defaultAccountId: A.livretA })
      .where(sql`true`);
    expect(await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate)).toBe(1);
    expect((await automaticRows(L.telephone))[0]?.accountId).toBe(A.livretA);

    await insertBaselineWorld(t.db);
    await t.db
      .update(lines)
      .set({ defaultAccountId: null })
      .where(sql`${lines.id} = ${L.telephone}`);
    await t.db
      .update(settings)
      .set({ defaultAccountId: null })
      .where(sql`true`);
    expect(await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate)).toBe(0);
    expect(await automaticRows(L.telephone)).toHaveLength(0);
  });

  it("an automatic savings line logs a transfer into its pot", async () => {
    await t.db
      .update(lines)
      .set({ automatic: true })
      .where(sql`${lines.id} = ${L.provision}`);
    await ensureAutomaticLogged(t.db, "2026-12-28" as IsoDate);
    expect(await automaticRows(L.provision)).toEqual([
      expect.objectContaining({
        type: "transfer",
        amount: 2917,
        date: "2026-12-28",
        accountId: A.compteCourant,
        toAccountId: A.livretA,
        toPotId: P.provision,
      }),
    ]);
  });

  it("before setup's start day there is nothing to log", async () => {
    await t.db.delete(schema.monthStartRules);
    expect(await ensureAutomaticLogged(t.db, "2026-12-12" as IsoDate)).toBe(0);
  });
});

describe("who calls it first", () => {
  it("GET bootstrap: the bundle holds the entries it wrote", async () => {
    const bundle = await getBootstrap(t.db, {
      today: "2026-12-12" as IsoDate,
      now: new Date("2026-12-12T10:00:00.000Z"),
    });
    expect(
      bundle.transactions.filter(
        (tx) => tx.lineId === L.telephone && tx.source === "automatic",
      ),
    ).toHaveLength(1);
  });

  it("GET months/:month/summary: Téléphone counts as settled at its plan", async () => {
    const summary = await getMonthSummary(t.db, DEC, "2026-12-12" as IsoDate);
    expect(summary.due.find((d) => d.lineId === L.telephone)).toMatchObject({
      status: "settled",
      actual: 1599,
      automatic: true,
    });
  });

  it("POST sync: a skip the phone queued offline is applied before the entry would be logged", async () => {
    // Offline on 14 December the phone skips Netflix (due the 15th); it syncs on the 16th.
    const skip = {
      opId: newId(),
      kind: "due.skip",
      body: { lineId: L.netflix, month: DEC },
    };
    const res = await runSync(t.db, [skip], { today: "2026-12-16" as IsoDate });
    expect(res.results).toEqual([{ opId: skip.opId, status: "ok" }]);
    expect(await automaticRows(L.netflix, DEC)).toHaveLength(0);
    const summary = await getMonthSummary(t.db, DEC, "2026-12-16" as IsoDate);
    expect(summary.due.find((d) => d.lineId === L.netflix)).toMatchObject({
      status: "skipped",
    });
  });

  it("POST sync: a manual expense the phone queued offline on an automatic line isn't counted twice", async () => {
    const id = newId();
    const upsert = {
      opId: newId(),
      kind: "tx.upsert",
      id,
      body: {
        type: "expense",
        amount: 1599,
        date: "2026-12-12",
        accountId: A.compteCourant,
        lineId: L.telephone,
      },
    };
    const res = await runSync(t.db, [upsert], {
      today: "2026-12-13" as IsoDate,
    });
    expect(res.results).toEqual([{ opId: upsert.opId, status: "ok" }]);
    expect(await automaticRows(L.telephone, DEC)).toHaveLength(0);
    const telephone = await t.db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        sql`${transactions.lineId} = ${L.telephone} and ${transactions.deletedAt} is null and ${transactions.date} >= '2026-12-01'`,
      );
    expect(telephone).toEqual([{ id }]);
  });

  it("POST sync, even with no op", async () => {
    await runSync(t.db, [], { today: "2026-12-12" as IsoDate });
    expect(await automaticRows(L.telephone)).toHaveLength(1);
  });
});
