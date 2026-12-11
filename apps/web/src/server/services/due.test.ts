// Validating and skipping due items (phase 3 plan, Task A3 and Decisions:
// what a validated due item writes, skip): the routes and the phone's
// `due.validate` and `due.skip` sync ops go through the same services.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
  monthClosedMessage,
  newId,
  SCHEMA_MESSAGES,
  type SyncOp,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { insertBaselineWorld } from "./baseline.fixture";
import { putDueValidation, skipDue, validateDue } from "./due";
import { getMonthSummary } from "./months";
import { runSync } from "./sync";
import { getTransaction } from "./transactions";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;
const today = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const NOV = "2026-11" as MonthKey;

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

const { transactions, lineOverrides, monthCloses } = schema;

const electricite = (fields: Record<string, unknown> = {}) => ({
  lineId: L.electricite,
  month: DEC,
  amount: 7120,
  accountId: A.compteCourant,
  date: today,
  ...fields,
});

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

const rowsOf = (lineId: Id) =>
  t.db
    .select()
    .from(transactions)
    .where(sql`${transactions.lineId} = ${lineId}`);

const reopenNovembre = () =>
  t.db
    .update(monthCloses)
    .set({ reopenedAt: "2026-12-06T09:00:00.000Z" })
    .where(sql`${monthCloses.month} = ${NOV}`);

describe("validateDue", () => {
  it("Électricité at 71,20 €: one expense for the month, then the stored row again", async () => {
    const id = newId();
    const first = await putDueValidation(
      t.db,
      electricite({ transactionId: id }),
      { today },
    );
    expect(first.created).toBe(true);
    expect(first.response.transaction).toMatchObject({
      id,
      type: "expense",
      amount: 7120,
      date: today,
      countsFor: DEC,
      occurrenceMonth: DEC,
      source: "due",
      lineId: L.electricite,
      accountId: A.compteCourant,
      toAccountId: null,
      toPotId: null,
      potId: null,
      paidFromPotId: null,
      description: null,
      beforePocket: false,
      deletedAt: null,
      tags: [],
    });

    const again = await putDueValidation(
      t.db,
      electricite({ transactionId: id }),
      { today },
    );
    expect(again).toEqual({ response: first.response, created: false });
    expect(await rowsOf(L.electricite)).toHaveLength(1);

    const summary = await getMonthSummary(t.db, DEC, today);
    expect(summary.figures.committed).toBe(152085);
    expect(summary.due.find((d) => d.lineId === L.electricite)).toMatchObject({
      status: "settled",
      actual: 7120,
      transactionId: id,
    });
  });

  it("without a client id it makes one", async () => {
    const { transaction } = await validateDue(t.db, electricite(), { today });
    expect(await getTransaction(t.db, transaction.id)).toMatchObject({
      source: "due",
      amount: 7120,
    });
  });

  it("novembre's salary validated on 7 décembre, novembre open, counts for novembre", async () => {
    await reopenNovembre();
    const { transaction } = await validateDue(
      t.db,
      {
        lineId: L.salaire,
        month: NOV,
        amount: 240000,
        accountId: A.compteCourant,
        date: "2026-12-07" as IsoDate,
      },
      { today },
    );
    expect(transaction).toMatchObject({
      type: "income",
      countsFor: NOV,
      occurrenceMonth: NOV,
      date: "2026-12-07",
    });
  });

  it("a savings line writes a transfer into its pot's account and pot", async () => {
    const { transaction } = await validateDue(
      t.db,
      {
        lineId: L.provision,
        month: DEC,
        amount: 2917,
        accountId: A.compteCourant,
        date: today,
      },
      { today },
    );
    expect(transaction).toMatchObject({
      type: "transfer",
      accountId: A.compteCourant,
      toAccountId: A.livretA,
      toPotId: P.provision,
      source: "due",
    });
  });

  it("a savings transfer from the pot's own account: 400", async () => {
    const error = await rejection(
      validateDue(
        t.db,
        {
          lineId: L.provision,
          month: DEC,
          amount: 2917,
          accountId: A.livretA,
          date: today,
        },
        { today },
      ),
    );
    expect(error.status).toBe(400);
    expect(error.message).toBe(SCHEMA_MESSAGES.transferSameAccount);
  });

  it("validating early is allowed; a date after today is a 400 futureDate", async () => {
    const early = await validateDue(
      t.db,
      { ...electricite(), lineId: L.telephone, amount: 1599 },
      { today },
    );
    expect(early.transaction.date).toBe(today);

    const error = await rejection(
      validateDue(t.db, electricite({ date: "2026-12-11" }), { today }),
    );
    expect(error.status).toBe(400);
    expect(error.message).toBe(VALIDATION_MESSAGES.futureDate);
  });

  it("a closed month is taken (Phase 5): the row counts for it, its late change carried", async () => {
    const { transaction } = await validateDue(
      t.db,
      electricite({ month: NOV, date: "2026-12-01" }),
      { today },
    );
    expect(transaction).toMatchObject({ countsFor: NOV, source: "due" });
    const late = await t.db
      .select()
      .from(schema.carriedEntries)
      .where(
        sql`${schema.carriedEntries.reason} = 'lateChange' and ${schema.carriedEntries.fromMonth} = ${NOV}`,
      );
    expect(late).toHaveLength(1);
  });

  it("_Pas ce mois-ci_ in a closed month: 409 with the month's name", async () => {
    const error = await rejection(
      skipDue(t.db, { lineId: L.electricite, month: NOV }, { today }),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("conflict");
    expect(error.message).toBe(monthClosedMessage(NOV));
    expect(error.message).toBe(
      "Novembre est clôturé : ses montants ne changeront pas.",
    );
  });

  it("a spending line is a 400; an unknown line or account a 404", async () => {
    const spending = await rejection(
      validateDue(t.db, electricite({ lineId: L.courses }), { today }),
    );
    expect(spending.status).toBe(400);
    expect(spending.message).toBe(ERROR_MESSAGES.invalid);

    const line = await rejection(
      validateDue(t.db, electricite({ lineId: newId() }), { today }),
    );
    expect(line.status).toBe(404);
    const account = await rejection(
      validateDue(t.db, electricite({ accountId: newId() }), { today }),
    );
    expect(account.status).toBe(404);
  });

  it("before setup's start day: 409 setupNotStarted", async () => {
    await t.db.delete(schema.monthStartRules);
    const error = await rejection(validateDue(t.db, electricite(), { today }));
    expect(error.status).toBe(409);
    expect(error.message).toBe(CONFLICT_MESSAGES.setupNotStarted);
  });
});

describe("skipDue", () => {
  it("_Pas ce mois-ci_: an override of 0, previous null", async () => {
    const res = await skipDue(
      t.db,
      { lineId: L.electricite, month: DEC },
      {
        today,
      },
    );
    expect(res.previous).toBeNull();
    expect(res.override).toMatchObject({
      lineId: L.electricite,
      month: DEC,
      amount: 0,
    });
    const summary = await getMonthSummary(t.db, DEC, today);
    expect(summary.due.find((d) => d.lineId === L.electricite)).toMatchObject({
      status: "skipped",
      planned: 0,
    });
  });

  it("replaces an earlier override and answers its amount", async () => {
    const [earlier] = await t.db
      .insert(lineOverrides)
      .values({ lineId: L.electricite, month: DEC, amount: 7500 })
      .returning();
    const res = await skipDue(
      t.db,
      { lineId: L.electricite, month: DEC },
      {
        today,
      },
    );
    expect(res.previous).toBe(7500);
    expect(res.override).toMatchObject({ id: earlier?.id, amount: 0 });
    const rows = await t.db.select().from(lineOverrides);
    expect(rows).toHaveLength(1);
  });

  it("a closed month: 409 with the month's name", async () => {
    const error = await rejection(
      skipDue(t.db, { lineId: L.electricite, month: NOV }, { today }),
    );
    expect(error.status).toBe(409);
    expect(error.message).toBe(monthClosedMessage(NOV));
    expect(await t.db.select().from(lineOverrides)).toEqual([]);
  });

  it("a spending line is a 400; an unknown line a 404", async () => {
    const spending = await rejection(
      skipDue(t.db, { lineId: L.sorties, month: DEC }, { today }),
    );
    expect(spending.status).toBe(400);
    const unknown = await rejection(
      skipDue(t.db, { lineId: newId(), month: DEC }, { today }),
    );
    expect(unknown.status).toBe(404);
  });
});

describe("sync: due.validate and due.skip", () => {
  const validateOp = (fields: Record<string, unknown> = {}): SyncOp => ({
    opId: newId(),
    kind: "due.validate",
    body: electricite(fields) as Extract<
      SyncOp,
      { kind: "due.validate" }
    >["body"],
  });
  const skipOp = (lineId: Id, month: MonthKey): SyncOp => ({
    opId: newId(),
    kind: "due.skip",
    body: { lineId, month },
  });

  it("applied through the same services, idempotent by op id", async () => {
    const id = newId();
    const validate = validateOp({ transactionId: id });
    const skip = skipOp(L.provision, DEC);
    const first = await runSync(t.db, [validate, skip], { today });
    expect(first.results).toEqual([
      { opId: validate.opId, status: "ok" },
      { opId: skip.opId, status: "ok" },
    ]);
    expect(await getTransaction(t.db, id)).toMatchObject({
      source: "due",
      clientOpId: validate.opId,
      countsFor: DEC,
    });

    const again = await runSync(t.db, [validate, skip], { today });
    expect(again).toEqual(first);
    expect(await rowsOf(L.electricite)).toHaveLength(1);
    const overrides = await t.db.select().from(lineOverrides);
    expect(overrides).toEqual([
      expect.objectContaining({ lineId: L.provision, month: DEC, amount: 0 }),
    ]);
  });

  it("a second op with the same transaction id writes no second row", async () => {
    const id = newId();
    const results = await runSync(
      t.db,
      [validateOp({ transactionId: id }), validateOp({ transactionId: id })],
      { today },
    );
    expect(results.results.map((r) => r.status)).toEqual(["ok", "ok"]);
    expect(await rowsOf(L.electricite)).toHaveLength(1);
  });

  it("a closed month: the validate is taken, the skip rejected with conflict, recorded", async () => {
    const validate = validateOp({ month: NOV, date: "2026-12-01" });
    const skip = skipOp(L.electricite, NOV);
    const { results } = await runSync(t.db, [validate, skip], { today });
    expect(results).toEqual([
      expect.objectContaining({ opId: validate.opId, status: "ok" }),
      {
        opId: skip.opId,
        status: "rejected",
        code: "conflict",
        reason: monthClosedMessage(NOV),
      },
    ]);
    // Reopening doesn't replay them: the answers were recorded.
    await reopenNovembre();
    expect((await runSync(t.db, [validate, skip], { today })).results).toEqual(
      results,
    );
    expect(await rowsOf(L.electricite)).toHaveLength(1);
  });

  it("a date after today is rejected with futureDate", async () => {
    const op = validateOp({ date: "2026-12-11" });
    const { results } = await runSync(t.db, [op], { today });
    expect(results).toEqual([
      {
        opId: op.opId,
        status: "rejected",
        code: "invalid",
        reason: VALIDATION_MESSAGES.futureDate,
      },
    ]);
  });
});
