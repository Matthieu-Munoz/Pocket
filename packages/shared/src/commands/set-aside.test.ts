// Ported from the service's instalments-set-asides.test.ts (the set-aside
// half): written whole (pot, bill, savings line) or not at all.
import { beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { SetAsideRequest } from "../api/lines";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { TestStore } from "../views/testing";

const A = X.accounts;
const P = X.pots;
const G = X.groups;
const L = X.lines;
let n = 0;
const freshId = () =>
  `0193a5b2-7c00-7000-8000-00000b${(n++).toString(16).padStart(6, "0")}` as Id;
const unknown = "0193a5b2-7c00-7000-8000-00000000dead" as Id;

let s: TestStore;
beforeEach(() => {
  s = new TestStore(exampleWorld, "2026-12-10" as IsoDate);
});
const counts = () => ({
  lines: s.all("line").length,
  pots: s.all("pot").length,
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
const run = (body: SetAsideRequest) => s.run({ type: "setAside.create", body });

describe("setAside.create", () => {
  it("350 € yearly in juillet, a new pot in Livret A, 29,17 € from août: the pot, the bill and the savings line", () => {
    const res = s.ok({ type: "setAside.create", body: setAside() });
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
    expect(s.get("line", res.bill.id)).toEqual(res.bill);
    expect(s.get("line", res.savings.id)).toEqual(res.savings);
  });

  it("an existing pot: its target becomes the bill's next occurrence", () => {
    const res = s.ok({
      type: "setAside.create",
      body: setAside({ pot: { potId: P.epargneGenerale } }),
    });
    expect(res.pot).toMatchObject({
      id: P.epargneGenerale,
      name: "Épargne générale",
      targetAmount: 35000,
      targetMonth: "2027-07",
    });
    expect(res.savings.name).toBe("Épargne générale");
    expect(res.bill.paidFromPotId).toBe(P.epargneGenerale);
  });

  it("all or nothing: a bad group id leaves no pot and no line", () => {
    const before = counts();
    expect(run(setAside({ savingsGroupId: unknown }))).toMatchObject({
      error: "not_found",
    });
    expect(counts()).toEqual(before);
  });

  it("a new pot outside a savings account is a 409, and nothing is written", () => {
    const before = counts();
    expect(
      run(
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
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.potNeedsSavingsAccount,
    });
    expect(counts()).toEqual(before);
  });

  it("an unknown pot is a 404", () => {
    expect(run(setAside({ pot: { potId: unknown } }))).toMatchObject({
      error: "not_found",
    });
  });
});

describe("setAside.create: client ids and the line it replaces", () => {
  const withIds = (fields: Partial<SetAsideRequest> = {}) =>
    setAside({
      billId: freshId(),
      savingsLineId: freshId(),
      replacesLineId: L.loyer,
      pot: { potId: P.voyage },
      ...fields,
    });
  const newPot = () => ({
    newPot: {
      id: freshId(),
      accountId: A.livretA,
      name: "Provision assurance auto",
      icon: "savings",
      startingBalance: 0,
    },
  });

  it("archives the line it replaces in the same write set", () => {
    const res = s.ok({ type: "setAside.create", body: withIds() });
    expect(s.get("line", L.loyer)?.archivedAt).not.toBeNull();
    expect(res.bill.archivedAt).toBeNull();
    expect(res.savings.archivedAt).toBeNull();
  });

  it("keeps the client's ids for the bill and the savings line", () => {
    const body = withIds();
    const res = s.ok({ type: "setAside.create", body });
    expect(res.bill.id).toBe(body.billId);
    expect(res.savings.id).toBe(body.savingsLineId);
  });

  it("a replay gives one bill, one savings line, one pot, the old bill archived once", () => {
    const body = withIds();
    const before = counts();
    const first = s.ok({ type: "setAside.create", body });
    const archivedAt = s.get("line", L.loyer)?.archivedAt;
    expect(archivedAt).not.toBeNull();
    s.at("2026-12-11" as IsoDate);
    expect(run(body)).toEqual({ writes: [], result: first, notes: [] });
    expect(counts()).toEqual({ lines: before.lines + 2, pots: before.pots });
    expect(s.get("line", L.loyer)?.archivedAt).toBe(archivedAt);
  });

  it("a new pot's replay gives the same pot, bill and savings line", () => {
    const body = withIds({ pot: newPot() });
    const before = counts();
    const first = s.ok({ type: "setAside.create", body });
    expect(run(body)).toEqual({ writes: [], result: first, notes: [] });
    expect(first.pot.id).toBe("newPot" in body.pot ? body.pot.newPot.id : null);
    expect(counts()).toEqual({
      lines: before.lines + 2,
      pots: before.pots + 1,
    });
  });

  it("a different body under the same ids returns the stored set-aside", () => {
    const body = withIds();
    const first = s.ok({ type: "setAside.create", body });
    expect(run({ ...body, billAmount: 60000, monthlyAmount: 5000 })).toEqual({
      writes: [],
      result: first,
      notes: [],
    });
  });

  it("all or nothing: a bad group leaves the old line live", () => {
    const before = counts();
    expect(run(withIds({ savingsGroupId: unknown }))).toMatchObject({
      error: "not_found",
    });
    expect(counts()).toEqual(before);
    expect(s.get("line", L.loyer)?.archivedAt).toBeNull();
  });

  it("an unknown line to replace is a 404, and nothing is written", () => {
    const before = counts();
    expect(
      run(withIds({ replacesLineId: unknown, pot: newPot() })),
    ).toMatchObject({ error: "not_found" });
    expect(counts()).toEqual(before);
  });
});
