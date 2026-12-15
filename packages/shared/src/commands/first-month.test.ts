// `month.begin` and its undo (owner round 4, Task E2), on the spec's worked
// example (first-month.testkit.ts) as records: a setup at its last step, and
// an old setup restarted.
import { describe, expect, it } from "vitest";
import type { MonthBegin } from "../api/setup";
import type { Group } from "../domain/groups";
import type { Pot } from "../domain/pots";
import type { Id, MonthKey } from "../domain/primitives";
import {
  ACCOUNTS,
  account,
  DEC,
  d,
  ID,
  JAN,
  LINES,
  line,
  row,
} from "../engine/first-month.testkit";
import { dueItems } from "../engine/month";
import { exampleWorld as W } from "../fixtures/example-world";
import { fixtureRecord } from "../fixtures/state-from-world";
import { idFor } from "../local/ids";
import type { LocalRecord } from "../local/types";
import { monthSummaryOf } from "../views/services";
import { exportDataFrom } from "./export";
import { beginPreview, beginResult, canRestart } from "./first-month";
import { importLegacy } from "./import";
import { firstMonthRecord } from "./late-changes";
import { DEVICE_A, DEVICE_B, Ledger } from "./ledger.testkit";

const STAMP = "2026-12-01T08:00:00.000Z";
const stamps = { createdAt: STAMP, updatedAt: STAMP };
const SETTINGS = idFor("settings", []);

function records(setupDoneAt: string | null): LocalRecord[] {
  return [
    fixtureRecord("settings", {
      ...W.settings,
      id: SETTINGS,
      defaultAccountId: ID.courant,
      setupStep: setupDoneAt === null ? "already" : null,
      setupDoneAt,
    }),
    fixtureRecord("monthStartRule", {
      ...stamps,
      id: idFor("monthStartRule", [DEC]),
      fromMonth: DEC,
      startDay: 5,
    }),
    fixtureRecord("group", {
      ...(W.groups[0] as Group),
      id: ID.group,
      name: "Maison",
    }),
    fixtureRecord("pot", {
      ...(W.pots[0] as Pot),
      ...stamps,
      id: ID.pot,
      name: "Épargne",
      accountId: ID.livret,
      startingBalance: 300000,
    }),
    ...ACCOUNTS.map((a) => fixtureRecord("account", a)),
    ...LINES.map((l) => fixtureRecord("line", l)),
  ];
}

/** Setup at its last step, on `day`. */
function inSetup(day = "2026-12-15"): Ledger {
  return new Ledger(records(null), {
    today: d(day),
    start: `${day}T17:00:00.000Z`,
  });
}

const tx = (n: number) =>
  `0193a5b2-7c00-7000-8000-${(0xabc000 + n).toString(16).padStart(12, "0")}` as Id;

/**
 * Setup finished the old way on 15 December at 17:43: the salary before
 * Pocket, then a 40 € expense and the rent logged.
 */
function oldSetup(): Ledger {
  const s = new Ledger(
    [
      ...records("2026-12-15T16:43:00.000Z"),
      fixtureRecord("transaction", {
        ...row({
          date: d("2026-12-15"),
          type: "income",
          amount: 240000,
          lineId: ID.salaire,
          countsFor: DEC,
          beforePocket: true,
          createdAt: "2026-12-15T16:42:00.000Z",
        }),
        tags: [],
      }),
    ],
    { today: d("2026-12-15"), start: "2026-12-15T17:00:00.000Z" },
  );
  s.ok({
    type: "transaction.upsert",
    id: tx(1),
    body: {
      type: "expense",
      amount: 4000,
      date: d("2026-12-15"),
      accountId: ID.courant,
      lineId: ID.courses,
    },
  });
  s.ok({
    type: "due.validate",
    body: {
      lineId: ID.loyer,
      month: DEC,
      amount: 78000,
      accountId: ID.courant,
      date: d("2026-12-15"),
      transactionId: tx(2),
    },
  });
  return s;
}

/** The step as it opens: its balances, its ticked lines. */
function draft(s: Ledger, over: Partial<MonthBegin> = {}): MonthBegin {
  const step = beginPreview(s.state, s.today, "");
  return {
    balances: step.accounts.map((a) => ({
      accountId: a.id,
      balance: a.balance,
    })),
    kept: step.lines.filter((l) => l.ticked).map((l) => l.lineId),
    amounts: [],
    early: [],
    ...over,
  };
}
const typed = (courant: number, especes = 5000) => ({
  balances: [
    { accountId: ID.courant, balance: courant },
    { accountId: ID.especes, balance: especes },
  ],
});

const left = (s: Ledger, month: MonthKey = DEC) =>
  monthSummaryOf(s.state, month, s.today)?.figures.leftToSpend;

/** Confirms, checks the step's figure is Home's, and gives it. */
function begin(s: Ledger, over: Partial<MonthBegin> = {}) {
  const body = draft(s, over);
  const preview = beginResult(s.state, body, s.fork(s.deviceId).ctx());
  const { start } = s.ok({ type: "month.begin", body });
  expect(left(s)).toBe(preview.left);
  return { start, left: preview.left };
}

const item = (s: Ledger, lineId: Id, month: MonthKey = DEC) =>
  dueItems(s.input(month), s.today).find((i) => i.lineId === lineId);
const upsert = (
  s: Ledger,
  id: Id,
  date: string,
  over: Record<string, unknown> = {},
) =>
  s.ok({
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount: 5000,
      date: d(date),
      accountId: ID.courant,
      ...over,
    },
  });

describe("month.begin at the end of setup", () => {
  it("the worked example: 1 084 €, setup done, the balances given as starting ones", () => {
    const s = inSetup();
    const step = beginPreview(s.state, s.today, "");
    expect(step.accounts).toEqual([
      { id: ID.courant, name: "Compte courant", balance: 115000 },
      { id: ID.especes, name: "Espèces", balance: 5000 },
    ]);
    expect(step.lines).toEqual([
      {
        lineId: ID.telephone,
        name: "Téléphone",
        kind: "bill",
        dueDate: "2026-12-20",
        amount: 1600,
        ticked: true,
        dueToday: false,
      },
      {
        lineId: ID.epargne,
        name: "Épargne",
        kind: "savings",
        dueDate: "2026-12-28",
        amount: 10000,
        ticked: true,
        dueToday: false,
      },
    ]);
    expect(step).toMatchObject({
      early: [],
      nextMonth: JAN,
      alreadyCounted: 0,
    });

    const { start, left: figure } = begin(s);
    expect(figure).toBe(108400);
    expect(start).toMatchObject({
      day: "2026-12-15",
      opening: 120000,
      passed: [],
    });
    const settings = s.state.get("settings", SETTINGS);
    expect(settings?.setupDoneAt).toBe(start.at);
    expect(settings?.setupStep).toBeNull();
    expect(s.state.all("transaction")).toEqual([]);
  });

  it("a balance corrected in the step is the account's, from today", () => {
    const s = inSetup("2026-12-18");
    expect(begin(s, typed(90000, 0)).left).toBe(90000 - 11600);
    expect(s.accountBalance(ID.courant)).toBe(90000);
    expect(s.state.get("account", ID.courant)).toMatchObject({
      startingBalance: 90000,
      startingDate: "2026-12-18",
    });
  });

  it("the 5th: due today unticked, and ticked", () => {
    const s = inSetup("2026-12-05");
    const step = beginPreview(s.state, s.today, "");
    expect(step.lines.map((l) => [l.lineId, l.ticked, l.dueToday])).toEqual([
      [ID.salaire, false, true],
      [ID.loyer, false, true],
      [ID.telephone, true, false],
      [ID.epargne, true, false],
    ]);
    expect(begin(s.fork(DEVICE_A)).left).toBe(108400);
    const all = step.lines.map((l) => l.lineId);
    expect(begin(s, { kept: all }).left).toBe(108400 + 240000 - 78000);
  });

  it("4 January, the last day: nothing left to come", () => {
    const s = inSetup("2027-01-04");
    expect(beginPreview(s.state, s.today, "").lines).toEqual([]);
    expect(begin(s).left).toBe(120000);
    s.at(d("2027-01-05"));
    // Janvier is a month as any other, with no opening of its own.
    expect(s.input(JAN).rules[0]?.start?.opening).toBe(120000);
    expect(left(s, JAN)).toBe(240000 - 78000 - 1600 - 10000);
  });

  it("31 December to 4 January: the early income is offered each day", () => {
    for (const day of [
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ]) {
      const s = inSetup(day);
      const step = beginPreview(s.state, s.today, "");
      expect(step.early).toEqual([
        {
          lineId: ID.salaire,
          name: "Salaire",
          dueDate: "2027-01-05",
          amount: 240000,
        },
      ]);
      expect(begin(s).left).toBe(120000);
    }
    expect(
      beginPreview(inSetup("2026-12-30").state, d("2026-12-30"), "").early,
    ).toEqual([]);
  });

  it("3 January, the salary of the 5th already in: ticked 1 200 €, unticked 3 600 €", () => {
    const ticked = inSetup("2027-01-03");
    const early = [{ lineId: ID.salaire, amount: 240000 }];
    expect(begin(ticked, { ...typed(355000), early }).left).toBe(120000);
    expect(item(ticked, ID.salaire, JAN)).toMatchObject({
      status: "settled",
      actual: 240000,
    });
    expect(ticked.accountBalance(ID.courant)).toBe(355000);
    expect(ticked.accountBalance(ID.especes)).toBe(5000);

    const unticked = inSetup("2027-01-03");
    expect(begin(unticked, typed(355000)).left).toBe(360000);
    expect(item(unticked, ID.salaire, JAN)?.status).not.toBe("settled");
    expect(unticked.accountBalance(ID.courant)).toBe(355000);
  });

  it("an amount changed is this month's only", () => {
    const s = inSetup();
    expect(
      begin(s, { amounts: [{ lineId: ID.telephone, amount: 2000 }] }).left,
    ).toBe(108000);
    expect(
      s.state.all("lineOverride").map((o) => [o.lineId, o.month, o.amount]),
    ).toEqual([[ID.telephone, DEC, 2000]]);
    expect(item(s, ID.telephone, JAN)?.planned).toBe(1600);
  });

  it("an automatic line due today: ticked it settles and the figure stays, unticked it is never logged", () => {
    for (const kept of [true, false]) {
      const s = inSetup("2026-12-20");
      s.edit("line", ID.telephone, { automatic: true });
      const figure = begin(s, {
        kept: kept ? [ID.telephone, ID.epargne] : [ID.epargne],
      }).left;
      expect(figure).toBe(120000 - 10000 - (kept ? 1600 : 0));
      s.ok({ type: "automatic.materialize" });
      expect(left(s)).toBe(figure);
      expect(s.state.all("transaction")).toHaveLength(kept ? 1 : 0);
      expect(item(s, ID.telephone)?.status).toBe(kept ? "settled" : undefined);
      expect(s.accountBalance(ID.courant)).toBe(kept ? 113400 : 115000);
    }
  });

  it("an entry logged during setup on an account already in janvier counts there once", () => {
    const s = inSetup("2027-01-03");
    s.edit("account", ID.especes, {
      startingDate: d("2027-01-03"),
      monthStart: [{ fromMonth: DEC, startDay: 2 }],
    });
    s.put(
      fixtureRecord(
        "line",
        line({
          id: ID.extra,
          name: "Cantine",
          kind: "bill",
          amount: 1600,
          dueDay: 3,
          automatic: true,
          startMonth: JAN,
          defaultAccountId: ID.especes,
        }),
      ),
    );
    s.materialize();
    expect(s.accountBalance(ID.especes)).toBe(3400);
    expect(beginPreview(s.state, s.today, "").alreadyCounted).toBe(-1600);
    expect(begin(s).left).toBe(120000);
    expect(s.accountBalance(ID.especes)).toBe(3400);
    expect(item(s, ID.extra, JAN)?.status).toBe("settled");
    expect(left(s, JAN)).toBe(240000 - 78000 - 1600 - 10000 - 1600);
  });

  it("setup begun in novembre and finished in décembre starts in décembre", () => {
    const s = inSetup();
    s.drop("monthStartRule", idFor("monthStartRule", [DEC]));
    const nov = "2026-11" as MonthKey;
    s.put(
      fixtureRecord("monthStartRule", {
        ...stamps,
        id: idFor("monthStartRule", [nov]),
        fromMonth: nov,
        startDay: 5,
      }),
    );
    expect(begin(s).left).toBe(108400);
    expect(s.rules()).toMatchObject([{ fromMonth: DEC, startDay: 5 }]);
  });
});

describe("a restart", () => {
  it("over an old setup: every row kept, the balances typed, 1 084 €", () => {
    const s = oldSetup();
    expect(canRestart(s.state, s.today)).toBe(true);
    expect(firstMonthRecord(s.state)).toBeNull();
    const before = s.state.all("transaction");
    const step = beginPreview(s.state, s.today, "");
    // The rent is settled: not listed.
    expect(step.lines.map((l) => l.lineId)).toEqual([ID.telephone, ID.epargne]);

    const { start, left: figure } = begin(s, typed(115000));
    expect(figure).toBe(108400);
    expect(start.passed).toContain(ID.loyer);
    expect(s.accountBalance(ID.courant)).toBe(115000);
    expect(s.accountBalance(ID.especes)).toBe(5000);
    expect(s.state.all("transaction")).toEqual(expect.arrayContaining(before));
    // Its row deleted, the rent isn't planned again.
    s.ok({ type: "transaction.delete", id: tx(2) });
    expect(item(s, ID.loyer)).toBeUndefined();
    expect(left(s)).toBe(108400);
    expect(canRestart(s.state, s.today)).toBe(false);
  });

  it("a salary already logged for the next month counts once (Review Focus 1)", () => {
    const s = oldSetup();
    s.at(d("2027-01-03"));
    s.ok({
      type: "transaction.upsert",
      id: tx(3),
      body: {
        type: "income",
        amount: 240000,
        date: d("2027-01-03"),
        accountId: ID.courant,
        lineId: ID.salaire,
        countsFor: JAN,
      },
    });
    const step = beginPreview(s.state, s.today, "");
    expect(step.alreadyCounted).toBe(240000);
    expect(step.early).toEqual([]);
    expect(begin(s, typed(355000)).left).toBe(120000);
    expect(item(s, ID.salaire, JAN)).toMatchObject({
      status: "settled",
      actual: 240000,
    });
    expect(left(s, JAN)).toBe(240000 - 78000 - 1600 - 10000);
    expect(s.accountBalance(ID.courant)).toBe(355000);
  });

  /** Cash, expense of 50 € of 3 January, then a restart on that day. */
  const restarted = (over: Record<string, unknown> = {}) => {
    const s = oldSetup();
    s.at(d("2027-01-03"));
    upsert(s, tx(3), "2027-01-03", { accountId: ID.especes, ...over });
    begin(s);
    return s;
  };
  const JAN_FULL = 240000 - 78000 - 1600 - 10000;

  it("a row the opening holds counts nowhere, whatever month it moves to (Review Focus 1)", () => {
    const s = restarted();
    const balance = s.accountBalance(ID.especes);
    const figure = left(s);
    const same = () =>
      expect([left(s), left(s, JAN), s.accountBalance(ID.especes)]).toEqual([
        figure,
        JAN_FULL,
        balance,
      ]);
    same();
    // Its date corrected.
    s.at(d("2027-01-06"));
    upsert(s, tx(3), "2027-01-05", { accountId: ID.especes });
    expect(s.tx(tx(3))?.countsFor).toBe(JAN);
    same();
    // Its _Compte pour_ changed by hand.
    upsert(s, tx(3), "2027-01-03", { accountId: ID.especes, countsFor: JAN });
    same();
  });

  it("nor when its account takes a month start of its own", () => {
    const s = restarted();
    const figure = left(s);
    s.ok({
      type: "account.monthStart",
      id: ID.especes,
      body: { startDay: 2 },
    });
    expect(s.tx(tx(3))?.countsFor).toBe(JAN);
    expect([left(s), left(s, JAN)]).toEqual([figure, JAN_FULL]);
  });

  it("a row that left the opening counts once, moved back to décembre too", () => {
    for (const over of [
      { countsFor: JAN },
      { countsFor: JAN, type: "income", lineId: ID.salaire, amount: 240000 },
    ]) {
      const s = restarted(over);
      const signed = over.type === "income" ? 240000 : -5000;
      const [dec, jan] = [left(s) as number, left(s, JAN) as number];
      expect(dec).toBe(beforeRow(s) - signed);
      upsert(s, tx(3), "2027-01-03", {
        accountId: ID.especes,
        ...over,
        countsFor: DEC,
      });
      expect(left(s)).toBe(dec + signed);
      // The salary of janvier is to come again.
      expect(left(s, JAN)).toBe(over.lineId ? jan : jan + 5000);
    }
  });
  /** What is on the opening accounts. */
  const beforeRow = (s: Ledger) =>
    s.accountBalance(ID.courant) + s.accountBalance(ID.especes);

  it("an old before-Pocket salary that counts for janvier leaves the opening", () => {
    const s = oldSetup();
    s.at(d("2027-01-03"));
    s.put(
      fixtureRecord("transaction", {
        ...row({
          id: tx(4),
          date: d("2026-12-15"),
          type: "income",
          amount: 240000,
          lineId: ID.salaire,
          countsFor: JAN,
          beforePocket: true,
        }),
        tags: [],
      }),
    );
    expect(beginPreview(s.state, s.today, "").alreadyCounted).toBe(240000);
    expect(begin(s, typed(355000)).left).toBe(120000);
    expect(left(s, JAN)).toBe(JAN_FULL);
  });

  it("an automatic entry of the start day stays in the opening, off its line and in janvier too", () => {
    const s = oldSetup();
    s.edit("line", ID.telephone, { automatic: true });
    s.at(d("2026-12-20"));
    s.materialize();
    const entry = s.state
      .all("transaction")
      .find((t) => t.source === "automatic");
    if (!entry) throw new Error("not logged");
    begin(s);
    const figure = left(s);
    const jan = left(s, JAN);
    const balance = s.accountBalance(ID.courant);
    for (const over of [
      { lineId: ID.courses },
      { lineId: ID.telephone, countsFor: JAN },
      { lineId: null, countsFor: JAN },
    ]) {
      upsert(s, entry.id, "2026-12-20", { amount: 1600, ...over });
      expect(left(s)).toBe(figure);
      expect(left(s, JAN)).toBe(jan);
      expect(s.accountBalance(ID.courant)).toBe(balance);
    }
  });

  it("an automatic entry from before the start stays there, its date corrected", () => {
    const s = oldSetup();
    s.edit("line", ID.telephone, { automatic: true });
    s.at(d("2026-12-20"));
    s.materialize();
    const entry = s.state
      .all("transaction")
      .find((t) => t.source === "automatic");
    if (!entry) throw new Error("not logged");
    s.at(d("2026-12-22"));
    begin(s);
    const figure = left(s);
    for (const day of ["2026-12-22", "2026-12-21"]) {
      upsert(s, entry.id, day, { amount: 1600, lineId: ID.telephone });
      expect(left(s)).toBe(figure);
      expect(s.tx(entry.id)?.beforePocket).toBe(false);
    }
  });

  it("an amount for this month only goes with the restart that loses (Review Focus 4)", () => {
    for (const own of [null, 1200]) {
      const a = oldSetup();
      if (own !== null) {
        a.ok({
          type: "lineOverride.put",
          lineId: ID.telephone,
          month: DEC,
          body: { amount: own },
        });
      }
      const amounts = () =>
        a.state.all("lineOverride").map((o) => [o.lineId, o.amount]);
      const before = amounts();
      const b = a.fork(DEVICE_B);
      b.ctx();
      b.ctx();
      begin(a, {
        ...typed(115000),
        amounts: [{ lineId: ID.telephone, amount: 9000 }],
      });
      const shown = begin(b, typed(115000)).left;
      expect(shown).toBe(120000 - (own ?? 1600) - 10000);
      Ledger.sync(a, b);
      expect([left(a), left(b)]).toEqual([shown, shown]);
      b.ok({ type: "month.undoRestart" });
      Ledger.sync(a, b);
      expect(amounts()).toEqual(before);
    }
  });

  it("two devices offline: one start, one set of corrections (Review Focus 4)", () => {
    const a = oldSetup();
    const b = a.fork(DEVICE_B);
    b.ctx();
    b.ctx();
    begin(a, typed(100000));
    begin(b, typed(33000, 2000));
    Ledger.sync(a, b);
    for (const s of [a, b]) {
      expect(s.state.all("firstMonth")).toHaveLength(1);
      expect(left(s)).toBe(35000 - 11600);
      expect(s.accountBalance(ID.courant)).toBe(33000);
      expect(s.accountBalance(ID.especes)).toBe(2000);
    }
    expect(
      a.state.all("transaction").filter((t) => t.type === "adjustment").length,
    ).toBeLessThanOrEqual(2);

    // The later one had nothing to correct: the other's correction goes.
    const c = oldSetup();
    const e = c.fork(DEVICE_B);
    e.ctx();
    e.ctx();
    const now = e.accountBalance(ID.courant);
    begin(c, typed(100000));
    begin(e, typed(now));
    Ledger.sync(c, e);
    for (const s of [c, e]) {
      expect(s.accountBalance(ID.courant)).toBe(now);
      expect(left(s)).toBe(now + 5000 - 11600);
    }
  });

  it("the early income ticked on one device only follows the later restart", () => {
    const a = oldSetup();
    a.at(d("2027-01-03"));
    const b = a.fork(DEVICE_B);
    b.ctx();
    b.ctx();
    begin(a, {
      ...typed(355000),
      early: [{ lineId: ID.salaire, amount: 240000 }],
    });
    begin(b, typed(355000));
    Ledger.sync(a, b);
    for (const s of [a, b]) {
      expect(left(s)).toBe(360000);
      expect(item(s, ID.salaire, JAN)?.status).not.toBe("settled");
    }
  });

  it("its undo gives back the figures, balances and amounts from before", () => {
    const s = oldSetup();
    s.ok({
      type: "lineOverride.put",
      lineId: ID.epargne,
      month: DEC,
      body: { amount: 9000 },
    });
    const read = () => ({
      summary: monthSummaryOf(s.state, DEC, s.today),
      next: monthSummaryOf(s.state, JAN, s.today),
      balances: [ID.courant, ID.especes].map((id) => s.accountBalance(id)),
      overrides: s.state
        .all("lineOverride")
        .map((o) => [o.lineId, o.month, o.amount]),
      rules: s.rules(),
    });
    const before = read();
    begin(s, {
      ...typed(100000),
      amounts: [
        { lineId: ID.telephone, amount: 2000 },
        { lineId: ID.epargne, amount: 5000 },
      ],
    });
    expect(read()).not.toEqual(before);
    s.ok({ type: "month.undoRestart" });
    expect(read()).toEqual(before);
    expect(canRestart(s.state, s.today)).toBe(true);
    // And again.
    expect(begin(s, typed(115000)).left).toBe(120000 - 1600 - 9000);
  });

  it("undone, an automatic salary ticked as received early logs itself again", () => {
    const s = oldSetup();
    s.edit("line", ID.salaire, { automatic: true });
    s.at(d("2027-01-03"));
    begin(s, { early: [{ lineId: ID.salaire, amount: 240000 }] });
    s.ok({ type: "month.undoRestart" });
    s.at(d("2027-01-05"));
    s.materialize();
    expect(item(s, ID.salaire, JAN)).toMatchObject({
      status: "settled",
      actual: 240000,
    });
    expect(left(s, JAN)).toBe(240000 - 78000 - 1600 - 10000);
  });

  it("the close keeps the opening; then no undo", () => {
    const s = oldSetup();
    begin(s, typed(115000));
    s.at(d("2027-01-05"));
    const { close } = s.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(close.snapshot.opening).toBe(120000);
    // Nothing was paid or logged after the start.
    expect(close.snapshot.leftover).toBe(120000);
    expect(s.refused({ type: "month.undoRestart" }).error).toBe("conflict");
  });

  it("refused: a second one, in janvier, after the close, a wrong account", () => {
    const again = oldSetup();
    begin(again);
    const { error } = again.refused({
      type: "month.begin",
      body: draft(again),
    });
    expect(error).toBe("conflict");

    const late = oldSetup();
    const body = draft(late);
    late.at(d("2027-01-05"));
    expect(canRestart(late.state, late.today)).toBe(false);
    expect(late.refused({ type: "month.begin", body }).error).toBe("conflict");

    const closed = oldSetup();
    closed.at(d("2027-01-05"));
    closed.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    closed.today = d("2027-01-04");
    expect(canRestart(closed.state, closed.today)).toBe(false);
    expect(closed.refused({ type: "month.begin", body }).error).toBe(
      "conflict",
    );

    const s = oldSetup();
    s.put(
      fixtureRecord(
        "account",
        account({ id: ID.pret, name: "Prêt", kind: "loan" }),
      ),
    );
    const refusal = (balances: MonthBegin["balances"]) =>
      s.refused({ type: "month.begin", body: { ...draft(s), balances } }).error;
    const { balances } = typed(1);
    expect(refusal(balances.slice(0, 1))).toBe("invalid");
    expect(refusal([...balances, { accountId: ID.pret, balance: 1 }])).toBe(
      "invalid",
    );
    expect(refusal([...balances, { accountId: tx(99), balance: 1 }])).toBe(
      "not_found",
    );
  });

  it("no undo without a restart", () => {
    const s = oldSetup();
    expect(s.refused({ type: "month.undoRestart" }).error).toBe("not_found");
    const fresh = inSetup();
    begin(fresh);
    expect(fresh.refused({ type: "month.undoRestart" }).error).toBe("conflict");
  });
});

describe("a row dated before the start, typed after it", () => {
  it("moves nothing; its date corrected it counts, and back (Review Focus 2)", () => {
    const s = inSetup();
    begin(s);
    const body = { lineId: ID.courses };
    upsert(s, tx(1), "2026-12-10", body);
    expect(s.tx(tx(1))?.beforePocket).toBe(true);
    expect([left(s), s.accountBalance(ID.courant)]).toEqual([108400, 115000]);
    upsert(s, tx(1), "2026-12-15", body);
    expect(s.tx(tx(1))?.beforePocket).toBe(false);
    expect([left(s), s.accountBalance(ID.courant)]).toEqual([103400, 110000]);
    upsert(s, tx(1), "2026-12-14", body);
    expect([left(s), s.accountBalance(ID.courant)]).toEqual([108400, 115000]);
  });

  it("paid from a pot, it makes no transfer to do", () => {
    const s = inSetup();
    begin(s);
    const body = { paidFromPotId: ID.pot };
    upsert(s, tx(1), "2026-12-10", body);
    expect(s.listPending()).toEqual([]);
    expect(s.potBalance(ID.pot)).toEqual({ balance: 300000, owedBack: 0 });
    upsert(s, tx(1), "2026-12-15", body);
    expect(s.listPending()).toHaveLength(1);
    upsert(s, tx(1), "2026-12-10", body);
    expect(s.listPending()).toEqual([]);
    expect(left(s)).toBe(108400);
  });

  it("a late transfer or loan payment moves nothing", () => {
    const s = inSetup();
    s.put(
      fixtureRecord(
        "account",
        account({
          id: ID.pret,
          name: "Prêt",
          kind: "loan",
          startingBalance: 500000,
        }),
      ),
      fixtureRecord(
        "line",
        line({
          id: ID.extra,
          name: "Prêt auto",
          kind: "bill",
          amount: 20000,
          dueDay: 8,
          loanAccountId: ID.pret,
        }),
      ),
    );
    begin(s);
    const owed = s.accountBalance(ID.pret);
    upsert(s, tx(1), "2026-12-10", {
      type: "transfer",
      toAccountId: ID.livret,
      toPotId: ID.pot,
    });
    upsert(s, tx(2), "2026-12-08", { lineId: ID.extra, amount: 20000 });
    expect(left(s)).toBe(108400);
    expect(s.accountBalance(ID.courant)).toBe(115000);
    expect(s.accountBalance(ID.livret)).toBe(300000);
    expect(s.potBalance(ID.pot).balance).toBe(300000);
    expect(s.accountBalance(ID.pret)).toBe(owed);
  });
});

describe("the start elsewhere", () => {
  it("exported then imported: the same figures", () => {
    for (const s of [inSetup(), oldSetup()]) {
      begin(s);
      upsert(s, tx(5), "2026-12-16" <= s.today ? "2026-12-16" : "2026-12-15");
      const json = exportDataFrom(s.state);
      expect(json.rules[0]?.start).toEqual(s.rules()[0]?.start);
      const other = new Ledger([], { today: s.today });
      other.apply(importLegacy(json, other.ctx()), STAMP);
      expect(exportDataFrom(other.state, json)).toEqual(json);
      expect(monthSummaryOf(other.state, DEC, s.today)).toEqual(
        monthSummaryOf(s.state, DEC, s.today),
      );
    }
  });

  it("changing the start day keeps it, and never writes it in a rule", () => {
    const s = inSetup();
    begin(s);
    const start = s.rules()[0]?.start;
    const { rules } = s.ok({
      type: "settings.startDay",
      body: { startDay: 1 },
    });
    expect(rules[0]?.start).toEqual(start);
    for (const r of s.state.all("monthStartRule")) {
      expect(r).not.toHaveProperty("start");
    }
  });
});
