// An instalment purchase on an account whose month changes day (owner round 3,
// M1b): every payment once, in order, and the line archived only once the
// month of its last payment is closed.
import { describe, expect, it } from "vitest";
import type { InstalmentRequest } from "../api/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { addMonths } from "../engine/calendar";
import { instalmentProgress } from "../engine/pots";
import {
  dueDate,
  instalmentDraftCalendar,
  instalmentMonths,
  lastMonthOf,
  plannedAmount,
} from "../engine/schedule";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { ownMonthExpense } from "../fixtures/own-month";
import { monthInputFor } from "../views/month-input";
import { TestStore } from "../views/testing";

const CARD = X.accounts.carteTitresRestaurant;
const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const FEB = "2027-02" as MonthKey;
const d = (date: string) => date as IsoDate;

/** Today 15 December, the budget on the 5th; due on the 3rd, so décembre's is 3 January. */
function purchase(fields: Partial<InstalmentRequest>) {
  const s = new TestStore(exampleWorld, d("2026-12-15"));
  const { line } = s.ok({
    type: "instalment.create",
    body: {
      name: "Canapé",
      groupId: X.groups.logement,
      firstMonth: DEC,
      dueDay: 3,
      accountId: CARD,
      ...fields,
    } as InstalmentRequest,
  });
  return { s, id: line.id };
}

/** Each payment as the plan has it: its month, its date, its amount. */
function payments(s: TestStore, id: Id) {
  const line = s.get("line", id);
  if (!line) throw new Error("no line");
  const ctx = monthInputFor(s.state, DEC);
  return instalmentMonths(line, ctx).map((month) => [
    month,
    dueDate(line, month, ctx),
    plannedAmount(line, month, ctx),
  ]);
}

describe("_Chaque paiement_ 300, 200, 50 and 50 €, the account's day changed", () => {
  const was = [
    [DEC, "2027-01-03", 30000],
    [JAN, "2027-02-03", 20000],
    [FEB, "2027-03-03", 5000],
    ["2027-03", "2027-04-03", 5000],
  ];
  const uneven = () =>
    purchase({ total: 60000, payments: [30000, 20000, 5000, 5000] });

  it("as created", () => {
    const { s, id } = uneven();
    expect(payments(s, id)).toEqual(was);
  });

  describe("by account.monthStart", () => {
    const setDay = (s: TestStore, startDay: number | null) =>
      s.ok({
        type: "account.monthStart",
        id: CARD,
        body: { startDay },
      });

    it("every payment once, in order, on the same dates; and back", () => {
      const { s, id } = uneven();
      // Novembre is closed: the 2nd starts in janvier, décembre has no 3rd.
      setDay(s, 2);
      expect(payments(s, id)).toEqual([
        [JAN, "2027-01-03", 30000],
        [FEB, "2027-02-03", 20000],
        ["2027-03", "2027-03-03", 5000],
        ["2027-04", "2027-04-03", 5000],
      ]);
      setDay(s, null);
      expect(payments(s, id)).toEqual(was);
    });

    it("with the first one paid: it stays paid, the three others follow", () => {
      const { s, id } = uneven();
      s.at(d("2027-01-03"));
      s.put(
        "transaction",
        ownMonthExpense({
          date: d("2027-01-03"),
          lineId: id,
          amount: 30000,
          countsFor: DEC,
        }),
      );
      setDay(s, 2);
      const line = s.get("line", id);
      if (!line) throw new Error("no line");
      const progress = instalmentProgress(line, monthInputFor(s.state, JAN));
      expect(progress.payments.map((p) => [p.amount, p.settled])).toEqual([
        [30000, true],
        [20000, false],
        [5000, false],
        [5000, false],
      ]);
      expect(progress).toMatchObject({ made: 1, paid: 30000, toPay: 30000 });
    });
  });
});

describe("month.close archives an instalment with its last payment's month", () => {
  const close = (s: TestStore, month: MonthKey, today: string) =>
    s.at(d(today)).ok({
      type: "month.close",
      month,
      body: { leftoverChoice: { kind: "carry" } },
    }).close.effects.archivedLineIds;

  it("labels the draft by occurrence, with and without a shortened month", () => {
    const s = new TestStore(exampleWorld, d("2026-12-15"));
    const card = s.get("account", CARD);
    const draft = { accountId: CARD, count: "4", firstMonth: DEC, dueDay: "3" };
    const read = () =>
      instalmentDraftCalendar(draft, monthInputFor(s.state, DEC));
    expect(read()).toEqual({
      months: [DEC, JAN, FEB, "2027-03"],
      firstCounts: true,
    });
    s.put("account", {
      ...card,
      monthStart: [{ fromMonth: FEB, startDay: 2 }],
    });
    expect(read()).toEqual({
      months: [DEC, FEB, "2027-03", "2027-04"],
      firstCounts: true,
    });
    s.put("account", {
      ...card,
      monthStart: [{ fromMonth: JAN, startDay: 2 }],
    });
    expect(read()).toEqual({
      months: [JAN, FEB, "2027-03", "2027-04"],
      firstCounts: false,
    });
  });

  it("the last payment moved one month past the stored end: the line waits for it", () => {
    const { s, id } = purchase({ total: 60000, count: 2 });
    const card = s.get("account", CARD);
    // 5 until janvier, then 2: janvier has no 3rd, 3 February is février's.
    s.put("account", {
      ...card,
      monthStart: [{ fromMonth: FEB, startDay: 2 }],
    });
    const line = s.get("line", id);
    if (!line) throw new Error("no line");
    expect(line.endMonth).toBe(JAN);
    expect(lastMonthOf(line, monthInputFor(s.state, JAN))).toBe(FEB);

    s.put(
      "transaction",
      ownMonthExpense({
        date: d("2027-01-03"),
        lineId: id,
        amount: 30000,
        countsFor: DEC,
      }),
    );
    expect(close(s, DEC, "2027-01-10")).toEqual([]);
    expect(close(s, JAN, "2027-02-10")).toEqual([]);
    expect(s.get("line", id)?.archivedAt).toBeNull();
    expect(payments(s, id).at(-1)).toEqual([FEB, "2027-02-03", 30000]);
    expect(close(s, FEB, "2027-03-10")).toEqual([id]);
  });

  it("no account setting: with its stored end's month, as before", () => {
    const { s, id } = purchase({ total: 60000, count: 2 });
    expect(close(s, DEC, "2027-01-10")).toEqual([]);
    expect(close(s, JAN, "2027-02-10")).toEqual([id]);
  });
});

describe("an uneven purchase entered after the account's day changed", () => {
  it.each([
    [10000, 30000, 10000, 10000],
    [30000, 10000, 15000, 5000],
    [10000, 10000, 10000, 30000],
  ])("keeps the payments in order (%i, %i, %i, %i)", (...amounts) => {
    const s = new TestStore(exampleWorld, d("2026-12-15"));
    s.ok({ type: "account.monthStart", id: CARD, body: { startDay: 2 } });
    const { line } = s.ok({
      type: "instalment.create",
      body: {
        name: "Canapé",
        groupId: X.groups.logement,
        accountId: CARD,
        firstMonth: DEC,
        dueDay: 3,
        total: 60000,
        payments: amounts,
      },
    });
    const expected = amounts.map((amount, i) => [
      addMonths(JAN, i),
      `2027-0${i + 1}-03`,
      amount,
    ]);
    expect(payments(s, line.id)).toEqual(expected);
    s.ok({ type: "account.monthStart", id: CARD, body: { startDay: null } });
    expect(payments(s, line.id)).toEqual(
      amounts.map((amount, i) => [
        addMonths(DEC, i),
        `2027-0${i + 1}-03`,
        amount,
      ]),
    );
  });
});
