// plan.restore: a plan save taken back whole, or not at all.
import { beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { TestStore, txRow } from "../views/testing";
import { planRestoreOf } from "./plan-restore";
import type { CommandInput, CommandType } from "./types";

const TODAY = "2026-12-10" as IsoDate;
const JAN = "2027-01" as MonthKey;
const FEB = "2027-02" as MonthKey;
const OP = "0193a5b2-7c00-7000-8000-00000000ef01" as Id;
const changed = {
  error: "conflict",
  message: CONFLICT_MESSAGES.changedRecord,
};
const KINDS = ["line", "lineOverride", "group", "pot", "transaction"] as const;

let s: TestStore;
beforeEach(() => {
  s = new TestStore(exampleWorld, TODAY);
});

/** The plan's records, without their edit times. */
const plan = () =>
  JSON.stringify(
    KINDS.map((k) => s.all(k).map((row) => ({ ...row, updatedAt: "" }))),
  );

/** Saves, and answers what undoes it. */
function save<T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) {
  const before = s.state;
  const outcome = s.run(command);
  if ("error" in outcome) throw new Error(outcome.message);
  const undo = planRestoreOf(before, outcome.writes);
  if (!undo) throw new Error("no undo");
  return undo;
}

const fromFebruary = {
  type: "line.patch",
  id: X.lines.courses,
  body: { amount: 55_000 },
  scope: { month: FEB, only: false },
} as const;

const setAside = {
  type: "setAside.create",
  body: {
    billName: "Contrôle technique",
    billAmount: 9000,
    frequency: "yearly",
    billMonth: "2027-05" as MonthKey,
    billDueDay: 20,
    billGroupId: X.groups.transport,
    savingsGroupId: X.groups.epargne,
    accountId: X.accounts.compteCourant,
    pot: {
      newPot: {
        accountId: X.accounts.livretA,
        name: "Contrôle",
        icon: "build",
        startingBalance: 0,
      },
    },
    monthlyAmount: 1500,
    fromMonth: JAN,
    savingsDueDay: 5,
  },
} as const;

describe("plan.restore", () => {
  it("Dès février: the amount and every month it wrote come back", () => {
    const before = plan();
    const undo = save(fromFebruary);
    expect(undo.rows.map((r) => r.kind)).toEqual(
      expect.arrayContaining(["line", "lineOverride"]),
    );
    expect(plan()).not.toBe(before);
    expect(s.ok(undo)).toEqual({ ok: true });
    expect(plan()).toBe(before);
  });

  it("an instalment and a set-aside: all they made goes", () => {
    const before = plan();
    const instalment = save({
      type: "instalment.create",
      body: {
        groupId: X.groups.prets,
        name: "Canapé",
        total: 100_000,
        count: 3,
        firstMonth: JAN,
        dueDay: 8,
        accountId: X.accounts.compteCourant,
      },
    });
    s.ok(instalment);
    expect(plan()).toBe(before);
    const provision = save(setAside);
    expect(provision.rows.map((r) => r.kind)).toContain("pot");
    s.ok(provision);
    expect(plan()).toBe(before);
  });

  it("a line deleted with its months' amounts, and a group archived with its lines", () => {
    s.ok({
      type: "lineOverride.put",
      lineId: X.lines.courses,
      month: JAN,
      body: { amount: 12_300 },
    });
    const before = plan();
    s.ok(save({ type: "line.delete", id: X.lines.courses }));
    expect(plan()).toBe(before);
    s.ok(save({ type: "group.archive", id: X.groups.logement }));
    expect(plan()).toBe(before);
  });

  it("one line restored from an archived group goes back as it was", () => {
    s.ok({ type: "group.archive", id: X.groups.logement });
    const before = plan();
    const line = s.all("line").find((l) => l.groupId === X.groups.logement) as {
      id: Id;
    };
    s.at("2026-12-11" as IsoDate);
    s.ok(
      save({ type: "group.unarchive", id: X.groups.logement, only: line.id }),
    );
    expect(plan()).toBe(before);
  });

  it("refuses, and writes nothing, once one of the records has changed", () => {
    const undo = save(fromFebruary);
    s.ok({
      type: "line.patch",
      id: X.lines.courses,
      body: { name: "Marché" },
    });
    const now = plan();
    expect(s.run(undo)).toEqual(changed);
    expect(plan()).toBe(now);
    // Taken back twice: the second finds it changed.
    const other = new TestStore(exampleWorld, TODAY);
    s = other;
    const twice = save(fromFebruary);
    s.ok(twice);
    expect(s.run(twice)).toEqual(changed);
  });

  it("refuses when one was deleted since, or a month was reopened", () => {
    const undo = save(fromFebruary);
    const twin = new TestStore(exampleWorld, TODAY);
    twin.records.clear();
    for (const [k, r] of s.records) twin.records.set(k, r);
    s.ok({ type: "line.delete", id: X.lines.courses });
    expect(s.run(undo)).toEqual(changed);
    twin.ok({ type: "month.reopen", month: "2026-11" as MonthKey });
    expect(twin.run(undo)).toEqual(changed);
  });

  it("refuses to take away what an operation or another line uses now", () => {
    const undo = save(setAside);
    const line = undo.rows.find((r) => r.kind === "line" && !r.before);
    const pot = undo.rows.find((r) => r.kind === "pot");
    if (!line || !pot) throw new Error("nothing made");
    s.put(
      "transaction",
      txRow({
        id: OP,
        accountId: X.accounts.compteCourant,
        lineId: line.id as Id,
      }),
    );
    expect(s.run(undo)).toEqual(changed);
    s.put(
      "transaction",
      txRow({
        id: OP,
        type: "transfer",
        accountId: X.accounts.compteCourant,
        toAccountId: X.accounts.livretA,
        toPotId: pot.id as Id,
      }),
    );
    expect(s.run(undo)).toEqual(changed);
    s.apply([{ kind: "transaction", id: OP, data: null, purge: true }]);
    s.ok(undo);
    expect(s.get("pot", pot.id as Id)).toBeNull();
  });

  it("refuses to take away a line whose month was given an amount since", () => {
    const undo = save(setAside);
    const line = undo.rows.find((r) => r.kind === "line" && !r.before);
    if (!line) throw new Error("no line");
    s.ok({
      type: "lineOverride.put",
      lineId: line.id as Id,
      month: FEB,
      body: { amount: 7_700 },
    });
    expect(s.run(undo)).toEqual(changed);
    expect(s.get("line", line.id as Id)).not.toBeNull();
  });

  it("refuses a line whose group is gone since", () => {
    const { id } = s.ok({
      type: "group.create",
      body: { name: "Maison", icon: "home", color: "menthe" },
    });
    s.ok({ type: "line.patch", id: X.lines.courses, body: { groupId: id } });
    const undo = save({
      type: "line.patch",
      id: X.lines.courses,
      body: { groupId: X.groups.logement },
    });
    s.ok({ type: "group.delete", id });
    expect(s.run(undo)).toEqual(changed);
  });

  it("puts back the months a change of account moved its operations to", () => {
    s.ok({
      type: "account.monthStart",
      id: X.accounts.especes,
      body: { startDay: 20 },
    });
    const before = plan();
    const undo = save({
      type: "line.patch",
      id: X.lines.courses,
      body: { defaultAccountId: X.accounts.especes },
    });
    s.ok(undo);
    expect(plan()).toBe(before);
  });

  it("has nothing to offer for a save that wrote nothing, or more than the plan", () => {
    expect(planRestoreOf(s.state, [])).toBeNull();
    const account = s.get("account", X.accounts.livretA);
    expect(
      planRestoreOf(s.state, [
        { kind: "account", id: X.accounts.livretA, data: account },
      ]),
    ).toBeNull();
    const row = txRow({ id: OP, accountId: X.accounts.compteCourant });
    expect(
      planRestoreOf(s.state, [{ kind: "transaction", id: OP, data: row }]),
    ).toBeNull();
  });
});
