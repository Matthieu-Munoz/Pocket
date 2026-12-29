import { describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { loanRemaining } from "../engine/balances";
import { automaticToLog, dueItems } from "../engine/month";
import { comingMonths } from "../engine/projection";
import { planFor } from "../engine/schedule";
import { monthInputFor } from "../views/month-input";
import { TestStore } from "../views/testing";
import { materializeAutomatic } from "./automatic";
import { DEVICE_B, Ledger } from "./ledger.testkit";

const OCT = "2026-10" as MonthKey;
const NOV = "2026-11" as MonthKey;
const today = "2026-11-30" as IsoDate;

function paid(amount: number, automatic = false, principal = 509) {
  const startingDate = "2026-10-01" as IsoDate;
  const s = new TestStore(null, startingDate);
  s.ok({ type: "settings.startDay", body: { startDay: 1 } });
  s.ok({ type: "setup.patch", body: { done: true } });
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
  const loan = account("Auto", "loan", principal);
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

  it("keeps the planned amount for review when it exceeds the debt", () => {
    const { s, debt, input, close } = paid(508, true);
    close();
    expect(debt()).toBe(1);
    expect(dueItems(input(), today)).toMatchObject([
      { planned: 509, automatic: false, status: "due" },
    ]);
    expect(materializeAutomatic(s.state, today)).toEqual([]);
    expect(debt()).toBe(1);
  });

  it("keeps automatic entries when the outstanding debt covers a full payment", () => {
    const full = paid(509, true);
    const partial = paid(508, true, 1017);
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

describe("automatic loan payments", () => {
  const later = "2027-11-30" as IsoDate;
  const log = (s: TestStore, date = today) =>
    s.at(date).ok({ type: "automatic.materialize" }).logged;

  it("respects a manual payoff before close and after reopen while keeping the schedule", () => {
    const { s, debt, input, close } = paid(509, true);
    const payments = s.all("transaction");
    expect(automaticToLog(input(), today)).toEqual([]);
    expect(dueItems(input(), today)).toMatchObject([{ automatic: false }]);
    expect(materializeAutomatic(s.state, today)).toEqual([]);
    close();
    s.ok({ type: "month.reopen", month: OCT });
    expect(planFor(NOV, input())).toMatchObject([{ planned: 509 }]);
    expect(log(s)).toBe(0);
    expect(log(s, later)).toBe(0);
    expect(s.all("transaction")).toEqual(payments);
    expect(debt()).toBe(0);
  });

  it("a device with the payment but without the close has no extra debit to send", () => {
    const { s, loan } = paid(509, true);
    const a = new Ledger([...s.records.values()]);
    const b = a.fork(DEVICE_B);
    a.at(today);
    a.ok({
      type: "month.close",
      month: OCT,
      body: { leftoverChoice: { kind: "carry" } },
    });
    b.at(today);
    expect(b.state.all("monthClose")).toEqual([]);
    expect(b.run({ type: "automatic.materialize" })).toMatchObject({
      writes: [],
    });
    Ledger.sync(a, b);
    for (const device of [a, b]) {
      const input = device.input(NOV);
      expect(input.transactions).toMatchObject([
        { source: "manual", amount: 509 },
      ]);
      expect(loanRemaining(loan, input.transactions, input.lines)).toBe(0);
    }
  });

  it("pays the one-cent override once and stops, even when catching up a year", () => {
    const { s, line, debt } = paid(508, true);
    s.ok({
      type: "lineOverride.put",
      lineId: line.id,
      month: NOV,
      body: { amount: 1 },
    });
    expect(log(s, later)).toBe(1);
    expect(debt()).toBe(0);
    expect(log(s, later)).toBe(0);
  });

  it("preserves an edited entry and a later manual payoff without filling the gap", () => {
    const { s, debt, due } = paid(509, true, 1018);
    expect(log(s)).toBe(1);
    const entry = s.all("transaction").find((t) => t.source === "automatic");
    if (!entry) throw new Error("Missing automatic entry");
    const payment = {
      type: "expense" as const,
      accountId: due.accountId,
      lineId: due.lineId,
    };
    s.ok({
      type: "transaction.upsert",
      id: entry.id,
      body: { ...payment, date: today, amount: 500 },
    });
    expect(debt()).toBe(9);
    const date = "2027-01-03" as IsoDate;
    s.at(date).ok({
      type: "transaction.upsert",
      id: s.ctx.newId(),
      body: { ...payment, date, amount: 9 },
    });
    const payments = s.all("transaction");
    expect(log(s, later)).toBe(0);
    expect(s.all("transaction")).toEqual(payments);
    expect(debt()).toBe(0);
  });

  it("does not backfill months paid off before a later refund", () => {
    const { s, due, debt } = paid(509, true);
    const date = "2027-01-03" as IsoDate;
    s.at(date).ok({
      type: "transaction.upsert",
      id: s.ctx.newId(),
      body: {
        type: "refund",
        accountId: due.accountId,
        lineId: due.lineId,
        date,
        amount: 509,
      },
    });
    expect(log(s, later)).toBe(1);
    expect(
      s.all("transaction").filter((t) => t.source === "automatic"),
    ).toMatchObject([{ date: "2027-02-28", amount: 509 }]);
    expect(debt()).toBe(0);
  });

  it("rechecks the loan after a different bill settles it in the same pass", () => {
    const { s, line, loan, debt } = paid(509, true, 1018);
    const second = s.ok({
      type: "line.create",
      body: {
        name: "Solde",
        kind: "bill",
        groupId: line.groupId,
        amount: 509,
        frequency: "monthly",
        dueDay: 2,
        startMonth: NOV,
        defaultAccountId: line.defaultAccountId,
        loanAccountId: loan.id,
        automatic: true,
      },
    });
    expect(log(s)).toBe(1);
    expect(
      s.all("transaction").find((t) => t.source === "automatic")?.lineId,
    ).toBe(second.id);
    expect(debt()).toBe(0);
  });

  it("does not automatically overdraw a shared loan with two bills", () => {
    const { s, line, loan, debt, input } = paid(509, true, 1018);
    const second = s.ok({
      type: "line.create",
      body: {
        name: "Solde",
        kind: "bill",
        groupId: line.groupId,
        amount: 107,
        frequency: "monthly",
        dueDay: 2,
        startMonth: NOV,
        defaultAccountId: line.defaultAccountId,
        loanAccountId: loan.id,
        automatic: true,
      },
    });
    expect(log(s)).toBe(1);
    expect(
      s.all("transaction").find((t) => t.source === "automatic"),
    ).toMatchObject({ lineId: second.id, amount: 107 });
    expect(debt()).toBe(402);
    expect(
      dueItems(input(), today).find((t) => t.lineId === line.id),
    ).toMatchObject({ planned: 509, automatic: false });
    expect(log(s)).toBe(0);
  });

  it("honors a restored payment and never regenerates a deleted automatic entry", () => {
    const { s, debt } = paid(509, true);
    const payment = s.all("transaction")[0];
    if (!payment) throw new Error("Missing payment");
    s.ok({ type: "transaction.delete", id: payment.id });
    expect(log(s)).toBe(1);
    const entry = s.all("transaction")[0];
    if (!entry) throw new Error("Missing automatic entry");
    expect(entry.occurrenceMonth).toBe(NOV);
    s.ok({ type: "transaction.delete", id: entry.id });
    expect(log(s)).toBe(0);
    expect(debt()).toBe(509);
    s.ok({ type: "transaction.restore", id: payment.id });
    expect(log(s, later)).toBe(0);
    expect(s.state.record("transaction", entry.id)?.deletedAt).not.toBeNull();
    expect(debt()).toBe(0);
  });

  it("keeps the active bill of a manually archived loan with money still owed", () => {
    const { s, loan, debt } = paid(509, true, 1018);
    s.ok({ type: "account.archive", id: loan.id });
    expect(log(s)).toBe(1);
    expect(debt()).toBe(0);
  });
});
