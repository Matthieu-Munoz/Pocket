// Phase 7, Task R2: the hostile cases of Review Focus 1 at the command layer
// (docs/design/states.md § Commands). A double submit of the same command
// writes once; the clock set to 2030 and back; midnight in Europe/Paris on a
// budget month's first day (the automatic materialization, the check-in's
// week, the close). The time zone of the device never matters: every "today"
// is read in Pocket's zone (`todayIn(POCKET_TIME_ZONE, …)`).
import { beforeEach, describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { POCKET_TIME_ZONE, todayIn } from "../domain/primitives";
import { budgetMonthOf, weekOf } from "../engine/calendar";
import { exampleIds as X } from "../fixtures/example-world";
import { ledgerRules } from "./late-changes";
import { DEC, JAN, Ledger, NOV } from "./ledger.testkit";
import type { CommandInput } from "./types";

const A = X.accounts;
const L = X.lines;
const PT = X.pendingTransfers;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

/**
 * What the records hold (data and tombstones), the clocks and `updatedAt`
 * aside: a second archive or skip may stamp the same record again (one more
 * outbox row for the same record, never a second record; R3).
 */
const contents = () =>
  [...ledger.records.entries()]
    .map(([k, r]) => {
      const { updatedAt: _, ...data } = (r.data ?? {}) as Record<
        string,
        unknown
      >;
      return `${k} ${JSON.stringify(data)} ${r.deletedAt ?? ""}`;
    })
    .sort();

/** Runs a command twice, as a double tap would: the second writes nothing new. */
function twice(command: CommandInput) {
  const first = ledger.run(command as never);
  const after = contents();
  const second = ledger.run(command as never);
  expect(contents()).toEqual(after);
  return { first, second };
}

const expense = (id: Id) =>
  ({
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount: 1599,
      date: "2026-12-09",
      accountId: A.compteCourant,
    },
  }) as CommandInput;

describe("a double submit writes once", () => {
  it("transaction.upsert with one id (Add's Enregistrer tapped twice): one transaction", () => {
    const id = ledger.newId();
    const before = ledger.transactions().length;
    const { first } = twice(expense(id));
    expect("result" in first).toBe(true);
    expect(ledger.transactions()).toHaveLength(before + 1);
  });

  it("transaction.delete, then transaction.restore, each twice", () => {
    const id = ledger.newId();
    ledger.ok(expense(id) as never);
    twice({ type: "transaction.delete", id });
    expect(ledger.tx(id)?.deletedAt).not.toBeNull();
    twice({ type: "transaction.restore", id });
    expect(ledger.tx(id)?.deletedAt).toBeNull();
  });

  it("due.validate with one transactionId: one expense", () => {
    const transactionId = ledger.newId();
    twice({
      type: "due.validate",
      body: {
        lineId: L.electricite,
        month: DEC,
        amount: 7120,
        accountId: A.compteCourant,
        date: "2026-12-10",
        transactionId,
      },
    } as CommandInput);
    expect(
      ledger
        .transactions()
        .filter((t) => t.lineId === L.electricite && t.countsFor === DEC),
    ).toHaveLength(1);
  });

  it("due.skip: one skip", () => {
    twice({ type: "due.skip", body: { lineId: L.electricite, month: DEC } });
  });

  it("transfer.done with one transactionId: one transfer, done once", () => {
    const transactionId = ledger.newId();
    twice({
      type: "transfer.done",
      id: PT.voyageBilletsDeTrain,
      body: { date: "2026-12-10" as IsoDate, transactionId },
    } as CommandInput);
    expect(
      ledger.transactions().filter((t) => t.id === transactionId),
    ).toHaveLength(1);
  });

  it("transfer.delete and transfer.restore, each twice", () => {
    twice({ type: "transfer.delete", id: PT.voyageBilletsDeTrain });
    expect(ledger.pending(PT.voyageBilletsDeTrain).deletedAt).not.toBeNull();
    twice({ type: "transfer.restore", id: PT.voyageBilletsDeTrain });
    expect(ledger.pending(PT.voyageBilletsDeTrain).deletedAt).toBeNull();
  });

  it("checkIn.done: one record, the first doneAt kept", () => {
    twice({ type: "checkIn.done", body: { week: "2026-12-10" as IsoDate } });
    expect(ledger.state.all("checkIn")).toHaveLength(1);
  });

  it("automatic.materialize: the second logs nothing", () => {
    ledger.today = "2026-12-20" as IsoDate;
    const { first, second } = twice({ type: "automatic.materialize" });
    expect(first).toMatchObject({ result: { logged: expect.any(Number) } });
    expect(second).toMatchObject({ result: { logged: 0 } });
  });

  it("month.reopen twice: reopened once, the first time kept", () => {
    twice({ type: "month.reopen", month: NOV });
  });

  it("account.archive and line.archive twice: the first archive time kept", () => {
    twice({ type: "account.archive", id: A.livretA } as CommandInput);
    twice({ type: "line.archive", id: L.netflix } as CommandInput);
  });
});

describe("a double submit of a create (R2)", () => {
  // The create commands take no client id: the rule makes the record's id
  // (`ctx.newId`), so the same body twice is two records. The screens' gate
  // (one save at a time) is the only defence; this flips when the create
  // bodies carry the client's id (a contract change, asked in the report).
  it.fails("line.create run twice with the same body writes one line", () => {
    const body = {
      groupId: X.groups.courses,
      name: "Courses du soir",
      kind: "spending" as const,
      amount: 3500,
      frequency: "weekly" as const,
      startMonth: "2026-07",
    };
    const before = ledger.state.all("line").length;
    twice({ type: "line.create", body } as CommandInput);
    expect(ledger.state.all("line")).toHaveLength(before + 1);
  });
});

describe("the clock", () => {
  it("midnight in Europe/Paris on 1 January: the day turns at 23:00 UTC, whatever the device's zone", () => {
    expect(
      todayIn(POCKET_TIME_ZONE, new Date("2026-12-31T22:59:59.999Z")),
    ).toBe("2026-12-31");
    expect(
      todayIn(POCKET_TIME_ZONE, new Date("2026-12-31T23:00:00.000Z")),
    ).toBe("2027-01-01");
    // Summer time: midnight is 22:00 UTC.
    expect(
      todayIn(POCKET_TIME_ZONE, new Date("2027-06-30T22:00:00.000Z")),
    ).toBe("2027-07-01");
  });

  it("the automatic entries of January log at Paris midnight, not before, and once", () => {
    const janLoyer = () =>
      ledger
        .transactions()
        .filter((t) => t.lineId === L.loyer && t.occurrenceMonth === JAN);
    ledger.today = todayIn(
      POCKET_TIME_ZONE,
      new Date("2026-12-31T22:59:59.999Z"),
    );
    ledger.materialize();
    ledger.today = todayIn(
      POCKET_TIME_ZONE,
      new Date("2026-12-31T23:00:00.000Z"),
    );
    ledger.materialize();
    // Loyer is due on the 5th: nothing yet on the 1st.
    expect(janLoyer()).toHaveLength(0);
    ledger.today = "2027-01-05" as IsoDate;
    ledger.materialize();
    ledger.materialize();
    expect(janLoyer()).toHaveLength(1);
  });

  it("the budget month turns at Paris midnight on its first day (the 5th), the check-in's week on Monday's", () => {
    const rules = ledgerRules(ledger.state);
    const at = (iso: string) => todayIn(POCKET_TIME_ZONE, new Date(iso));
    // Janvier starts on the 5th (start day 5): 4 January 23:00 UTC is the 5th in Paris.
    expect(budgetMonthOf(at("2027-01-04T22:59:59.999Z"), rules)).toBe(DEC);
    expect(budgetMonthOf(at("2027-01-04T23:00:00.000Z"), rules)).toBe(JAN);
    // Monday 4 January 2027 starts in Paris at 3 January 23:00 UTC.
    expect(weekOf(at("2027-01-03T22:59:59.999Z")).start).toBe("2026-12-28");
    expect(weekOf(at("2027-01-03T23:00:00.000Z")).start).toBe("2027-01-04");
    // Two Terminer either side of that midnight: two weeks, one record each.
    ledger.ok({
      type: "checkIn.done",
      body: { week: at("2027-01-03T22:59:59.999Z") },
    });
    ledger.ok({
      type: "checkIn.done",
      body: { week: at("2027-01-03T23:00:00.000Z") },
    });
    ledger.ok({
      type: "checkIn.done",
      body: { week: at("2027-01-03T23:00:00.000Z") },
    });
    expect(
      ledger.state
        .all("checkIn")
        .map((c) => c.week)
        .sort(),
    ).toEqual(["2026-12-28", "2027-01-04"]);
  });

  it("décembre closes from its last day's Paris midnight on, not before, and once", () => {
    const at = (iso: string) => todayIn(POCKET_TIME_ZONE, new Date(iso));
    const close = () =>
      ledger.run({
        type: "month.close",
        month: DEC,
        body: { leftoverChoice: { kind: "carry" } },
      } as never);
    ledger.today = at("2027-01-03T22:59:59.999Z");
    expect(close()).toMatchObject({ error: "conflict" });
    ledger.today = at("2027-01-04T23:00:00.000Z");
    const first = close();
    expect("result" in first).toBe(true);
    expect(close()).toMatchObject({ writes: [] });
    expect(
      ledger.state.all("monthClose").filter((c) => c.month === DEC),
    ).toHaveLength(1);
  });

  it("the clock set to 2030 and back: nothing is closed and no record is lost", () => {
    const before = ledger.transactions().length;
    ledger.today = "2030-06-15" as IsoDate;
    const logged = ledger.materialize();
    ledger.today = "2026-12-10" as IsoDate;
    expect(ledger.materialize()).toBe(0);
    expect(ledger.transactions().length).toBe(before + logged);
    expect(ledger.state.all("monthClose").every((c) => c.month <= NOV)).toBe(
      true,
    );
  });

  // R4 (owner): commands read the device's own date. A phone set to 2030
  // logs every automatic entry up to June 2030 (deterministic ids and zero
  // clock, so they merge, but they stay once the clock is back). The fix
  // needs a trusted "today" (the store's corrected clock, sync's files):
  // this test flips to passing when it lands.
  it.fails("the clock set to 2030: no automatic entry is logged past the real month (R4)", () => {
    ledger.today = "2030-06-15" as IsoDate;
    ledger.materialize();
    const future = ledger
      .transactions()
      .filter(
        (t) =>
          t.source === "automatic" &&
          (t.occurrenceMonth ?? "") > ("2027-01" as MonthKey),
      );
    expect(future).toEqual([]);
  });
});
