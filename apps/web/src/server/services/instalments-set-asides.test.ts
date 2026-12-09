// Instalment purchases and set-asides created from Plan (phase 4 plan, Task
// A3; Decisions: instalment route, set-aside route; Review Focus 4): one
// bill line whose schedule plans every payment to the cent, and a set-aside
// written whole (pot, bill, savings line) or not at all.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type InstalmentRequest,
  newId,
  type SetAsideRequest,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import {
  createInstalment,
  createInstalmentOnce,
  createSetAside,
  createSetAsideOnce,
} from "./lines";
import { insertExampleWorld } from "./transactions.fixture";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const G = exampleIds.groups;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertExampleWorld(t.db, { transactions: false });
});

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

const count = async (table: typeof schema.lines | typeof schema.pots) =>
  (await t.db.select({ id: table.id }).from(table)).length;

const instalment = (fields: Partial<InstalmentRequest> = {}) =>
  ({
    name: "Canapé",
    groupId: G.logement,
    total: 89999,
    count: 4,
    firstMonth: "2027-01",
    dueDay: 8,
    accountId: A.compteCourant,
    ...fields,
  }) as InstalmentRequest;

describe("POST lines/instalment", () => {
  it("899,99 € in 4 from janvier: one automatic bill line, 225 € each, no override", async () => {
    const res = await createInstalment(t.db, instalment());
    expect(res.line).toMatchObject({
      name: "Canapé",
      kind: "bill",
      groupId: G.logement,
      amount: 22500,
      frequency: "monthly",
      instalmentTotal: 89999,
      instalmentCount: 4,
      startMonth: "2027-01",
      anchorMonth: "2027-01",
      endMonth: "2027-04",
      dueDay: 8,
      automatic: true,
      defaultAccountId: A.compteCourant,
      paidFromPotId: null,
      archivedAt: null,
    });
    expect(res.overrides).toEqual([]);
    const overrides = await t.db
      .select()
      .from(schema.lineOverrides)
      .where(sql`${schema.lineOverrides.lineId} = ${res.line.id}`);
    expect(overrides).toEqual([]);
  });

  it("a count the ceil rule can't honour (2,00 € in 120) is a 400, not a 500", async () => {
    const before = await count(schema.lines);
    const error = await rejection(
      createInstalment(t.db, instalment({ total: 200, count: 120 })),
    );
    expect(error).toMatchObject({
      status: 400,
      code: "invalid",
      message: ERROR_MESSAGES.invalid,
    });
    expect(await count(schema.lines)).toBe(before);
  });

  it("_Chaque paiement_ 300, 300, 300, 250: amount 300 and one override (avril 250)", async () => {
    const res = await createInstalment(
      t.db,
      instalment({
        total: 115000,
        count: undefined,
        payments: [30000, 30000, 30000, 25000],
      }),
    );
    expect(res.line).toMatchObject({
      amount: 30000,
      instalmentTotal: 115000,
      instalmentCount: 4,
      startMonth: "2027-01",
      endMonth: "2027-04",
    });
    expect(res.overrides.map((o) => [o.month, o.amount])).toEqual([
      ["2027-04", 25000],
    ]);
  });

  it("_Chaque paiement_: the most frequent payment is the amount (ties: the first)", async () => {
    const tie = await createInstalment(
      t.db,
      instalment({
        total: 100000,
        count: undefined,
        payments: [20000, 30000, 20000, 30000],
      }),
    );
    expect(tie.line.amount).toBe(20000);
    expect(tie.overrides.map((o) => [o.month, o.amount])).toEqual([
      ["2027-02", 30000],
      ["2027-04", 30000],
    ]);
  });

  it("_Chaque paiement_ with a smaller first payment: the last month keeps its own payment too", async () => {
    // The schedule would plan the last month at the remainder (250 €): its
    // payment (300 €) is written as an override so the plan matches.
    const res = await createInstalment(
      t.db,
      instalment({
        total: 115000,
        count: undefined,
        payments: [25000, 30000, 30000, 30000],
      }),
    );
    expect(res.line.amount).toBe(30000);
    expect(res.overrides.map((o) => [o.month, o.amount])).toEqual([
      ["2027-01", 25000],
      ["2027-04", 30000],
    ]);
  });

  it("the same id twice gives one line", async () => {
    const id = newId();
    const first = await createInstalmentOnce(t.db, instalment({ id }));
    expect(first.created).toBe(true);
    const again = await createInstalmentOnce(t.db, instalment({ id }));
    expect(again.created).toBe(false);
    expect(again.response).toEqual(first.response);
    const rows = await t.db
      .select()
      .from(schema.lines)
      .where(sql`${schema.lines.id} = ${id}`);
    expect(rows).toHaveLength(1);
  });

  it("an unknown group is a 404 and writes nothing", async () => {
    const before = await count(schema.lines);
    const error = await rejection(
      createInstalment(t.db, instalment({ groupId: newId() })),
    );
    expect(error.status).toBe(404);
    expect(await count(schema.lines)).toBe(before);
  });
});

const setAside = (fields: Partial<SetAsideRequest> = {}): SetAsideRequest => ({
  billName: "Assurance habitation",
  billAmount: 35000,
  frequency: "yearly",
  billMonth: "2027-07" as SetAsideRequest["billMonth"],
  billDueDay: 30,
  billGroupId: G.logement,
  savingsGroupId: G.epargne,
  accountId: A.compteCourant,
  pot: {
    newPot: {
      accountId: A.livretA,
      name: "Provision assurance habitation",
      icon: "home",
      startingBalance: 0,
    },
  },
  monthlyAmount: 2917,
  fromMonth: "2026-08" as SetAsideRequest["fromMonth"],
  savingsDueDay: 28,
  ...fields,
});

describe("POST lines/set-aside", () => {
  it("350 € yearly in juillet, a new pot in Livret A, 29,17 € from août: the pot, the bill and the savings line", async () => {
    const res = await createSetAside(t.db, setAside());
    expect(res.pot).toMatchObject({
      accountId: A.livretA,
      name: "Provision assurance habitation",
      startingBalance: 0,
      targetAmount: 35000,
      targetMonth: "2027-07",
      archivedAt: null,
    });
    expect(res.bill).toMatchObject({
      name: "Assurance habitation",
      kind: "bill",
      groupId: G.logement,
      amount: 35000,
      frequency: "yearly",
      anchorMonth: "2027-07",
      dueDay: 30,
      automatic: true,
      paidFromPotId: res.pot.id,
      defaultAccountId: A.compteCourant,
    });
    expect(res.bill.startMonth <= "2027-07").toBe(true);
    expect(res.savings).toMatchObject({
      name: "Provision assurance habitation",
      kind: "savings",
      groupId: G.epargne,
      amount: 2917,
      frequency: "monthly",
      startMonth: "2026-08",
      dueDay: 28,
      automatic: false,
      potId: res.pot.id,
      defaultAccountId: A.compteCourant,
    });
    const stored = await t.db
      .select()
      .from(schema.lines)
      .where(sql`${schema.lines.id} in (${res.bill.id}, ${res.savings.id})`);
    expect(stored).toHaveLength(2);
  });

  it("an existing pot: its target becomes the bill's next occurrence", async () => {
    const res = await createSetAside(
      t.db,
      setAside({ pot: { potId: P.epargneGenerale } }),
    );
    expect(res.pot).toMatchObject({
      id: P.epargneGenerale,
      name: "Épargne générale",
      targetAmount: 35000,
      targetMonth: "2027-07",
    });
    expect(res.savings.name).toBe("Épargne générale");
    expect(res.bill.paidFromPotId).toBe(P.epargneGenerale);
  });

  it("all or nothing: a bad group id leaves no pot and no line", async () => {
    const pots = await count(schema.pots);
    const lines = await count(schema.lines);
    const error = await rejection(
      createSetAside(t.db, setAside({ savingsGroupId: newId() })),
    );
    expect(error.status).toBe(404);
    expect(await count(schema.pots)).toBe(pots);
    expect(await count(schema.lines)).toBe(lines);
  });

  it("a new pot outside a savings account is a 409, and nothing is written", async () => {
    const pots = await count(schema.pots);
    const lines = await count(schema.lines);
    const error = await rejection(
      createSetAside(
        t.db,
        setAside({
          pot: {
            newPot: {
              accountId: A.compteCourant,
              name: "Provision",
              icon: "home",
              startingBalance: 0,
            },
          },
        }),
      ),
    );
    expect(error).toMatchObject({
      status: 409,
      message: CONFLICT_MESSAGES.potNeedsSavingsAccount,
    });
    expect(await count(schema.pots)).toBe(pots);
    expect(await count(schema.lines)).toBe(lines);
  });

  it("an unknown pot is a 404", async () => {
    const error = await rejection(
      createSetAside(t.db, setAside({ pot: { potId: newId() } })),
    );
    expect(error.status).toBe(404);
  });
});

describe("POST lines/set-aside: client ids and the line it replaces", () => {
  const L = exampleIds.lines;
  const lineRow = async (id: string) =>
    (
      await t.db
        .select()
        .from(schema.lines)
        .where(sql`${schema.lines.id} = ${id}`)
    )[0];
  const withIds = (fields: Partial<SetAsideRequest> = {}) =>
    setAside({
      billId: newId(),
      savingsLineId: newId(),
      replacesLineId: L.loyer,
      pot: { potId: P.voyage },
      ...fields,
    });

  it("archives the line it replaces in the same write, as the archive route does", async () => {
    const res = await createSetAside(t.db, withIds());
    const old = await lineRow(L.loyer);
    expect(old?.archivedAt).not.toBeNull();
    expect(res.bill.archivedAt).toBeNull();
    expect(res.savings.archivedAt).toBeNull();
  });

  it("keeps the client's ids for the bill and the savings line", async () => {
    const body = withIds();
    const res = await createSetAside(t.db, body);
    expect(res.bill.id).toBe(body.billId);
    expect(res.savings.id).toBe(body.savingsLineId);
  });

  it("a replay gives one bill, one savings line, one pot, the old bill archived once", async () => {
    const body = withIds();
    const lines = await count(schema.lines);
    const pots = await count(schema.pots);
    const first = await createSetAsideOnce(t.db, body);
    expect(first.created).toBe(true);
    const archivedAt = (await lineRow(L.loyer))?.archivedAt;
    expect(archivedAt).not.toBeNull();
    const again = await createSetAsideOnce(t.db, body);
    expect(again.created).toBe(false);
    expect(again.response).toEqual(first.response);
    expect(await count(schema.lines)).toBe(lines + 2);
    expect(await count(schema.pots)).toBe(pots);
    expect((await lineRow(L.loyer))?.archivedAt).toEqual(archivedAt);
  });

  it("a new pot's replay gives the same pot, bill and savings line", async () => {
    const body = withIds({
      pot: {
        newPot: {
          id: newId(),
          accountId: A.livretA,
          name: "Provision assurance auto",
          icon: "savings",
          startingBalance: 0,
        },
      },
    });
    const lines = await count(schema.lines);
    const pots = await count(schema.pots);
    const first = await createSetAsideOnce(t.db, body);
    const again = await createSetAsideOnce(t.db, body);
    expect(again).toEqual({ response: first.response, created: false });
    expect(first.response.pot.id).toBe(
      "newPot" in body.pot ? body.pot.newPot.id : null,
    );
    expect(await count(schema.lines)).toBe(lines + 2);
    expect(await count(schema.pots)).toBe(pots + 1);
  });

  it("two at once: one set-aside, both answered with it", async () => {
    const body = withIds({
      pot: {
        newPot: {
          id: newId(),
          accountId: A.livretA,
          name: "Provision assurance auto",
          icon: "savings",
          startingBalance: 0,
        },
      },
    });
    const lines = await count(schema.lines);
    const [a, b] = await Promise.all([
      createSetAside(t.db, body),
      createSetAside(t.db, body),
    ]);
    expect(a).toEqual(b);
    expect(await count(schema.lines)).toBe(lines + 2);
  });

  it("a different body under the same ids returns the stored set-aside, as an instalment does", async () => {
    const body = withIds();
    const first = await createSetAsideOnce(t.db, body);
    const lines = await count(schema.lines);
    const again = await createSetAsideOnce(t.db, {
      ...body,
      billAmount: 60000,
      monthlyAmount: 5000,
    });
    expect(again).toEqual({ response: first.response, created: false });
    expect(await count(schema.lines)).toBe(lines);
  });

  it("all or nothing: a bad group leaves the old line live", async () => {
    const lines = await count(schema.lines);
    const error = await rejection(
      createSetAside(t.db, withIds({ savingsGroupId: newId() })),
    );
    expect(error.status).toBe(404);
    expect(await count(schema.lines)).toBe(lines);
    expect((await lineRow(L.loyer))?.archivedAt).toBeNull();
  });

  it("an unknown line to replace is a 404, and nothing is written", async () => {
    const lines = await count(schema.lines);
    const pots = await count(schema.pots);
    const error = await rejection(
      createSetAside(
        t.db,
        withIds({
          replacesLineId: newId(),
          pot: {
            newPot: {
              id: newId(),
              accountId: A.livretA,
              name: "Provision",
              icon: "savings",
              startingBalance: 0,
            },
          },
        }),
      ),
    );
    expect(error.status).toBe(404);
    expect(await count(schema.lines)).toBe(lines);
    expect(await count(schema.pots)).toBe(pots);
  });
});
