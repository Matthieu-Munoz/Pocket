import { describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { loanRemaining } from "../engine/balances";
import { dueItems } from "../engine/month";
import { comingMonths } from "../engine/projection";
import { planFor } from "../engine/schedule";
import { monthInputFor } from "../views/month-input";
import { TestStore } from "../views/testing";
import { materializeAutomatic } from "./automatic";

const OCT = "2026-10" as MonthKey;
const NOV = "2026-11" as MonthKey;
const today = "2026-11-30" as IsoDate;

function paid(amount: number, automatic = false) {
  const startingDate = "2026-10-01" as IsoDate;
  const s = new TestStore(null, startingDate);
  s.ok({ type: "settings.startDay", body: { startDay: 1 } });
  const account = (
    name: string,
    kind: "current" | "loan",
    startingBalance: number,
  ) =>
    s.ok({
      type: "account.create",
      body: { name, kind, startingDate, startingBalance },
    });
  const accountId = account("Courant", "current", 3001).id;
  const group = s.ok({
    type: "group.create",
    body: { name: "Prêts", icon: "shopping_cart", color: "menthe" },
  });
  const loan = account("Auto", "loan", 509);
  const old = account("Études", "loan", 219);
  s.ok({ type: "account.archive", id: old.id });
  const line = s.ok({
    type: "line.create",
    body: {
      name: "Auto",
      kind: "bill",
      groupId: group.id,
      amount: 509,
      frequency: "monthly",
      dueDay: 31,
      startMonth: OCT,
      defaultAccountId: accountId,
      loanAccountId: loan.id,
      automatic,
    },
  });
  const payment = { lineId: line.id, accountId };
  const date = "2026-10-31" as IsoDate;
  s.at(date).ok({
    type: "transaction.upsert",
    id: s.ctx.newId(),
    body: { ...payment, type: "expense", amount, date },
  });
  const close = () => {
    const { close } = s.at("2026-11-02" as IsoDate).ok({
      type: "month.close",
      month: OCT,
      body: { leftoverChoice: { kind: "carry" } },
    });
    s.at(today);
    return close.effects;
  };
  const input = (month = NOV) => monthInputFor(s.state, month);
  const debt = () => loanRemaining(loan, input().transactions, input().lines);
  const due = { ...payment, month: NOV, date: today, amount: 509 };
  return { s, loan, old, line, close, input, debt, due };
}

describe("the last loan payment at close", () => {
  it("ends the bill in the paid month even when closed later, until reopened", () => {
    const { s, loan, old, line, close, input, debt } = paid(509);
    const archived = s.get("account", old.id);
    s.ok({
      type: "lineOverride.put",
      lineId: line.id,
      month: NOV,
      body: { amount: 125 },
    });
    expect(close()).toMatchObject({
      archivedLineIds: [line.id],
      archivedAccountIds: [loan.id],
    });
    expect(debt()).toBe(0);
    expect(dueItems(input(OCT), today)).toMatchObject([
      { status: "settled", actual: 509 },
    ]);
    expect(dueItems(input(), today)).toEqual([]);
    expect(planFor(NOV, input())).toEqual([]);
    expect(comingMonths(input(), NOV, 2, today)).toMatchObject([
      { bills: 0, loans: [] },
      { bills: 0, loans: [] },
    ]);
    s.ok({ type: "month.reopen", month: OCT });
    expect(s.get("account", old.id)).toEqual(archived);
    expect(s.get("account", loan.id)?.archivedAt).toBeNull();
    expect(s.get("line", line.id)?.archivedAt).toBeNull();
    expect(planFor(NOV, input())).toMatchObject([{ planned: 125 }]);
    expect(debt()).toBe(0);
  });

  it("preserves a subsequent manual archive and a retry of the original payment", () => {
    const { s, line, due, close, input, debt } = paid(508);
    const last = {
      ...due,
      month: OCT,
      date: s.ctx.today,
      amount: 1,
      transactionId: s.ctx.newId(),
    };
    s.ok({ type: "due.validate", body: last });
    close();
    expect(s.run({ type: "due.validate", body: last })).toMatchObject({
      writes: [],
    });
    expect(debt()).toBe(0);
    expect(planFor(NOV, input())).toEqual([]);
    s.ok({ type: "line.unarchive", id: line.id });
    s.ok({ type: "line.archive", id: line.id });
    expect(planFor(NOV, input())).toMatchObject([{ planned: 509 }]);
  });

  it.each([true, undefined] as const)(
    "refuses stale November commands (pendingOnly %s)",
    (pendingOnly) => {
      const { s, close, debt, due } = paid(509);
      close();
      const conflict = {
        error: "conflict",
        message: CONFLICT_MESSAGES.changedDue,
      };
      expect(s.run({ type: "due.validate", pendingOnly, body: due })).toEqual(
        conflict,
      );
      expect(
        s.run({
          type: "due.skip",
          pendingOnly,
          body: { lineId: due.lineId, month: NOV },
        }),
      ).toEqual(conflict);
      expect(s.all("transaction")).toHaveLength(1);
      expect(s.all("lineOverride")).toEqual([]);
      expect(debt()).toBe(0);
    },
  );

  it.each([508, 509])(
    "keeps a one-cent override after a payment of %i and any refund",
    (amount) => {
      const { s, line, close, debt, due, input } = paid(amount);
      if (amount === 509) {
        s.ok({
          type: "transaction.upsert",
          id: s.ctx.newId(),
          body: {
            lineId: line.id,
            accountId: due.accountId,
            type: "refund",
            amount: 1,
            date: s.ctx.today,
          },
        });
      }
      s.ok({
        type: "lineOverride.put",
        lineId: line.id,
        month: NOV,
        body: { amount: 1 },
      });
      expect(close()).toMatchObject({
        archivedLineIds: [],
        archivedAccountIds: [],
      });
      expect(debt()).toBe(1);
      expect(dueItems(input(), today)).toMatchObject([{ planned: 1 }]);
      s.ok({
        type: "due.validate",
        pendingOnly: true,
        body: { ...due, amount: 1 },
      });
      expect(debt()).toBe(0);
    },
  );

  it("keeps automatic entries off the paid-off loan only", () => {
    const full = paid(509, true);
    const partial = paid(508, true);
    full.close();
    partial.close();
    expect(materializeAutomatic(full.s.state, today)).toEqual([]);
    expect(materializeAutomatic(partial.s.state, today)).toMatchObject([
      {
        kind: "transaction",
        data: { occurrenceMonth: NOV, lineId: partial.line.id },
      },
    ]);
  });
});
