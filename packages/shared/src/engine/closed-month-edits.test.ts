// The closed-month edit log's rule (Phase 6 plan, Decisions: the closed-month
// edit log; local-first point 2). Months from the 5th, as the example world:
// novembre runs 5 novembre → 4 décembre, décembre 5 décembre → 4 janvier.
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { RowContext } from "./account-months";
import {
  closedMonthEditsFor,
  type LoggedTransaction,
} from "./closed-month-edits";

const ctx: RowContext = {
  rules: [{ fromMonth: "2026-01" as MonthKey, startDay: 5 }],
  lines: [],
  accounts: [],
};
const OCT = "2026-10" as MonthKey;
const NOV = "2026-11" as MonthKey;
const DEC = "2026-12" as MonthKey;
const id = "01900000-0000-7000-8000-000000000001" as Id;

const row = (fields: Partial<LoggedTransaction> = {}): LoggedTransaction => ({
  id,
  type: "expense",
  amount: 1200,
  date: "2026-11-20" as IsoDate,
  countsFor: null,
  accountId: "a" as Id,
  lineId: null,
  name: "Pharmacie",
  paidFromPotId: null,
  clientOpId: null,
  createdAt: "2026-11-20T10:00:00.000Z",
  updatedAt: "2026-11-20T10:00:00.000Z",
  deletedAt: null,
  tags: [],
  ...fields,
});
const deletedAt = "2026-12-12T10:00:00.000Z";

const log = (
  before: LoggedTransaction | null,
  after: LoggedTransaction | null,
  closed: MonthKey[] = [NOV],
) =>
  closedMonthEditsFor(before, after, closed, ctx).map((e) => [
    e.month,
    e.kind,
    e.transactionId,
  ]);

describe("closedMonthEditsFor: one row per closed month a write touches", () => {
  it("added in closed novembre", () => {
    expect(log(null, row())).toEqual([[NOV, "added", id]]);
  });

  it("edited in closed novembre: the amount, the line, the tags, the pot", () => {
    expect(log(row(), row({ amount: 1500 }))).toEqual([[NOV, "edited", id]]);
    expect(log(row(), row({ lineId: "l" as Id }))).toEqual([
      [NOV, "edited", id],
    ]);
    expect(log(row(), row({ tags: ["t"] }))).toEqual([[NOV, "edited", id]]);
    expect(log(row(), row({ paidFromPotId: "p" }))).toEqual([
      [NOV, "edited", id],
    ]);
    // Re-dated inside novembre.
    expect(log(row(), row({ date: "2026-11-25" as IsoDate }))).toEqual([
      [NOV, "edited", id],
    ]);
  });

  it("deleted in closed novembre (soft-deleted or purged)", () => {
    expect(log(row(), row({ deletedAt }))).toEqual([[NOV, "deleted", id]]);
    expect(log(row(), null)).toEqual([[NOV, "deleted", id]]);
  });

  it("restored in closed novembre, by a restore or an upsert bringing it back elsewhere", () => {
    expect(log(row({ deletedAt }), row())).toEqual([[NOV, "restored", id]]);
    // Brought back dated in décembre: restored there only.
    expect(
      log(row({ deletedAt }), row({ date: "2026-12-10" as IsoDate }), [
        NOV,
        DEC,
      ]),
    ).toEqual([[DEC, "restored", id]]);
  });

  it("re-dated out of novembre into décembre: movedOut for novembre; edited for décembre only if closed", () => {
    const redated = row({ date: "2026-12-10" as IsoDate });
    expect(log(row(), redated)).toEqual([[NOV, "movedOut", id]]);
    expect(log(row(), redated, [NOV, DEC])).toEqual([
      [NOV, "movedOut", id],
      [DEC, "edited", id],
    ]);
  });

  it("re-counted for décembre (countsFor), same date: movedOut too", () => {
    expect(log(row(), row({ countsFor: DEC }))).toEqual([
      [NOV, "movedOut", id],
    ]);
  });

  it("moved between two closed months (novembre → octobre): movedOut for one, edited for the other", () => {
    expect(
      log(row(), row({ date: "2026-10-20" as IsoDate }), [OCT, NOV]),
    ).toEqual([
      [NOV, "movedOut", id],
      [OCT, "edited", id],
    ]);
  });

  it("from open décembre into closed novembre: edited for novembre", () => {
    expect(log(row({ date: "2026-12-10" as IsoDate }), row())).toEqual([
      [NOV, "edited", id],
    ]);
  });

  it("a write touching no closed month: nothing", () => {
    const dec = row({ date: "2026-12-10" as IsoDate });
    expect(log(null, dec)).toEqual([]);
    expect(log(dec, { ...dec, amount: 99 })).toEqual([]);
    expect(log(dec, { ...dec, deletedAt })).toEqual([]);
    expect(log({ ...dec, deletedAt }, dec)).toEqual([]);
    expect(log(null, row(), [])).toEqual([]);
  });

  it("nothing changed, or only bookkeeping: nothing", () => {
    expect(log(row(), row())).toEqual([]);
    expect(
      log(
        row(),
        row({
          clientOpId: "op",
          updatedAt: "2026-12-12T10:00:00.000Z",
          // A null countsFor stored resolved to the same month.
          countsFor: NOV,
        }),
      ),
    ).toEqual([]);
    // Tags in another order.
    expect(log(row({ tags: ["a", "b"] }), row({ tags: ["b", "a"] }))).toEqual(
      [],
    );
  });

  it("deleted twice, a deleted row purged, nothing either side: nothing", () => {
    expect(log(row({ deletedAt }), row({ deletedAt }))).toEqual([]);
    expect(log(row({ deletedAt }), null)).toEqual([]);
    expect(log(null, null)).toEqual([]);
  });
});
