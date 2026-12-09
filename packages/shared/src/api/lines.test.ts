// POST lines/set-aside's client ids and the line it replaces (review of wave
// 4b: a set-aside lands with its archive, and a retry never writes twice).
import { describe, expect, it } from "vitest";
import { exampleIds as I } from "../fixtures/example-world";
import { setAsideRequestSchema } from "./lines";

const body = {
  billName: "Assurance auto",
  billAmount: 35000,
  frequency: "yearly",
  billMonth: "2027-07",
  billDueDay: 30,
  billGroupId: I.groups.transport,
  savingsGroupId: I.groups.epargne,
  accountId: I.accounts.compteCourant,
  pot: { potId: I.pots.voyage },
  monthlyAmount: 2917,
  fromMonth: "2026-08",
  savingsDueDay: 30,
};

describe("setAsideRequestSchema", () => {
  it("takes the bill's and the savings line's ids, and the line it replaces", () => {
    const parsed = setAsideRequestSchema.parse({
      ...body,
      billId: I.lines.loyer,
      savingsLineId: I.lines.assuranceAuto,
      replacesLineId: I.lines.assuranceAuto,
    });
    expect(parsed).toMatchObject({
      billId: I.lines.loyer,
      savingsLineId: I.lines.assuranceAuto,
      replacesLineId: I.lines.assuranceAuto,
    });
  });

  it("all three stay optional", () => {
    const parsed = setAsideRequestSchema.parse(body);
    expect(parsed.billId).toBeUndefined();
    expect(parsed.savingsLineId).toBeUndefined();
    expect(parsed.replacesLineId).toBeUndefined();
  });

  it("an id that isn't one is refused", () => {
    expect(
      setAsideRequestSchema.safeParse({ ...body, billId: "nope" }).success,
    ).toBe(false);
    expect(
      setAsideRequestSchema.safeParse({ ...body, replacesLineId: 3 }).success,
    ).toBe(false);
  });
});
