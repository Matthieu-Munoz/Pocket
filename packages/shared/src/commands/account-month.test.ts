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

describe("two stores (Review Focus 1)", () => {
  it("one sets the 2nd while the other, offline, logs on 3 December: the same rows and figures", async () => {
    rent({ automatic: true });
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
    let wall = Date.parse("2026-12-03T09:00:00.000Z");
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
    wall += 60_000;
    await b.run({ type: "automatic.materialize" });
    await log(b, theirs);
    wall = Date.parse("2026-12-15T09:00:00.000Z");
    await a.run({
      type: "account.monthStart",
      id: CARD,
      body: { startDay: 2 },
    });
    for (let round = 0; round < 3; round++) {
      for (const s of stores) await push(s);
      for (const s of stores) await pull(s);
      for (const s of stores) await s.run({ type: "automatic.materialize" });
    }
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
    for (const s of stores) s.close();
  });
});
