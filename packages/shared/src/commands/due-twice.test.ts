// One bill confirmed on two devices that were both offline (Keel K20): both
// records stay, and Activité asks (_Noté deux fois ?_). Only the owner can say
// whether one is a mistake.
import { beforeEach, describe, expect, it } from "vitest";
import type { DueItem } from "../api/months";
import type { Cents, Id, IsoDate } from "../domain/primitives";
import { countedMonthOf } from "../engine/account-months";
import { exampleIds as X } from "../fixtures/example-world";
import { duplicateRowMeta } from "../ui/activity";
import { activityPocket } from "../views/activity-pocket";
import { ledgerCalendar, ledgerTransactions } from "./late-changes";
import { DEC, DEVICE_B, Ledger } from "./ledger.testkit";

let laptop: Ledger;
let phone: Ledger;
let bill: DueItem;
const dueIn = (on: Ledger) => on.summary(DEC).due;

beforeEach(() => {
  laptop = new Ledger();
  phone = laptop.fork(DEVICE_B);
  const found = dueIn(laptop).find(
    (d) => d.status === "due" || d.status === "upcoming",
  );
  if (!found) throw new Error("no bill to confirm");
  bill = found;
});

const confirm = (on: Ledger, over = {}) =>
  on.ok({
    type: "due.validate",
    pendingOnly: true,
    body: {
      lineId: bill.lineId,
      month: DEC,
      amount: bill.planned,
      date: laptop.today,
      accountId: X.accounts.compteCourant,
      ...over,
    },
  }).transaction;
const pairs = (on: Ledger) => {
  const calendar = ledgerCalendar(on.state);
  return activityPocket(on.state, {
    today: on.today,
    month: DEC,
    rows: ledgerTransactions(on.state).filter(
      (t) => t.deletedAt === null && countedMonthOf(t, calendar) === DEC,
    ),
  }).duplicates;
};

describe("a bill confirmed twice offline", () => {
  it("keeps both and asks, whatever each says was paid and when", () => {
    const first = confirm(laptop);
    const second = confirm(phone, {
      amount: (bill.planned + 100) as Cents,
      date: "2026-12-09" as IsoDate,
    });
    expect(pairs(laptop)).toEqual([]);
    Ledger.sync(laptop, phone);
    for (const device of [laptop, phone]) {
      expect(device.tx(first.id)?.deletedAt).toBeNull();
      expect(device.tx(second.id)?.deletedAt).toBeNull();
      const [pair, ...others] = pairs(device);
      expect(others).toEqual([]);
      expect([pair?.first.id, pair?.second.id].sort()).toEqual(
        [first.id, second.id].sort(),
      );
    }
  });

  it("one removed: the bill stays confirmed and nothing asks", () => {
    confirm(laptop);
    const second = confirm(phone);
    Ledger.sync(laptop, phone);
    laptop.ok({ type: "transaction.delete", id: second.id });
    expect(pairs(laptop)).toEqual([]);
    expect(dueIn(laptop).find((d) => d.lineId === bill.lineId)?.status).toBe(
      "settled",
    );
  });

  it("two bills, or one confirmed once and corrected, are no pair", () => {
    const { id } = confirm(laptop);
    Ledger.sync(laptop, phone);
    // The same payment sent again writes nothing.
    phone.ok({
      type: "due.validate",
      body: {
        lineId: bill.lineId,
        month: DEC,
        amount: bill.planned,
        date: laptop.today,
        accountId: X.accounts.compteCourant,
        transactionId: id as Id,
      },
    });
    Ledger.sync(laptop, phone);
    expect(pairs(phone)).toEqual([]);
  });

  it("says what may tell them apart: the day, the account, the device", () => {
    const tx = confirm(laptop);
    expect(duplicateRowMeta(tx, "le téléphone", "Compte courant")).toBe(
      "10 déc., Compte courant, sur le téléphone",
    );
    expect(
      duplicateRowMeta({ ...tx, source: "manual" }, "le téléphone", "X"),
    ).toMatch(/^à .*, sur le téléphone$/);
  });
});
