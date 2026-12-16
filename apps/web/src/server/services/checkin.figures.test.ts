// GET check-in on the seed, with the real engine (Phase 6 plan, Task A1;
// Review Focus 2): the design's example week (weekly-check-in.md § The
// example), to the cent, equal to Task E1's figures. The test adds what the
// example adds to the fixture: Courses 12,50 € on Friday 11 (meal-voucher
// card), a _Boulangerie_ 4,20 € on Saturday 12 in Espèces, Électricité
// validated at 71,20 €; Téléphone 15,99 € on the 12th is automatic.
import { schema } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Cents,
  type IsoDate,
  type MonthKey,
  newId,
  type TransactionUpsert,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { insertBaselineWorld } from "./baseline.fixture";
import { getCheckIn, markCheckInDone } from "./checkin";
import { validateDue } from "./due";
import { getMonthSummary } from "./months";
import { upsertTransaction } from "./transactions";

const A = exampleIds.accounts;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const today = "2026-12-13" as IsoDate;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

const expense = (fields: Partial<TransactionUpsert>): TransactionUpsert => ({
  type: "expense",
  amount: 0 as Cents,
  date: today,
  countsFor: null,
  accountId: A.compteCourant,
  potId: null,
  toAccountId: null,
  toPotId: null,
  lineId: null,
  description: null,
  name: null,
  emoji: null,
  paidFromPotId: null,
  tags: [],
  ...fields,
});

const boulangerie = newId();

beforeEach(async () => {
  await insertBaselineWorld(t.db);
  await validateDue(
    t.db,
    {
      lineId: L.electricite,
      month: "2026-12" as MonthKey,
      amount: 7120 as Cents,
      date: "2026-12-10" as IsoDate,
      accountId: A.compteCourant,
      transactionId: newId(),
    },
    { today },
  );
  await upsertTransaction(
    t.db,
    newId(),
    expense({
      amount: 1250 as Cents,
      date: "2026-12-11" as IsoDate,
      accountId: A.carteTitresRestaurant,
      lineId: L.courses,
    }),
    { today },
  );
  await upsertTransaction(
    t.db,
    boulangerie,
    expense({
      amount: 420 as Cents,
      date: "2026-12-12" as IsoDate,
      accountId: A.especes,
      name: "Boulangerie",
    }),
    { today },
  );
});

it("the example week: 189,00 €, Courses 34,50 € sur 35 €, two hors plan, next week, the balance, the month", async () => {
  const review = await getCheckIn(t.db, { week: today }, { today });
  expect(review.week).toEqual({ start: "2026-12-07", end: "2026-12-13" });
  expect(review.spent).toBe(18900);
  expect(review.weeklyLines).toEqual([
    { lineId: L.courses, planned: 3500, spent: 3450 },
  ]);
  expect(review.unplanned.map((tx) => [tx.id, tx.amount, tx.date])).toEqual([
    [T.pharmacie, 740, "2026-12-09"],
    [boulangerie, 420, "2026-12-12"],
  ]);
  expect(
    review.dueNextWeek.map((d) => [
      d.lineId,
      d.planned,
      d.dueDate,
      d.automatic,
    ]),
  ).toEqual([
    [L.netflix, 1349, "2026-12-15", true],
    [L.pretEtudiant, 9500, "2026-12-15", true],
  ]);
  expect(review.balanceCheck).toEqual({
    accountId: A.compteCourant,
    balance: 139516,
  });
  expect(review.monthReminder).toEqual({
    month: "2026-12",
    leftToSpend: 76575,
    forecast: 50045, // 76575 − 26530 still planned
    perDay: 2175,
    monthEnd: "2027-01-04",
  });
  expect(review.straddle).toBeNull();
  expect(review.firstWeek).toBeNull();
  expect(review.doneAt).toBeNull();
});

it("Home's banner on Sunday 19:05 carries the week's 189,00 €; gone once done", async () => {
  const now = new Date("2026-12-13T18:05:00.000Z");
  const summary = await getMonthSummary(t.db, "2026-12" as MonthKey, today, {
    now,
  });
  expect(summary.checkIn).toEqual({ week: "2026-12-07", spent: 18900 });
  await markCheckInDone(t.db, { week: today }, { now });
  const after = await getMonthSummary(t.db, "2026-12" as MonthKey, today, {
    now,
  });
  expect(after.checkIn).toBeNull();
});

it("Monday 11 January reviews 4 → 10 January: a hors plan expense on the 4th (counting for décembre) is in spent and unplanned", async () => {
  const monday = "2027-01-11" as IsoDate;
  const week = "2027-01-04" as IsoDate;
  const before = await getCheckIn(t.db, { week }, { today: monday });
  const cadeau = newId();
  await upsertTransaction(
    t.db,
    cadeau,
    expense({ amount: 2500 as Cents, date: week, name: "Cadeau" }),
    { today: monday },
  );
  const review = await getCheckIn(t.db, { week }, { today: monday });
  expect(review.week).toEqual({ start: week, end: "2027-01-10" });
  expect(review.spent).toBe(before.spent + 2500);
  expect(review.unplanned.map((tx) => tx.id)).toContain(cadeau);
  // Home's banner that Monday (reminder Sunday 19:00) is for the same week.
  const summary = await getMonthSummary(t.db, "2027-01" as MonthKey, monday, {
    now: new Date("2027-01-11T09:00:00.000Z"),
  });
  expect(summary.checkIn).toEqual({ week, spent: review.spent });
});

it("the balance check is settings' default account, with its real balance, not the first current account's", async () => {
  // Compte joint: a second current account, after Compte courant, with a
  // row from 2025, older than any month the engine is given.
  const joint = newId();
  const [courant] = exampleWorld.accounts;
  if (!courant) throw new Error("no account");
  await t.db.insert(schema.accounts).values({
    ...courant,
    id: joint,
    name: "Compte joint",
    startingBalance: 50000,
    startingDate: "2025-01-01" as IsoDate,
    sortOrder: 6,
  });
  await upsertTransaction(
    t.db,
    newId(),
    expense({
      amount: 1000 as Cents,
      date: "2025-03-01" as IsoDate,
      accountId: joint,
      name: "Ancien",
    }),
    { today },
  );
  await t.db.update(schema.settings).set({ defaultAccountId: joint });
  const review = await getCheckIn(t.db, { week: today }, { today });
  expect(review.balanceCheck).toEqual({ accountId: joint, balance: 49000 });
});
