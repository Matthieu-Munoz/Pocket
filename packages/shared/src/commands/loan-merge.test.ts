import { describe, expect, it } from "vitest";
import type { Id, IsoDate } from "../domain/primitives";
import { comingMonths } from "../engine/projection";
import { accountsBundle } from "../views/accounts";
import { activityBundle } from "../views/activity";
import { homeBundle } from "../views/home";
import { monthInputFor } from "../views/month-input";
import { monthlyReportOf } from "../views/reports";
import { getTransactionOf } from "../views/services";
import { exportDataFrom } from "./export";
import { DEC, DEVICE_B, Ledger, NOV, OCT } from "./ledger.testkit";

const today = "2026-12-11" as IsoDate;
const automatic = { type: "automatic.materialize" } as const;

function world(principal: number) {
  const start = "2026-10-01" as IsoDate;
  const a = new Ledger([], { today: start, start: `${start}T08:00:00.000Z` });
  a.ok({ type: "settings.startDay", body: { startDay: 1 } });
  const account = (kind: "loan" | "current", startingBalance: number) =>
    a.ok({
      type: "account.create",
      body: { kind, name: kind, startingBalance, startingDate: start },
    });
  const payer = account("current", 4000);
  const loan = account("loan", principal);
  const group = a.ok({
    type: "group.create",
    body: { name: "Prêts", icon: "shopping_cart", color: "menthe" },
  });
  const bill = (device: Ledger, amount: number, dueDay: number) =>
    device.ok({
      type: "line.create",
      body: {
        name: "Auto",
        kind: "bill",
        automatic: true,
        amount,
        groupId: group.id,
        defaultAccountId: payer.id,
        loanAccountId: loan.id,
        frequency: "monthly",
        startMonth: OCT,
        endMonth: DEC,
        dueDay,
      },
    });
  a.ok({ type: "setup.patch", body: { done: true } });
  return { a, loan, payer, bill };
}

function offline(mode: "payoff" | "early" | "open" = "payoff") {
  const { a, loan, payer, bill } = world(1500);
  const line = bill(a, 500, 8);
  const payment = { lineId: line.id, accountId: payer.id };
  const date = "2026-10-08" as IsoDate;
  const id = a.newId();
  const correct = (amount: number) =>
    a.ok({
      type: "transaction.upsert",
      id,
      body: { ...payment, type: "expense", amount, date },
    });
  a.at(date);
  correct(500);
  const b = a.fork(DEVICE_B);
  a.at("2026-10-11" as IsoDate);
  if (mode === "early")
    a.ok({
      type: "due.validate",
      body: { ...payment, amount: 500, month: NOV, date: a.today },
    });
  else correct(1500);
  a.at("2026-11-02" as IsoDate);
  if (mode !== "open")
    a.ok({
      type: "month.close",
      month: OCT,
      body: { leftoverChoice: { kind: "carry" } },
    });
  a.at(today);
  b.at(today);
  expect(b.ok(automatic)).toEqual({ logged: 2 });
  const nov = b.transactions().find((t) => t.occurrenceMonth === NOV);
  if (!nov) throw new Error("Missing November entry");
  return { a, b, payer, loan, line, nov, correct, id };
}

describe("loan postings generated before a payment synced", () => {
  it.each(["payoff", "open", "early"] as const)(
    "converges on the explicit payment (%s) and keeps the original postings",
    (mode) => {
      const { a, b, payer, loan, nov } = offline(mode);
      const raw = b.state.record("transaction", nov.id);
      const snapshot = a.state.all("monthClose");
      Ledger.sync(a, b);
      for (const device of [a, b]) {
        expect(device.accountBalance(loan.id)).toBe(0);
        expect(device.accountBalance(payer.id)).toBe(2500);
        expect(device.run(automatic)).toMatchObject({ writes: [] });
        expect(device.state.record("transaction", nov.id)).toEqual(raw);
        expect(device.state.all("monthClose")).toEqual(snapshot);
        expect(getTransactionOf(device.state, nov.id)).toEqual(nov);
        const effective = mode === "early" ? 3 : 1;
        expect(device.transactions()).toHaveLength(effective);
        expect(device.transactions().some((t) => t.id === nov.id)).toBe(false);
        expect(monthInputFor(device.state, NOV).transactions).toHaveLength(
          effective,
        );
      }
      const saved = exportDataFrom(a.state);
      expect(saved.transactions).toContainEqual(nov);
      const restored = new Ledger([]);
      restored.ok({ type: "legacy.import", body: saved });
      expect(restored.accountBalance(loan.id)).toBe(0);
      expect(exportDataFrom(restored.state).transactions).toEqual(
        saved.transactions,
      );
    },
  );

  it("uses the same history for balances, activity, home, projections, reports and later closes", () => {
    const { a, b, loan, payer } = offline();
    Ledger.sync(a, b);
    const state = a.state;
    const accounts = accountsBundle(state, { today }).accounts;
    expect(accounts.find((ac) => ac.id === payer.id)?.balance).toBe(2500);
    expect(accounts.find((ac) => ac.id === loan.id)?.balance).toBe(0);
    expect(homeBundle(state, { today })).toMatchObject({
      kind: "month",
      allAccounts: expect.arrayContaining([
        expect.objectContaining({ id: payer.id, balance: 2500 }),
      ]),
    });
    expect(
      activityBundle(state, { today, query: { month: DEC } }).transactions,
    ).toEqual([]);
    expect(
      activityBundle(state, { today, query: { q: "Auto" } }).allResults,
    ).toHaveLength(1);
    expect(
      comingMonths(monthInputFor(state, DEC), DEC, 1, today),
    ).toMatchObject([{ loans: [], bills: 0 }]);
    expect(monthlyReportOf(state, { from: OCT, to: DEC }, today)).toMatchObject(
      { months: [{ spending: 1500 }, { spending: 0 }, { spending: 0 }] },
    );
    const { close } = a.ok({
      type: "month.close",
      month: NOV,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(close.snapshot.bills).toBe(0);
    expect(
      a.input(DEC).carried.filter((c) => c.reason === "lateChange"),
    ).toEqual([]);
    expect(a.accountBalance(loan.id)).toBe(0);
    a.ok({ type: "month.reopen", month: NOV });
    a.ok({ type: "month.reopen", month: OCT });
    expect(a.accountBalance(loan.id)).toBe(0);
    expect(a.run(automatic)).toMatchObject({ writes: [] });
  });

  it("restores both scheduled rows when the explicit payoff is undone", () => {
    const { a, b, loan, correct } = offline("open");
    Ledger.sync(a, b);
    expect(a.transactions()).toHaveLength(1);
    correct(500);
    expect(a.transactions()).toHaveLength(3);
    expect(a.accountBalance(loan.id)).toBe(0);
    expect(a.run(automatic)).toMatchObject({ writes: [] });
  });

  it("does not apply later balance corrections to earlier automatic dates", () => {
    const { a, b, loan } = offline("open");
    Ledger.sync(a, b);
    const result = a.ok({
      type: "account.correct",
      id: loan.id,
      body: { balance: 700 },
    });
    expect(result.transaction?.amount).toBe(700);
    expect(result.account.balance).toBe(700);
    expect(a.accountBalance(loan.id)).toBe(700);
  });

  it("leaves a posting already counted in a closed snapshot alone", () => {
    const { a, b, nov } = offline("open");
    for (const month of [OCT, NOV])
      b.ok({
        type: "month.close",
        month,
        body: { leftoverChoice: { kind: "carry" } },
      });
    const close = b.state.all("monthClose").find((c) => c.month === NOV);
    expect(close?.snapshot.bills).toBe(500);
    Ledger.sync(a, b);
    expect(a.transactions().find((t) => t.id === nov.id)).toEqual(nov);
    expect(a.state.all("monthClose").find((c) => c.month === NOV)).toEqual(
      close,
    );
  });

  it("keeps both bills when neither device knows of an explicit payoff", () => {
    const { a, loan, bill } = world(509);
    const b = a.fork(DEVICE_B);
    bill(a, 509, 8);
    bill(b, 107, 9);
    for (const device of [a, b]) {
      device.at("2026-10-10" as IsoDate);
      expect(device.ok(automatic).logged).toBe(1);
    }
    Ledger.sync(a, b);
    for (const device of [a, b]) {
      expect(device.run(automatic)).toMatchObject({ writes: [] });
      expect(device.transactions()).toHaveLength(2);
      expect(device.accountBalance(loan.id)).toBe(-107);
    }
  });

  it("checks the original due date against refunds, including those between postings", () => {
    const { a, b, line, payer, nov } = offline("open");
    a.ok({
      type: "transaction.upsert",
      id: a.newId(),
      body: {
        lineId: line.id,
        accountId: payer.id,
        type: "refund",
        amount: 500,
        date: "2026-11-25",
      },
    });
    Ledger.sync(a, b);
    expect(a.transactions().some((t) => t.id === nov.id)).toBe(false);
    expect(
      a.transactions().filter((t) => t.source === "automatic"),
    ).toMatchObject([{ date: "2026-12-08" }]);
  });

  it("undo of the exact early validation gives the generated occurrence back", () => {
    const { a, b, nov } = offline("early");
    Ledger.sync(a, b);
    const due = a.transactions().find((t) => t.source === "due");
    if (!due) throw new Error("Missing early payment");
    a.ok({ type: "transaction.delete", id: due.id });
    expect(a.transactions().find((t) => t.id === nov.id)).toEqual(nov);
  });

  it("preserves an owner edit that arrives after the payoff", () => {
    const { a, b, nov, loan } = offline();
    const c = b.fork("0193a5b2-7c00-7000-8000-00000000000c" as Id);
    c.ok({
      type: "transaction.upsert",
      id: nov.id,
      body: {
        type: "expense",
        date: nov.date,
        lineId: nov.lineId,
        accountId: nov.accountId,
        amount: 501,
        description: "Corrigé",
      },
    });
    Ledger.sync(a, b);
    a.ok(automatic);
    Ledger.sync(a, c);
    expect(a.transactions().find((t) => t.id === nov.id)).toMatchObject({
      amount: 501,
      description: "Corrigé",
    });
    expect(a.accountBalance(loan.id)).toBe(-501);
  });

  it("never rewrites an explicit deletion or restore", () => {
    const { a, b, nov } = offline();
    b.ok({ type: "transaction.delete", id: nov.id });
    Ledger.sync(a, b);
    expect(
      a.transactions().find((t) => t.id === nov.id)?.deletedAt,
    ).toBeTruthy();
    a.at("2026-12-12" as IsoDate);
    a.ok({ type: "transaction.restore", id: nov.id });
    expect(a.transactions().find((t) => t.id === nov.id)?.deletedAt).toBeNull();
    expect(a.run(automatic)).toMatchObject({ writes: [] });
  });

  it.each([
    "dueDay",
    "line amount",
    "account start",
    "reassigned due",
    "override",
    "automatic id",
    "account",
    "loan",
    "pot",
    "clock",
    "month",
    "calendar",
  ] as const)("keeps ambiguous records (%s)", (kind) => {
    const { a, b, nov, loan, line, payer } = offline("early");
    Ledger.sync(a, b);
    if (kind === "line amount") a.edit("line", line.id, { amount: 501 });
    if (kind === "account start")
      a.edit("account", payer.id, { startingDate: "2026-12-01" });
    if (kind === "override")
      a.ok({
        type: "lineOverride.put",
        lineId: line.id,
        month: NOV,
        body: { amount: 450 },
      });
    if (kind === "reassigned due") {
      const confirmed = a.transactions().find((t) => t.source === "due");
      if (!confirmed) throw new Error("Missing early payment");
      a.edit("transaction", confirmed.id, {
        countsFor: DEC,
        updatedAt: "2026-10-12T10:00:00.000Z",
      });
    }
    if (kind === "automatic id") {
      const record = a.state.record("transaction", nov.id);
      if (!record?.data) throw new Error("No entry");
      const id = a.newId();
      a.drop("transaction", nov.id);
      a.put({ ...record, id, data: { ...record.data, id } });
      expect(a.transactions().some((t) => t.id === id)).toBe(true);
      return;
    }
    if (kind === "dueDay") a.edit("line", line.id, { dueDay: 7 });
    if (kind === "account")
      a.edit("transaction", nov.id, { accountId: loan.id });
    if (kind === "loan") a.drop("account", loan.id);
    if (kind === "pot")
      a.edit("transaction", nov.id, { paidFromPotId: loan.id });
    if (kind === "clock") {
      const row = a.state.record("transaction", nov.id);
      if (!row) throw new Error("Missing row");
      a.put({ ...row, hlc: `1797152401000-000e-${a.deviceId}` });
    }
    if (kind === "month") a.edit("transaction", nov.id, { countsFor: DEC });
    if (kind === "calendar")
      a.edit("account", payer.id, {
        monthStart: [{ fromMonth: NOV, startDay: 12 }],
      });
    expect(a.transactions().find((t) => t.id === nov.id)).toBeDefined();
  });
});

describe("older payments after the two devices meet", () => {
  it.each(["description", "restore"] as const)(
    "keeps the original dates when changing the payoff (%s)",
    (change) => {
      const { a, b, id, loan, payer, line } = offline("open");
      Ledger.sync(a, b);
      expect(a.accountBalance(loan.id)).toBe(0);
      if (change === "restore") {
        a.ok({ type: "transaction.delete", id });
        a.ok({ type: "transaction.restore", id });
      } else {
        a.ok({
          type: "transaction.upsert",
          id,
          body: {
            type: "expense",
            date: "2026-10-08",
            accountId: payer.id,
            lineId: line.id,
            amount: 1500,
            description: "Remboursé",
          },
        });
      }
      Ledger.sync(b, a);
      for (const device of [a, b]) {
        expect(device.accountBalance(loan.id)).toBe(0);
        expect(device.accountBalance(payer.id)).toBe(2500);
        expect(device.transactions().map((t) => t.id)).toEqual([id]);
        expect(device.run(automatic)).toMatchObject({ writes: [] });
      }
    },
  );
  it.each([
    [999, 1, 1],
    [1000, 1, 0],
    [1001, 0, 499],
    [1499, 0, 1],
    [500, 2, 0],
  ])(
    "retains only the instalments covered after paying %i",
    (amount, count, remaining) => {
      const { a, b, loan, payer, correct } = offline("open");
      correct(amount);
      Ledger.sync(b, a);
      for (const device of [a, b]) {
        expect(
          device
            .transactions()
            .filter((t) => t.source === "automatic")
            .map((t) => t.date),
        ).toEqual(["2026-11-08", "2026-12-08"].slice(0, count));
        expect(device.accountBalance(loan.id)).toBe(remaining);
        expect(device.accountBalance(payer.id)).toBe(2500 + remaining);
        expect(device.run(automatic)).toMatchObject({ writes: [] });
      }
    },
  );
});

it.each(["description", "restore"] as const)(
  "a %s on a confirmed earlier partial payment keeps the occurrence settled",
  (action) => {
    const { a, loan, payer, bill } = world(1500);
    const line = bill(a, 500, 10);
    const payment = { lineId: line.id, accountId: payer.id };
    a.at("2026-10-10" as IsoDate);
    a.ok({
      type: "transaction.upsert",
      id: a.newId(),
      body: { ...payment, type: "expense", amount: 500, date: a.today },
    });
    const b = a.fork(DEVICE_B);
    a.at("2026-11-08" as IsoDate);
    a.ok({
      type: "due.validate",
      body: { ...payment, amount: 200, date: a.today, month: NOV },
    });
    const confirmed = a.transactions().find((t) => t.source === "due");
    if (!confirmed) throw new Error("Missing early payment");
    b.at("2026-11-11" as IsoDate);
    expect(b.ok(automatic).logged).toBe(1);
    Ledger.sync(a, b);
    expect(a.accountBalance(loan.id)).toBe(800);
    a.at("2026-11-12" as IsoDate);
    const id = confirmed.id;
    if (action === "description") {
      a.ok({
        type: "transaction.upsert",
        id,
        body: {
          ...payment,
          date: confirmed.date,
          amount: 200,
          type: "expense",
          description: "Payé en avance",
        },
      });
    } else {
      a.ok({ type: "transaction.delete", id });
      a.ok({ type: "transaction.restore", id });
    }
    Ledger.sync(b, a);
    for (const device of [a, b]) {
      expect(device.accountBalance(loan.id)).toBe(800);
      expect(device.accountBalance(payer.id)).toBe(3300);
      device.at(today);
      expect(device.ok(automatic).logged).toBe(1);
      expect(
        device
          .transactions()
          .filter((t) => t.source === "automatic")
          .map((t) => t.occurrenceMonth),
      ).toEqual([DEC]);
      expect(device.accountBalance(loan.id)).toBe(300);
    }
  },
);

it("a timestamp change alone on the exact due cannot undo its settlement", () => {
  const { a, b, nov } = offline("early");
  Ledger.sync(a, b);
  const confirmed = a.transactions().find((t) => t.source === "due");
  if (!confirmed) throw new Error("Missing early payment");
  a.edit("transaction", confirmed.id, {
    updatedAt: "2026-10-12T10:00:00.000Z",
  });
  expect(a.transactions().some((t) => t.id === nov.id)).toBe(false);
  expect(a.transactions().some((t) => t.id === confirmed.id)).toBe(true);
  expect(getTransactionOf(a.state, nov.id)).toEqual(nov);
});
