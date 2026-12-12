// The closed-month log as records (Task L3): the service's tests
// (`closed-month-edits.test.ts`) against the state in memory, and the
// two-device cases. Each entry is its own record with a random id, so two
// devices' entries both stay. The sync-replay cases become commands run
// twice; bootstrap and purge are the server's (no local counterpart).
import { beforeEach, describe, expect, it } from "vitest";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { TransactionUpsert } from "../domain/transactions";
import { exampleIds as X } from "../fixtures/example-world";
import {
  closedMonthEditsOf,
  reopenClosedMonthEditWrites,
} from "./closed-edits";
import { DEC, DEVICE_B, Ledger, NOV, OCT } from "./ledger.testkit";
import { transactionsMovedOutOf } from "./transactions";

const A = X.accounts;
const L = X.lines;
const douze = X.transactions.horsPlanApresCloture;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

const fiveEuros = (
  date = "2026-11-20",
  fields: Partial<TransactionUpsert> = {},
) => ({
  type: "expense" as const,
  amount: 500 as Cents,
  date: date as IsoDate,
  accountId: A.compteCourant,
  ...fields,
});
const upsert = (id: Id, body: Partial<TransactionUpsert>, l = ledger) =>
  l.ok({ type: "transaction.upsert", id, body: body as never });
const remove = (id: Id, l = ledger) => l.ok({ type: "transaction.delete", id });
const restore = (id: Id, l = ledger) =>
  l.ok({ type: "transaction.restore", id });

/** The stored row's body with `patch`. */
function edited(id: Id, patch: Partial<TransactionUpsert>, l = ledger) {
  const t = l.tx(id);
  if (!t) throw new Error(`no ${id}`);
  return {
    type: t.type,
    amount: t.amount,
    date: t.date,
    countsFor: t.countsFor,
    accountId: t.accountId,
    potId: t.potId,
    toAccountId: t.toAccountId,
    toPotId: t.toPotId,
    lineId: t.lineId,
    description: t.description,
    name: t.name,
    emoji: t.emoji,
    paidFromPotId: t.paidFromPotId,
    tags: t.tags,
    ...patch,
  };
}

/** Reopens `month` as `month.reopen` will: the close's reopenedAt and the log tombstoned. */
function reopen(month: MonthKey, l = ledger) {
  const close = l.state.all("monthClose").find((c) => c.month === month);
  if (!close) throw new Error(`no close for ${month}`);
  const at = l.ctx().now;
  l.apply(
    [
      {
        kind: "monthClose",
        id: close.id,
        data: { ...close, reopenedAt: at, updatedAt: at },
      },
      ...reopenClosedMonthEditWrites(l.state, month),
    ],
    at,
  );
}

it("the fixture starts with an empty log", () => {
  expect(ledger.log()).toEqual([]);
});

describe("through the commands", () => {
  it("added, edited, deleted, restored in novembre: one record each, random ids", () => {
    const id = ledger.newId();
    upsert(id, fiveEuros());
    upsert(id, { ...fiveEuros(), amount: 700 as Cents });
    remove(id);
    restore(id);
    expect(ledger.log()).toEqual([
      [NOV, "added", id],
      [NOV, "edited", id],
      [NOV, "deleted", id],
      [NOV, "restored", id],
    ]);
    const ids = ledger.state.all("closedMonthEdit").map((e) => e.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids).not.toContain(id);
  });

  it("a transaction edited twice in a closed month logs two records", () => {
    upsert(douze, edited(douze, { amount: 1500 as Cents }));
    upsert(douze, edited(douze, { amount: 1700 as Cents }));
    expect(ledger.log()).toEqual([
      [NOV, "edited", douze],
      [NOV, "edited", douze],
    ]);
  });

  it("a write that changes nothing, a second delete, a second restore: no record", () => {
    upsert(douze, edited(douze, {}));
    remove(douze);
    remove(douze);
    restore(douze);
    restore(douze);
    expect(ledger.log()).toEqual([
      [NOV, "deleted", douze],
      [NOV, "restored", douze],
    ]);
  });

  it("an upsert bringing back a deleted row: restored", () => {
    remove(douze);
    upsert(douze, edited(douze, { amount: 1500 as Cents }));
    expect(ledger.log()).toEqual([
      [NOV, "deleted", douze],
      [NOV, "restored", douze],
    ]);
  });

  it("re-dated out of novembre into décembre: movedOut for novembre only, and novembre still lists it", () => {
    upsert(
      douze,
      edited(douze, { date: "2026-12-05" as IsoDate, countsFor: null }),
    );
    expect(ledger.log()).toEqual([[NOV, "movedOut", douze]]);
    expect(
      transactionsMovedOutOf(ledger.state, NOV).map((tx) => [tx.id, tx.date]),
    ).toEqual([[douze, "2026-12-05"]]);
    expect(transactionsMovedOutOf(ledger.state, DEC)).toEqual([]);
  });

  it("counted for décembre instead (countsFor): movedOut too", () => {
    upsert(douze, edited(douze, { countsFor: DEC }));
    expect(ledger.log()).toEqual([[NOV, "movedOut", douze]]);
  });

  it("moved between two closed months (novembre → octobre): movedOut for one, edited for the other", () => {
    upsert(
      douze,
      edited(douze, { date: "2026-10-20" as IsoDate, countsFor: null }),
    );
    expect(ledger.log()).toEqual([
      [NOV, "movedOut", douze],
      [OCT, "edited", douze],
    ]);
  });

  it("a moved-out row deleted later isn't listed; brought back, it is again", () => {
    upsert(douze, edited(douze, { countsFor: DEC }));
    remove(douze);
    expect(transactionsMovedOutOf(ledger.state, NOV)).toEqual([]);
    restore(douze);
    expect(transactionsMovedOutOf(ledger.state, NOV).map((t) => t.id)).toEqual([
      douze,
    ]);
  });

  it("_Valider_ into closed novembre: added; run again with its transactionId, nothing more", () => {
    const body = {
      lineId: L.netflix,
      month: NOV,
      amount: 1349,
      date: "2026-11-15" as IsoDate,
      accountId: A.compteCourant,
      transactionId: ledger.newId(),
    };
    ledger.ok({ type: "due.validate", body });
    ledger.ok({ type: "due.validate", body });
    expect(ledger.log()).toEqual([[NOV, "added", body.transactionId]]);
  });

  it("nothing for an open month (décembre): added, edited, deleted", () => {
    const id = ledger.newId();
    upsert(id, fiveEuros("2026-12-08"));
    upsert(id, { ...fiveEuros("2026-12-08"), amount: 900 as Cents });
    remove(id);
    expect(ledger.log()).toEqual([]);
  });

  it("re-dated from open décembre into closed novembre: edited for novembre", () => {
    const id = ledger.newId();
    upsert(id, fiveEuros("2026-12-08"));
    upsert(id, fiveEuros("2026-11-28"));
    expect(ledger.log()).toEqual([[NOV, "edited", id]]);
  });

  it("a pot-paid expense's repay deleted, then restored: edited for novembre each time; none for décembre", () => {
    const paid = (date: string) =>
      fiveEuros(date, { paidFromPotId: X.pots.voyage });
    const nov = ledger.newId();
    upsert(nov, paid("2026-11-20"));
    const [repay] = ledger.repaysOf(nov);
    if (!repay) throw new Error("no repay");
    ledger.ok({ type: "transfer.delete", id: repay.id });
    expect(ledger.tx(nov)?.paidFromPotId).toBeNull();
    ledger.ok({ type: "transfer.restore", id: repay.id });
    expect(ledger.log()).toEqual([
      [NOV, "added", nov],
      [NOV, "edited", nov],
      [NOV, "edited", nov],
    ]);
    // A second delete of the same row changes nothing more.
    ledger.ok({ type: "transfer.delete", id: repay.id });
    ledger.ok({ type: "transfer.delete", id: repay.id });
    expect(ledger.log()).toHaveLength(4);

    const dec = ledger.newId();
    upsert(dec, paid("2026-12-08"));
    const [decRepay] = ledger.repaysOf(dec);
    if (!decRepay) throw new Error("no repay");
    ledger.ok({ type: "transfer.delete", id: decRepay.id });
    ledger.ok({ type: "transfer.restore", id: decRepay.id });
    expect(ledger.log()).toHaveLength(4);
  });
});

describe("two devices", () => {
  it("both edit the same transaction offline: both records stay after the sync", () => {
    const phone = ledger.fork(DEVICE_B);
    upsert(douze, edited(douze, { amount: 1500 as Cents }));
    upsert(douze, edited(douze, { amount: 1700 as Cents }, phone), phone);
    Ledger.sync(ledger, phone);
    const expected = [
      [NOV, "edited", douze],
      [NOV, "edited", douze],
    ];
    expect(ledger.log()).toEqual(expected);
    expect(phone.log()).toEqual(ledger.log());
    expect(ledger.logOf([NOV])).toEqual(phone.logOf([NOV]));
  });
});

describe("reopen", () => {
  it("a reopen tombstones the month's records, not the other months'", () => {
    upsert(
      douze,
      edited(douze, { date: "2026-10-20" as IsoDate, countsFor: null }),
    );
    reopen(NOV);
    expect(ledger.log()).toEqual([[OCT, "edited", douze]]);
    // Tombstoned (kept, with a deletedAt), not dropped.
    expect(
      ledger.state
        .records("closedMonthEdit")
        .filter((r) => r.deletedAt !== null)
        .map((r) => r.data?.month),
    ).toEqual([NOV]);
    // Novembre open again: a write into it leaves no record.
    upsert(ledger.newId(), fiveEuros());
    expect(ledger.log()).toEqual([[OCT, "edited", douze]]);
  });

  it("a record written before the month's live close is not listed", () => {
    upsert(douze, edited(douze, { amount: 1500 as Cents }));
    // Another device's entry, synced after novembre was reopened and closed
    // again: it predates the live close.
    const close = ledger.state.get("monthClose", X.closes.novembre);
    if (!close) throw new Error("no novembre close");
    const later = "2026-12-11T09:00:00.000Z";
    ledger.edit("monthClose", close.id, { closedAt: later });
    expect(ledger.log()).toHaveLength(1);
    expect(closedMonthEditsOf(ledger.state, [NOV])).toEqual([]);
    expect(ledger.logOf([NOV, OCT])).toEqual([]);
  });

  it("only months with a live close are listed", () => {
    upsert(douze, edited(douze, { amount: 1500 as Cents }));
    ledger.edit("monthClose", X.closes.novembre, {
      reopenedAt: "2026-12-11T09:00:00.000Z",
    });
    expect(ledger.logOf([NOV])).toEqual([]);
  });
});
