import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { toggleSubscriptionTrial } from "../ui/subscriptions";
import { currentPlan } from "./outlook";
import { renewalSlips, renewals, trial } from "./renewals";
import { monthRowsOf } from "./services";
import { TestStore } from "./testing";

const due = "2028-02-10" as IsoDate;
const late = "2028-02-11" as IsoDate;
const debit = { month: "2028-02", date: due, amount: 1234 };

function subscription(options: { final?: boolean; yearly?: boolean } = {}) {
  const s = new TestStore(null, "2028-01-05" as IsoDate);
  s.ok({ type: "settings.startDay", body: { startDay: 5 } });
  const account = s.ok<"account.create">({
    type: "account.create",
    body: {
      name: "Courant",
      kind: "current",
      startingBalance: 100000,
      startingDate: s.ctx.today,
    },
  });
  const group = s.ok<"group.create">({
    type: "group.create",
    body: { name: "Abonnements", icon: "subscriptions", color: "menthe" },
  });
  s.ok({ type: "setup.patch", body: { done: true } });
  const { id } = s.ok<"line.create">({
    type: "line.create",
    body: {
      name: "Téléphonie",
      kind: "bill",
      groupId: group.id,
      defaultAccountId: account.id,
      subscription: true,
      automatic: false,
      amount: 1234,
      dueDay: 10,
      frequency: options.yearly ? "yearly" : "monthly",
      startMonth: "2028-02",
      ...(options.yearly && { anchorMonth: "2028-02" }),
      ...(options.final && { endMonth: "2028-02" }),
    },
  });
  function read(day = late) {
    s.at(day);
    const input = currentPlan(s.state, day);
    const view = renewals(s.state, day);
    if (!input || !view) throw Error("missing February plan");
    return {
      ...view,
      due: monthRowsOf(input, day).due,
      slips: renewalSlips(input, day),
    };
  }
  return { s, id, accountId: account.id, read };
}

describe("unpaid subscription debits", () => {
  it("keeps the debit on its scheduled date across midnight until explicitly skipped", () => {
    const { s, id, read } = subscription();
    for (const day of [due, late]) {
      const view = read(day);
      expect(view.due).toMatchObject([
        { status: "due", planned: 1234, dueDate: due },
      ]);
      expect(view.rows[0]?.next).toEqual(debit);
      expect(trial(view, [], false, 0)).toMatchObject({
        amount: 1234,
        due: 1234,
        note: "1 paiement",
      });
      expect(view.rows[0]?.columns[0]).toEqual({
        unpaid: 1234,
        dueCount: 1,
        real: 0,
        paidCount: 0,
      });
    }
    expect(s.all("transaction")).toEqual([]);
    s.ok({ type: "due.skip", body: { lineId: id, month: "2028-02" } });
    expect(read().rows[0]?.next?.date).toBe("2028-03-10");
    expect(read().rows[0]?.columns[0]?.unpaid).toBe(0);
  });

  it("keeps an unpaid final debit active until its actual payment replaces it", () => {
    const { s, id, accountId, read } = subscription({ final: true });
    expect(read().rows[0]).toMatchObject({ final: true, next: debit });
    s.ok({
      type: "due.validate",
      body: {
        lineId: id,
        accountId,
        month: "2028-02",
        date: late,
        amount: 1250,
      },
    });
    const paid = read();
    expect(paid.rows).toEqual([]);
    expect(paid.stopped[0]?.columns[0]).toEqual({
      real: 1250,
      paidCount: 1,
      unpaid: 0,
      dueCount: 0,
    });
  });

  it.each([true, false])(
    "stops against the same occurrence after midnight (after = %s)",
    (after) => {
      const { s, id, read } = subscription();
      const next = read(due).rows[0]?.next;
      if (!next) throw Error("missing debit");
      s.at(late).ok({
        type: "future.save",
        action: { kind: "stop", items: [{ id, next }], after },
      });
      expect(s.all("transaction")).toEqual([]);
      expect(read().due[0]?.status).toBe(after ? "due" : "skipped");
      if (after) {
        expect(s.get("line", id)?.endMonth).toBe("2028-02");
        expect(read().rows[0]?.final).toBe(true);
      } else {
        expect(read().stopped[0]?.columns[0]?.unpaid).toBe(0);
      }
    },
  );

  it("refuses a stop when an overdue debit was paid while the tray was open", () => {
    const { s, id, accountId, read } = subscription();
    const action = trial(read(), [id], true, 0).stop;
    s.ok({
      type: "due.validate",
      body: {
        lineId: id,
        accountId,
        month: "2028-02",
        date: late,
        amount: 1234,
      },
    });
    expect(s.run({ type: "future.save", action })).toHaveProperty("error");
    expect(s.get("line", id)?.endMonth).toBeNull();
    expect(trial(read(), [], false, 0)).toMatchObject({ amount: 1234, due: 0 });
  });

  it("leaves a yearly debit unpaid without repeating its advance reminder", () => {
    const { s, id, read } = subscription({ yearly: true });
    s.ok({
      type: "future.save",
      action: { kind: "remind", id, value: "week" },
    });
    expect(read("2028-02-03" as IsoDate).slips).toMatchObject([{ id }]);
    expect(read().slips).toEqual([]);
    expect(read().rows[0]?.next).toEqual(debit);
  });
});

describe("subscription debits across account and budget calendars", () => {
  it("lists the final debit in the budget month even after the account month ends", () => {
    const { s, id, accountId, read } = subscription({ final: true });
    s.ok({ type: "account.monthStart", id: accountId, body: { startDay: 22 } });
    const day = "2028-03-23" as IsoDate;
    const view = read(day);
    expect(view.rows).toHaveLength(0);
    expect(view.stopped.map((r) => r.line.id)).toEqual([id]);
    const preview = trial(view, [id], false, null);
    expect(preview).toMatchObject({
      amount: 0,
      due: 1234,
      tried: [],
      later: [],
      stop: { items: [] },
    });
    expect(preview.columns[0]).toMatchObject({
      value: 1234,
      yellow: 0,
      count: 1,
    });
    expect(preview.soon).toMatchObject([
      {
        line: { id },
        stopped: true,
        barCost: 1234,
        next: { month: "2028-02", date: "2028-03-10", amount: 1234 },
      },
    ]);

    s.ok({ type: "due.skip", body: { lineId: id, month: "2028-02" } });
    expect(trial(read(day), [], false, 0)).toMatchObject({
      amount: 0,
      due: 0,
      soon: [],
      later: [],
    });
  });

  it("does not shift an outstanding debit into a later budget column", () => {
    const { s, id, accountId, read } = subscription();
    s.ok({ type: "account.monthStart", id: accountId, body: { startDay: 22 } });
    s.ok({ type: "settings.startDay", body: { startDay: 15 } });
    const view = read("2028-03-16" as IsoDate);
    expect(view.rows[0]?.next?.date).toBe("2028-03-10");
    // The March budget column contains only April 10. March 10 remains
    // payable in the account's February, which does not end until March 21.
    expect(trial(view, [], false, 0)).toMatchObject({
      amount: 1234,
      due: 2468,
    });
    expect(trial(view, [id], true, 0)).toMatchObject({ amount: 0, due: 1234 });
    expect(trial(view, [id], false, 0)).toMatchObject({ amount: 0, due: 0 });
  });

  it("counts both debits in a long budget month and keeps exactly one when stopping after the next", () => {
    const { s, id, accountId, read } = subscription();
    s.ok({ type: "account.monthStart", id: accountId, body: { startDay: 1 } });
    s.ok({ type: "settings.startDay", body: { startDay: 22 } });
    const view = read();
    expect(view.end).toBe("2028-03-21");
    const listed = trial(view, [], false, 0).soon;
    expect(listed.map((r) => r.next?.date)).toEqual([due, "2028-03-10"]);
    expect(new Set(listed.map((r) => r.key)).size).toBe(2);
    expect(trial(view, [], false, 0)).toMatchObject({
      amount: 2468,
      due: 2468,
    });
    const after = trial(view, [id], true, 0);
    expect(after).toMatchObject({ amount: 1234, due: 1234 });
    expect(after.columns[0]).toMatchObject({ count: 1, yellow: 1234 });
    s.ok({ type: "future.save", action: after.stop });
    expect(trial(read(), [], false, 0)).toMatchObject({
      amount: 1234,
      due: 1234,
    });
  });

  it.each([true, false])(
    "preserves an earlier account debit through a stop (after = %s)",
    (after) => {
      const { s, id, accountId, read } = subscription();
      s.ok({
        type: "account.monthStart",
        id: accountId,
        body: { startDay: 1 },
      });
      s.ok({ type: "settings.startDay", body: { startDay: 22 } });
      const day = "2028-03-11" as IsoDate;
      const view = read(day);
      expect(view.due.map((d) => d.dueDate)).toEqual([due, "2028-03-10"]);
      const original = trial(view, [], false, 0);
      expect(original.soon[0]?.next).toEqual(debit);
      expect(original).toMatchObject({ amount: 2468, due: 2468 });
      const preview = trial(view, [id], after, 0);
      expect(preview.stop.items[0]?.next?.date).toBe("2028-03-10");
      const amount = after ? 2468 : 1234;
      expect(preview).toMatchObject({ amount, due: amount });
      expect(preview.columns[0]).toMatchObject({
        count: after ? 2 : 1,
        yellow: after ? 0 : 1234,
      });
      s.ok({ type: "future.save", action: preview.stop });
      const saved = read(day);
      expect(saved.due[0]).toMatchObject({
        status: "due",
        dueDate: due,
        planned: 1234,
      });
      expect(trial(saved, [], false, 0)).toMatchObject({ amount, due: amount });
    },
  );

  it.each([false, true])(
    "stops at the mutable debit while keeping an older one visible (after = %s)",
    (after) => {
      const { s, id, accountId, read } = subscription();
      s.ok({
        type: "account.monthStart",
        id: accountId,
        body: { startDay: 22 },
      });
      const day = "2028-03-23" as IsoDate;
      const view = read(day);
      const row = trial(view, [], false, null).soon[0];
      if (!row) throw Error("missing subscription");
      expect(row.next?.date).toBe("2028-03-10");
      const stop = toggleSubscriptionTrial(null, row);
      if (!stop) throw Error("missing stop");
      expect(stop.items[0]?.next?.date).toBe("2028-04-10");
      const preview = trial(view, [id], after, 0);
      expect(preview.stop.items).toEqual(stop.items);
      expect(preview.soon).toMatchObject([
        { next: { date: "2028-03-10" }, readOnly: true },
      ]);
      expect(preview.later).toMatchObject([
        { next: { date: "2028-04-10" }, readOnly: false },
      ]);
      expect(preview.soon[0]?.key).not.toBe(preview.later[0]?.key);
      expect(preview).toMatchObject({ amount: 1234, due: 1234 });
      s.ok({ type: "future.save", action: { ...stop, after } });
      const saved = trial(read(day), [], false, 0);
      expect(saved.soon).toMatchObject([
        { next: { date: "2028-03-10" }, readOnly: true },
      ]);
      expect(saved).toMatchObject({ amount: 1234, due: 1234 });
      if (after) {
        expect(saved.later).toMatchObject([
          { next: { date: "2028-04-10" }, final: true },
        ]);
        expect(s.get("line", id)?.endMonth).toBe("2028-03");
      } else {
        expect(saved.later).toEqual([]);
        expect(s.get("line", id)?.archivedAt).toBeTruthy();
      }
    },
  );

  it("rejects a changed mutable debit even when the earlier displayed payment stays the same", () => {
    const { s, id, accountId, read } = subscription();
    s.ok({ type: "account.monthStart", id: accountId, body: { startDay: 22 } });
    const day = "2028-03-23" as IsoDate;
    const row = trial(read(day), [], false, null).soon[0];
    if (!row) throw Error();
    const action = toggleSubscriptionTrial(null, row);
    if (!action) throw Error();
    s.ok({
      type: "lineOverride.put",
      lineId: id,
      month: "2028-03",
      body: { amount: 1500 },
    });
    expect(trial(read(day), [], false, null).soon[0]?.next).toEqual(row.next);
    expect(s.run({ type: "future.save", action })).toHaveProperty("error");
    expect(s.get("line", id)?.archivedAt).toBeNull();
  });

  it("keeps the previous account month in the list until the outstanding debit is settled", () => {
    const { s, id, accountId, read } = subscription();
    s.ok({ type: "account.monthStart", id: accountId, body: { startDay: 22 } });
    const day = "2028-03-23" as IsoDate;
    const view = read(day);
    const original = trial(view, [], false, 0);
    expect(original.soon[0]?.next?.date).toBe("2028-03-10");
    expect(original).toMatchObject({ amount: 1234, due: 1234 });
    expect(trial(view, [id], false, 0).columns[0]).toMatchObject({
      yellow: 0,
      value: 1234,
    });
    s.ok({
      type: "due.validate",
      body: {
        lineId: id,
        accountId,
        month: "2028-02",
        date: day,
        amount: 1250,
      },
    });
    const paid = trial(read(day), [], false, 0);
    expect(paid).toMatchObject({ amount: 1250, due: 0, soon: [] });
    expect(paid.later[0]?.next?.date).toBe("2028-04-10");
  });
});
