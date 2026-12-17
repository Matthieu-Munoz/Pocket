// An account changes its month (owner round 3, Task M3; design §4): which
// month the change starts in, and the open rows it places again. Review
// Focus 1 (a payment already logged is neither logged twice nor due again)
// and 3 (the month before is already closed).
import fc from "fast-check";
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { AccountMonthStart } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { changeAccountStart } from "../engine/account-months";
import type { MonthStartRule } from "../engine/calendar";
import { dueItems, leftToSpend } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { fixtureRecord } from "../fixtures/state-from-world";
import { idFor } from "../local/ids";
import { LocalStore } from "../local/store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  TestRelay,
  testProvider,
} from "../local/test-support";
import { RECORD_KINDS } from "../local/types";
import { recomputedLateChange } from "../views/services";
import { txRow } from "../views/testing";
import { materializeAutomatic } from "./automatic";
import { DEC, DEVICE_A, DEVICE_B, JAN, Ledger, NOV } from "./ledger.testkit";

const CARD = X.accounts.carteTitresRestaurant;
const CURRENT = X.accounts.compteCourant;
const L = X.lines;
const FEB = "2027-02" as MonthKey;
const MAR = "2027-03" as MonthKey;
const d = (date: string) => date as IsoDate;

describe("changeAccountStart", () => {
  const change = (o: {
    startDay: number | null;
    today?: string;
    first?: MonthKey;
    monthStart?: AccountMonthStart[];
    closed?: MonthKey[];
  }) =>
    changeAccountStart({
      monthStart: o.monthStart ?? [],
      base: [{ fromMonth: o.first ?? NOV, startDay: 5 }] as MonthStartRule[],
      closed: new Set(o.closed ?? []),
      today: d(o.today ?? "2026-12-15"),
      startDay: o.startDay,
    });

  it("the first month, an earlier day: from that month (the owner's case)", () => {
    expect(change({ startDay: 2, first: DEC })).toEqual([
      { fromMonth: DEC, startDay: 2 },
    ]);
  });

  it("the first month, a later day: from the next one", () => {
    expect(change({ startDay: 10, first: DEC })).toEqual([
      { fromMonth: JAN, startDay: 10 },
    ]);
  });

  it("the first month, back to the budget's day: at once, it begins where the budget's does", () => {
    const monthStart = [{ fromMonth: DEC, startDay: 2 }];
    expect(change({ startDay: null, first: DEC, monthStart })).toEqual([]);
    // Any other later day would leave 2 December in no month.
    expect(change({ startDay: 3, first: DEC, monthStart })).toEqual([
      ...monthStart,
      { fromMonth: JAN, startDay: 3 },
    ]);
  });

  it("the month before closed: from the next one; open: from this one", () => {
    expect(change({ startDay: 2, closed: [NOV] })).toEqual([
      { fromMonth: JAN, startDay: 2 },
    ]);
    expect(change({ startDay: 2 })).toEqual([{ fromMonth: DEC, startDay: 2 }]);
  });

  it("today's month is the account's own: 3 January is already janvier", () => {
    const monthStart = [{ fromMonth: DEC, startDay: 2 }];
    expect(change({ startDay: null, today: "2027-01-03", monthStart })).toEqual(
      [...monthStart, { fromMonth: JAN, startDay: null }],
    );
  });

  it("replaces a change still to come, and drops one that repeats the day before it", () => {
    const pending = [{ fromMonth: JAN, startDay: 2 }];
    const closed = [NOV];
    expect(change({ startDay: 7, monthStart: pending, closed })).toEqual([
      { fromMonth: JAN, startDay: 7 },
    ]);
    expect(change({ startDay: null, monthStart: pending, closed })).toEqual([]);
    const two = [
      { fromMonth: DEC, startDay: 2 },
      { fromMonth: FEB, startDay: 7 },
    ];
    expect(
      change({ startDay: 2, today: "2027-01-15", monthStart: two }),
    ).toEqual([{ fromMonth: DEC, startDay: 2 }]);
  });

  it("the day already set: nothing changes, whatever month today is in", () => {
    // 8 December is still novembre on the 10th's calendar.
    const monthStart = [{ fromMonth: DEC, startDay: 10 }];
    expect(change({ startDay: 10, today: "2026-12-08", monthStart })).toEqual(
      monthStart,
    );
    expect(change({ startDay: null })).toEqual([]);
  });
});

let ledger: Ledger;

/** Novembre open and the first month unless told otherwise; nothing carried. */
function open(first: MonthKey = NOV) {
  ledger = new Ledger(undefined, { today: d("2026-12-15") });
  for (const c of ledger.state.all("monthClose"))
    ledger.drop("monthClose", c.id);
  for (const c of ledger.state.all("carriedEntry")) {
    ledger.drop("carriedEntry", c.id);
  }
  for (const r of ledger.state.all("monthStartRule")) {
    ledger.drop("monthStartRule", r.id);
  }
  const id = idFor("monthStartRule", [first]);
  const at = "2026-11-01T08:00:00.000Z";
  ledger.put(
    fixtureRecord("monthStartRule", {
      id,
      fromMonth: first,
      startDay: 5,
      createdAt: at,
      updatedAt: at,
    }),
  );
}

/** The rent on the card, its rows gone: due on `dueDay`, automatic or not. */
function rent(changes: Partial<Line> = {}) {
  ledger.edit("line", L.loyer, {
    defaultAccountId: CARD,
    dueDay: 3,
    startMonth: NOV,
    ...changes,
  });
  for (const t of ledger.state.all("transaction")) {
    if (t.lineId === L.loyer) ledger.drop("transaction", t.id);
  }
}
const setDay = (startDay: number | null, id: Id = CARD) =>
  ledger.ok({ type: "account.monthStart", id, body: { startDay } });
const add = (
  date: string,
  fields: {
    lineId?: Id | null;
    countsFor?: MonthKey | null;
    accountId?: Id;
  } = {},
) => {
  const id = ledger.newId();
  ledger.ok({
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount: 2000,
      date: d(date),
      accountId: CARD,
      lineId: L.courses,
      ...fields,
    },
  });
  return id;
};
const pay = (month: MonthKey, date: string, lineId: Id = L.loyer) =>
  ledger.ok({
    type: "due.validate",
    body: { lineId, month, amount: 78000, accountId: CARD, date: d(date) },
  }).transaction.id;
const monthOf = (id: Id) => ledger.tx(id)?.countsFor;
const statusOf = (month: MonthKey, lineId: Id = L.loyer) =>
  dueItems(ledger.input(month), ledger.today).find((i) => i.lineId === lineId)
    ?.status;
const rentRows = () =>
  ledger
    .transactions()
    .filter((t) => t.lineId === L.loyer && t.deletedAt === null)
    .map((t) => [t.date, t.countsFor])
    .sort();

beforeEach(() => open());

describe("account.monthStart", () => {
  it("sets the day, from this month; answers the account", () => {
    const account = setDay(2);
    expect(account.monthStart).toEqual([{ fromMonth: DEC, startDay: 2 }]);
    expect(ledger.state.get("account", CARD)).toEqual(account);
  });

  it("the same day again writes nothing", () => {
    setDay(2);
    const again = ledger.run({
      type: "account.monthStart",
      id: CARD,
      body: { startDay: 2 },
    });
    expect(again).toMatchObject({ writes: [] });
  });

  it("refuses a loan, an unknown account, and a Pocket with no start day yet", () => {
    const run = (id: Id) =>
      ledger.refused({
        type: "account.monthStart",
        id,
        body: { startDay: 2 },
      });
    expect(run(X.accounts.pretAuto)).toEqual({
      error: "invalid",
      message: ERROR_MESSAGES.invalid,
    });
    expect(run(L.loyer).error).toBe("not_found");
    ledger.drop("monthStartRule", idFor("monthStartRule", [NOV]));
    expect(run(CARD).error).toBe("conflict");
  });

  it("create, patch, archive and unarchive keep it", () => {
    const { monthStart } = setDay(2);
    ledger.ok({ type: "account.patch", id: CARD, body: { name: "Carte" } });
    ledger.ok({ type: "account.archive", id: CARD });
    ledger.ok({ type: "account.unarchive", id: CARD });
    ledger.ok({
      type: "account.create",
      body: {
        id: CARD,
        name: "Carte",
        kind: "mealVoucher",
        startingBalance: 0,
        startingDate: d("2026-12-01"),
      },
    });
    expect(ledger.state.get("account", CARD)).toMatchObject({
      name: "Carte",
      monthStart,
    });
  });
});

describe("the open rows are placed again", () => {
  it("a row dated 3 December goes from novembre to décembre; another account's stays", () => {
    const courses = add("2026-12-03");
    const loose = add("2026-12-03", { lineId: null });
    const other = add("2026-12-03", { lineId: null, accountId: CURRENT });
    const before = add("2026-12-01");
    expect([courses, loose, other].map(monthOf)).toEqual([NOV, NOV, NOV]);
    setDay(2);
    expect([courses, loose, other, before].map(monthOf)).toEqual([
      DEC,
      DEC,
      NOV,
      NOV,
    ]);
  });

  it("a month chosen by hand and a before-Pocket row keep their month", () => {
    const byHand = add("2026-12-10", { countsFor: NOV });
    const id = ledger.newId();
    ledger.put(
      fixtureRecord(
        "transaction",
        txRow({
          id,
          accountId: CARD,
          lineId: L.courses,
          date: d("2026-12-03"),
          countsFor: NOV,
          beforePocket: true,
        }),
      ),
    );
    setDay(2);
    expect([byHand, id].map(monthOf)).toEqual([NOV, NOV]);
  });

  it("back to the budget's day on 3 January: that day's row returns to décembre", () => {
    setDay(2);
    ledger.today = d("2027-01-03");
    const row = add("2027-01-03");
    expect(monthOf(row)).toBe(JAN);
    expect(setDay(null).monthStart).toEqual([
      { fromMonth: DEC, startDay: 2 },
      { fromMonth: JAN, startDay: null },
    ]);
    expect(monthOf(row)).toBe(DEC);
  });

  it("a deleted row follows too, and stays deleted", () => {
    const row = add("2026-12-03");
    ledger.ok({ type: "transaction.delete", id: row });
    const { deletedAt } = ledger.tx(row) ?? {};
    setDay(2);
    expect(ledger.tx(row)).toMatchObject({ countsFor: DEC, deletedAt });
    expect(ledger.state.get("transaction", row)).toBeNull();
  });

  it("the undone repay of a row paid from a pot follows its month", () => {
    const id = ledger.newId();
    ledger.ok({
      type: "transaction.upsert",
      id,
      body: {
        type: "expense",
        amount: 2000,
        date: d("2026-12-03"),
        accountId: CARD,
        paidFromPotId: X.pots.voyage,
      },
    });
    expect(ledger.repaysOf(id).map((p) => p.sourceMonth)).toEqual([NOV]);
    setDay(2);
    expect(ledger.repaysOf(id).map((p) => p.sourceMonth)).toEqual([DEC]);
  });

  it("a new row reads its own calendar once the day is set", () => {
    setDay(2);
    expect(monthOf(add("2026-12-03"))).toBe(DEC);
    // The line decides, whichever account paid.
    expect(monthOf(add("2026-12-03", { accountId: CURRENT }))).toBe(DEC);
    expect(
      monthOf(add("2026-12-03", { accountId: CURRENT, lineId: null })),
    ).toBe(NOV);
    expect(monthOf(add("2026-12-03", { countsFor: NOV }))).toBe(NOV);
  });

  it("novembre closed: décembre keeps its first day, novembre doesn't move", () => {
    ledger = new Ledger(undefined, { today: d("2026-12-15") });
    const row = add("2026-12-03");
    const late = recomputedLateChange(ledger.state, NOV);
    const rows = ledger.transactions().filter((t) => t.date < "2026-12-05");
    expect(setDay(2).monthStart).toEqual([{ fromMonth: JAN, startDay: 2 }]);
    expect(recomputedLateChange(ledger.state, NOV)).toBe(late);
    expect(ledger.transactions().filter((t) => t.date < "2026-12-05")).toEqual(
      rows,
    );
    expect(monthOf(row)).toBe(NOV);
  });

  it("novembre closed with no late change: still 0", () => {
    ledger = new Ledger(undefined, { today: d("2026-12-15") });
    ledger.drop("transaction", X.transactions.horsPlanApresCloture);
    expect(recomputedLateChange(ledger.state, NOV)).toBe(0);
    setDay(2);
    expect(recomputedLateChange(ledger.state, NOV)).toBe(0);
  });
});

describe("a payment already made is neither logged twice nor due again", () => {
  it("an automatic rent of novembre, logged on 3 December", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-03");
    ledger.materialize();
    expect(rentRows()).toEqual([["2026-12-03", NOV]]);
    ledger.today = d("2026-12-15");
    setDay(2);
    ledger.materialize();
    expect(rentRows()).toEqual([["2026-12-03", DEC]]);
    expect(statusOf(NOV)).toBeUndefined();
    expect(statusOf(DEC)).toBe("settled");
    expect(
      ledger.transactions().find((t) => t.lineId === L.loyer),
    ).toMatchObject({
      id: idFor("transaction", [L.loyer, NOV]),
      occurrenceMonth: NOV,
    });
    // The next one comes on its day.
    ledger.today = d("2027-01-03");
    ledger.materialize();
    expect(rentRows()).toEqual([
      ["2026-12-03", DEC],
      ["2027-01-03", JAN],
    ]);
  });

  it.each([
    ["early, still in novembre's days", "2026-12-01"],
    ["on its day", "2026-12-03"],
    ["late, in décembre's days", "2026-12-09"],
  ])("validated %s: it settles décembre", (_, date) => {
    rent({ automatic: false });
    const id = pay(NOV, date);
    setDay(2);
    expect(monthOf(id)).toBe(DEC);
    expect([statusOf(NOV), statusOf(DEC)]).toEqual([undefined, "settled"]);
  });

  it("paid by hand, its month chosen by hand: the same payment isn't logged again", () => {
    rent({ automatic: true });
    const id = add("2026-12-09", { lineId: L.loyer, countsFor: NOV });
    setDay(2);
    ledger.materialize();
    expect(monthOf(id)).toBe(DEC);
    expect(rentRows()).toEqual([["2026-12-09", DEC]]);
  });

  describe("a rent typed by hand, its month chosen each time", () => {
    const typed = (date: string, countsFor: MonthKey) => {
      ledger.today = d(date);
      return add(date, { lineId: L.loyer, countsFor });
    };

    it.each([
      ["no end", {}],
      ["an end", { endMonth: "2027-06" as MonthKey }],
    ])("%s: the rows stay, and 3 January comes due", (_, changes) => {
      rent({ automatic: false, ...changes });
      const ids = [typed("2026-11-07", NOV), typed("2026-12-03", DEC)];
      ledger.today = d("2026-12-15");
      setDay(2);
      expect(ids.map(monthOf)).toEqual([NOV, DEC]);
      expect(statusOf(DEC)).toBe("settled");
      expect(statusOf(JAN)).toBe("upcoming");
      ledger.today = d("2027-01-10");
      expect(statusOf(JAN)).toBe("due");
    });

    it("an automatic line: 3 January is logged, once", () => {
      rent({ automatic: true });
      typed("2026-11-07", NOV);
      typed("2026-12-03", DEC);
      ledger.today = d("2026-12-15");
      setDay(2);
      ledger.today = d("2027-01-10");
      ledger.materialize();
      ledger.materialize();
      expect(rentRows()).toEqual([
        ["2026-11-07", NOV],
        ["2026-12-03", DEC],
        ["2027-01-03", JAN],
      ]);
    });

    it("changed on 15 January: janvier keeps its rent, 3 February comes due", () => {
      rent({ automatic: false });
      const ids = [
        typed("2026-11-07", NOV),
        typed("2026-12-03", DEC),
        typed("2027-01-03", JAN),
      ];
      ledger.today = d("2027-01-15");
      setDay(2);
      expect(ids.map(monthOf)).toEqual([NOV, DEC, JAN]);
      expect(statusOf(JAN)).toBe("settled");
      expect(statusOf(FEB)).toBe("upcoming");
    });

    it("typed late each month, no month chosen: each rent pays the day it is near", () => {
      rent({ automatic: false });
      const ids = ["2026-11-07", "2026-12-07", "2027-01-07"].map((date) => {
        ledger.today = d(date);
        return add(date, { lineId: L.loyer });
      });
      ledger.today = d("2027-01-15");
      setDay(2);
      expect(ids.map(monthOf)).toEqual([NOV, DEC, JAN]);
      expect(statusOf(FEB)).toBe("upcoming");
    });

    it("two rents typed, the second one early: each keeps its own", () => {
      rent({ automatic: false });
      const ids = ["2026-12-03", "2026-12-14"].map((date) =>
        add(date, { lineId: L.loyer }),
      );
      expect(ids.map(monthOf)).toEqual([NOV, DEC]);
      setDay(2);
      expect(ids.map(monthOf)).toEqual([DEC, JAN]);
    });
  });

  it("an automatic rent paid by hand early: not logged on its day", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-01");
    add("2026-12-01", { lineId: L.loyer });
    ledger.today = d("2026-12-15");
    setDay(2);
    ledger.materialize();
    expect(rentRows()).toEqual([["2026-12-01", DEC]]);
  });

  it("a deleted automatic entry isn't logged again in the month it moves to", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-03");
    ledger.materialize();
    ledger.ok({
      type: "transaction.delete",
      id: idFor("transaction", [L.loyer, NOV]),
    });
    ledger.today = d("2026-12-15");
    setDay(2);
    ledger.materialize();
    expect(rentRows()).toEqual([]);
  });

  it("a skipped payment stays skipped, and so do the amounts set for later ones", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-02");
    ledger.ok({ type: "due.skip", body: { lineId: L.loyer, month: NOV } });
    ledger.ok({
      type: "lineOverride.put",
      lineId: L.loyer,
      month: DEC,
      body: { amount: 90000 },
    });
    ledger.today = d("2026-12-15");
    setDay(2);
    ledger.materialize();
    expect(rentRows()).toEqual([]);
    const amounts = () =>
      ledger.state
        .all("lineOverride")
        .filter((o) => o.lineId === L.loyer)
        .map((o) => [o.month, o.amount])
        .sort();
    // 3 December skipped, 3 January at 900 €.
    expect(amounts()).toEqual([
      [DEC, 0],
      [JAN, 90000],
    ]);
    setDay(null);
    expect(amounts()).toEqual([
      [NOV, 0],
      [DEC, 90000],
    ]);
  });

  it("the voucher income received on 2 December for décembre, the first month, stays there", () => {
    open(DEC);
    ledger.edit("line", L.titresRestaurant, { dueDay: 2 });
    for (const t of ledger.state.all("transaction")) {
      if (t.lineId === L.titresRestaurant) ledger.drop("transaction", t.id);
    }
    ledger.today = d("2026-12-10");
    // Due on 2 January on the budget's calendar, received a month before.
    const id = pay(DEC, "2026-12-02", L.titresRestaurant);
    setDay(2);
    expect(monthOf(id)).toBe(DEC);
    expect(statusOf(DEC, L.titresRestaurant)).toBe("settled");
    expect(statusOf(JAN, L.titresRestaurant)).toBe("upcoming");
  });

  it("two payments made: each keeps its own", () => {
    rent({ automatic: false });
    const first = pay(NOV, "2026-12-03");
    const early = pay(DEC, "2026-12-14");
    setDay(2);
    expect([first, early].map(monthOf)).toEqual([DEC, JAN]);
  });

  it("a one-off stays in the month that plans it", () => {
    rent({ automatic: false, frequency: "once", anchorMonth: NOV });
    const id = pay(NOV, "2026-12-03");
    setDay(2);
    expect(monthOf(id)).toBe(NOV);
    expect(statusOf(NOV)).not.toBe("due");
    expect(statusOf(DEC)).toBeUndefined();
  });

  it("a purchase in 4, one payment each: none more, none lost", () => {
    rent({
      automatic: false,
      endMonth: FEB,
      instalmentTotal: 312000,
      instalmentCount: 4,
    });
    const ids = [pay(NOV, "2026-12-03"), pay(DEC, "2026-12-14")];
    setDay(2);
    expect(ids.map(monthOf)).toEqual([DEC, JAN]);
    setDay(null);
    expect(ids.map(monthOf)).toEqual([NOV, DEC]);
  });

  it("a line archived in novembre: its payment isn't due again", () => {
    rent({ automatic: false });
    ledger.today = d("2026-12-01");
    pay(NOV, "2026-11-30");
    ledger.edit("line", L.loyer, { archivedAt: "2026-12-01T10:00:00.000Z" });
    ledger.today = d("2026-12-15");
    setDay(2);
    for (const month of [NOV, DEC]) expect(statusOf(month)).not.toBe("due");
  });

  it("a later day: the rent of the 7th joins novembre, and 7 January's is logged", () => {
    rent({ automatic: true, dueDay: 7 });
    for (const day of ["2026-11-07", "2026-12-07"]) {
      ledger.today = d(day);
      ledger.materialize();
    }
    ledger.today = d("2026-12-15");
    setDay(10);
    expect(rentRows()).toEqual([
      ["2026-11-07", NOV],
      ["2026-12-07", NOV],
    ]);
    expect(statusOf(DEC)).toBe("upcoming");
    ledger.today = d("2027-01-07");
    expect(ledger.materialize()).toBeGreaterThan(0);
    ledger.materialize();
    expect(rentRows()).toEqual([
      ["2026-11-07", NOV],
      ["2026-12-07", NOV],
      ["2027-01-07", DEC],
    ]);
    // Both entries of décembre stay editable.
    const rows = ledger
      .transactions()
      .filter((t) => t.lineId === L.loyer && t.occurrenceMonth === DEC);
    expect(rows).toHaveLength(2);
    for (const t of rows) {
      ledger.ok({ type: "transaction.delete", id: t.id });
      ledger.ok({ type: "transaction.restore", id: t.id });
    }
  });

  it("a later day, an instalment purchase: as many payments as before", () => {
    rent({
      automatic: false,
      dueDay: 7,
      endMonth: DEC,
      instalmentTotal: 156000,
      instalmentCount: 2,
    });
    const ids = [pay(NOV, "2026-11-07"), pay(DEC, "2026-12-07")];
    setDay(10);
    expect(ids.map(monthOf)).toEqual([NOV, DEC]);
    expect([statusOf(NOV), statusOf(DEC), statusOf(JAN)]).toEqual([
      "settled",
      "settled",
      undefined,
    ]);
  });

  it.each([
    [2, 3],
    [10, 7],
  ])("to the %sth and back: every row where it was", (day, dueDay) => {
    rent({ automatic: false, dueDay });
    const ids = [
      pay(NOV, dueDay === 3 ? "2026-12-01" : "2026-11-07"),
      pay(DEC, dueDay === 3 ? "2026-12-14" : "2026-12-04"),
      add("2026-12-03"),
      add("2026-12-08"),
      add("2026-12-03", { lineId: null }),
    ];
    const before = ids.map(monthOf);
    setDay(day);
    expect(ids.map(monthOf)).not.toEqual(before);
    setDay(null);
    expect(ledger.state.get("account", CARD)?.monthStart).toEqual([]);
    expect(ids.map(monthOf)).toEqual(before);
  });
});

describe("any day to any other (property)", () => {
  it("an automatic rent is logged once a calendar month, and back again", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        fc.boolean(),
        (startDay, dueDay, back) => {
          open();
          rent({ automatic: true, dueDay });
          const until = (day: string) => {
            ledger.today = d(day);
            ledger.materialize();
          };
          until("2026-12-15");
          setDay(startDay);
          until("2026-12-15");
          if (back) {
            until("2026-12-31");
            setDay(null);
          }
          until("2027-02-28");
          const months = rentRows().map(([date]) => date?.slice(0, 7));
          expect(new Set(months).size).toBe(months.length);
          // A day still to come when its month is stretched over two of them
          // isn't planned (spec §4): only the days logged before the change.
          if (dueDay <= 15 && !back) {
            expect(months).toEqual(
              expect.arrayContaining(["2026-12", "2027-01", "2027-02"]),
            );
          }
        },
      ),
      { numRuns: 60 },
    );
  }, 60_000);

  it("the entries of a device that hadn't seen the change, arriving late: still one a month", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        fc.boolean(),
        (startDay, dueDay, first) => {
          open();
          rent({ automatic: true, dueDay });
          const run = (day: string) => {
            ledger.today = d(day);
            ledger.ok({ type: "automatic.materialize" });
          };
          run("2026-12-15");
          const stale = materializeAutomatic(ledger.state, d("2027-02-28"));
          setDay(startDay);
          if (first) run("2027-02-28");
          ledger.apply(stale, "2027-02-28T09:00:00.000Z");
          run("2027-02-28");
          run("2027-02-28");
          const months = rentRows().map(([date]) => date?.slice(0, 7));
          expect(new Set(months).size).toBe(months.length);
          expect(months).toEqual(
            expect.arrayContaining(["2027-01", "2027-02"]),
          );
        },
      ),
      { numRuns: 60 },
    );
  }, 60_000);
});

describe("a line edited after its payments were logged: none is lost", () => {
  const run = (day: string) => {
    ledger.today = d(day);
    ledger.ok({ type: "automatic.materialize" });
  };
  const patch = (body: Partial<Line>) =>
    ledger.ok({ type: "line.patch", id: L.loyer, body: body as never });
  const close = (...months: MonthKey[]) => {
    for (const month of months) {
      ledger.ok({
        type: "month.close",
        month,
        body: { leftoverChoice: { kind: "carry" } },
      });
    }
  };
  /** What must never change: each live entry's day and amount. */
  const logged = () =>
    new Map(
      ledger
        .transactions()
        .filter((t) => t.source === "automatic" && t.deletedAt === null)
        .map((t) => [t.id, [t.date, t.amount, t.lineId]]),
    );
  const expectKept = (before: ReturnType<typeof logged>, label = "") => {
    const now = logged();
    for (const [id, entry] of before) expect(now.get(id), label).toEqual(entry);
  };
  /** The rents of 3 December (novembre) and 3 January (décembre), day 10. */
  const twoRents = () => {
    rent({ automatic: true });
    run("2026-12-15");
    setDay(10);
    run("2027-01-11");
    expect(rentRows()).toEqual([
      ["2026-12-03", NOV],
      ["2027-01-03", DEC],
    ]);
  };

  it("keeps the original automatic payment when the card returns to the budget's calendar", () => {
    open(DEC);
    rent({ automatic: true, dueDay: 5 });
    run("2026-12-15");
    setDay(6);
    run("2027-01-05");
    patch({ endMonth: FEB });
    run("2027-01-14");
    patch({ defaultAccountId: CARD });
    run("2027-01-27");
    patch({ amount: 70000 } as Partial<Line>);
    run("2027-02-05");
    const before = logged();
    expect(rentRows()).toEqual([
      ["2026-12-05", DEC],
      ["2027-02-05", JAN],
    ]);
    setDay(null);
    run("2027-02-05");
    run("2027-02-05");
    expectKept(before);
    expect(rentRows()).toEqual([
      ["2026-12-05", DEC],
      ["2027-02-05", FEB],
    ]);
  });

  it("both months closed, due on the 12th from now on: 3 January stays, décembre's late change is 0", () => {
    twoRents();
    close(NOV, DEC);
    expect(recomputedLateChange(ledger.state, DEC)).toBe(0);
    patch({ dueDay: 12 });
    for (let pass = 0; pass < 3; pass++) run("2027-01-12");
    expect(rentRows()).toEqual([
      ["2026-12-03", NOV],
      ["2027-01-03", DEC],
      ["2027-01-12", JAN],
    ]);
    expect(recomputedLateChange(ledger.state, DEC)).toBe(0);
  });

  it("both months open: both stay, the corrected amount too, and no 12 December is made up", () => {
    twoRents();
    const entry = ledger
      .transactions()
      .find((t) => t.lineId === L.loyer && t.date === "2027-01-03");
    ledger.ok({
      type: "transaction.upsert",
      id: entry?.id as Id,
      body: {
        type: "expense",
        amount: 80000,
        date: d("2027-01-03"),
        accountId: CARD,
        lineId: L.loyer,
        countsFor: DEC,
      },
    });
    patch({ dueDay: 12 });
    for (let pass = 0; pass < 3; pass++) run("2027-01-12");
    expect(rentRows()).toEqual([
      ["2026-12-03", NOV],
      ["2027-01-03", DEC],
      ["2027-01-12", JAN],
    ]);
    expect(ledger.tx(entry?.id as Id)?.amount).toBe(80000);
  });

  it("the 3 December rent placed in décembre, then due on the 12th: no 12 November is made up", () => {
    rent({ automatic: true });
    run("2026-12-15");
    setDay(2);
    patch({ dueDay: 12 });
    run("2026-12-15");
    run("2026-12-15");
    expect(rentRows()).toEqual([["2026-12-03", DEC]]);
  });

  it("the same, the line going back to the budget's month in the same edit", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-15");
    setDay(2);
    run("2026-12-15");
    patch({ dueDay: 12, defaultAccountId: CURRENT });
    run("2026-12-15");
    expect(rentRows()).toEqual([["2026-12-03", DEC]]);
  });

  it("27 and 28 February, the due day moved between them: two payments", () => {
    rent({ automatic: true, dueDay: 27 });
    run("2026-12-15");
    setDay(28);
    run("2027-02-27");
    patch({ dueDay: 28 });
    run("2027-02-28");
    const before = logged();
    expect(rentRows().map(([date]) => date)).toContain("2027-02-27");
    patch({ name: "Loyer" });
    run("2027-02-28");
    expectKept(before);
  });

  it("the same on a month from the 29th, which can plan the 28th's rent on the 27th", () => {
    rent({ automatic: true, dueDay: 27 });
    run("2026-12-15");
    setDay(29);
    ledger.at(d("2027-02-27"));
    run("2027-02-27");
    const before = logged();
    expect(rentRows().map(([date]) => date)).toContain("2027-02-27");
    ledger.at(d("2027-02-28"));
    patch({ dueDay: 28 });
    for (let pass = 0; pass < 2; pass++) run("2027-02-28");
    expectKept(before);
  });

  it("another line's entry, put on this line by hand, isn't this one's payment", () => {
    rent({ automatic: true });
    ledger.edit("line", L.telephone, {
      defaultAccountId: CARD,
      automatic: true,
      dueDay: 3,
      startMonth: NOV,
    });
    ledger.today = d("2026-12-15");
    setDay(2);
    run("2027-01-03");
    const phone = ledger
      .transactions()
      .find((t) => t.lineId === L.telephone && t.date === "2027-01-03");
    const id = phone?.id as Id;
    ledger.ok({
      type: "transaction.upsert",
      id,
      body: {
        type: "expense",
        amount: 1599,
        date: d("2027-01-03"),
        accountId: CARD,
        lineId: L.loyer,
        countsFor: FEB,
      },
    });
    const before = logged();
    run("2027-01-04");
    expectKept(before);
  });

  it("any start day, any due day to any other, months open or closed (property)", () => {
    const day = fc.integer({ min: 1, max: 31 });
    fc.assert(
      fc.property(
        day,
        day,
        day,
        fc.boolean(),
        fc.constantFrom("2027-01-11", "2027-02-27", "2027-02-28", "2027-03-31"),
        (startDay, from, to, closed, editedOn) => {
          open();
          rent({ automatic: true, dueDay: from });
          run("2026-12-15");
          setDay(startDay);
          run(editedOn);
          if (closed) {
            ledger.today = d("2027-02-05");
            close(NOV, DEC);
            ledger.today = d(editedOn);
          }
          const late = () =>
            [NOV, DEC].map((m) => recomputedLateChange(ledger.state, m));
          const lateBefore = late();
          const before = logged();
          const last = rentRows().at(-1)?.[0] ?? "";
          patch({ dueDay: to });
          for (const on of [editedOn, editedOn, "2027-04-30", "2027-04-30"]) {
            run(on);
            expectKept(before);
            if (closed) expect(late()).toEqual(lateBefore);
          }
          // Nothing made up: what is logged after the edit is due after it.
          const ids = [...before.values()].filter((e) => e[2] === L.loyer);
          const added = rentRows().filter(
            ([date]) => !ids.some((e) => e[0] === date),
          );
          for (const [date] of added) {
            expect((date as string) > last).toBe(true);
          }
        },
      ),
      { numRuns: 150 },
    );
  }, 120_000);

  it("any edits of the line and its account, in any order (property)", () => {
    const day = fc.integer({ min: 1, max: 31 });
    const month = fc.constantFrom(NOV, DEC, JAN, FEB);
    const edit = fc.oneof(
      day.map((dueDay) => () => patch({ dueDay })),
      fc
        .tuple(fc.constantFrom("monthly", "every2", "yearly", "once"), month)
        .map(([frequency, anchorMonth]) => () => {
          patch({ frequency, anchorMonth } as Partial<Line>);
        }),
      month.map((startMonth) => () => patch({ startMonth })),
      fc
        .constantFrom(null, FEB, MAR)
        .map((endMonth) => () => patch({ endMonth })),
      fc
        .constantFrom(70000, 81000)
        .map((amount) => () => patch({ amount } as Partial<Line>)),
      fc
        .constantFrom(CARD, CURRENT)
        .map((defaultAccountId) => () => patch({ defaultAccountId })),
      fc.constant(() => {
        ledger.ok({ type: "line.archive", id: L.loyer });
      }),
      fc.constant(() => {
        ledger.ok({ type: "line.unarchive", id: L.loyer });
      }),
      fc.option(day).map((startDay) => () => {
        setDay(startDay);
      }),
    );
    fc.assert(
      fc.property(
        day,
        day,
        fc.array(fc.tuple(edit, fc.integer({ min: 0, max: 20 })), {
          minLength: 1,
          maxLength: 6,
        }),
        fc.boolean(),
        fc.constantFrom(NOV, DEC),
        (startDay, dueDay, edits, closed, first) => {
          const months = [NOV, DEC].filter((m) => m >= first);
          open(first);
          rent({ automatic: true, dueDay });
          run("2026-12-15");
          setDay(startDay);
          let at = Date.parse("2027-01-05");
          const today = () => new Date(at).toISOString().slice(0, 10);
          run(today());
          if (closed) {
            at = Date.parse("2027-02-05");
            run(today());
            close(...months);
          }
          for (const [apply, days] of edits) {
            const before = logged();
            apply();
            const late = () =>
              closed
                ? months.map((m) => recomputedLateChange(ledger.state, m))
                : [];
            const lateBefore = late();
            run(today());
            at += days * 86_400_000;
            run(today());
            run(today());
            expectKept(before);
            expect(late()).toEqual(lateBefore);
          }
        },
      ),
      { numRuns: 150 },
    );
  }, 120_000);
});

describe("the days before the budget's first month", () => {
  const VOUCHERS = L.titresRestaurant;
  /** Décembre the first month, the vouchers due on the 2nd, nothing received. */
  const world = () => {
    open(DEC);
    ledger.edit("line", VOUCHERS, {
      dueDay: 2,
      startMonth: DEC,
      defaultAccountId: CARD,
      automatic: false,
    });
    for (const t of ledger.state.all("transaction")) {
      if (t.lineId === VOUCHERS) ledger.drop("transaction", t.id);
    }
  };
  const early = (
    date: string,
    fields: Record<string, unknown> = {},
    lineId: Id | null = null,
  ) => {
    const id = ledger.newId();
    ledger.put(
      fixtureRecord("transaction", {
        ...txRow({
          id,
          accountId: CARD,
          lineId,
          date: d(date),
          countsFor: NOV,
        }),
        ...fields,
      }),
    );
    return id;
  };
  const balances = () => [CARD, CURRENT].map((id) => ledger.accountBalance(id));

  it.each([true, false])(
    "go into décembre when it begins on the 2nd, and back (the income validated: %s)",
    (validated) => {
      world();
      const income = validated ? pay(DEC, "2026-12-02", VOUCHERS) : null;
      const loose = ["2026-12-02", "2026-12-04"].map((day) =>
        add(day, { lineId: null }),
      );
      const courses = add("2026-12-03");
      const deleted = add("2026-12-03", { lineId: null });
      ledger.ok({ type: "transaction.delete", id: deleted });
      const moved = [...loose, courses, deleted];
      const stay = [
        add("2026-12-01", { lineId: null }),
        add("2026-12-03", { lineId: null, accountId: CURRENT }),
      ];
      expect([...moved, ...stay].map(monthOf)).toEqual(
        [...moved, ...stay].map(() => NOV),
      );
      const before = balances();
      const spent = () => leftToSpend(ledger.input(DEC), ledger.today);
      const figures = spent();

      setDay(2);
      expect(moved.map(monthOf)).toEqual(moved.map(() => DEC));
      expect(stay.map(monthOf)).toEqual([NOV, NOV]);
      expect(statusOf(DEC, VOUCHERS)).toBe(validated ? "settled" : "due");
      if (income) expect(monthOf(income)).toBe(DEC);
      expect(balances()).toEqual(before);

      expect(setDay(null).monthStart).toEqual([]);
      expect([...moved, ...stay].map(monthOf)).toEqual(
        [...moved, ...stay].map(() => NOV),
      );
      expect(statusOf(DEC, VOUCHERS)).toBe(validated ? "settled" : "upcoming");
      if (income) expect(monthOf(income)).toBe(DEC);
      expect(balances()).toEqual(before);
      expect(spent()).toEqual(figures);
    },
  );

  it("an income typed by hand on the 2nd: settles décembre, and back", () => {
    world();
    const id = early("2026-12-02", { type: "income" }, VOUCHERS);
    setDay(2);
    expect(monthOf(id)).toBe(DEC);
    expect(statusOf(DEC, VOUCHERS)).toBe("settled");
    setDay(null);
    expect(monthOf(id)).toBe(NOV);
    expect(statusOf(DEC, VOUCHERS)).toBe("upcoming");
  });

  it("a bill of the 25th paid on 3 December, its line older than Pocket: as its date says, and back", () => {
    world();
    rent({ automatic: false, dueDay: 25, startMonth: "2026-06" as MonthKey });
    const id = add("2026-12-03", { lineId: L.loyer });
    expect(monthOf(id)).toBe(NOV);
    setDay(2);
    expect(monthOf(id)).toBe(DEC);
    setDay(null);
    expect(monthOf(id)).toBe(NOV);
  });

  it("stay: a before-Pocket row, a month chosen by hand, a closed month", () => {
    world();
    const pocket = early("2026-12-03", { beforePocket: true });
    const onLine = early("2026-12-02", { beforePocket: true }, VOUCHERS);
    const chosen = early("2026-12-03", { countsFor: "2026-10" });
    const january = early("2026-12-03", { countsFor: JAN });
    setDay(2);
    expect([pocket, onLine, chosen, january].map(monthOf)).toEqual([
      NOV,
      NOV,
      "2026-10",
      JAN,
    ]);

    world();
    const row = add("2026-12-03", { lineId: L.courses });
    ledger.today = d("2027-01-06");
    ledger.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    setDay(2);
    expect(monthOf(row)).toBe(NOV);
    // Even when the line itself goes to an account whose décembre is longer.
    ledger.edit("account", CURRENT, {
      monthStart: [{ fromMonth: DEC, startDay: 2 }],
    });
    const late = recomputedLateChange(ledger.state, DEC);
    ledger.ok({
      type: "line.patch",
      id: L.courses,
      body: { defaultAccountId: CURRENT },
    });
    expect(monthOf(row)).toBe(NOV);
    expect(recomputedLateChange(ledger.state, DEC)).toBe(late);
  });

  it("an automatic rent of 3 December leaves with its day: 3 January is logged for décembre", () => {
    world();
    rent({ automatic: true });
    setDay(2);
    ledger.materialize();
    expect(rentRows()).toEqual([["2026-12-03", DEC]]);
    setDay(null);
    expect(rentRows()).toEqual([["2026-12-03", NOV]]);
    ledger.today = d("2027-01-04");
    for (let pass = 0; pass < 2; pass++) {
      ledger.ok({ type: "automatic.materialize" });
    }
    expect(rentRows()).toEqual([
      ["2026-12-03", NOV],
      ["2027-01-03", DEC],
    ]);
  });

  describe("a line that isn't paid every month for good is paid no more for it", () => {
    /** What the automatic bill of 780 € is, the first month planning it. */
    const SHAPES: [string, Partial<Line>, string[]][] = [
      ["a one-off", { frequency: "once", anchorMonth: DEC }, []],
      ["a yearly bill", { frequency: "yearly", anchorMonth: DEC }, []],
      [
        "one every 2 months",
        { frequency: "every2", anchorMonth: DEC },
        ["2027-03-03"],
      ],
      [
        "a purchase in 3",
        { endMonth: FEB, instalmentCount: 3, instalmentTotal: 234000 },
        ["2027-02-03", "2027-03-03"],
      ],
      ["a bill with an end", { endMonth: JAN }, ["2027-02-03"]],
    ];
    const CHANGES: [string, () => void, () => void][] = [
      [
        "its account",
        () => {
          setDay(2);
        },
        () => {
          setDay(null);
        },
      ],
      [
        "the line's account",
        () => {
          setDay(2);
        },
        () => {
          ledger.ok({
            type: "line.patch",
            id: L.loyer,
            body: { defaultAccountId: CURRENT },
          });
        },
      ],
    ];
    const run = (day: string) => {
      ledger.today = d(day);
      ledger.ok({ type: "automatic.materialize" });
    };

    it.each(
      SHAPES.flatMap((shape) =>
        CHANGES.map((change) => [shape[0], change[0], shape, change] as const),
      ),
    )("%s, back by %s", (_shape, _change, [, line, next], [, go, back]) => {
      world();
      rent({ automatic: true, startMonth: DEC, ...line });
      go();
      run("2026-12-15");
      expect(rentRows()).toEqual([["2026-12-03", DEC]]);
      const before = balances();
      back();
      expect(rentRows()).toEqual([["2026-12-03", DEC]]);
      run("2026-12-15");
      expect(balances()).toEqual(before);
      for (const day of ["2027-01-03", "2027-02-03", "2027-03-03"]) {
        run(day);
        run(day);
      }
      run("2027-04-20");
      expect(rentRows().map(([date]) => date)).toEqual(["2026-12-03", ...next]);
    });

    it.each(
      SHAPES.flatMap((shape) =>
        CHANGES.map((change) => [shape[0], change[0], shape, change] as const),
      ),
    )(
      "%s, its first payment typed, back by %s",
      (_shape, _change, [, line, next], [, go, back]) => {
        for (const automatic of [true, false]) {
          world();
          rent({ automatic, startMonth: DEC, ...line });
          go();
          const row = ledger.newId();
          ledger.ok({
            type: "transaction.upsert",
            id: row,
            body: {
              type: "expense",
              amount: 78000,
              date: d("2026-12-03"),
              accountId: CARD,
              lineId: L.loyer,
            },
          });
          expect(monthOf(row)).toBe(DEC);
          const before = balances();
          back();
          expect(monthOf(row)).toBe(DEC);
          expect(balances()).toEqual(before);
          if (!automatic) continue;
          for (const day of ["2027-01-03", "2027-02-03", "2027-04-20"]) {
            run(day);
            run(day);
          }
          expect(rentRows().map(([date]) => date)).toEqual([
            "2026-12-03",
            ...next,
          ]);
        }
      },
    );

    it("the line goes to an account on another day once two are logged: janvier's stays janvier's", () => {
      for (const startDay of [null, 4, 10]) {
        world();
        rent({ automatic: true, startMonth: DEC, ...SHAPES[3]?.[1] });
        setDay(2);
        if (startDay !== null) setDay(startDay, CURRENT);
        run("2027-01-03");
        ledger.ok({
          type: "line.patch",
          id: L.loyer,
          body: { defaultAccountId: CURRENT },
        });
        for (const day of ["2027-01-03", "2027-02-03", "2027-06-20"]) {
          run(day);
          run(day);
        }
        expect(rentRows()).toEqual([
          ["2026-12-03", DEC],
          ["2027-01-03", JAN],
          ["2027-03-03", FEB],
        ]);
      }
    });

    it("any days, there and back, at any time (property)", () => {
      const change = fc.oneof(
        fc
          .tuple(
            fc.constantFrom(null, 1, 2, 3, 4, 10),
            fc.constantFrom(CARD, CURRENT),
          )
          .map(([startDay, account]) => () => {
            setDay(startDay, account);
          }),
        fc.constantFrom(CARD, CURRENT).map((defaultAccountId) => () => {
          ledger.ok({
            type: "line.patch",
            id: L.loyer,
            body: { defaultAccountId },
          });
        }),
      );
      const count = (shape: string) =>
        shape === "a purchase in 3" ? 3 : shape === "a one-off" ? 1 : null;
      fc.assert(
        fc.property(
          fc.constantFrom(...SHAPES.filter(([name]) => count(name) !== null)),
          fc.array(fc.tuple(change, fc.integer({ min: 0, max: 25 })), {
            minLength: 1,
            maxLength: 6,
          }),
          ([name, line], changes) => {
            world();
            rent({ automatic: true, startMonth: DEC, ...line });
            let at = Date.parse("2026-12-15");
            const today = () => new Date(at).toISOString().slice(0, 10);
            for (const [apply, days] of changes) {
              apply();
              run(today());
              at += days * 86_400_000;
              run(today());
            }
            run("2027-06-20");
            expect(rentRows().length).toBeLessThanOrEqual(
              count(name) as number,
            );
          },
        ),
        { numRuns: 150 },
      );
    }, 60_000);
  });

  it("the same when the line changes account", () => {
    world();
    const row = add("2026-12-03");
    ledger.edit("account", CURRENT, {
      monthStart: [{ fromMonth: DEC, startDay: 2 }],
    });
    for (const [account, month] of [
      [CURRENT, DEC],
      [CARD, NOV],
    ] as const) {
      ledger.ok({
        type: "line.patch",
        id: L.courses,
        body: { defaultAccountId: account },
      });
      expect(monthOf(row)).toBe(month);
    }
  });
});

describe("automatic.materialize", () => {
  it("reaches the month an active account is already in", () => {
    rent({ automatic: true });
    setDay(2);
    const on = (day: string) => {
      ledger.today = d(day);
      ledger.materialize();
      return rentRows();
    };
    on("2026-12-15");
    // 3 January: the budget is still in décembre.
    expect(on("2027-01-03")).toEqual([
      ["2026-12-03", DEC],
      ["2027-01-03", JAN],
    ]);
  });
});

describe("line.patch", () => {
  it("to an account with another month: the line's open rows are placed again", () => {
    setDay(2);
    const row = add("2026-12-03");
    const loose = add("2026-12-03", { lineId: null });
    expect(monthOf(row)).toBe(DEC);
    ledger.ok({
      type: "line.patch",
      id: L.courses,
      body: { defaultAccountId: CURRENT },
    });
    expect([row, loose].map(monthOf)).toEqual([NOV, DEC]);
    ledger.ok({
      type: "line.patch",
      id: L.courses,
      body: { defaultAccountId: CARD },
    });
    expect(monthOf(row)).toBe(DEC);
  });

  it("no account with its own month: only the line is written", () => {
    add("2026-12-03");
    const out = ledger.run({
      type: "line.patch",
      id: L.courses,
      body: { defaultAccountId: CURRENT },
    });
    expect("writes" in out && out.writes.map((w) => w.kind)).toEqual(["line"]);
  });

  it("a closed month keeps its rows, even one whose month was never stored", () => {
    setDay(2);
    const id = ledger.newId();
    ledger.put(
      fixtureRecord(
        "transaction",
        txRow({
          id,
          accountId: CARD,
          lineId: L.courses,
          date: d("2026-12-03"),
          countsFor: null,
        }),
      ),
    );
    ledger.put(
      ...new Ledger().state
        .all("monthClose")
        .filter((c) => c.month === NOV)
        .map((c) => fixtureRecord("monthClose", c)),
    );
    ledger.ok({
      type: "line.patch",
      id: L.courses,
      body: { defaultAccountId: CURRENT },
    });
    // Décembre on the card; novembre, closed, on the budget's: it stays.
    expect(monthOf(id)).toBe(DEC);
  });
});

describe("an entry from a device that hadn't seen the change", () => {
  const run = (day: string) => {
    ledger.today = d(day);
    return ledger.ok({ type: "automatic.materialize" });
  };
  /** What a device would log on 6 January with what is known now. */
  const staleEntries = () =>
    materializeAutomatic(ledger.state, d("2027-01-06")).filter(
      (w) =>
        (w.kind === "transaction" && w.data?.date === "2027-01-03") ||
        w.kind === "pendingTransfer",
    );
  const arrive = (writes: ReturnType<typeof staleEntries>) =>
    ledger.apply(writes, "2027-01-06T09:00:00.000Z");

  it("arrives once décembre is closed: décembre's late change is 0 again", () => {
    rent({ automatic: true });
    run("2026-12-03");
    const stale = staleEntries().filter(
      (w) => w.kind === "transaction" && w.data?.lineId === L.loyer,
    );
    expect(stale).toHaveLength(1);
    ledger.today = d("2026-12-15");
    setDay(2);
    run("2027-01-06");
    for (const month of [NOV, DEC]) {
      ledger.ok({
        type: "month.close",
        month,
        body: { leftoverChoice: { kind: "carry" } },
      });
    }
    expect(recomputedLateChange(ledger.state, DEC)).toBe(0);
    arrive(stale);
    expect(recomputedLateChange(ledger.state, DEC)).not.toBe(0);
    run("2027-01-06");
    expect(recomputedLateChange(ledger.state, DEC)).toBe(0);
    expect(rentRows()).toEqual([
      ["2026-12-03", DEC],
      ["2027-01-03", JAN],
    ]);
  });

  it.each([true, false])(
    "a bill paid from a pot: one repay, in janvier (logged here first: %s)",
    (first) => {
      rent({ automatic: true, paidFromPotId: X.pots.voyage, amount: 1000 });
      run("2026-12-03");
      const stale = staleEntries();
      ledger.today = d("2026-12-15");
      setDay(2);
      if (first) run("2027-01-06");
      arrive(stale);
      run("2027-01-06");
      expect(rentRows()).toEqual([
        ["2026-12-03", DEC],
        ["2027-01-03", JAN],
      ]);
      const entries = ledger
        .transactions()
        .filter((t) => t.lineId === L.loyer && t.date === "2027-01-03");
      const repays = ledger.state
        .all("pendingTransfer")
        .filter((p) => p.kind === "potRepay" && p.sourceMonth === JAN);
      expect(entries.map((t) => t.paidFromPotId)).toEqual([X.pots.voyage]);
      expect(repays.map((p) => p.sourceTransactionId)).toEqual([
        entries[0]?.id,
      ]);
    },
  );

  it("logged on the 2nd's month once the account is back on the budget's", () => {
    rent({ automatic: true });
    run("2026-12-03");
    ledger.today = d("2026-12-15");
    setDay(2);
    const stale = staleEntries().filter(
      (w) => w.kind === "transaction" && w.data?.lineId === L.loyer,
    );
    setDay(null);
    arrive(stale);
    expect(rentRows()).toContainEqual(["2027-01-03", JAN]);
    run("2027-01-06");
    expect(rentRows()).toEqual([
      ["2026-12-03", NOV],
      ["2027-01-03", DEC],
    ]);
  });

  it("a month chosen by hand for an entry stays", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-15");
    setDay(2);
    run("2027-01-03");
    const entry = ledger
      .transactions()
      .find((t) => t.lineId === L.loyer && t.date === "2027-01-03");
    ledger.ok({
      type: "transaction.upsert",
      id: entry?.id as Id,
      body: {
        type: "expense",
        amount: 78000,
        date: d("2027-01-03"),
        accountId: CARD,
        lineId: L.loyer,
        countsFor: FEB,
      },
    });
    run("2027-01-06");
    expect(monthOf(entry?.id as Id)).toBe(FEB);
  });

  it("two entries the server logged on one day are two payments", () => {
    rent({ automatic: true });
    ledger.today = d("2026-12-15");
    const ids = [NOV, DEC].map((month) => {
      const id = ledger.newId();
      ledger.put(
        fixtureRecord("transaction", {
          ...txRow({
            id,
            accountId: CARD,
            lineId: L.loyer,
            date: d(month === NOV ? "2026-11-03" : "2026-12-03"),
            countsFor: month,
            createdAt: "2026-12-04T07:12:31.482Z",
          }),
          source: "automatic",
          occurrenceMonth: month,
        }),
      );
      return id;
    });
    run("2026-12-15");
    for (const id of ids) {
      expect(ledger.state.get("transaction", id)).not.toBeNull();
    }
  });
});

/** Two stores on one relay, the ledger's records in both, at `at`. */
async function twoStores(at: string) {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const relay = new TestRelay();
  relay.push(
    await Promise.all(
      [...ledger.records.values()].map((r) =>
        sealedRow({ slotOf, sealRecord }, p, keys, r),
      ),
    ),
  );
  let wall = Date.parse(at);
  const stores: LocalStore[] = [];
  for (const deviceId of [DEVICE_A, DEVICE_B]) {
    let n = 0;
    stores.push(
      await LocalStore.open(new MemoryAdapter(), p, keys, {
        pocketId: TEST_POCKET_ID,
        deviceId,
        wallMs: () => wall,
        today: () => new Date(wall).toISOString().slice(0, 10) as IsoDate,
        newId: () =>
          `0193a5b2-7c00-7000-8000-${deviceId.slice(-4)}${(++n).toString(16).padStart(8, "0")}` as Id,
      }),
    );
  }
  const [a, b] = stores as [LocalStore, LocalStore];
  const pull = async (s: LocalStore) => {
    const page = relay.pull(s.cursor, 10_000);
    await s.applyPulled(page.rows, page.cursor, { complete: true });
  };
  const push = async (s: LocalStore) => {
    const rows = s.pending(1000);
    const superseded = relay.push(rows);
    const lost = new Set(superseded.map((x) => x.slot));
    await s.acknowledge(
      rows.filter((r) => !lost.has(r.slot)).map((r) => r.slot),
      superseded,
      relay.seq,
    );
  };
  await pull(a);
  await pull(b);
  const sync = async (rounds = 3) => {
    for (let round = 0; round < rounds; round++) {
      for (const s of stores) await push(s);
      for (const s of stores) await pull(s);
      for (const s of stores) await s.run({ type: "automatic.materialize" });
    }
  };
  return {
    a,
    b,
    stores,
    push,
    pull,
    sync,
    at: (instant: string) => {
      wall = Date.parse(instant);
    },
    close: () => {
      for (const s of stores) s.close();
    },
  };
}

describe("two stores (Review Focus 1)", () => {
  it("one sets the 2nd while the other, offline, logs on 3 December: the same rows and figures", async () => {
    rent({ automatic: true });
    const { a, b, sync, at, close } = await twoStores(
      "2026-12-03T09:00:00.000Z",
    );

    const log = (s: LocalStore, id: Id) =>
      s.run({
        type: "transaction.upsert",
        id,
        body: {
          type: "expense",
          amount: 2000,
          date: d("2026-12-03"),
          accountId: CARD,
          lineId: L.courses,
        },
      });
    const [mine, theirs] = [ledger.newId(), ledger.newId()];
    await a.run({ type: "automatic.materialize" });
    await log(a, mine);
    at("2026-12-03T09:01:00.000Z");
    await b.run({ type: "automatic.materialize" });
    await log(b, theirs);
    at("2026-12-15T09:00:00.000Z");
    await a.run({
      type: "account.monthStart",
      id: CARD,
      body: { startDay: 2 },
    });
    await sync();
    const records = (s: LocalStore) =>
      RECORD_KINDS.flatMap((k) => s.state.records(k));
    expect(records(b)).toEqual(records(a));
    const { ledgerMonthInput } = await import("./late-changes");
    for (const month of [NOV, DEC, JAN, MAR]) {
      const figures = (s: LocalStore) => {
        const input = ledgerMonthInput(s.state, month);
        return [leftToSpend(input, W.today), dueItems(input, W.today)];
      };
      expect(figures(b)).toEqual(figures(a));
    }
    const rentOf = (s: LocalStore) =>
      s.state.all("transaction").filter((t) => t.lineId === L.loyer);
    expect(rentOf(b).map((t) => [t.date, t.countsFor])).toEqual([
      ["2026-12-03", DEC],
    ]);
    expect(b.state.get("transaction", mine)?.countsFor).toBe(DEC);
    expect(b.state.get("transaction", theirs)).not.toBeNull();
    close();
  });

  const setDayOn = (s: LocalStore) =>
    s.run({ type: "account.monthStart", id: CARD, body: { startDay: 2 } });
  const materialize = (s: LocalStore) =>
    s.run({ type: "automatic.materialize" });
  const rentsOf = (s: LocalStore) =>
    s.state
      .all("transaction")
      .filter((t) => t.lineId === L.loyer)
      .map((t) => [t.date, t.countsFor, t.amount])
      .sort();
  const DECEMBER = ["2026-12-03", DEC, 78000];
  const JANUARY = ["2027-01-03", JAN, 78000];
  const januaryDue = async (s: LocalStore) => {
    const { ledgerMonthInput } = await import("./late-changes");
    const input = ledgerMonthInput(s.state, JAN);
    return dueItems(input, d("2027-01-04")).find((i) => i.lineId === L.loyer)
      ?.status;
  };

  /**
   * The day changed on one store on 15 December; the other opens on
   * 4 January and logs before its first pull. `first`: the changer logs on
   * 3 January before that. `meanwhile`: what each does before they sync.
   */
  async function staleOpening(o: {
    changer: 0 | 1;
    first: boolean;
    onChanger?: (s: LocalStore) => Promise<unknown>;
    onStale?: (s: LocalStore) => Promise<unknown>;
  }) {
    rent({ automatic: true });
    const t = await twoStores("2026-12-03T09:00:00.000Z");
    const changer = t.stores[o.changer] as LocalStore;
    const stale = t.stores[1 - o.changer] as LocalStore;
    for (const s of t.stores) await materialize(s);
    await t.sync(1);
    t.at("2026-12-15T09:00:00.000Z");
    await setDayOn(changer);
    await t.push(changer);
    if (o.first) {
      t.at("2027-01-03T09:00:00.000Z");
      await materialize(changer);
      await o.onChanger?.(changer);
      await t.push(changer);
    }
    t.at("2027-01-04T09:00:00.000Z");
    await materialize(stale);
    await o.onStale?.(stale);
    // As the phone's sync: what it logged leaves before the pull.
    await t.push(stale);
    await t.pull(stale);
    t.at("2027-01-04T09:01:00.000Z");
    await t.sync();
    const records = (s: LocalStore) =>
      RECORD_KINDS.flatMap((k) => s.state.records(k));
    expect(records(t.b)).toEqual(records(t.a));
    return t;
  }
  /** January's live rent on a store. */
  const january = (s: LocalStore) =>
    s.state
      .all("transaction")
      .find((t) => t.lineId === L.loyer && t.date === "2027-01-03") as {
      id: Id;
    };
  const correct = (s: LocalStore) =>
    s.run({
      type: "transaction.upsert",
      id: january(s).id,
      body: {
        type: "expense",
        amount: 80000,
        date: d("2027-01-03"),
        accountId: CARD,
        lineId: L.loyer,
        countsFor: null,
      },
    });
  const remove = (s: LocalStore) =>
    s.run({ type: "transaction.delete", id: january(s).id });

  describe.each([0, 1] as const)("store %s changes the day", (changer) => {
    it("the other opens after the next due date: one rent, in janvier", async () => {
      const t = await staleOpening({ changer, first: true });
      for (const s of t.stores) {
        expect(rentsOf(s)).toEqual([DECEMBER, JANUARY]);
        expect(await januaryDue(s)).toBe("settled");
      }
      // Settled: another pass writes nothing.
      expect(await materialize(t.a)).toMatchObject({ writes: [] });
      // And back on the budget's month, the rent is still there, once.
      await t.a.run({
        type: "account.monthStart",
        id: CARD,
        body: { startDay: null },
      });
      await t.sync();
      for (const s of t.stores) expect(rentsOf(s)).toHaveLength(2);
      t.close();
    });

    it("only the other logged it: it counts for janvier, not due again", async () => {
      const t = await staleOpening({ changer, first: false });
      for (const s of t.stores) {
        expect(rentsOf(s)).toEqual([DECEMBER, JANUARY]);
        expect(await januaryDue(s)).toBe("settled");
      }
      t.close();
    });

    it.each(["onChanger", "onStale"] as const)(
      "an amount corrected (%s) is kept",
      async (who) => {
        const t = await staleOpening({ changer, first: true, [who]: correct });
        for (const s of t.stores) {
          expect(rentsOf(s)).toEqual([DECEMBER, ["2027-01-03", JAN, 80000]]);
        }
        t.close();
      },
    );

    it.each(["onChanger", "onStale"] as const)(
      "a deleted one (%s) isn't logged again",
      async (who) => {
        const t = await staleOpening({ changer, first: true, [who]: remove });
        for (const s of t.stores) expect(rentsOf(s)).toEqual([DECEMBER]);
        t.close();
      },
    );
  });
});
