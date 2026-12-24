// Derived late changes (Task L3): the service's tests (`late-changes.test.ts`)
// with their expectations moved from stored `lateChange` carries to
// `lateChangeCarries`, and Review Focus 5: two devices writing into closed
// novembre offline, then décembre's close freezing the late change.
import { beforeEach, describe, expect, it } from "vitest";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { TransactionUpsert } from "../domain/transactions";
import type { DateRange } from "../engine/calendar";
import { weekReview } from "../engine/checkin";
import { closePreview, closeSnapshot } from "../engine/close";
import { reportMonths } from "../engine/rapports";
import { exampleIds as X } from "../fixtures/example-world";
import { fixtureRecord } from "../fixtures/state-from-world";
import { idFor } from "../local/ids";
import {
  frozenLateChanges,
  lateChangeCarries,
  ledgerFirstOpenMonth,
} from "./late-changes";
import { DEC, DEVICE_B, JAN, Ledger, NOV, OCT } from "./ledger.testkit";

const A = X.accounts;
const L = X.lines;
const T = X.transactions;
const PT = X.pendingTransfers;
const douze = T.horsPlanApresCloture;

let ledger: Ledger;
let snapshots: string;
let decBefore: number;

const closes = (l: Ledger = ledger) =>
  JSON.stringify(
    l.state.all("monthClose").map((c) => [c.month, c.snapshot, c.reopenedAt]),
  );
/** The late-change carries into the first open month as [from, into, amount]. */
const carries = (l: Ledger = ledger): [MonthKey, MonthKey, number][] => {
  const first = ledgerFirstOpenMonth(l.state);
  if (!first) return [];
  return lateChangeCarries(l.state, first).map((c) => [
    c.fromMonth,
    c.intoMonth,
    c.amount,
  ]);
};
const decembre = (l: Ledger = ledger) => l.summary(DEC).figures.leftToSpend;

beforeEach(() => {
  ledger = new Ledger();
  snapshots = closes();
  decBefore = decembre();
});

/** The checks every case ends with: closes unchanged, the carries, décembre moved by their change. */
function expectCarried(expected: [MonthKey, MonthKey, number][]): number {
  expect(closes()).toBe(snapshots);
  expect(carries()).toEqual(expected);
  return decembre() - decBefore;
}

const upsert = (id: Id, body: Partial<TransactionUpsert>) =>
  ledger.run({ type: "transaction.upsert", id, body: body as never });

function edit(id: Id, patch: Partial<TransactionUpsert>) {
  const stored = ledger.tx(id);
  if (!stored) throw new Error(`no ${id}`);
  const out = upsert(id, {
    type: stored.type,
    amount: stored.amount,
    date: stored.date,
    countsFor: stored.countsFor,
    accountId: stored.accountId,
    potId: stored.potId,
    toAccountId: stored.toAccountId,
    toPotId: stored.toPotId,
    lineId: stored.lineId,
    description: stored.description,
    name: stored.name,
    emoji: stored.emoji,
    paidFromPotId: stored.paidFromPotId,
    tags: stored.tags,
    ...patch,
  });
  if ("error" in out) throw new Error(out.message);
  return out;
}

const fiveEuros = (fields: Partial<TransactionUpsert> = {}) => ({
  type: "expense" as const,
  amount: 500 as Cents,
  date: "2026-11-20" as IsoDate,
  accountId: A.compteCourant,
  ...fields,
});

it("the fixture: novembre's 12 € after close is its −12 € carry into décembre, the first open month", () => {
  expect(ledgerFirstOpenMonth(ledger.state)).toBe(DEC);
  expect(carries()).toEqual([[NOV, DEC, -1200]]);
  expect(lateChangeCarries(ledger.state, DEC)[0]).toMatchObject({
    id: idFor("carriedEntry", [DEC, "lateChange", NOV]),
    reason: "lateChange",
    lineId: null,
  });
  // Nothing about it is stored: the legacy carry record isn't read.
  expect(frozenLateChanges(ledger.state)).toEqual([]);
});

describe("the carry's time: the writes that moved it (the check-in's lateChanges)", () => {
  /** The carry into décembre as [createdAt, updatedAt]. */
  const stamps = () =>
    lateChangeCarries(ledger.state, DEC).map((c) => [c.createdAt, c.updatedAt]);
  const novClosedAt = () =>
    ledger.state.all("monthClose").find((c) => c.month === NOV)?.closedAt;

  it("nothing logged since novembre's close: its close's time", () => {
    const at = novClosedAt();
    expect(stamps()).toEqual([[at, at]]);
  });

  it("a write into closed novembre: the carry is stamped with it, and the week's check-in lists it", () => {
    const id = ledger.newId();
    upsert(id, fiveEuros());
    const at = ledger.tx(id)?.updatedAt;
    expect(at?.startsWith("2026-12-10T18:00")).toBe(true);
    expect(stamps()).toEqual([[at, at]]);
    const week = { start: "2026-12-07", end: "2026-12-13" } as DateRange;
    expect(
      weekReview(ledger.input(DEC), week, "2026-12-10" as IsoDate).lateChanges,
    ).toEqual([{ fromMonth: NOV, intoMonth: DEC, amount: -1700 }]);
    const before = { start: "2026-11-30", end: "2026-12-06" } as DateRange;
    expect(
      weekReview(ledger.input(DEC), before, "2026-12-10" as IsoDate)
        .lateChanges,
    ).toEqual([]);
  });

  it("two writes: created at the first, updated at the last", () => {
    const first = ledger.newId();
    upsert(first, fiveEuros());
    const second = ledger.newId();
    upsert(second, fiveEuros({ amount: 300 as Cents }));
    expect(stamps()).toEqual([
      [ledger.tx(first)?.createdAt, ledger.tx(second)?.createdAt],
    ]);
  });
});

describe("a new expense in novembre", () => {
  it("added: the carry is the net, −17 €, décembre moves by −5 €", () => {
    const out = upsert(ledger.newId(), fiveEuros());
    if ("error" in out) throw new Error(out.message);
    expect(out.result.notes).toContain("closedMonth");
    expect(expectCarried([[NOV, DEC, -1700]])).toBe(-500);
  });

  it("the same upsert twice: one row, one carry", () => {
    const id = ledger.newId();
    upsert(id, fiveEuros());
    upsert(id, fiveEuros());
    expect(expectCarried([[NOV, DEC, -1700]])).toBe(-500);
  });
});

describe("the 12 € added after close", () => {
  it("edited to 20 €: −20 €", () => {
    edit(douze, { amount: 2000 as Cents });
    expect(expectCarried([[NOV, DEC, -2000]])).toBe(-800);
  });

  it("edited back to 12 €: −12 € again", () => {
    edit(douze, { amount: 2000 as Cents });
    edit(douze, { amount: 1200 as Cents });
    expect(expectCarried([[NOV, DEC, -1200]])).toBe(0);
  });

  it("deleted: no carry; restored: −12 €", () => {
    expect(
      ledger.ok({ type: "transaction.delete", id: douze }).notes,
    ).toContain("closedMonth");
    expect(expectCarried([])).toBe(1200);
    ledger.ok({ type: "transaction.delete", id: douze });
    expect(expectCarried([])).toBe(1200);
    ledger.ok({ type: "transaction.restore", id: douze });
    expect(expectCarried([[NOV, DEC, -1200]])).toBe(0);
  });

  it("re-dated into décembre: no carry, décembre counts it itself", () => {
    edit(douze, { date: "2026-12-05" as IsoDate, countsFor: null });
    expect(expectCarried([])).toBe(0);
  });

  it("re-dated from novembre to octobre: each closed month its own carry", () => {
    const out = edit(douze, { date: "2026-10-20" as IsoDate, countsFor: null });
    expect(out.result.notes).toContain("closedMonth");
    expect(expectCarried([[OCT, DEC, -1200]])).toBe(0);
  });

  it("counts for décembre: no carry", () => {
    edit(douze, { countsFor: DEC });
    expect(expectCarried([])).toBe(0);
  });
});

describe("due items and transfers in novembre", () => {
  const netflix = () => ({
    lineId: L.netflix,
    month: NOV,
    amount: 1349,
    date: "2026-11-15" as IsoDate,
    accountId: A.compteCourant,
    transactionId: ledger.newId(),
  });

  it("_Valider_ into closed novembre is taken: its amount carried", () => {
    ledger.ok({ type: "due.validate", body: netflix() });
    expect(expectCarried([[NOV, DEC, -2549]])).toBe(-1349);
  });

  it("_Valider_ twice with one transactionId: one row, one carry", () => {
    const body = netflix();
    ledger.ok({ type: "due.validate", body });
    ledger.ok({ type: "due.validate", body });
    expect(expectCarried([[NOV, DEC, -2549]])).toBe(-1349);
  });

  it("_C’est fait_ dated in novembre: the carry stays the net", () => {
    ledger.ok({
      type: "transfer.done",
      id: PT.voyageBilletsDeTrain,
      body: { date: "2026-12-01" as IsoDate, transactionId: ledger.newId() },
    });
    expect(closes()).toBe(snapshots);
    expect(carries()).toEqual([[NOV, DEC, -1200]]);
  });

  it("the Billets de train repay deleted: the expense counts whole in novembre; restored: as before", () => {
    ledger.ok({ type: "transfer.delete", id: PT.voyageBilletsDeTrain });
    expect(expectCarried([[NOV, DEC, -19200]])).toBe(-18000);
    ledger.ok({ type: "transfer.restore", id: PT.voyageBilletsDeTrain });
    expect(expectCarried([[NOV, DEC, -1200]])).toBe(0);
  });
});

// Review Focus 5: late changes and the close across devices.
describe("two devices, then décembre's close", () => {
  /** Décembre closed on `device`, as `month.close` freezes it: its late changes taken in. */
  function closeDecembre(device: Ledger): void {
    device.today = "2027-01-06" as IsoDate;
    device.materialize();
    const state = device.state;
    const lateChangesIn = Object.fromEntries(
      lateChangeCarries(state, DEC).map((c) => [c.fromMonth, c.amount]),
    );
    const at = device.ctx().now;
    device.put(
      fixtureRecord("monthClose", {
        id: idFor("monthClose", [DEC]),
        createdAt: at,
        updatedAt: at,
        month: DEC,
        closedAt: at,
        reopenedAt: null,
        leftoverChoice: null,
        snapshot: closeSnapshot(closePreview(device.input(DEC), [])),
        lateChangesIn,
      }),
    );
  }

  it("both write into closed novembre offline: merged, one net carried once into the first open month", () => {
    const phone = ledger.fork(DEVICE_B);
    upsert(ledger.newId(), fiveEuros());
    phone.ok({
      type: "transaction.upsert",
      id: phone.newId(),
      body: fiveEuros({ amount: 500 as Cents, date: "2026-11-25" as IsoDate }),
    });
    // Each sees only its own until they sync.
    expect(carries()).toEqual([[NOV, DEC, -1700]]);
    expect(carries(phone)).toEqual([[NOV, DEC, -1700]]);
    Ledger.sync(ledger, phone);
    expect(carries()).toEqual([[NOV, DEC, -2200]]);
    expect(carries(phone)).toEqual([[NOV, DEC, -2200]]);
    expect(decembre(phone)).toBe(decembre());
    expect(decembre()).toBe(decBefore - 1000);
  });

  it("after décembre's close freezes lateChangesIn.novembre, a further edit carries only the difference; reopening décembre releases it", () => {
    const phone = ledger.fork(DEVICE_B);
    upsert(ledger.newId(), fiveEuros());
    phone.ok({
      type: "transaction.upsert",
      id: phone.newId(),
      body: fiveEuros(),
    });
    Ledger.sync(ledger, phone);
    closeDecembre(ledger);
    const close = ledger.state.get("monthClose", idFor("monthClose", [DEC]));
    expect(close?.lateChangesIn).toEqual({ [NOV]: -2200 });

    // Janvier is open now; novembre's −22 € is décembre's, nothing more.
    expect(ledgerFirstOpenMonth(ledger.state)).toBe(JAN);
    expect(carries()).toEqual([]);
    expect(
      frozenLateChanges(ledger.state).map((c) => [
        c.fromMonth,
        c.intoMonth,
        c.amount,
      ]),
    ).toEqual([[NOV, DEC, -2200]]);
    // Décembre recomputes to its snapshot: no late change of its own.
    expect(closePreview(ledger.input(DEC), []).lateChange).toBe(0);

    // The frozen carry keeps the time of the writes it took in, not the close's.
    const written = ledger.state
      .all("closedMonthEdit")
      .map((e) => e.createdAt)
      .sort();
    expect(
      frozenLateChanges(ledger.state).map((c) => [c.createdAt, c.updatedAt]),
    ).toEqual([[written[0], written.at(-1)]]);
    expect((written.at(-1) ?? "") < (close?.closedAt ?? "")).toBe(true);

    // A further 3 € in novembre: only the difference goes into janvier,
    // stamped with that write alone.
    const further = ledger.newId();
    upsert(further, fiveEuros({ amount: 300 as Cents }));
    expect(carries()).toEqual([[NOV, JAN, -300]]);
    // Rapports: only what went past décembre is said apart.
    const lateInto = () =>
      reportMonths(ledger.input(JAN), NOV, NOV, ledger.today)[0]?.lateInto;
    expect(lateInto()).toEqual([{ month: JAN, amount: -300 }]);
    const furtherAt = ledger.tx(further)?.updatedAt;
    expect(
      lateChangeCarries(ledger.state, JAN).map((c) => [
        c.createdAt,
        c.updatedAt,
      ]),
    ).toEqual([[furtherAt, furtherAt]]);

    // The phone gets the close and the write: the same figures.
    Ledger.sync(ledger, phone);
    expect(carries(phone)).toEqual([[NOV, JAN, -300]]);

    // Reopening décembre releases what it took in.
    const at = ledger.ctx().now;
    ledger.apply(
      [
        {
          kind: "monthClose",
          id: idFor("monthClose", [DEC]),
          data: { ...(close as NonNullable<typeof close>), reopenedAt: at },
        },
      ],
      at,
    );
    expect(ledgerFirstOpenMonth(ledger.state)).toBe(DEC);
    expect(carries()).toEqual([[NOV, DEC, -2500]]);
    expect(lateInto()).toBeUndefined();
    expect(frozenLateChanges(ledger.state)).toEqual([]);
  });
});
