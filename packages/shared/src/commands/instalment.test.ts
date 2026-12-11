// Ported from the service's instalments-set-asides.test.ts (the instalment
// half): one bill line whose schedule plans every payment to the cent.
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import type { InstalmentRequest } from "../api/lines";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { TestStore } from "../views/testing";

const A = X.accounts;
const G = X.groups;
let s: TestStore;
beforeEach(() => {
  s = new TestStore(exampleWorld, "2026-12-10" as IsoDate);
});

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
const create = (fields: Partial<InstalmentRequest> = {}) =>
  s.run({ type: "instalment.create", body: instalment(fields) });

describe("instalment.create", () => {
  it("899,99 € in 4 from janvier: one automatic bill line, 225 € each, no override", () => {
    const res = s.ok({ type: "instalment.create", body: instalment() });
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
    expect(
      s.all("lineOverride").filter((o) => o.lineId === res.line.id),
    ).toEqual([]);
  });

  it("a count the ceil rule can't honour (2,00 € in 120) is a 400, nothing written", () => {
    const before = s.all("line").length;
    expect(create({ total: 200, count: 120 })).toEqual({
      error: "invalid",
      message: ERROR_MESSAGES.invalid,
    });
    expect(s.all("line")).toHaveLength(before);
  });

  it("_Chaque paiement_ 300, 300, 300, 250: amount 300 and one override (avril 250)", () => {
    const res = s.ok({
      type: "instalment.create",
      body: instalment({
        total: 115000,
        count: undefined,
        payments: [30000, 30000, 30000, 25000],
      }),
    });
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

  it("_Chaque paiement_: the most frequent payment is the amount (ties: the first)", () => {
    const tie = s.ok({
      type: "instalment.create",
      body: instalment({
        total: 100000,
        count: undefined,
        payments: [20000, 30000, 20000, 30000],
      }),
    });
    expect(tie.line.amount).toBe(20000);
    expect(tie.overrides.map((o) => [o.month, o.amount])).toEqual([
      ["2027-02", 30000],
      ["2027-04", 30000],
    ]);
  });

  it("_Chaque paiement_ with a smaller first payment: the last month keeps its own payment too", () => {
    const res = s.ok({
      type: "instalment.create",
      body: instalment({
        total: 115000,
        count: undefined,
        payments: [25000, 30000, 30000, 30000],
      }),
    });
    expect(res.line.amount).toBe(30000);
    expect(res.overrides.map((o) => [o.month, o.amount])).toEqual([
      ["2027-01", 25000],
      ["2027-04", 30000],
    ]);
  });

  it("the same id twice gives one line, and the replay writes nothing", () => {
    const id = "0193a5b2-7c00-7000-8000-00000000abcd" as Id;
    const first = s.ok({ type: "instalment.create", body: instalment({ id }) });
    expect(create({ id })).toEqual({ writes: [], result: first, notes: [] });
  });

  it("an unknown group is a 404 and writes nothing", () => {
    const before = s.all("line").length;
    expect(
      create({ groupId: "0193a5b2-7c00-7000-8000-00000000dead" as Id }),
    ).toMatchObject({ error: "not_found" });
    expect(s.all("line")).toHaveLength(before);
  });
});
