// POST lines/instalment and POST lines/set-aside (phase 4 plan, Task A3),
// called through their route modules: statuses and bodies that parse with
// the contract.
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  ERROR_MESSAGES,
  newId,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { insertExampleWorld } from "@/server/services/transactions.fixture";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

type Handler = (request: Request) => Promise<Response>;

const ROUTES = {
  linesInstalment: () => import("./instalment/route"),
  linesSetAside: () => import("./set-aside/route"),
} satisfies Partial<Record<ApiRouteName, () => Promise<unknown>>>;

async function call(
  key: keyof typeof ROUTES,
  body: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const route = apiRoutes[key];
  const mod = (await ROUTES[key]()) as Record<string, Handler | undefined>;
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const res = await handler(
    new Request(`http://localhost:3000${route.path}`, {
      method: route.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: await res.json() };
}

const A = exampleIds.accounts;
const G = exampleIds.groups;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertExampleWorld(t.db, { transactions: false });
});

const instalment = {
  name: "Canapé",
  groupId: G.logement,
  total: 89999,
  count: 4,
  firstMonth: "2027-01",
  dueDay: 8,
  accountId: A.compteCourant,
};

describe("POST lines/instalment", () => {
  it("201, then 200 with the same line for the same id", async () => {
    const id = newId();
    const first = await call("linesInstalment", { ...instalment, id });
    expect(first.status).toBe(201);
    const body = apiRoutes.linesInstalment.response.parse(first.json);
    expect(body.line).toMatchObject({ id, amount: 22500, endMonth: "2027-04" });
    expect(body.overrides).toEqual([]);
    const again = await call("linesInstalment", { ...instalment, id });
    expect(again.status).toBe(200);
    expect(again.json).toEqual(first.json);
  });

  it("a split the ceil rule can't honour is a 400 invalid", async () => {
    const res = await call("linesInstalment", {
      ...instalment,
      total: 200,
      count: 120,
    });
    expect(res).toEqual({
      status: 400,
      json: { error: { code: "invalid", message: ERROR_MESSAGES.invalid } },
    });
  });
});

describe("POST lines/set-aside", () => {
  it("201 with the bill, the savings line and the pot", async () => {
    const res = await call("linesSetAside", {
      billName: "Assurance habitation",
      billAmount: 35000,
      frequency: "yearly",
      billMonth: "2027-07",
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
      fromMonth: "2026-08",
      savingsDueDay: 28,
    });
    expect(res.status).toBe(201);
    const body = apiRoutes.linesSetAside.response.parse(res.json);
    expect(body.bill.paidFromPotId).toBe(body.pot.id);
    expect(body.savings.potId).toBe(body.pot.id);
    expect(body.pot.targetAmount).toBe(35000);
  });

  it("201, then 200 with the same set-aside for the same ids; the line it replaces archived", async () => {
    const request = {
      billId: newId(),
      savingsLineId: newId(),
      replacesLineId: exampleIds.lines.loyer,
      billName: "Assurance habitation",
      billAmount: 35000,
      frequency: "yearly",
      billMonth: "2027-07",
      billDueDay: 30,
      billGroupId: G.logement,
      savingsGroupId: G.epargne,
      accountId: A.compteCourant,
      pot: { potId: exampleIds.pots.voyage },
      monthlyAmount: 2917,
      fromMonth: "2026-08",
      savingsDueDay: 28,
    };
    const first = await call("linesSetAside", request);
    expect(first.status).toBe(201);
    const again = await call("linesSetAside", request);
    expect(again.status).toBe(200);
    expect(again.json).toEqual(first.json);
    const old = await t.db.query.lines.findFirst({
      where: (l, { eq }) => eq(l.id, exampleIds.lines.loyer),
    });
    expect(old?.archivedAt).not.toBeNull();
  });
});
